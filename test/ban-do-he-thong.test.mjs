// Bản đồ hệ thống: module thuần `lib/tickets/map.mjs` và ba lệnh-con `ban-do`, `ban-do-vung-cu`, `ban-do-trich` của `bin/tf-lo.mjs`.
// Dữ liệu cố định trong test; không mạng, không git, không đồng hồ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { extractAreas, matchesPattern, normalizeChangedFile, parseMap, staleAreas } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

const SAMPLE = `# Bản đồ hệ thống

**Commit:** 34580bc

## Công cụ đọc lô
**Mô tả:** Lệnh dòng lệnh và logic thuần đọc lô ticket.
**Đường dẫn:** lib/tickets/, bin/tf-lo.mjs
**Tệp chính:** lib/tickets/index.mjs, bin/tf-lo.mjs
**Quy ước:** Logic thuần ở lib, CLI chỉ đọc tệp.
Không gọi git trong lib.
**Lệnh test:** node --test test/tf-lo.test.mjs

## Cấu hình
**Mô tả:** Đọc và kiểm tệp cấu hình.
**Đường dẫn:**
- lib/config/
- test/cau-hinh*.test.mjs
**Tệp chính:** lib/config/index.mjs
**Quy ước:** Không có.
**Lệnh test:** node --test test/cau-hinh.test.mjs

## Tài liệu
**Mô tả:** Hướng dẫn và README.
**Đường dẫn:** docs/**/*.md, README.md
**Tệp chính:** docs/huong-dan.md
**Quy ước:** Viết tiếng Việt có dấu.
**Lệnh test:** node --test test/tai-lieu.test.mjs
`;

const area = (map, name) => map.areas.find((a) => a.name === name);

// --- Tiêu chí 1: đọc bản đồ mẫu và báo lỗi -------------------------------------------------------------------------

test('parseMap: bản đồ mẫu cho đúng mã commit và các vùng với đủ các phần', () => {
  const r = parseMap(SAMPLE);
  assert.equal(r.ok, true);
  assert.equal(r.map.commit, '34580bc');
  assert.deepEqual(
    r.map.areas.map((a) => a.name),
    ['Công cụ đọc lô', 'Cấu hình', 'Tài liệu'],
  );
  const tools = area(r.map, 'Công cụ đọc lô');
  assert.equal(tools.description, 'Lệnh dòng lệnh và logic thuần đọc lô ticket.');
  assert.deepEqual(tools.paths, ['lib/tickets/', 'bin/tf-lo.mjs']);
  assert.deepEqual(tools.mainFiles, ['lib/tickets/index.mjs', 'bin/tf-lo.mjs']);
  assert.equal(tools.conventions, 'Logic thuần ở lib, CLI chỉ đọc tệp.\nKhông gọi git trong lib.');
  assert.equal(tools.testCommand, 'node --test test/tf-lo.test.mjs');
  // Danh sách gạch đầu dòng và nhiều dòng đều đọc được.
  assert.deepEqual(area(r.map, 'Cấu hình').paths, ['lib/config/', 'test/cau-hinh*.test.mjs']);
  assert.deepEqual(area(r.map, 'Tài liệu').paths, ['docs/**/*.md', 'README.md']);
});

test('parseMap: nhãn không phân biệt hoa thường và dấu, nhãn lạ bị bỏ qua, khối ``` không tạo vùng', () => {
  const r = parseMap(
    [
      '**commit**: `abcdef1234`',
      '## A',
      '**mo ta:** mô tả',
      '**Ghi chú:** bị bỏ qua',
      '**duong dan:** a/',
      '**Quy ước:**',
      '```',
      '## Không phải vùng',
      '**Đường dẫn:** x/',
      '```',
    ].join('\n'),
  );
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.map.commit, 'abcdef1234');
  assert.equal(r.map.areas.length, 1);
  assert.equal(r.map.areas[0].description, 'mô tả');
  assert.deepEqual(r.map.areas[0].paths, ['a/']);
  assert.match(r.map.areas[0].conventions, /## Không phải vùng/);
});

test('parseMap: thiếu dòng commit báo lỗi thieu-commit; commit không phải hex báo commit-sai', () => {
  const missing = parseMap('## A\n**Đường dẫn:** a/\n');
  assert.equal(missing.ok, false);
  assert.deepEqual(
    missing.errors.map((e) => e.code),
    ['thieu-commit'],
  );
  assert.match(missing.errors[0].message, /Commit/);
  // Dòng commit đặt sau vùng đầu tiên không tính.
  const late = parseMap('## A\n**Commit:** abcdef1\n**Đường dẫn:** a/\n');
  assert.deepEqual(late.errors.map((e) => e.code), ['thieu-commit']);
  const bad = parseMap('**Commit:** HEAD\n## A\n**Đường dẫn:** a/\n');
  assert.deepEqual(bad.errors.map((e) => e.code), ['commit-sai']);
  assert.match(bad.errors[0].message, /HEAD/);
  assert.equal(bad.errors[0].line, 1);
});

test('parseMap: trùng tên vùng sau khi gấp dấu và hoa thường báo lỗi nêu cả hai dòng', () => {
  const r = parseMap('**Commit:** abcdef1\n## Cấu hình\n**Đường dẫn:** a/\n## CAU HINH\n**Đường dẫn:** b/\n');
  assert.equal(r.ok, false);
  assert.deepEqual(r.errors.map((e) => e.code), ['trung-ten-vung']);
  assert.equal(r.errors[0].line, 4);
  assert.match(r.errors[0].message, /"CAU HINH".*dòng 4.*"Cấu hình".*dòng 2/);
});

test('parseMap: vùng thiếu mẫu đường dẫn báo lỗi nêu tên vùng; mẫu có ".." hay tuyệt đối báo mau-duong-dan-sai', () => {
  const none = parseMap('**Commit:** abcdef1\n## Có\n**Đường dẫn:** a/\n## Thiếu\n**Mô tả:** x\n## Trống\n**Đường dẫn:**   \n');
  assert.equal(none.ok, false);
  assert.deepEqual(none.errors.map((e) => [e.code, e.area]), [
    ['thieu-mau-duong-dan', 'Thiếu'],
    ['thieu-mau-duong-dan', 'Trống'],
  ]);
  assert.match(none.errors[0].message, /"Thiếu"/);
  for (const bad of ['../x/', 'a/../b', '/etc/', '~/x', 'C:/x']) {
    const r = parseMap(`**Commit:** abcdef1\n## A\n**Đường dẫn:** ok/, ${bad}\n`);
    assert.deepEqual(r.errors?.map((e) => e.code), ['mau-duong-dan-sai'], bad);
  }
});

test('parseMap: bản đồ không vùng nào, vùng không tên, nhãn lặp trong một vùng đều là lỗi; nhiều lỗi báo một lượt', () => {
  assert.deepEqual(parseMap('**Commit:** abcdef1\n').errors.map((e) => e.code), ['khong-co-vung']);
  assert.deepEqual(parseMap('**Commit:** abcdef1\n## \n**Đường dẫn:** a/\n').errors.map((e) => e.code), ['vung-khong-ten']);
  assert.deepEqual(
    parseMap('**Commit:** abcdef1\n## A\n**Đường dẫn:** a/\n**Đường dẫn:** b/\n').errors.map((e) => e.code),
    ['trung-nhan'],
  );
  const many = parseMap('## A\n## A\n');
  assert.deepEqual(many.errors.map((e) => e.code).sort(), ['thieu-commit', 'thieu-mau-duong-dan', 'thieu-mau-duong-dan', 'trung-ten-vung']);
});

// --- Khớp mẫu đường dẫn ---------------------------------------------------------------------------------------------

test('matchesPattern: thư mục, tên tệp, `*`, `?` và `**`', () => {
  assert.equal(matchesPattern('lib/a/', 'lib/a/b/c.mjs'), true);
  assert.equal(matchesPattern('lib/a/', 'lib/ab/c.mjs'), false);
  assert.equal(matchesPattern('lib/a', 'lib/a/x.mjs'), true); // không glob: thư mục
  assert.equal(matchesPattern('lib/a', 'lib/a'), true); // không glob: đúng tên tệp
  assert.equal(matchesPattern('lib/a', 'lib/ab'), false);
  assert.equal(matchesPattern('src/*.mjs', 'src/x.mjs'), true);
  assert.equal(matchesPattern('src/*.mjs', 'src/sub/x.mjs'), false); // `*` không qua `/`
  assert.equal(matchesPattern('src/a?.mjs', 'src/ab.mjs'), true);
  assert.equal(matchesPattern('src/a?.mjs', 'src/a.mjs'), false);
  assert.equal(matchesPattern('src/**/*.mjs', 'src/x.mjs'), true); // `**` là không hay nhiều đoạn
  assert.equal(matchesPattern('src/**/*.mjs', 'src/a/b/x.mjs'), true);
  assert.equal(matchesPattern('src/**/*.mjs', 'src/a/b/x.js'), false);
  assert.equal(matchesPattern('**', 'bat/ky/dau.txt'), true);
  assert.equal(matchesPattern('src/*/', 'src/a/b/c.mjs'), true); // thư mục có ký tự đại diện
  assert.equal(matchesPattern('src/*/', 'src/c.mjs'), false);
  assert.equal(matchesPattern('Lib/', 'lib/x'), false); // phân biệt hoa thường
  // Ký tự đặc biệt của RegExp trong mẫu chỉ là ký tự thường.
  assert.equal(matchesPattern('a+b(1)/*.js', 'a+b(1)/x.js'), true);
  assert.equal(matchesPattern('a.b/*', 'axb/x'), false);
});

test('normalizeChangedFile: bỏ "./" và đổi "\\" thành "/"; đường dẫn tuyệt đối, ".." và trống bị từ chối', () => {
  assert.equal(normalizeChangedFile('./lib//a.mjs'), 'lib/a.mjs');
  assert.equal(normalizeChangedFile('lib\\a.mjs'), 'lib/a.mjs');
  for (const bad of ['', '  ', '/etc/passwd', '../x', 'a/../../x', 'C:\\x', '~/x']) assert.equal(normalizeChangedFile(bad), null, bad);
});

// --- Tiêu chí 2: tìm vùng cũ ----------------------------------------------------------------------------------------

test('staleAreas: trả đúng vùng có mẫu khớp theo thứ tự bản đồ, tệp thuộc nhiều vùng liệt kê ở mọi vùng, tệp lạ ở danh sách riêng', () => {
  const { map } = parseMap(SAMPLE);
  const r = staleAreas(map, ['docs/a/b.md', 'bin/tf-lo.mjs', 'lib/config/index.mjs', 'scripts/x.sh', 'bin/tf-lo.mjs', './README.md']);
  assert.deepEqual(r.areas, [
    { name: 'Công cụ đọc lô', files: ['bin/tf-lo.mjs'] },
    { name: 'Cấu hình', files: ['lib/config/index.mjs'] },
    { name: 'Tài liệu', files: ['docs/a/b.md', 'README.md'] },
  ]);
  assert.deepEqual(r.unmapped, ['scripts/x.sh']);
  assert.equal(r.changed, 5); // bin/tf-lo.mjs trùng chỉ tính một lần
  assert.deepEqual(r.rejected, []);

  const overlap = parseMap('**Commit:** abcdef1\n## A\n**Đường dẫn:** lib/\n## B\n**Đường dẫn:** lib/x/\n').map;
  assert.deepEqual(staleAreas(overlap, ['lib/x/y.mjs']).areas.map((a) => a.name), ['A', 'B']);
});

test('staleAreas: danh sách rỗng không vùng nào cần dò lại; tên tệp xấu vào rejected', () => {
  const { map } = parseMap(SAMPLE);
  assert.deepEqual(staleAreas(map, []), { areas: [], unmapped: [], rejected: [], changed: 0 });
  const r = staleAreas(map, ['../ngoai.txt', 'lib/config/a.mjs']);
  assert.deepEqual(r.rejected, ['../ngoai.txt']);
  assert.deepEqual(r.areas.map((a) => a.name), ['Cấu hình']);
});

// --- Tiêu chí 3: trích -----------------------------------------------------------------------------------------------

test('extractAreas: theo thứ tự bản đồ (không theo thứ tự hỏi), khớp không phân biệt hoa thường và dấu, tên lạ vào missing', () => {
  const { map } = parseMap(SAMPLE);
  const r = extractAreas(map, ['TAI LIEU', 'cong cu doc lo', 'Không Có', 'không có', 'Vùng khác']);
  assert.deepEqual(r.areas.map((a) => a.name), ['Công cụ đọc lô', 'Tài liệu']);
  assert.deepEqual(r.missing, ['Không Có', 'Vùng khác']);
  assert.equal(r.areas[1].testCommand, 'node --test test/tai-lieu.test.mjs');
  assert.deepEqual(extractAreas(map, []), { areas: [], missing: [] });
});

// --- Tiêu chí 1, 2, 3, 4: dòng lệnh -----------------------------------------------------------------------------------

function makeFile(t, content, name = 'ban-do.md') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-ban-do-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, name);
  fs.writeFileSync(file, content);
  return file;
}

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

test('ban-do: chữ nêu commit và các vùng; JSON có commit và đủ các phần của mỗi vùng', (t) => {
  const file = makeFile(t, SAMPLE);
  const text = run(['ban-do', file]);
  assert.equal(text.code, 0, text.stderr);
  assert.match(text.stdout, /commit 34580bc, 3 vùng/);
  assert.match(text.stdout, /- Cấu hình: Đọc và kiểm tệp cấu hình\./);

  const r = run(['ban-do', file, '--json']);
  assert.equal(r.code, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.ok, true);
  assert.equal(out.commit, '34580bc');
  assert.deepEqual(out.areas.map((a) => a.name), ['Công cụ đọc lô', 'Cấu hình', 'Tài liệu']);
  assert.deepEqual(
    Object.keys(out.areas[0]).sort(),
    ['conventions', 'description', 'line', 'mainFiles', 'name', 'paths', 'testCommand'],
  );
});

test('ban-do: bản đồ có lỗi thoát 1 và nêu rõ chỗ sai ở cả chữ và JSON', (t) => {
  const file = makeFile(t, '## A\n**Đường dẫn:** a/\n## a\n**Đường dẫn:** b/\n');
  const text = run(['ban-do', file]);
  assert.equal(text.code, 1);
  assert.match(text.stdout, /thieu-commit/);
  assert.match(text.stdout, /trung-ten-vung/);
  const r = run(['ban-do', file, '--json']);
  assert.equal(r.code, 1);
  const out = JSON.parse(r.stdout);
  assert.equal(out.ok, false);
  assert.deepEqual(out.errors.map((e) => e.code), ['thieu-commit', 'trung-ten-vung']);
  // Mọi lệnh-con bản đồ đều thoát 1 khi bản đồ có lỗi.
  assert.equal(run(['ban-do-vung-cu', file, '--tep', 'a/x']).code, 1);
  assert.equal(run(['ban-do-trich', file, '--vung', 'A']).code, 1);
});

test('ban-do-vung-cu: vùng cũ và tệp không thuộc vùng nào, dạng chữ và JSON; --tep lặp và tách theo phẩy hay xuống dòng', (t) => {
  const file = makeFile(t, SAMPLE);
  const r = run(['ban-do-vung-cu', file, '--tep', 'lib/tickets/map.mjs,docs/huong-dan.md', '--tep', 'x/lạ.txt\nlib/config/a.mjs', '--json']);
  assert.equal(r.code, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.commit, '34580bc');
  assert.equal(out.none, false);
  assert.deepEqual(out.areas, [
    { name: 'Công cụ đọc lô', files: ['lib/tickets/map.mjs'] },
    { name: 'Cấu hình', files: ['lib/config/a.mjs'] },
    { name: 'Tài liệu', files: ['docs/huong-dan.md'] },
  ]);
  assert.deepEqual(out.unmapped, ['x/lạ.txt']);

  const text = run(['ban-do-vung-cu', file, '--tep', 'lib/tickets/map.mjs,x/lạ.txt']);
  assert.equal(text.code, 0);
  assert.match(text.stdout, /1 vùng cần dò lại/);
  assert.match(text.stdout, /- Công cụ đọc lô: lib\/tickets\/map\.mjs/);
  assert.match(text.stdout, /Tệp không thuộc vùng nào \(1\): x\/lạ\.txt/);
});

test('ban-do-vung-cu: danh sách rỗng cho "không vùng nào cần dò lại"', (t) => {
  const file = makeFile(t, SAMPLE);
  const text = run(['ban-do-vung-cu', file, '--tep', '']);
  assert.equal(text.code, 0, text.stderr);
  assert.match(text.stdout, /Không vùng nào cần dò lại/);
  assert.doesNotMatch(text.stdout, /không thuộc vùng nào/);
  const out = JSON.parse(run(['ban-do-vung-cu', file, '--tep', '', '--json']).stdout);
  assert.equal(out.none, true);
  assert.deepEqual(out.areas, []);
  assert.deepEqual(out.unmapped, []);
  // Chỉ có tệp lạ: vẫn không vùng nào cần dò lại, nhưng tệp lạ được liệt kê.
  const stray = run(['ban-do-vung-cu', file, '--tep', 'scripts/x.sh']);
  assert.match(stray.stdout, /Không vùng nào cần dò lại/);
  assert.match(stray.stdout, /scripts\/x\.sh/);
});

test('ban-do-trich: nội dung đúng vùng được hỏi theo thứ tự bản đồ, tên lạ liệt kê riêng, thoát 0', (t) => {
  const file = makeFile(t, SAMPLE);
  const text = run(['ban-do-trich', file, '--vung', 'TÀI LIỆU, cong cu doc lo', '--vung', 'Không có']);
  assert.equal(text.code, 0, text.stderr);
  const iTools = text.stdout.indexOf('## Công cụ đọc lô');
  const iDocs = text.stdout.indexOf('## Tài liệu');
  assert.ok(iTools !== -1 && iDocs > iTools, text.stdout);
  assert.doesNotMatch(text.stdout, /## Cấu hình/);
  assert.match(text.stdout, /\*\*Lệnh test:\*\* node --test test\/tai-lieu\.test\.mjs/);
  assert.match(text.stdout, /\*\*Quy ước:\*\* Logic thuần ở lib, CLI chỉ đọc tệp\.\nKhông gọi git trong lib\./);
  assert.match(text.stdout, /Vùng không có trong bản đồ: Không có/);

  const out = JSON.parse(run(['ban-do-trich', file, '--vung', 'tai lieu,Cấu hình,Lạ', '--json']).stdout);
  assert.deepEqual(out.areas.map((a) => a.name), ['Cấu hình', 'Tài liệu']);
  assert.deepEqual(out.missing, ['Lạ']);
  assert.equal(out.commit, '34580bc');
});

test('gọi sai thoát 2: thiếu tệp bản đồ, tệp không có hoặc là thư mục, thiếu tuỳ chọn, tên tệp có "..", tuỳ chọn lạ', (t) => {
  const file = makeFile(t, SAMPLE);
  const gone = path.join(path.dirname(file), 'khong-co.md');
  for (const cmd of ['ban-do', 'ban-do-vung-cu', 'ban-do-trich']) {
    assert.equal(run([cmd]).code, 2, `${cmd} thiếu tệp`);
    assert.equal(run([cmd, '--json']).code, 2, `${cmd} thiếu tệp, --json`);
    assert.equal(run([cmd, gone, '--tep', 'a', '--vung', 'a']).code, 2, `${cmd} tệp không có`);
    assert.equal(run([cmd, path.dirname(file), '--tep', 'a', '--vung', 'a']).code, 2, `${cmd} là thư mục`);
  }
  assert.equal(run(['ban-do-vung-cu', file]).code, 2);
  assert.equal(run(['ban-do-trich', file]).code, 2);
  assert.equal(run(['ban-do-vung-cu', file, '--tep', '../ngoai.txt']).code, 2);
  assert.equal(run(['ban-do-vung-cu', file, '--tep', '/etc/passwd']).code, 2);
  assert.equal(run(['ban-do', file, '--khong-co']).code, 2);
  const bad = run(['ban-do', gone]);
  assert.match(bad.stderr, /Không phải tệp/);
  assert.match(run(['ban-do']).stderr, /tệp bản đồ/);
});

test('--help liệt kê ba lệnh-con bản đồ kèm cách truyền danh sách tệp và tên vùng', () => {
  const r = run(['--help']);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /ban-do <tệp-bản-đồ>/);
  assert.match(r.stdout, /ban-do-vung-cu <tệp-bản-đồ> --tep/);
  assert.match(r.stdout, /ban-do-trich <tệp-bản-đồ> --vung/);
});
