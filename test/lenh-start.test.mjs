// Kiểm cấu trúc lệnh /start (commands/start.md) và model chặng suy nghĩ
// khai ở phần đầu tệp của lệnh và hai skill to-spec, to-tickets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { checkFixture } from '../lib/check/fixture.mjs';
import { DEFAULTS } from '../lib/config/index.mjs';

const FILE = 'commands/start.md';
const ctx = createContext(PACKAGE_ROOT);
const THINKING = DEFAULTS.stages.thinking;
const PREFIX = '/ticket-flow:';

const frontmatter = (file) => {
  const fm = parseFrontmatter(ctx.read(file));
  assert.ok(fm.ok, `${file}: ${fm.error}`);
  return fm;
};
const body = () => frontmatter(FILE).body;

/** Phần thân từ tiêu đề `## <đầu>` tới tiêu đề `## ` kế tiếp. */
function section(text, heading) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

// Tiêu chí 1: lệnh tồn tại, đủ phần đầu tệp, có mô tả tham số, khai model Fable mức medium.
test('lệnh /start tồn tại, có description, argument-hint ba phần, model và mức suy luận của chặng suy nghĩ', () => {
  assert.ok(ctx.files.includes(FILE), `thiếu ${FILE}`);
  const { data } = frontmatter(FILE);
  assert.ok(data.description?.trim(), 'thiếu description');
  assert.equal(data['argument-hint'], '<làm gì> | <thế nào> | <kết quả mong muốn>');
  assert.equal(data.model, THINKING.model);
  assert.equal(data.effort, THINKING.effort);
});

// Tiêu chí 2: hai skill to-spec và to-tickets cũng khai model Fable mức medium.
test('skill to-spec và to-tickets khai model và mức suy luận của chặng suy nghĩ, ghi vào danh sách thay đổi', () => {
  for (const name of ['to-spec', 'to-tickets']) {
    const file = `skills/${name}/SKILL.md`;
    const { data } = frontmatter(file);
    assert.equal(data.model, THINKING.model, name);
    assert.equal(data.effort, THINKING.effort, name);
    const changes = ctx.read(file).slice(ctx.read(file).search(/^## ticket-flow\s*$/m));
    assert.ok(changes.includes(`\`model: ${THINKING.model}\``) && changes.includes(`\`effort: ${THINKING.effort}\``), `${name}: danh sách thay đổi chưa ghi model/effort`);
  }
});

test('bộ kiểm cấu trúc đỏ khi lệnh khai mức suy luận sai hoặc model trống', async () => {
  const bad = await checkFixture({ 'commands/start.md': '---\ndescription: x\nmodel: claude-fable-5-2\neffort: rat-cao\n---\n' });
  assert.ok(bad.some((p) => p.rule === 'phan-dau-tep' && /"effort"/.test(p.message)), JSON.stringify(bad));
  const empty = await checkFixture({ 'commands/start.md': '---\ndescription: x\nmodel: ""\neffort: medium\n---\n' });
  assert.ok(empty.some((p) => p.rule === 'phan-dau-tep' && /"model"/.test(p.message)), JSON.stringify(empty));
});

// Tiêu chí 3: đủ năm bước, gọi skill grilling, dòng "Bước tiếp theo" cho cả bốn trường hợp.
test('lệnh có đúng năm bước theo thứ tự và luật mỗi lượt một bước', () => {
  const text = body();
  const steps = [...text.matchAll(/^## Bước (\d+):/gm)].map((m) => Number(m[1]));
  assert.deepEqual(steps, [1, 2, 3, 4, 5]);
  assert.match(text, /Mỗi lượt làm đúng một bước/);
  assert.match(text, /Không viết code, không sửa tệp ngoài thư mục làm việc/);
  const s1 = section(text, 'Bước 1');
  for (const where of ['Chưa có gì', 'Đã có spec', 'Đã có ticket', 'Lô đã chạy']) assert.ok(s1.includes(where), `bước 1 thiếu: ${where}`);
  for (const line of ['Làm gì:', 'Thế nào:', 'Kết quả mong muốn:']) assert.ok(s1.includes(line), `tóm tắt thiếu dòng ${line}`);
  assert.match(s1, /"chưa rõ"/);
});

test('bước 3 gọi skill grilling với bản tóm tắt làm hạt giống, câu đọc code được thì tự đọc', () => {
  const s3 = section(body(), 'Bước 3');
  assert.match(s3, /gọi skill `grilling`/);
  assert.match(s3, /tóm tắt ba dòng ở bước 1 làm hạt giống/);
  assert.match(s3, /đọc code .*trả lời được thì tự đọc/);
});

test('bước 4 ghi đủ ràng buộc viết spec và ticket, kể cả hai ràng buộc theo cờ cấu hình', () => {
  const s4 = section(body(), 'Bước 4');
  for (const [what, re] of [
    ['lát cắt dọc', /lát cắt dọc tự kiểm được/],
    ['ready-for-agent cần tiêu chí test', /Chỉ đặt `ready-for-agent` khi ticket có ít nhất một tiêu chí `- \[ \]` kiểm được bằng lệnh test/],
    ['cần người quyết', /cần người quyết.*`can-nguoi`.*không bao giờ đặt `ready-for-agent`/],
    ['không mạng, thời gian thực', /không dựa vào mạng.*thời gian thực/],
    ['không đường dẫn tệp, đoạn code', /không ghi đường dẫn tệp hay đoạn code/],
    ['ghép tài liệu', /`repo\.docCoupling` bật.*tài liệu ghép với tệp đó/],
    ['hook commit', /`repo\.commitHook` bật.*không sửa hook commit và không bỏ qua hook/],
  ]) assert.match(s4, re, `bước 4 thiếu: ${what}`);
});

test('bước 5 có dòng "Bước tiếp theo" đúng lệnh có tiền tố cho bốn trường hợp', () => {
  const lines = section(body(), 'Bước 5').split('\n');
  const cases = [
    ['Grill xong', 'to-spec'],
    ['Spec đã duyệt', 'to-tickets'],
    ['Ticket đã duyệt', 'begin'],
    ['Lô đã chạy xong', 'review'],
  ];
  for (const [when, cmd] of cases) {
    const line = lines.find((l) => l.includes(when));
    assert.ok(line, `thiếu trường hợp: ${when}`);
    assert.match(line, new RegExp(`\`Bước tiếp theo: ${PREFIX}${cmd}\\b`), `${when} phải dẫn tới ${PREFIX}${cmd}`);
  }
});

// Tiêu chí 4: nhắc đặt model phiên cho chặng suy nghĩ; thiếu cấu hình thì bảo chạy lệnh thiết lập.
test('lệnh mở đầu bằng dòng nhắc model phiên lấy từ cấu hình, chỉ nhắc mà không khẳng định model', () => {
  const text = body();
  const open = section(text, 'Mở đầu mỗi lượt');
  assert.ok(text.indexOf('## Mở đầu mỗi lượt') < text.indexOf('## Bước 1:'), 'dòng nhắc phải đứng trước bước 1');
  assert.match(open, /`stages\.thinking`/);
  assert.ok(open.includes(`\`${THINKING.model}\` mức \`${THINKING.effort}\``), 'phải nêu giá trị mặc định của chặng suy nghĩ');
  assert.match(open, /Fable 5\.2 mức medium/);
  assert.match(open, /\/model /);
  assert.match(open, /các lượt trả lời sau quay về model của phiên/);
  assert.match(open, /`CLAUDE_EFFORT`/);
  assert.match(open, /chỉ nhắc, không khẳng định/);
});

test('lệnh đọc cấu hình bằng CLI của gói; thiếu cấu hình thì bảo chạy /ticket-flow:setup; không lệnh test thì nói cổng kiểm chỉ còn review', () => {
  const s2 = section(body(), 'Bước 2');
  assert.ok(s2.includes('node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" show'), 'phải gọi tf-config show qua CLAUDE_PLUGIN_ROOT');
  const missing = s2.split('\n').find((l) => l.includes('Mã thoát 1'));
  assert.ok(missing, 'thiếu nhánh mã thoát 1');
  assert.match(missing, /chưa có cấu hình.*chạy `\/ticket-flow:setup`/);
  assert.match(s2, /`testCommand` trống.*cổng kiểm của mỗi ticket chỉ còn bước review/);
});

// Tiêu chí 5: mọi lệnh được nhắc trong dòng "Bước tiếp theo" tồn tại trong gói.
// nợ: bỏ khi ticket 07, 08 gộp — begin và review là lệnh dự kiến, chưa có trong gói.
const PLANNED = new Set(['begin', 'review']);

/** Lệnh `/ticket-flow:<tên>` có trong gói khi là lệnh ở commands/ hoặc skill ở skills/. */
const existsInPackage = (name) => ctx.files.includes(`commands/${name}.md`) || ctx.files.includes(`skills/${name}/SKILL.md`);

test('mọi lệnh trong dòng "Bước tiếp theo" (và mọi lệnh có tiền tố được nhắc) tồn tại trong gói', () => {
  const text = body();
  const next = [...text.matchAll(/Bước tiếp theo: \/ticket-flow:([a-z0-9-]+)/g)].map((m) => m[1]);
  assert.ok(next.length >= 5, `quá ít dòng "Bước tiếp theo": ${next}`);
  const all = new Set([...text.matchAll(/\/ticket-flow:([a-z0-9-]+)/g)].map((m) => m[1]));
  for (const name of all) {
    assert.ok(existsInPackage(name) || PLANNED.has(name), `${PREFIX}${name} không có trong gói`);
  }
  // Lệnh không tiền tố dễ gõ sai: không được nhắc dạng trần.
  for (const name of ['setup', 'to-spec', 'to-tickets', 'begin', 'review']) {
    assert.doesNotMatch(text, new RegExp(`(^|[\\s\`])/${name}\\b`), `/${name} phải viết kèm tiền tố ${PREFIX}`);
  }
});
