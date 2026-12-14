// Chặng suy nghĩ: đường nhanh, ví dụ đã chốt, chia ticket theo chức năng.
// Mọi tiêu chí ở đây nói về chính văn bản của lệnh và skill, nên dò nội dung văn bản là cách kiểm đúng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { parseTicket } from '../lib/tickets/ticket.mjs';
import { DEFAULTS } from '../lib/config/index.mjs';
import { formatConstraints, writingConstraints } from '../lib/tickets/rang-buoc.mjs';

const ctx = createContext(PACKAGE_ROOT);
const start = parseFrontmatter(ctx.read('commands/start.md')).body;
const grill = ctx.read('skills/grilling/SKILL.md');
const tickets = ctx.read('skills/to-tickets/SKILL.md');

/** Phần thân từ tiêu đề `## <đầu>` tới tiêu đề `## ` kế tiếp. */
function section(text, heading) {
  const lines = text.split('\n');
  const from = lines.findIndex((l) => l.startsWith(`## ${heading}`));
  assert.ok(from !== -1, `thiếu mục "## ${heading}"`);
  const to = lines.findIndex((l, i) => i > from && l.startsWith('## '));
  return lines.slice(from, to === -1 ? undefined : to).join('\n');
}

const gate = tickets.slice(tickets.search(/^## ticket-flow\s*$/m));
const template = /<local-ticket-template>([^]*?)<\/local-ticket-template>/.exec(tickets)[1];
const bullet = (name) => gate.split('\n').find((l) => l.startsWith(`- **${name}`));

test('lệnh suy nghĩ mô tả hai đường, điều kiện đường nhanh, một ticket tự đủ không spec, nêu đường kèm lý do và cho đổi', () => {
  const s3 = section(start, 'Bước 3');
  assert.match(s3, /\*\*Đường nhanh:\*\*.*chỉ chạm một vùng.*không còn điều gì cần người quyết/);
  assert.match(s3, /\*\*Đường nhanh:\*\*.*một ticket tự đủ.*bối cảnh.*quyết định/);
  assert.match(s3, /không viết spec/);
  assert.match(s3, /chờ người dùng duyệt ticket/);
  assert.match(s3, /\*\*Đường đầy đủ:\*\*/);
  assert.match(s3, /nêu đường đã chọn kèm lý do/i);
  assert.match(s3, /người dùng đổi được đường/);
  assert.match(section(start, 'Bước 5'), /đường nhanh.*không có spec.*chờ duyệt/);
});

test('lệnh suy nghĩ và phần của gói trong skill grill có luật một ví dụ số do người dùng xác nhận', () => {
  assert.match(section(start, 'Bước 3'), /quy tắc có đơn vị, mốc hay biên.*ví dụ số.*người dùng xác nhận trước khi viết ticket/);
  const own = grill.slice(grill.search(/^## ticket-flow\s*$/m));
  assert.match(own, /quy tắc có đơn vị.*mốc.*biên.*ví dụ số cụ thể.*người dùng xác nhận/s);
});

test('phần gốc của skill grill (trước mục ticket-flow) không đổi một ký tự so với bản gốc', () => {
  const original = grill.slice(0, grill.search(/^## ticket-flow\s*$/m));
  // Băm sha256 của phần gốc tại commit gốc của lô.
  const ORIGINAL_SHA256 = 'eb82b24bc15cbfdcc30ed19ef60a663570fd5c2d89f9c569841658c4f3738744';
  assert.equal(createHash('sha256').update(original).digest('hex'), ORIGINAL_SHA256);
});

test('skill chia ticket: mỗi chức năng một ticket xuyên các tầng, chỉ tách khi vùng chạm rời nhau, không còn ngân sách 10 phút', () => {
  const fn = bullet('Mỗi chức năng một ticket');
  assert.ok(fn, 'thiếu ràng buộc mỗi chức năng một ticket');
  assert.match(fn, /xuyên các tầng/);
  const split = bullet('Chỉ tách khi chạy song song được');
  assert.match(split, /hai phần khai vùng chạm rời nhau/);
  assert.doesNotMatch(tickets, /Ngân sách 10 phút và dạng dòng/);
  assert.doesNotMatch(gate.split('Thay đổi so với bản gốc')[1].split('\n\n')[0].replace(/Lần sửa chặng suy nghĩ[^\n]*/, ''), /ngân sách 10 phút/);
  assert.doesNotMatch(gate.replace(/Lần sửa chặng suy nghĩ[^\n]*/, ''), /≤ khoảng 6 tệp/);
});

test('skill chia ticket nói số tiêu chí là mức gợi ý chỉ sinh cảnh báo', () => {
  const hint = bullet('Mức gợi ý số tiêu chí');
  assert.ok(hint, 'thiếu ràng buộc mức gợi ý số tiêu chí');
  assert.match(hint, /mức gợi ý, không phải trần cứng/);
  assert.match(hint, /chỉ sinh cảnh báo/);
  assert.doesNotMatch(gate, /bị lệnh kiểm lô của gói báo lỗi trước khi chạy/);
});

test('mẫu ticket có mục "Ví dụ đã chốt", mục "Tài liệu ghép phải sửa" và dòng lệnh test của vùng, mẫu vẫn đọc được bằng bộ đọc ticket', () => {
  assert.match(template, /^## Ví dụ đã chốt$/m);
  assert.match(template, /^## Tài liệu ghép phải sửa$/m);
  assert.match(template, /^\*\*Lệnh test của vùng:\*\*/m);
  const filled = template
    .replace(/<NN>: <Ticket title>/, '01: Mẫu')
    .replace('<tên vùng, cách nhau dấu phẩy>', 'Lệnh');
  const { ticket: t } = parseTicket('01-mau.md', filled);
  assert.ok(t, 'bộ đọc ticket không đọc được mẫu');
  assert.ok(t.couplingDocs, 'mục tài liệu ghép phải sửa không được bộ đọc nhận');
  assert.ok(t.examples, 'mục ví dụ đã chốt không được bộ đọc nhận');
});

test('skill ghi luật khi nào cần từng mục mới và mục thay đổi ghi lần sửa này', () => {
  const ex = bullet('Ticket logic có ví dụ đã chốt');
  assert.ok(ex, 'thiếu luật ví dụ đã chốt');
  assert.match(ex, /ví dụ số.*người dùng xác nhận/);
  assert.match(ex, /không có quy tắc có đơn vị/);
  const doc = bullet('Tài liệu ghép phải sửa');
  assert.ok(doc, 'thiếu luật tài liệu ghép phải sửa');
  assert.match(doc, /`repo\.docCoupling` bật.*`cung-commit`/);
  assert.match(doc, /`cuoi-lo` thì xóa mục/);
  const cmd = bullet('Lệnh test của vùng');
  assert.ok(cmd, 'thiếu luật lệnh test của vùng');
  assert.match(cmd, /không biết thì bỏ dòng/);
  const changes = gate.slice(gate.indexOf('Thay đổi so với bản gốc')).split('\n\n')[0];
  assert.match(changes, /Lần sửa chặng suy nghĩ đường nhanh/);
  assert.match(changes, /`## Tài liệu ghép phải sửa`/);
});

test('bước 4 của lệnh khớp luật mới: có ví dụ đã chốt, tài liệu ghép phải sửa, mức gợi ý, không còn giới hạn cứng', () => {
  // Danh sách ràng buộc do `tf-lo rang-buoc-viet-ticket` in; bước 4 của lệnh chỉ gọi lệnh đó.
  assert.match(section(start, 'Bước 4'), /rang-buoc-viet-ticket \./);
  const s4 = formatConstraints(writingConstraints({ ...DEFAULTS, repo: { ...DEFAULTS.repo, docCoupling: true, commitHook: true } }));
  assert.match(s4, /chia theo chức năng.*mỗi chức năng một ticket/);
  assert.match(s4, /mục "Ví dụ đã chốt"/);
  assert.match(s4, /mục "Tài liệu ghép phải sửa"/);
  assert.match(s4, /mức gợi ý \(`maxCriteria`\), không phải giới hạn cứng.*cảnh báo/);
  assert.match(s4, /dòng "Lệnh test của vùng"/);
  assert.doesNotMatch(s4, /tối đa `?maxCriteria`? tiêu chí|vượt.*(thì tách|bị chặn bởi giới hạn)/);
});
