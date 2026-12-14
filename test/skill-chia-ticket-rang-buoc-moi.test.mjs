// Kiểm cấu trúc: skill chia ticket (to-tickets) có ba ràng buộc mới của gói (giới hạn số tiêu chí,
// câu nhắc giao diện phụ thuộc cấu hình, thư viện giao diện cần người quyết) và phần ghi thay đổi nêu đủ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGE_ROOT, createContext } from '../lib/check/index.mjs';
import { checkFixture } from '../lib/check/fixture.mjs';
import { DEFAULTS } from '../lib/config/index.mjs';

const ctx = createContext(PACKAGE_ROOT);
const text = ctx.read('skills/to-tickets/SKILL.md');

const start = text.search(/^## ticket-flow\s*$/m);
const section = text.slice(start);
const original = text.slice(0, start);
/** Khối ba ràng buộc mới (các dòng gạch đầu dòng sau tiêu đề của khối). */
const blockFrom = section.slice(section.indexOf('Ràng buộc về cỡ ticket và giao diện'));
const block = blockFrom.slice(0, blockFrom.indexOf('Luật thẻ mục tiêu'));
const bullets = block.split('\n').filter((l) => /^- \*\*/.test(l));
/** Phần "Thay đổi so với bản gốc": từ dòng đó tới dòng trống đầu tiên. */
const changes = section.slice(section.indexOf('Thay đổi so với bản gốc')).split('\n\n')[0];

test('skill chia ticket có khối ràng buộc về cỡ ticket và giao diện với đúng ba ràng buộc, trong mục của gói', () => {
  assert.ok(start !== -1);
  assert.ok(block.startsWith('Ràng buộc về cỡ ticket và giao diện'), 'thiếu khối ràng buộc mới');
  assert.equal(bullets.length, 3);
  assert.ok(!original.includes('maxCriteria') && !original.includes('webUi'), 'phần gốc của skill không được sửa');
});

test('ràng buộc mức gợi ý tiêu chí: tối đa maxCriteria, mặc định theo cấu hình, vượt chỉ cảnh báo', () => {
  const [limit] = bullets;
  assert.match(limit, /Mức gợi ý số tiêu chí/);
  assert.match(limit, /`ready-for-agent`/);
  assert.match(limit, /tối đa `maxCriteria` tiêu chí/);
  assert.ok(limit.includes(`mặc định ${DEFAULTS.maxCriteria} khi cấu hình không khai`));
  assert.match(limit, /vượt thì lệnh kiểm lô của gói chỉ sinh cảnh báo/);
});

test('câu nhắc giao diện phụ thuộc cấu hình: có khi repo.webUi bật, không thêm khi tắt hay không đổi hiển thị', () => {
  const ui = bullets[1];
  assert.match(ui, /Câu nhắc giao diện phụ thuộc cấu hình/);
  assert.match(ui, /`repo\.webUi` là true/);
  assert.match(ui, /đổi phần hiển thị/);
  assert.match(ui, /một câu nhắc agent/);
  assert.match(ui, /bộ quy tắc giao diện của gói/);
  assert.match(ui, /GD-1 đến GD-5/);
  assert.match(ui, /không có giao diện web, thì không thêm câu này/);
  assert.match(block, /đọc `maxCriteria` và `repo\.webUi` ở `\.claude\/ticket-flow\.json`/);
});

test('ticket thêm thư viện giao diện vào repo là cần người quyết, không bao giờ ready-for-agent', () => {
  const lib = bullets[2];
  assert.match(lib, /Thư viện giao diện cần người quyết/);
  assert.match(lib, /thêm thư viện giao diện vào repo/);
  assert.match(lib, /`\*\*Status:\*\* can-nguoi`/);
  assert.match(lib, /không bao giờ đặt `ready-for-agent`/);
});

test('phần ghi thay đổi so với bản gốc nêu các ràng buộc mới', () => {
  assert.match(changes, /ba ràng buộc về cỡ ticket và giao diện/);
  assert.match(changes, /`maxCriteria`/);
  assert.match(changes, /tách/);
  assert.match(changes, /`repo\.webUi`/);
  assert.match(changes, /quy tắc giao diện/);
  assert.match(changes, /cần người quyết/);
});

test('quy tắc soát skill chép ngoài vẫn xanh với skill đã sửa và ba ràng buộc không phá liên kết nội bộ', async () => {
  const files = Object.fromEntries(ctx.files.filter((f) => f.startsWith('skills/to-tickets/')).map((f) => [f, ctx.read(f)]));
  assert.deepEqual(await checkFixture(files), []);
});
