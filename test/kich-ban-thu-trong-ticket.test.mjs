// Mục "Kịch bản thử" của ticket và lệnh `tf-lo.mjs kich-ban`: chạy CLI như tiến trình con trên lô tạm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function makeBatchDir(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-kich-ban-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), content);
  return dir;
}

function run(sub, dir, extra = []) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, sub, dir, ...extra], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const json = (sub, dir) => {
  const r = run(sub, dir, ['--json']);
  return { code: r.code, out: r.stdout ? JSON.parse(r.stdout) : null, stderr: r.stderr };
};

/** Dựng ticket; `extra` là phần thêm trước tiêu chí. */
function ticket(n, extra = '') {
  return `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n${extra}\n- [ ] một tiêu chí\n`;
}

const ADMIN_SCENARIOS = `## Kịch bản thử

### Tạo bản ghi mới
**Vai trò:** Quản trị viên
**Các bước:**
1. Mở trang danh sách
2. Bấm "Lưu" (ghi dữ liệu)
3. Tải lại trang
**Kết quả mong đợi:** Bản ghi hiện ở đầu danh sách

### Xem danh sách
**Vai trò:** quản trị viên
1. Mở trang danh sách
**Kết quả mong đợi:** Thấy danh sách
`;

const GUEST_SCENARIO = `## Kịch bản thử

### Khách xem trang chủ
1. Mở trang chủ
2. Cuộn xuống cuối
**Kết quả mong đợi:**
- Thấy chân trang
- Không có lỗi trên bảng điều khiển
`;

const MEMBER_SCENARIO = `**Kịch bản thử:**

### Thành viên đổi tên hiển thị
**Vai trò:** Thành viên
- Mở trang hồ sơ
- Sửa tên rồi lưu [ghi dữ liệu]
**Kết quả mong đợi:** Tên mới hiện ở đầu trang
`;

test('lệnh kich-ban in kịch bản của cả lô gom theo vai trò, mỗi kịch bản có số ticket, tên, bước, kết quả mong đợi', (t) => {
  const dir = makeBatchDir(t, {
    '01-a.md': ticket('01', ADMIN_SCENARIOS),
    '02-b.md': ticket('02', MEMBER_SCENARIO),
    '03-c.md': ticket('03', GUEST_SCENARIO),
  });
  const r = json('kich-ban', dir);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.out.ok, true);
  assert.deepEqual(
    r.out.groups.map((g) => [g.role, g.loginRequired, g.scenarios.map((s) => `${s.ticket}:${s.name}`)]),
    [
      [null, false, ['3:Khách xem trang chủ']],
      ['Quản trị viên', true, ['1:Tạo bản ghi mới', '1:Xem danh sách']],
      ['Thành viên', true, ['2:Thành viên đổi tên hiển thị']],
    ],
  );
  const create = r.out.groups[1].scenarios[0];
  assert.deepEqual(
    create.steps.map((s) => s.text),
    ['Mở trang danh sách', 'Bấm "Lưu"', 'Tải lại trang'],
  );
  assert.equal(create.expected, 'Bản ghi hiện ở đầu danh sách');
  assert.equal(create.file, '01-a.md');
  // Hai vai trò viết khác hoa thường nằm chung một nhóm; kết quả mong đợi nhiều dòng được giữ đủ.
  assert.equal(r.out.groups[0].scenarios[0].expected, 'Thấy chân trang\nKhông có lỗi trên bảng điều khiển');
});

test('dạng chữ của lệnh kich-ban in từng nhóm với số ticket', (t) => {
  const dir = makeBatchDir(t, { '01-a.md': ticket('01', ADMIN_SCENARIOS), '02-c.md': ticket('02', GUEST_SCENARIO) });
  const r = run('kich-ban', dir);
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /Không cần đăng nhập\n {2}\[ticket 02\] Khách xem trang chủ/);
  assert.match(r.stdout, /Vai trò: Quản trị viên\n {2}\[ticket 01\] Tạo bản ghi mới \(có ghi dữ liệu\)/);
  assert.match(r.stdout, /2\. Bấm "Lưu" \[ghi dữ liệu\]/);
});

test('bước ghi dữ liệu có cờ writes trong đầu ra, bước khác không; nhận cả dấu [ghi dữ liệu] và (ghi)', (t) => {
  const dir = makeBatchDir(t, {
    '01-a.md': ticket('01', ADMIN_SCENARIOS),
    '02-b.md': ticket('02', MEMBER_SCENARIO),
    '03-c.md': ticket('03', '## Kịch bản thử\n\n### Xoá\n1. Bấm Xoá (ghi)\n**Kết quả mong đợi:** mất dòng\n'),
  });
  const r = json('kich-ban', dir);
  assert.equal(r.code, 0, r.stderr);
  const all = r.out.groups.flatMap((g) => g.scenarios);
  const byName = Object.fromEntries(all.map((s) => [s.name, s]));
  assert.deepEqual(byName['Tạo bản ghi mới'].steps.map((s) => s.writes), [false, true, false]);
  assert.equal(byName['Tạo bản ghi mới'].writes, true);
  assert.equal(byName['Xem danh sách'].writes, false);
  assert.deepEqual(byName['Thành viên đổi tên hiển thị'].steps, [
    { text: 'Mở trang hồ sơ', writes: false },
    { text: 'Sửa tên rồi lưu', writes: true },
  ]);
  assert.deepEqual(byName['Xoá'].steps, [{ text: 'Bấm Xoá', writes: true }]);
});

test('nhãn không in đậm ("Vai trò: …", "Các bước:", "Kết quả mong đợi: …") và bước có dấu hai chấm vẫn đọc đúng', (t) => {
  const dir = makeBatchDir(t, {
    '01-a.md': ticket('01', '## Kịch bản thử\n\n### X\nVai trò: Thành viên\nCác bước:\n1. Mở: trang hồ sơ\n2. Lưu [ghi dữ liệu]\nKết quả mong đợi: ổn\n'),
  });
  const r = json('kich-ban', dir);
  assert.equal(r.code, 0, JSON.stringify(r.out?.errors));
  const s = r.out.groups[0].scenarios[0];
  assert.equal(r.out.groups[0].role, 'Thành viên');
  assert.deepEqual(s.steps, [{ text: 'Mở: trang hồ sơ', writes: false }, { text: 'Lưu', writes: true }]);
  assert.equal(s.expected, 'ổn');
});

test('kịch bản không có vai trò (hoặc ghi "Không") nằm ở nhóm không cần đăng nhập', (t) => {
  const dir = makeBatchDir(t, {
    '01-a.md': ticket('01', GUEST_SCENARIO),
    '02-b.md': ticket('02', '## Kịch bản thử\n\n### Công khai\n**Vai trò:** Không cần đăng nhập\n1. Mở trang\n**Kết quả mong đợi:** thấy trang\n'),
  });
  const r = json('kich-ban', dir);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.out.groups.length, 1);
  assert.deepEqual([r.out.groups[0].role, r.out.groups[0].loginRequired], [null, false]);
  assert.deepEqual(r.out.groups[0].scenarios.map((s) => s.ticket), [1, 2]);
});

test('ticket ghi không có kịch bản thử kèm lý do thì không sinh kịch bản và lý do có trong đầu ra', (t) => {
  const dir = makeBatchDir(t, {
    '01-a.md': ticket('01', '## Kịch bản thử\n\nKhông có kịch bản thử. Lý do: chỉ đổi tài liệu hướng dẫn, không có hành vi nhìn thấy được.\n'),
    '02-b.md': ticket('02', '**Kịch bản thử:** Không có kịch bản thử: việc nội bộ của công cụ dòng lệnh\n'),
    '03-c.md': ticket('03', GUEST_SCENARIO),
  });
  const r = json('kich-ban', dir);
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(r.out.groups.flatMap((g) => g.scenarios.map((s) => s.ticket)), [3]);
  assert.deepEqual(
    r.out.noScenarios.map((n) => [n.ticket, n.reason]),
    [
      [1, 'chỉ đổi tài liệu hướng dẫn, không có hành vi nhìn thấy được.'],
      [2, 'việc nội bộ của công cụ dòng lệnh'],
    ],
  );
  const text = run('kich-ban', dir).stdout;
  assert.match(text, /\[ticket 01\] chỉ đổi tài liệu hướng dẫn/);
});

test('ticket cũ không có mục kịch bản thử không gây lỗi và được liệt kê riêng', (t) => {
  const dir = makeBatchDir(t, { '01-cu.md': ticket('01'), '02-b.md': ticket('02', GUEST_SCENARIO) });
  const k = json('kiem', dir);
  assert.equal(k.code, 0, JSON.stringify(k.out?.errors));
  assert.deepEqual(k.out.errors, []);
  const r = json('kich-ban', dir);
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(r.out.withoutSection.map((x) => x.ticket), [1]);
  assert.deepEqual(r.out.noScenarios, []);
});

test('lô không có kịch bản nào vẫn in được, thoát 0', (t) => {
  const dir = makeBatchDir(t, { '01-cu.md': ticket('01') });
  const r = json('kich-ban', dir);
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(r.out.groups, []);
});

test('kiem: kịch bản thiếu bước làm lệnh thoát 1 kèm tên tệp và tên kịch bản', (t) => {
  const dir = makeBatchDir(t, {
    '01-tot.md': ticket('01', GUEST_SCENARIO),
    '02-thieu-buoc.md': ticket('02', '## Kịch bản thử\n\n### Đăng nhập rồi thoát\n**Vai trò:** Thành viên\n**Kết quả mong đợi:** về trang chủ\n'),
  });
  const r = json('kiem', dir);
  assert.equal(r.code, 1);
  assert.equal(r.out.ok, false);
  assert.deepEqual(r.out.errors.map((e) => [e.file, e.code]), [['02-thieu-buoc.md', 'kich-ban-thieu-buoc']]);
  assert.match(r.out.errors[0].message, /Đăng nhập rồi thoát/);
  const text = run('kiem', dir);
  assert.equal(text.code, 1);
  assert.match(text.stdout, /02-thieu-buoc\.md\n\s+- dòng \d+: kịch bản "Đăng nhập rồi thoát" thiếu bước/);
});

test('kiem: kịch bản thiếu kết quả mong đợi làm lệnh thoát 1 kèm tên tệp và tên kịch bản', (t) => {
  const dir = makeBatchDir(t, {
    '01-thieu-ket-qua.md': ticket('01', '## Kịch bản thử\n\n### Tìm kiếm\n1. Gõ từ khoá\n2. Bấm Enter\n**Kết quả mong đợi:**\n'),
  });
  const r = json('kiem', dir);
  assert.equal(r.code, 1);
  assert.deepEqual(r.out.errors.map((e) => [e.file, e.code]), [['01-thieu-ket-qua.md', 'kich-ban-thieu-ket-qua']]);
  assert.match(r.out.errors[0].message, /Tìm kiếm/);
  assert.match(run('kiem', dir).stdout, /01-thieu-ket-qua\.md\n\s+- dòng \d+: kịch bản "Tìm kiếm" thiếu kết quả mong đợi/);
});

test('kiem: mỗi kịch bản lỗi báo riêng, kịch bản đủ bước và kết quả không bị báo', (t) => {
  const dir = makeBatchDir(t, {
    '01-a.md': ticket(
      '01',
      '## Kịch bản thử\n\n### Đủ\n1. Làm\n**Kết quả mong đợi:** xong\n\n### Thiếu cả hai\n**Vai trò:** Quản trị viên\n\n### Thiếu kết quả\n1. Làm\n',
    ),
  });
  const r = json('kiem', dir);
  assert.equal(r.code, 1);
  assert.deepEqual(
    r.out.errors.map((e) => e.code),
    ['kich-ban-thieu-buoc', 'kich-ban-thieu-ket-qua', 'kich-ban-thieu-ket-qua'],
  );
  assert.deepEqual(
    r.out.errors.map((e) => /"([^"]+)"/.exec(e.message)[1]),
    ['Thiếu cả hai', 'Thiếu cả hai', 'Thiếu kết quả'],
  );
});

test('kich-ban cũng thoát 1 khi lô có kịch bản lỗi, không in danh sách', (t) => {
  const dir = makeBatchDir(t, { '01-a.md': ticket('01', '## Kịch bản thử\n\n### Chỉ tên\n') });
  const r = run('kich-ban', dir);
  assert.equal(r.code, 1);
  assert.match(r.stdout, /01-a\.md/);
  assert.match(r.stdout, /kịch bản "Chỉ tên" thiếu bước/);
});

test('ca biên: mục rỗng, không có lý do, vừa không có vừa có kịch bản đều là lỗi lô', (t) => {
  const dir = makeBatchDir(t, {
    '01-rong.md': ticket('01', '## Kịch bản thử\n\n'),
    '02-khong-ly-do.md': ticket('02', '## Kịch bản thử\n\nKhông có kịch bản thử.\n'),
    '03-mau-thuan.md': ticket('03', '## Kịch bản thử\n\nKhông có kịch bản thử vì nội bộ.\n\n### A\n1. Làm\n**Kết quả mong đợi:** xong\n'),
  });
  const r = json('kiem', dir);
  assert.equal(r.code, 1);
  assert.deepEqual(r.out.errors.map((e) => `${e.file}:${e.code}`), [
    '01-rong.md:kich-ban-trong',
    '02-khong-ly-do.md:kich-ban-thieu-ly-do',
    '03-mau-thuan.md:kich-ban-mau-thuan',
  ]);
});

test('mục kịch bản không nuốt tiêu chí và không bị đóng bởi đề mục con; tiêu chí `- [ ]` vẫn đếm là tiêu chí', (t) => {
  const dir = makeBatchDir(t, {
    '01-a.md': `# 01: A\n\n**Status:** ready-for-agent\n\n${GUEST_SCENARIO}\n- [ ] tiêu chí một\n- [ ] tiêu chí hai\n`,
  });
  const r = json('kiem', dir);
  assert.equal(r.code, 0, JSON.stringify(r.out?.errors));
  assert.equal(r.out.tickets[0].criteria.length, 2);
  assert.equal(r.out.tickets[0].scenarios.list.length, 1);
});

test('kịch bản thử trong khối mã không bị đọc là kịch bản; không tạo lỗi', (t) => {
  const dir = makeBatchDir(t, {
    '01-a.md': ticket('01', '## Kịch bản thử\n\nKhông có kịch bản thử. Lý do: chỉ đổi tài liệu\n\n```\n### Ví dụ không phải kịch bản\n```\n'),
  });
  const k = json('kiem', dir);
  assert.equal(k.code, 0, JSON.stringify(k.out?.errors));
  assert.deepEqual(json('kich-ban', dir).out.groups, []);
});
