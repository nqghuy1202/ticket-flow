// Lời lệnh thiết lập về cổng commit nhẹ: xem trước, ghi sau khi được duyệt, đặt cờ đúng điều kiện.
// Tiêu chí nói về chính văn bản lời lệnh nên test dò văn bản.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';

const ctx = createContext(PACKAGE_ROOT);
const setup = parseFrontmatter(ctx.read('commands/setup.md')).body;
const at = setup.indexOf('Cờ cổng commit nhẹ trên nhánh ticket');
const gate = setup.slice(at, setup.indexOf('Gợi ý cổng nhẹ từ số đo lô gần nhất', at));
const TOOL = 'node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" cong-nhe';

test('lời lệnh gọi chế độ xem trước chế độ ghi và trình nguyên văn cho chủ dự án', () => {
  const view = gate.indexOf(`${TOOL}\``);
  const write = gate.indexOf(`${TOOL} --ghi\``);
  assert.ok(view > 0, 'thiếu lệnh chế độ xem');
  assert.ok(write > view, 'chế độ ghi phải đứng sau chế độ xem');
  assert.match(gate, /NGUYÊN VĂN/);
  assert.match(gate, /từng dòng sẽ đổi \(trước và sau\)/);
});

test('lời lệnh chỉ chạy --ghi sau khi chủ dự án đồng ý, không đồng ý thì không sửa hook và không đặt cờ', () => {
  assert.match(gate, /Chỉ sau khi chủ dự án trả lời đồng ý[^\n]*cong-nhe --ghi/);
  assert.match(gate, /Không đồng ý thì không sửa hook và không đặt cờ/);
});

test('lời lệnh chỉ đặt cờ khi --ghi thoát 0 hoặc chủ dự án xác nhận đã tự sửa; công cụ từ chối thì in hướng dẫn sửa tay', () => {
  assert.match(gate, /`--ghi` thoát 0 thì mới đặt `--set repo\.lightCommitGate=true`/);
  assert.match(gate, /từ chối \(thoát 3[^\n]*in hướng dẫn sửa tay[^\n]*chỉ đặt cờ khi chủ dự án xác nhận đã tự sửa/);
  assert.match(gate, /git rev-parse --abbrev-ref HEAD/);
});

test('lời lệnh nói tệp hook là tệp của repo, chủ dự án tự commit; câu về việc gói sửa hook đã đổi', () => {
  assert.match(gate, /tệp hook là tệp của repo[^\n]*chủ dự án tự commit/);
  assert.match(gate, /Gói chỉ sửa hook khi chủ dự án duyệt bản sửa ở lệnh thiết lập; lệnh chạy lô không bao giờ sửa hay bỏ qua hook/);
  assert.doesNotMatch(setup, /Gói không sửa hook của repo đích/);
});
