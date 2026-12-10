// Tệp agent review: ba việc bắt buộc là một bước đánh số riêng, áp cho mọi ticket có kế hoạch;
// mục review cả lô có luật `[ticket NN]` cho hai khối ghi chú. Tiêu chí về chính văn bản nên dò văn bản là đủ.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const md = fs.readFileSync(path.join(PACKAGE_ROOT, 'agents', 'reviewer.md'), 'utf8');
const lines = md.split('\n');
const start = lines.findIndex((l) => l.startsWith('## Cách review'));
const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
const steps = lines.slice(start + 1, end).filter((l) => /^\d+\. /.test(l));

test('ba việc bắt buộc là một bước đánh số ở lề trái, đứng trước bước chấm quy tắc giao diện, áp cho mọi ticket có kế hoạch', () => {
  const mustIdx = steps.findIndex((l) => l.includes('Ba việc bắt buộc'));
  const uiIdx = steps.findIndex((l) => l.includes('bỏ qua bước này'));
  assert.ok(mustIdx >= 0, 'thiếu bước ba việc bắt buộc');
  assert.ok(uiIdx > mustIdx, 'bước ba việc phải đứng trước bước giao diện');
  assert.match(steps[mustIdx], /MỌI ticket có kế hoạch, kể cả ticket không chạm phần hiển thị/);
  assert.ok(!lines.some((l) => /^\s+- Ba việc bắt buộc/.test(l)), 'ba việc không được là gạch đầu dòng con');
});

test('bước chấm quy tắc giao diện không còn gạch đầu dòng con và các bước đánh số liên tục', () => {
  const uiLine = lines.findIndex((l) => l.includes('bỏ qua bước này'));
  assert.ok(!/^\s+- /.test(lines[uiLine + 1]), 'bước giao diện còn gạch đầu dòng con');
  steps.forEach((l, i) => assert.ok(l.startsWith(`${i + 1}. `), `bước ${i + 1} sai số: ${l.slice(0, 30)}`));
  assert.equal(steps.length, 12);
});

test('mục review cả lô buộc mỗi ghi chú của hai khối bắt đầu bằng [ticket NN], không rõ thì ghi "không rõ ticket"', () => {
  const s = lines.findIndex((l) => l.startsWith('## Review cả lô'));
  const e = lines.findIndex((l, i) => i > s && l.startsWith('## '));
  const section = lines.slice(s, e).join('\n');
  assert.match(section, /"Ghi chú sửa ngay" và "Ghi chú để sau"[^\n]*`\[ticket NN\]`/);
  assert.match(section, /không rõ ticket/);
  assert.match(md, /^- Ghi chú sửa ngay: </m);
  assert.match(md, /^- Ghi chú để sau: </m);
});
