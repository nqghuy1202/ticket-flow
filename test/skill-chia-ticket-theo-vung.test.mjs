// Kiểm nội dung: skill chia ticket (to-tickets) có các ràng buộc chia ticket theo vùng của gói,
// mẫu ticket cục bộ có dòng khai vùng, và mọi thay đổi được ghi trong danh sách thay đổi so với bản gốc.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGE_ROOT, createContext } from '../lib/check/index.mjs';
import { checkFixture } from '../lib/check/fixture.mjs';
import { parseTicket } from '../lib/tickets/ticket.mjs';
import { DEFAULTS } from '../lib/config/index.mjs';

const ctx = createContext(PACKAGE_ROOT);
const text = ctx.read('skills/to-tickets/SKILL.md');

const start = text.search(/^## ticket-flow\s*$/m);
const section = text.slice(start);
const HEADER = 'Ràng buộc chia ticket theo vùng';
const afterHeader = section.slice(section.indexOf(HEADER));
/** Khối ràng buộc theo vùng: từ tiêu đề của nó tới tiêu đề khối kế tiếp. */
const block = afterHeader.slice(0, afterHeader.indexOf('Ràng buộc về cỡ ticket và giao diện'));
const bullets = block.split('\n').filter((l) => /^- \*\*/.test(l));
const bulletOf = (name) => bullets.find((l) => l.startsWith(`- **${name}`));
/** Danh sách "Thay đổi so với bản gốc": từ dòng đó tới dòng trống đầu tiên. */
const changes = section.slice(section.indexOf('Thay đổi so với bản gốc')).split('\n\n')[0];
const template = /<local-ticket-template>([\s\S]*?)<\/local-ticket-template>/.exec(text)[1];

// Tiêu chí 1: khai vùng chạm kèm nguồn tên vùng; mẫu ticket cục bộ có dòng khai vùng.
test('mẫu ticket cục bộ có dòng khai vùng chạm sau dòng Status, đọc được bằng công cụ đọc lô', () => {
  const lines = template.split('\n');
  const status = lines.findIndex((l) => l.startsWith('**Status:**'));
  const area = lines.findIndex((l) => l.startsWith('**Vùng chạm:**'));
  assert.ok(status !== -1 && area > status, 'dòng **Vùng chạm:** phải nằm sau dòng **Status:**');
  assert.match(lines[area], /<tên vùng, cách nhau dấu phẩy>/);
  // Điền mẫu bằng tên vùng thật thì công cụ đọc lô nhận đúng danh sách vùng.
  const filled = template.replace('<tên vùng, cách nhau dấu phẩy>', 'skill chia ticket, mẫu ticket');
  // Dòng "Blocked by" của mẫu là lời mô tả, nên bỏ qua lỗi tham chiếu chặn; chỉ kiểm vùng.
  const { ticket } = parseTicket('.scratch/x/issues/01-mau.md', filled);
  assert.deepEqual(ticket.areas, ['skill chia ticket', 'mẫu ticket']);
});

test('skill có ràng buộc khai vùng chạm, nguồn tên vùng là bản đồ hệ thống (repo.systemMap) hoặc tên nhất quán trong lô', () => {
  assert.ok(start !== -1 && block.length > 0, 'thiếu khối ràng buộc chia ticket theo vùng trong mục của gói');
  const b = bulletOf('Khai vùng chạm');
  assert.ok(b, 'thiếu ràng buộc Khai vùng chạm');
  assert.match(b, /mỗi ticket đặt `ready-for-agent` phải khai vùng chạm/);
  assert.match(b, /`\*\*Vùng chạm:\*\* <tên vùng, cách nhau dấu phẩy>`/);
  assert.match(b, /`repo\.systemMap` khác null/);
  assert.match(b, /tên vùng ở đó/);
  assert.match(b, /không có bản đồ thì tự đặt tên và dùng nhất quán trong cả lô/);
  assert.match(block, /đọc `repo\.systemMap`, `repo\.webUi`, `repo\.docCoupling` và `repo\.docUpdateTiming` ở `\.claude\/ticket-flow\.json`/);
});

// Tiêu chí 2: chỉ tách khi chạy song song được; nối tiếp trên cùng vùng thì chung ticket.
test('skill chỉ tách một việc thành nhiều ticket khi các phần chạm vùng khác nhau và chạy cùng lúc được', () => {
  const b = bulletOf('Chỉ tách khi chạy song song được');
  assert.ok(b, 'thiếu quy tắc chỉ tách khi chạy song song được');
  assert.match(b, /chỉ tách một việc thành nhiều ticket khi hai phần khai vùng chạm rời nhau và chạy cùng lúc được/);
});

test('skill để các phần nối tiếp trên cùng một vùng chung một ticket, vượt mức gợi ý maxCriteria chỉ bị cảnh báo', () => {
  const b = bulletOf('Nối tiếp trên cùng một vùng thì chung một ticket');
  assert.ok(b, 'thiếu quy tắc để chung ticket khi nối tiếp trên cùng vùng');
  assert.match(b, /nối tiếp trên cùng một vùng để chung một ticket/);
  assert.match(b, /vượt mức gợi ý `maxCriteria` \(chỉ bị cảnh báo\)/);
  assert.match(b, /bị chặn bởi phần trước/);
});

// Tiêu chí 3: ticket kiểm trình duyệt cuối lô và hai nhánh tài liệu ghép.
test('skill thêm ticket kiểm giao diện trên trình duyệt ở cuối lô khi repo có giao diện web và lô có ticket đổi hiển thị', () => {
  const b = bulletOf('Ticket kiểm giao diện trên trình duyệt ở cuối lô');
  assert.ok(b, 'thiếu quy tắc ticket kiểm trình duyệt cuối lô');
  assert.match(b, /`repo\.webUi` là true/);
  assert.match(b, /ít nhất một ticket đổi phần hiển thị/);
  assert.match(b, /thêm một ticket kiểm giao diện trên trình duyệt ở cuối lô/);
  assert.match(b, /bị chặn bởi mọi ticket đổi phần hiển thị/);
  assert.match(b, /không có tiêu chí kiểm được bằng lệnh test thì đặt `can-nguoi`/);
  assert.match(b, /không có giao diện web, hoặc lô không có ticket đổi phần hiển thị, thì không thêm ticket này/);
});

test('skill có hai nhánh tài liệu ghép: cung-commit đưa tên tài liệu vào vùng chạm, cuoi-lo không nhắc sửa tài liệu ở từng ticket', () => {
  const b = bulletOf('Tài liệu ghép theo thời điểm sửa');
  assert.ok(b, 'thiếu quy tắc tài liệu ghép theo thời điểm sửa');
  assert.match(b, /`repo\.docCoupling` bật/);
  const sameCommit = /Nếu `repo\.docUpdateTiming` là `cung-commit`([^]*?)Nếu là `cuoi-lo`/.exec(b);
  assert.ok(sameCommit, 'thiếu nhánh cung-commit');
  assert.match(sameCommit[1], /đưa tên tài liệu ghép dùng chung/);
  assert.match(sameCommit[1], /vào vùng chạm/);
  const endOfBatch = /Nếu là `cuoi-lo`([^]*)$/.exec(b);
  assert.ok(endOfBatch, 'thiếu nhánh cuoi-lo');
  assert.match(endOfBatch[1], /không thêm câu nhắc sửa tài liệu vào từng ticket/);
  assert.match(endOfBatch[1], /không đưa tên tài liệu ghép vào vùng chạm/);
  assert.match(endOfBatch[1], /cuối lô/);
});

// Tiêu chí 4: thay đổi so với bản gốc được ghi; bộ kiểm skill chép ngoài vẫn xanh; giới hạn tiêu chí không đổi.
test('danh sách thay đổi so với bản gốc ghi mẫu ticket cục bộ và khối ràng buộc theo vùng', () => {
  assert.match(changes, /Mẫu ticket cục bộ \(`local-ticket-template`\) có thêm một dòng `\*\*Vùng chạm:\*\*/);
  assert.match(changes, /khối ràng buộc chia ticket theo vùng/);
  for (const part of ['bản đồ hệ thống', 'chạy cùng lúc được', 'chung một ticket', 'ticket kiểm giao diện trên trình duyệt ở cuối lô', '`repo.docUpdateTiming`']) {
    assert.ok(changes.includes(part), `danh sách thay đổi thiếu: ${part}`);
  }
  assert.match(changes, /Mức gợi ý số tiêu chí đổi ở lần sửa sau cùng/);
});

test('bộ kiểm skill chép ngoài và liên kết nội bộ vẫn xanh với skill đã sửa; phần gốc còn nguyên dòng ghi nguồn', async () => {
  const files = Object.fromEntries(ctx.files.filter((f) => f.startsWith('skills/to-tickets/')).map((f) => [f, ctx.read(f)]));
  assert.deepEqual(await checkFixture(files), []);
  assert.match(section, /Nguồn:.*commit `5beb35b`/);
});

test('giới hạn số tiêu chí giữ nguyên cơ chế: ràng buộc maxCriteria vẫn còn, mặc định khớp cấu hình, và khối vùng đứng trước nó', () => {
  assert.match(section, /tối đa `maxCriteria` tiêu chí/);
  assert.ok(section.includes(`mặc định ${DEFAULTS.maxCriteria} khi cấu hình không khai`));
  assert.ok(section.indexOf(HEADER) < section.indexOf('Ràng buộc về cỡ ticket và giao diện'));
});
