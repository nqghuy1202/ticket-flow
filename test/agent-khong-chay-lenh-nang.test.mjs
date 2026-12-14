// Hai tệp agent khớp lời dặn không chạy lệnh nặng của lời giao: tiêu chí nói về chính văn bản của tệp agent nên test dò văn bản là đủ.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const read = (...parts) => fs.readFileSync(path.join(PACKAGE_ROOT, ...parts), 'utf8');
const reviewer = read('agents', 'reviewer.md');
const implementer = read('agents', 'implementer.md');

test('agent review cấm chạy lint, typecheck và lệnh test đầy đủ, chỉ cho chạy riêng tệp test để chứng minh một phát hiện', () => {
  assert.match(reviewer, /Không chạy lint, không chạy typecheck và không chạy lệnh test đầy đủ/);
  assert.match(reviewer, /chỉ chạy riêng tệp test khi cần chứng minh một phát hiện/);
  assert.match(reviewer, /Không chạy lại đủ bộ test \(và không chạy lint, không chạy typecheck\)/);
});

test('agent thực hiện chạy đúng dòng lệnh test in sẵn trong lời giao và không chạy lệnh test đầy đủ', () => {
  assert.match(implementer, /"Lệnh test của ticket"/);
  assert.match(implementer, /chạy đúng dòng lệnh đó cho việc test, nguyên văn, và không chạy lệnh test đầy đủ/);
});

test('agent thực hiện có câu gom thay đổi khi hook nặng: gom trước lần commit đầu, đọc hết lỗi hook, sửa hết rồi mới commit lại', () => {
  assert.match(implementer, /hook nặng/);
  assert.match(implementer, /gom mọi thay đổi, kể cả các tài liệu ghép ticket đã kê, trước lần commit đầu/);
  assert.match(implementer, /đọc hết các lỗi hook nêu, sửa hết rồi mới commit lại, không commit thử từng lỗi một/);
});

test('tài liệu lời giao nêu dòng lệnh in sẵn và lời dặn khi hook nặng', () => {
  const doc = read('docs', 'begin', 'loi-giao-viec-do-cong-cu-sinh.md');
  assert.match(doc, /in sẵn một dòng lệnh/);
  assert.match(doc, /gom mọi thay đổi, kể cả tài liệu ghép ticket đã kê/);
});
