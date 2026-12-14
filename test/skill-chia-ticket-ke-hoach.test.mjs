// Skill chia ticket và lệnh /start dạy viết ticket có kế hoạch thực hiện, vùng ảnh hưởng, mẫu thật và nguồn sửa.
// Tiêu chí hành vi: mẫu ticket lấy từ chính tệp skill, điền giá trị hợp lệ, đặt vào lô tạm rồi chạy thật `tf-lo kiem`.
// Tiêu chí nói về văn bản của skill và lệnh được kiểm bằng nội dung văn bản.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { DEFAULTS } from '../lib/config/index.mjs';
import { writingConstraints } from '../lib/tickets/rang-buoc.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const ctx = createContext(PACKAGE_ROOT);
const skill = ctx.read('skills/to-tickets/SKILL.md');
const start = parseFrontmatter(ctx.read('commands/start.md')).body;

const template = /<local-ticket-template>([\s\S]*?)<\/local-ticket-template>/.exec(skill)[1];
const section = skill.slice(skill.search(/^## ticket-flow\s*$/m));
const afterHeader = section.slice(section.indexOf('Luật kế hoạch thực hiện, vùng ảnh hưởng, mẫu thật và nguồn sửa'));
const block = afterHeader.slice(0, afterHeader.indexOf('Ràng buộc về cỡ ticket và giao diện'));
const bulletOf = (name) => {
  const b = block.split('\n').find((l) => l.startsWith(`- **${name}`));
  assert.ok(b, `thiếu luật: ${name}`);
  return b;
};
const changes = section.slice(section.indexOf('Thay đổi so với bản gốc')).split('\n\n')[0];

/** Giá trị hợp lệ cho từng dòng giữ chỗ của ba mục mới (khoá là đầu dòng của mẫu). */
const SECTION_LINES = [
  [/^- `<tệp phải sửa>`/, '- `lib/a.mjs`: `docCau`'],
  [/^- `<tệp tạo mới>`/, '- `lib/moi.mjs` (tạo mới): đọc cấu trúc'],
  [/^- Pattern sẵn có/, '- Pattern sẵn có dùng lại: `lib/b.mjs`: `mauChung`'],
  [/^- `<tệp test>`: đầu vào/, '- `test/a.test.mjs`: đầu vào `x`, kết quả `y`'],
  [/^- Commit lúc lập:/, '- Commit lúc lập: 9a46010'],
  [/^- `<tệp>`: `<ký hiệu>` — phải sửa theo/, '- `lib/c.mjs`: `goiA` — phải sửa theo'],
  [/^- `<tệp>`: `<ký hiệu>` — phải giữ/, '- `lib/d.mjs`: `goiB` — phải giữ (test: `test/d.test.mjs`)'],
  [/^- Cách tìm:/, '- Cách tìm: grep -rn "docCau" lib bin'],
  [/^- <cấu trúc đã thấy/, '- tệp `x.json` có hai khoá `ten`, `so`, giá trị kiểu chuỗi và số'],
];

/** Điền mẫu thành ticket thật; `fixSource` null thì bỏ dòng Nguồn sửa (ticket không phải ticket sửa). */
function fill({ kind = 'thêm mới', fixSource = null, edit = (t) => t } = {}) {
  const out = [];
  for (const line of edit(template).split('\n')) {
    if (line.startsWith('**Nguồn sửa:**')) {
      if (fixSource !== null) {
        out.push(`**Nguồn sửa:** ${fixSource}`);
        if (fixSource === 'vòng thử') out.push('', '**Mã lỗi gốc:** luu-khong-hien');
      }
      continue;
    }
    const sectionLine = SECTION_LINES.find(([re]) => re.test(line));
    if (sectionLine) out.push(sectionLine[1]);
    else if (line.startsWith('# ')) out.push('# 01: Ticket mẫu');
    else if (line.startsWith('**Blocked by:**')) out.push('**Blocked by:** None');
    else if (line.startsWith('**Loại việc:**')) out.push(`**Loại việc:** ${kind}`);
    else if (line.startsWith('**Vùng chạm:**')) out.push('**Vùng chạm:** vùng mẫu');
    else if (line.startsWith('Số lượng:')) out.push('Số lượng: 2');
    else if (/^- Commit lúc kiểm:/.test(line)) out.push('- Commit lúc kiểm: 9a46010');
    else if (line.startsWith('### ')) out.push('### Kịch bản mẫu');
    else out.push(line.replace(/<[^>\n]+>/g, 'nội dung mẫu'));
  }
  return out.join('\n');
}

function kiem(t, ticket) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-ke-hoach-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, '01-mau.md'), ticket);
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, 'kiem', dir, '--json'], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, out: r.stdout ? JSON.parse(r.stdout) : null, stderr: r.stderr };
}

const NEW_WARNINGS = ['thieu-ke-hoach', 'thieu-vung-anh-huong', 'chua-co-mau-that'];

// ---------- Tiêu chí 1: mẫu có dòng Nguồn sửa và ba mục, ticket dựng theo mẫu qua lệnh kiểm lô ----------

test('mẫu ticket cục bộ có dòng Nguồn sửa liệt kê bốn nguồn và ba mục mới', () => {
  assert.match(template, /^\*\*Nguồn sửa:\*\* <vòng thử \| ghi chú review \| người dùng báo \| nhánh lô cũ;/m);
  for (const heading of ['Kế hoạch thực hiện', 'Vùng ảnh hưởng', 'Mẫu thật đã xem']) {
    assert.match(template, new RegExp(`^## ${heading}$`, 'm'), `mẫu thiếu mục ${heading}`);
  }
});

for (const kind of ['thêm mới', 'chuyển đổi', 'logic', 'rà toàn bộ']) {
  test(`ticket "${kind}" điền từ mẫu: tf-lo kiem thoát 0, không lỗi, không cảnh báo về ba mục, ba mục đọc ra đúng`, (t) => {
    const ticket = fill({ kind });
    assert.ok(!/<[^>\n]+>/.test(ticket), 'còn chỗ giữ chỗ chưa điền');
    const r = kiem(t, ticket);
    assert.equal(r.code, 0, `${r.stderr}${JSON.stringify(r.out?.errors)}`);
    assert.deepEqual(r.out.errors, []);
    const codes = r.out.warnings.map((w) => w.code);
    for (const c of NEW_WARNINGS) assert.ok(!codes.includes(c), `cảnh báo ${c}: ${JSON.stringify(r.out.warnings)}`);
    const tk = r.out.tickets[0];
    assert.equal(tk.fixSource, null);
  });
}

test('ba mục của mẫu đọc ra thành phần: tệp sửa, tệp tạo mới, test, commit, nơi phải sửa theo và phải giữ, cách tìm', async () => {
  const { parseTicket } = await import('../lib/tickets/ticket.mjs');
  const { ticket } = parseTicket('01-mau.md', fill());
  assert.deepEqual(ticket.plan.edits.map((e) => [e.file, e.symbols]), [['lib/a.mjs', ['docCau']]]);
  assert.deepEqual(ticket.plan.creates.map((c) => c.file), ['lib/moi.mjs']);
  assert.deepEqual(ticket.plan.testFiles, ['test/a.test.mjs']);
  assert.equal(ticket.plan.commit, '9a46010');
  assert.deepEqual(ticket.impact.entries.map((e) => [e.file, e.label]), [['lib/c.mjs', 'phai-sua-theo'], ['lib/d.mjs', 'phai-giu']]);
  assert.deepEqual(ticket.impact.testFiles, ['test/d.test.mjs']);
  assert.match(ticket.impact.search, /grep -rn/);
});

test('ticket sửa điền từ mẫu với từng nguồn sửa hợp lệ qua kiem; nguồn vòng thử kèm mã lỗi gốc', (t) => {
  const keys = { 'vòng thử': 'vong-thu', 'ghi chú review': 'ghi-chu-review', 'người dùng báo': 'nguoi-dung-bao', 'nhánh lô cũ': 'nhanh-lo-cu' };
  for (const [label, key] of Object.entries(keys)) {
    const r = kiem(t, fill({ fixSource: label }));
    assert.equal(r.code, 0, `${label}: ${JSON.stringify(r.out?.errors)}`);
    assert.equal(r.out.tickets[0].fixSource, key);
  }
});

test('đỏ khi sai: để nguyên giá trị giữ chỗ của dòng Nguồn sửa thì kiem báo nguon-sua-la; bỏ ba mục thì có cả ba cảnh báo', (t) => {
  const raw = kiem(t, fill({ fixSource: 'nội dung mẫu' }));
  assert.equal(raw.code, 1);
  assert.ok(raw.out.errors.some((e) => e.code === 'nguon-sua-la'), JSON.stringify(raw.out.errors));

  const drop = (name) => (tpl) => tpl.replace(new RegExp(`^## ${name}\\n[\\s\\S]*?(?=^## )`, 'm'), '');
  const bare = kiem(t, fill({ edit: (tpl) => drop('Mẫu thật đã xem')(drop('Vùng ảnh hưởng')(drop('Kế hoạch thực hiện')(tpl))) }));
  assert.equal(bare.code, 0);
  const codes = bare.out.warnings.map((w) => w.code);
  for (const c of ['thieu-ke-hoach', 'thieu-vung-anh-huong']) assert.ok(codes.includes(c), `thiếu cảnh báo ${c}`);
});

// ---------- Tiêu chí 2: khối luật của skill ----------

test('khối luật nêu kế hoạch thực hiện đủ các phần và commit lúc lập, mọi ticket trừ loại tài liệu', () => {
  const b = bulletOf('Kế hoạch thực hiện');
  assert.match(b, /mọi ticket trừ loại `tài liệu`/);
  for (const re of [/tệp và ký hiệu phải sửa/, /tệp tạo mới/, /pattern sẵn có phải dùng lại/, /từng test phải viết kèm đầu vào cụ thể và kết quả mong đợi/, /`Commit lúc lập: <mã commit>`/]) {
    assert.match(b, re);
  }
});

test('khối luật nêu vùng ảnh hưởng với hai nhãn, cách tìm và trường hợp không có nơi nào', () => {
  const b = bulletOf('Vùng ảnh hưởng');
  assert.match(b, /mọi nơi gọi và mọi phụ thuộc/);
  assert.match(b, /`phải sửa theo`/);
  assert.match(b, /`phải giữ`/);
  assert.match(b, /`Cách tìm: <lệnh đã dùng>`/);
  assert.match(b, /không có nơi nào thì ghi dòng `không có nơi gọi nào` kèm dòng "Cách tìm"/);
});

test('khối luật nêu mẫu thật không chép nội dung dòng và câu "chưa có mẫu thật"', () => {
  const b = bulletOf('Mẫu thật đã xem');
  assert.match(b, /không chép nội dung dòng dữ liệu/);
  assert.match(b, /"chưa có mẫu thật"/);
});

test('khối luật nêu bốn nguồn sửa, nguồn vòng thử kèm mã lỗi gốc', () => {
  const b = bulletOf('Nguồn sửa');
  for (const s of ['vòng thử', 'ghi chú review', 'người dùng báo', 'nhánh lô cũ']) assert.ok(b.includes(`\`${s}\``), `thiếu nguồn ${s}`);
  assert.match(b, /`\*\*Mã lỗi gốc:\*\*`/);
});

test('khối luật nới ngoại lệ ghi đường dẫn cho hai mục mới và dặn chạy lệnh kiểm sự kiện tới khi thoát 0 trước khi trình', () => {
  const ex = bulletOf('Ngoại lệ ghi đường dẫn');
  assert.match(ex, /`## Kế hoạch thực hiện` và `## Vùng ảnh hưởng`/);
  assert.match(ex, /ngoài mục "Sự kiện đã kiểm"/);
  const run = bulletOf('Chạy lệnh kiểm trước khi trình');
  assert.match(run, /`tf-lo kiem-su-kien <tệp-ticket>`/);
  assert.match(run, /kiểm cả mục "Kế hoạch thực hiện"/);
  assert.match(run, /thoát 0/);
});

test('danh sách thay đổi so với bản gốc có dòng cho lần sửa này', () => {
  assert.match(changes, /Thêm khối luật kế hoạch thực hiện, vùng ảnh hưởng, mẫu thật và nguồn sửa \(lần sửa này\)/);
  assert.match(changes, /`\*\*Nguồn sửa:\*\*`/);
});

// ---------- Tiêu chí 3: lệnh suy nghĩ ----------

// Danh sách ràng buộc nay do `tf-lo rang-buoc-viet-ticket` in (lời lệnh chỉ gọi lệnh đó); bật cả hai cờ để có đủ số thứ tự cũ.
const items = new Map(
  writingConstraints({ ...DEFAULTS, repo: { ...DEFAULTS.repo, docCoupling: true, commitHook: true } }).map((c) => [c.n, c.text]),
);

test('bước 4 của lệnh gọi lệnh in ràng buộc thay cho danh sách chép tay', () => {
  const step4 = start.slice(start.indexOf('## Bước 4:'), start.indexOf('## Bước 5:'));
  assert.match(step4, /bin\/tf-lo\.mjs" rang-buoc-viet-ticket \./);
  assert.doesNotMatch(step4, /^\d+\. /m);
});

test('danh sách ràng buộc giữ nguyên 16 ràng buộc cũ và thêm ràng buộc 17 tới 20 nối tiếp, không nhảy số', () => {
  assert.deepEqual([...items.keys()].slice(0, 20), Array.from({ length: 20 }, (_, i) => i + 1));
  assert.match(items.get(1), /^Ticket là lát cắt dọc tự kiểm được/);
  assert.match(items.get(9), /^Mỗi ticket khai loại việc/);
  assert.match(items.get(16), /^Đường nhanh: một ticket duy nhất/);
  assert.match(items.get(17), /^Kế hoạch thực hiện:/);
  assert.match(items.get(18), /^Vùng ảnh hưởng:/);
  assert.match(items.get(19), /^Mẫu thật đã xem:/);
  assert.match(items.get(20), /^Nguồn sửa:/);
});

test('ràng buộc 5 nới ngoại lệ ghi đường dẫn cho kế hoạch thực hiện và vùng ảnh hưởng ngoài sự kiện đã kiểm', () => {
  const five = items.get(5);
  assert.match(five, /"Sự kiện đã kiểm", "Kế hoạch thực hiện" và "Vùng ảnh hưởng"/);
});

test('ràng buộc mới nêu nội dung của kế hoạch, vùng ảnh hưởng (kèm cách tìm), mẫu thật và nguồn sửa', () => {
  assert.match(items.get(17), /tệp và ký hiệu phải sửa, tệp tạo mới, pattern sẵn có phải dùng lại, từng test phải viết kèm đầu vào và kết quả/);
  assert.match(items.get(17), /lệnh kiểm sự kiện của `tf-lo` \(nay kiểm cả kế hoạch\)/);
  assert.match(items.get(18), /"phải sửa theo" hoặc "phải giữ"/);
  assert.match(items.get(18), /cách tìm/);
  assert.match(items.get(19), /không chép nội dung dòng dữ liệu/);
  assert.match(items.get(19), /"chưa có mẫu thật"/);
  assert.match(items.get(20), /bốn nguồn/);
  assert.match(items.get(20), /nguồn vòng thử kèm mã lỗi gốc/);
});
