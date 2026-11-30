// Kiểm cấu trúc lệnh thiết lập cho các trường giao diện, tài liệu ghép và hook.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { DEFAULTS, KNOWN_KEYS } from '../lib/config/index.mjs';

const ctx = createContext(PACKAGE_ROOT);
const body = parseFrontmatter(ctx.read('commands/setup.md')).body;
const step = (n) => {
  const start = body.indexOf(`## Bước ${n}:`);
  const next = body.indexOf('## Bước ', start + 1);
  return body.slice(start, next === -1 ? undefined : next);
};

test('lệnh thiết lập nêu năm trường mới và cách dò từng trường', () => {
  const s2 = step(2);
  for (const key of ['repo.webUi', 'repo.astryx', 'repo.docCouplingRule', 'repo.hookChecks', 'maxCriteria']) {
    assert.ok(KNOWN_KEYS.includes(key), `${key} phải là khoá cấu hình`);
    assert.ok(body.includes(`\`${key}\``), `lệnh thiết lập phải nêu ${key}`);
  }
  assert.match(s2, /giao diện web.*Astryx|Astryx.*giao diện web/s);
  assert.match(s2, /`uncertain`/);
  assert.match(s2, /nội dung hook/);
});

test('bước hỏi lại người dùng cho giá trị dò không chắc, kèm đề xuất sẵn', () => {
  const s3 = step(3);
  assert.match(s3, /`uncertain`/);
  assert.match(s3, /không chắc/);
  assert.match(s3, /không đoán/);
  assert.match(s3, /`repo\.webUi`/);
  assert.match(s3, /`repo\.astryx`/);
  assert.match(s3, /`repo\.hookChecks`/);
  assert.match(s3, /--set 'repo\.hookChecks=\[/);
});

test('bước xác nhận cách tìm tài liệu ghép luôn có, gói không tự điền', () => {
  const s3 = step(3);
  assert.match(s3, /`repo\.docCouplingRule`/);
  assert.match(s3, /luôn hỏi và xác nhận cách tìm tài liệu ghép/i);
  assert.match(s3, /do người dùng xác nhận|người dùng xác nhận/);
  assert.match(s3, /để trống/);
});

test('bước hỏi số tiêu chí tối đa nêu mặc định lấy từ cấu hình', () => {
  assert.match(step(3), new RegExp(`\`maxCriteria\`[^\\n]*mặc định ${DEFAULTS.maxCriteria}`));
});

test('trình bản đề xuất vẫn trước khi ghi, và trường không chắc chưa chốt thì chưa trình', () => {
  const s4 = step(4);
  assert.match(s4, /`uncertain`/);
  assert.ok(body.indexOf('## Bước 3') < body.indexOf('## Bước 4') && body.indexOf('## Bước 4') < body.indexOf('## Bước 5'));
});
