// Luật mới khi chia ticket (skill to-tickets và lệnh /start).
// Tiêu chí hành vi: mẫu ticket lấy từ chính tệp skill, điền giá trị, đặt vào lô tạm rồi chạy thật
// `tf-lo kiem` và `tf-lo kich-ban` như tiến trình con. Tiêu chí nói về văn bản của skill và lệnh
// được kiểm bằng nội dung văn bản.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { checkFixture } from '../lib/check/fixture.mjs';
import { DEFAULTS } from '../lib/config/index.mjs';
import { writingConstraints } from '../lib/tickets/rang-buoc.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const ctx = createContext(PACKAGE_ROOT);
const skill = ctx.read('skills/to-tickets/SKILL.md');
const start = ctx.read('commands/start.md');

const template = /<local-ticket-template>([\s\S]*?)<\/local-ticket-template>/.exec(skill)[1];
const section = skill.slice(skill.search(/^## ticket-flow\s*$/m));
const BLOCK_HEADER = 'Luật chia ticket theo loại việc, bằng chứng và người';
const afterHeader = section.slice(section.indexOf(BLOCK_HEADER));
/** Khối luật mới: từ tiêu đề của nó tới tiêu đề khối kế tiếp. */
const block = afterHeader.slice(0, afterHeader.indexOf('Ràng buộc chia ticket theo vùng'));
const bullets = block.split('\n').filter((l) => /^- \*\*/.test(l));
const bulletOf = (name) => {
  const b = bullets.find((l) => l.startsWith(`- **${name}`));
  assert.ok(b, `thiếu luật: ${name}`);
  return b;
};
/** Danh sách "Thay đổi so với bản gốc": từ dòng đó tới dòng trống đầu tiên. */
const changes = section.slice(section.indexOf('Thay đổi so với bản gốc')).split('\n\n')[0];

/** Năm loại việc, lấy từ chính dòng `**Loại việc:**` của mẫu. */
const KINDS = /^\*\*Loại việc:\*\* <(.+)>$/m.exec(template)[1].split('|').map((s) => s.trim());

/** Khoá chuẩn của loại việc trong đầu ra máy đọc của công cụ kiểm lô. */
const KIND_KEYS = { 'thêm mới': 'them-moi', 'chuyển đổi': 'chuyen-doi', logic: 'logic', 'rà toàn bộ': 'ra-toan-bo', 'tài liệu': 'tai-lieu' };

/** Điền mẫu của skill thành ticket thật: thay từng chỗ giữ chỗ `<…>` bằng giá trị hợp lệ. */
function fill(kind, edit = (t) => t) {
  const filled = edit(template)
    .split('\n')
    .filter((line) => !line.startsWith('**Nguồn sửa:**')) // dòng tuỳ chọn, chỉ cho ticket sửa
    .map((line) => {
      if (line.startsWith('# ')) return '# 01: Ticket mẫu';
      if (line.startsWith('**Blocked by:**')) return '**Blocked by:** None';
      if (line.startsWith('**Loại việc:**')) return `**Loại việc:** ${kind}`;
      if (line.startsWith('**Vùng chạm:**')) return '**Vùng chạm:** vùng mẫu';
      if (line.startsWith('Số lượng:')) return 'Số lượng: 2';
      if (/^- Commit lúc kiểm:/.test(line)) return '- Commit lúc kiểm: 9a46010';
      if (/^- Commit lúc lập:/.test(line)) return '- Commit lúc lập: 9a46010';
      if (line.startsWith('### ')) return '### Kịch bản mẫu';
      return line.replace(/<[^>\n]+>/g, 'nội dung mẫu');
    })
    .join('\n');
  return filled;
}

/** Bỏ một mục `## <tên>` (tới đề mục kế tiếp) khỏi mẫu. */
const dropSection = (name) => (t) => t.replace(new RegExp(`^## ${name}\\n[\\s\\S]*?(?=^## )`, 'm'), '');

function makeBatchDir(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-luat-moi-'));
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

// Tiêu chí 1: ticket viết đúng theo mẫu mới qua công cụ kiểm lô và lệnh in kịch bản.
test('mẫu của skill có đủ dòng loại việc và năm mục mới, loại việc liệt kê đúng năm giá trị', () => {
  assert.deepEqual(KINDS, ['thêm mới', 'chuyển đổi', 'logic', 'rà toàn bộ', 'tài liệu']);
  for (const heading of ['Hiện trạng phải giữ', 'Ca hỏng', 'Danh sách', 'Sự kiện đã kiểm', 'Kịch bản thử']) {
    assert.match(template, new RegExp(`^## ${heading}$`, 'm'), `mẫu thiếu mục ${heading}`);
  }
  assert.match(template, /^Số lượng: </m);
  assert.match(template, /^- Commit lúc kiểm: </m);
});

for (const kind of KINDS) {
  test(`ticket điền từ mẫu của skill, loại việc "${kind}", đặt vào lô tạm: kiem và kich-ban chạy thật, thoát 0, không lỗi`, (t) => {
    const ticket = fill(kind);
    assert.ok(!/<[^>\n]+>/.test(ticket), 'còn chỗ giữ chỗ chưa điền');
    const dir = makeBatchDir(t, { '01-mau.md': ticket });

    const kiem = json('kiem', dir);
    assert.equal(kiem.code, 0, `${kiem.stderr}${JSON.stringify(kiem.out?.errors)}`);
    assert.equal(kiem.out.ok, true);
    assert.deepEqual(kiem.out.errors, []);
    assert.equal(kiem.out.tickets[0].kind, KIND_KEYS[kind]);

    const plain = run('kiem', dir);
    assert.equal(plain.code, 0, plain.stderr);

    const scenarios = json('kich-ban', dir);
    assert.equal(scenarios.code, 0, scenarios.stderr);
    assert.equal(scenarios.out.ok, true);
    const names = scenarios.out.groups.flatMap((g) => g.scenarios.map((s) => s.name));
    assert.deepEqual(names, ['Kịch bản mẫu']);
    assert.equal(run('kich-ban', dir).code, 0);
  });
}

test('mục "Không có kịch bản thử. Lý do: …" mà skill dạy cũng qua kiem và kich-ban', (t) => {
  const none = /`(Không có kịch bản thử\. Lý do: <[^`>]+>)`/.exec(block);
  assert.ok(none, 'skill phải dạy câu "Không có kịch bản thử. Lý do: …"');
  const ticket = fill('logic', (tpl) => tpl.replace(/^## Kịch bản thử\n[\s\S]*?(?=^- \[ \])/m, `## Kịch bản thử\n\n${none[1]}\n\n`));
  const dir = makeBatchDir(t, { '01-mau.md': ticket });
  const kiem = json('kiem', dir);
  assert.equal(kiem.code, 0, JSON.stringify(kiem.out?.errors));
  const scenarios = json('kich-ban', dir);
  assert.equal(scenarios.code, 0, scenarios.stderr);
  assert.deepEqual(scenarios.out.groups.flatMap((g) => g.scenarios), []);
});

test('bỏ mục bắt buộc khỏi ticket điền từ mẫu thì kiem đỏ: bài kiểm này không xanh một cách vô nghĩa', (t) => {
  const cases = [
    ['logic', dropSection('Sự kiện đã kiểm'), 'thieu-su-kien'],
    ['logic', (tpl) => tpl.replace(/^- Commit lúc kiểm:.*$/m, '- Đã đối chiếu'), 'su-kien-thieu-commit'],
    ['logic', dropSection('Ca hỏng'), 'thieu-ca-hong'],
    ['chuyển đổi', dropSection('Hiện trạng phải giữ'), 'thieu-hien-trang'],
    ['rà toàn bộ', dropSection('Danh sách'), 'thieu-danh-sach'],
  ];
  for (const [kind, edit, code] of cases) {
    const dir = makeBatchDir(t, { '01-mau.md': fill(kind, edit) });
    const r = json('kiem', dir);
    assert.equal(r.code, 1, `${code}: phải thoát 1`);
    assert.ok(r.out.errors.some((e) => e.code === code), `${code}: ${JSON.stringify(r.out.errors)}`);
  }
});

// Tiêu chí 2: loại việc, ba mục theo loại, "Sự kiện đã kiểm" kèm commit, "Kịch bản thử" kèm các bước gây lỗi cũ.
test('skill yêu cầu khai loại việc với đúng năm loại', () => {
  const b = bulletOf('Khai loại việc');
  assert.match(b, /mỗi ticket có dòng `\*\*Loại việc:\*\* <loại>`/);
  for (const kind of KINDS) assert.ok(b.includes(`\`${kind}\``), `thiếu loại ${kind}`);
});

test('skill yêu cầu ba mục theo loại: hiện trạng phải giữ, ca hỏng, danh sách đếm được', () => {
  const keep = bulletOf('Ticket chuyển đổi có mục hiện trạng phải giữ');
  assert.match(keep, /ticket `chuyển đổi`/);
  assert.match(keep, /`## Hiện trạng phải giữ`/);
  assert.match(keep, /mỗi dòng thành một tiêu chí `- \[ \]` có test/);

  const cases = bulletOf('Ticket logic có bảng ca hỏng');
  assert.match(cases, /ticket `logic`/);
  assert.match(cases, /`## Ca hỏng`/);
  for (const c of ['lỗi lạ hoặc phản hồi không mong đợi', 'rỗng', 'hết giờ', 'gửi lặp', 'đầu vào ghép vào đường dẫn hay câu truy vấn']) {
    assert.ok(cases.includes(c), `bảng ca hỏng thiếu ca: ${c}`);
  }
  assert.match(cases, /kết quả mong đợi/);

  const list = bulletOf('Ticket rà toàn bộ có danh sách đếm được');
  assert.match(list, /ticket `rà toàn bộ`/);
  assert.match(list, /`## Danh sách`/);
  assert.match(list, /`Số lượng: <N>`/);
  assert.match(list, /`Cách lập:`/);
});

test('skill yêu cầu mục "Sự kiện đã kiểm" tự đối chiếu với code, kèm commit lúc kiểm, cho mọi ticket trừ loại tài liệu', () => {
  const b = bulletOf('Sự kiện đã kiểm');
  assert.match(b, /mọi ticket trừ loại `tài liệu`/);
  assert.match(b, /`## Sự kiện đã kiểm`/);
  assert.match(b, /Người viết ticket tự đối chiếu với code thật lúc viết/);
  assert.match(b, /`Commit lúc kiểm: <mã commit>`/);
  assert.match(b, /Công cụ kiểm lô báo lỗi khi thiếu mục hoặc thiếu commit/);
});

test('skill yêu cầu mục "Kịch bản thử" và ticket sửa lỗi ghi các bước gây lỗi cũ', () => {
  const b = bulletOf('Kịch bản thử');
  assert.match(b, /`## Kịch bản thử`/);
  assert.match(b, /`\*\*Vai trò:\*\*`/);
  assert.match(b, /`\*\*Kết quả mong đợi:\*\*`/);
  assert.match(b, /\(ghi dữ liệu\)/);
  assert.match(b, /`Không có kịch bản thử\. Lý do: <lý do>`/);
  assert.match(b, /Ticket sửa lỗi có ít nhất một kịch bản ghi các bước gây lỗi cũ/);
  assert.match(b, /kết quả mong đợi là lỗi không còn/);
});

// Tiêu chí 3: cấm dò chuỗi, bố cục vào ticket kiểm mắt chờ vòng tự thử, tài liệu dùng chung thành vùng.
test('skill cấm tiêu chí hành vi dạng "chuỗi X có trong tệp", chỉ cho dò nội dung khi tiêu chí nói về chính văn bản', () => {
  const b = bulletOf('Tiêu chí hành vi không dò chuỗi trong mã nguồn');
  assert.match(b, /không viết tiêu chí hành vi dạng "chuỗi X có trong tệp Y"/);
  assert.match(b, /phải kiểm bằng cách chạy code thật/);
  assert.match(b, /kiểm đầu ra, mã thoát hay tệp được ghi/);
  assert.match(b, /Chỉ tiêu chí nói về chính văn bản/);
});

test('skill gom tiêu chí bố cục không test được vào ticket kiểm mắt ở cuối lô, ticket đó khai chờ vòng tự thử', () => {
  const b = bulletOf('Tiêu chí bố cục không test được');
  assert.match(b, /không được viết thành tiêu chí giả kiểm bằng test tĩnh/);
  assert.match(b, /gom chúng vào một ticket kiểm mắt ở cuối lô \(`can-nguoi`\)/);
  assert.match(b, /bị chặn bởi mọi ticket sinh ra phần hiển thị đó/);
  assert.match(b, /chờ vòng tự thử của lô, chỉ mở cho người khi vòng tự thử đã xong/);
});

test('skill khai tệp tài liệu dùng chung mà ticket chắc chắn sửa thành vùng chạm, kể cả khi repo không ghép tài liệu', () => {
  const b = bulletOf('Tài liệu dùng chung khai thành vùng');
  assert.match(b, /chắc chắn sửa một tệp tài liệu dùng chung/);
  assert.match(b, /vùng chạm của ticket có tên vùng cho tài liệu đó/);
  assert.match(b, /mọi ticket sửa tài liệu đó dùng cùng tên vùng/);
  assert.match(b, /không chạy song song trên cùng một tệp/);
  assert.match(b, /áp cả khi repo không bật ghép code với tài liệu/);
});

// Tiêu chí 4: review bảo mật và hướng dẫn vận hành cho agent; ticket cần người ba loại; lệnh /start nêu ngoại lệ đường dẫn.
test('skill chia việc soạn review bảo mật và hướng dẫn vận hành cho agent, người chỉ duyệt', () => {
  const b = bulletOf('Việc soạn review bảo mật và hướng dẫn vận hành chia cho agent');
  assert.match(b, /soạn bản review bảo mật và soạn hướng dẫn vận hành là việc agent làm được/);
  assert.match(b, /ticket `ready-for-agent`/);
  assert.match(b, /không đặt `can-nguoi`/);
  assert.match(b, /Người chỉ còn bước duyệt/);
  assert.match(b, /bị chặn bởi ticket soạn/);
});

test('skill giới hạn ticket cần người ở ba loại: duyệt, kiểm mắt sau vòng tự thử, việc ngoài repo', () => {
  const b = bulletOf('Ticket cần người chỉ ba loại');
  assert.match(b, /chỉ thuộc một trong ba loại/);
  assert.match(b, /duyệt/);
  assert.match(b, /kiểm mắt sau vòng tự thử/);
  assert.match(b, /việc ngoài repo/);
  assert.match(b, /Việc nào agent làm được trong repo thì không đặt `can-nguoi`/);
});

test('skill nêu ngoại lệ đường dẫn chỉ cho mục "Sự kiện đã kiểm"; phần còn lại vẫn không ghi đường dẫn', () => {
  const b = bulletOf('Sự kiện đã kiểm');
  assert.match(b, /Ngoại lệ về đường dẫn/);
  assert.match(b, /chỉ nới cho mục này và hai mục "Kế hoạch thực hiện", "Vùng ảnh hưởng"/);
  assert.match(b, /mọi phần khác của ticket .* vẫn không ghi đường dẫn tệp hay đoạn code/);
});

test('lệnh /start nêu ngoại lệ ghi đường dẫn chỉ cho mục "Sự kiện đã kiểm" và ghi các luật mới vào ràng buộc', () => {
  // Danh sách ràng buộc do `tf-lo rang-buoc-viet-ticket` in; bật cả hai cờ để số thứ tự giống danh sách cũ.
  const items = writingConstraints({ ...DEFAULTS, repo: { ...DEFAULTS.repo, docCoupling: true, commitHook: true } }).map((c) => `${c.n}. ${c.text}`);
  const rule = (n) => items.find((l) => l.startsWith(`${n}. `));
  assert.match(rule(5), /không ghi đường dẫn tệp hay đoạn code/);
  assert.match(rule(5), /Ngoại lệ duy nhất: ba mục của ticket được ghi đường dẫn tệp và tên ký hiệu.*"Sự kiện đã kiểm"/);
  assert.match(rule(5), /mọi phần khác của ticket vẫn không ghi/);
  assert.match(rule(9), /khai loại việc/);
  assert.match(rule(9), /"Hiện trạng phải giữ"/);
  assert.match(rule(9), /"Ca hỏng"/);
  assert.match(rule(9), /"Danh sách" đếm được kèm cách lập/);
  assert.match(rule(9), /"Sự kiện đã kiểm".*commit lúc kiểm/);
  assert.match(rule(10), /"Kịch bản thử".*các bước gây lỗi cũ/);
  assert.match(rule(11), /không viết dạng "chuỗi X có trong tệp"/);
  assert.match(rule(11), /ticket kiểm mắt của lô, ticket đó chờ vòng tự thử/);
  assert.match(rule(11), /tài liệu dùng chung .* khai thành vùng chạm/);
  assert.match(rule(12), /review bảo mật .* hướng dẫn vận hành chia thành ticket cho agent/);
  assert.match(rule(12), /ba loại: duyệt, kiểm mắt sau vòng tự thử, việc ngoài repo/);
});

test('danh sách thay đổi so với bản gốc ghi mẫu mới và khối luật mới; bộ kiểm skill chép ngoài và lệnh vẫn xanh', async () => {
  assert.match(changes, /Mẫu ticket cục bộ có thêm dòng `\*\*Loại việc:\*\*`/);
  assert.match(changes, /khối luật chia ticket theo loại việc, bằng chứng và người/);
  assert.match(changes, /luật không ghi đường dẫn chỉ nới riêng cho mục này/);
  const files = Object.fromEntries(
    ctx.files.filter((f) => f.startsWith('skills/to-tickets/') || f === 'commands/start.md').map((f) => [f, ctx.read(f)]),
  );
  assert.deepEqual(await checkFixture(files), []);
});
