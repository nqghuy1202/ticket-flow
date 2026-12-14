// Dòng cố định "Lệnh nặng đã chạy: test <N> lần, typecheck <M> lần" của báo cáo agent thực hiện: lệnh `nhan-bao-cao` đưa dòng vào
// tóm tắt và trả hai số trong JSON; thiếu dòng hay sai dạng thì hai số là null mà tóm tắt vẫn đủ. Chạy công cụ thật trên lô tạm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { REPORT_SUMMARY_MAX, summarizeAgentReport } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** Nhận báo cáo `content` của ticket 1 dạng thực hiện; trả { code, json }. */
function receive(t, content) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-bao-cao-nang-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'bao-cao'));
  fs.writeFileSync(path.join(dir, 'bao-cao', '01-thuc-hien.md'), content);
  const r = run(['nhan-bao-cao', dir, '--ticket', '1', '--dang', 'thuc-hien', '--json']);
  return { code: r.code, json: JSON.parse(r.stdout), err: r.stderr };
}

const BASE = ['KẾT LUẬN: xong', '', 'Test đã chạy: node --test test/a.test.mjs: xanh', '%HEAVY%', 'Tự soát hiệu năng: không phát hiện vấn đề'];
const report = (heavy) => BASE.map((l) => (l === '%HEAVY%' ? heavy : l)).filter((l) => l !== null).join('\n');

test('báo cáo có dòng "Lệnh nặng đã chạy: test 3 lần, typecheck 1 lần": JSON trả 3 và 1, dòng vào tóm tắt', (t) => {
  const { code, json } = receive(t, report('Lệnh nặng đã chạy: test 3 lần, typecheck 1 lần'));
  assert.equal(code, 0);
  assert.equal(json.testRuns, 3);
  assert.equal(json.typecheckRuns, 1);
  assert.ok(json.summary.includes('Lệnh nặng đã chạy: test 3 lần, typecheck 1 lần'), json.summary.join('\n'));
  assert.equal(json.conclusion, 'KẾT LUẬN: xong');
  assert.ok(json.summary.length <= REPORT_SUMMARY_MAX);
});

test('dòng nằm trong gạch đầu dòng, in đậm hay số 0 vẫn đọc đúng', (t) => {
  const { json } = receive(t, report('- **Lệnh nặng đã chạy: test 0 lần, typecheck 0 lần**'));
  assert.equal(json.testRuns, 0);
  assert.equal(json.typecheckRuns, 0);
});

test('báo cáo thiếu dòng thì hai số là null, tóm tắt vẫn có dòng kết luận và đường dẫn tệp', (t) => {
  const { code, json } = receive(t, report(null));
  assert.equal(code, 0);
  assert.equal(json.testRuns, null);
  assert.equal(json.typecheckRuns, null);
  assert.equal(json.conclusion, 'KẾT LUẬN: xong');
  assert.equal(json.summary[0], 'KẾT LUẬN: xong');
  assert.match(json.summary[1], /^Tệp báo cáo: /);
  assert.ok(!json.summary.some((l) => l.includes('Lệnh nặng đã chạy')));
});

for (const [label, line] of [
  ['chữ thay số', 'Lệnh nặng đã chạy: test ba lần, typecheck 1 lần'],
  ['số âm', 'Lệnh nặng đã chạy: test -2 lần, typecheck 1 lần'],
  ['số thập phân', 'Lệnh nặng đã chạy: test 1.5 lần, typecheck 1 lần'],
  ['thiếu typecheck', 'Lệnh nặng đã chạy: test 3 lần'],
  ['số vượt số nguyên an toàn', 'Lệnh nặng đã chạy: test 99999999999999999999 lần, typecheck 1 lần'],
]) {
  test(`dòng sai dạng (${label}): hai số là null, tóm tắt không hỏng`, (t) => {
    const { code, json, err } = receive(t, report(line));
    assert.equal(code, 0, err);
    assert.equal(json.testRuns, null);
    assert.equal(json.typecheckRuns, null);
    assert.equal(json.conclusion, 'KẾT LUẬN: xong');
    assert.ok(json.summary.length <= REPORT_SUMMARY_MAX);
  });
}

test('báo cáo không có dòng kết luận mà có dòng lệnh nặng: vẫn trả hai số, tóm tắt có cảnh báo như cũ', () => {
  const s = summarizeAgentReport('Làm xong rồi\nLệnh nặng đã chạy: test 2 lần, typecheck 1 lần\n', '/x/01-thuc-hien.md');
  assert.equal(s.conclusion, null);
  assert.deepEqual(s.heavy, { test: 2, typecheck: 1 });
  assert.ok(s.lines.some((l) => l.startsWith('Cảnh báo: báo cáo thiếu dòng kết luận')));
});

test('nhiều dòng lỗi và dòng lệnh nặng: tóm tắt vẫn tối đa 10 dòng, dòng lệnh nặng không bị cắt', () => {
  const errors = Array.from({ length: 20 }, (_, i) => `- lỗi ${i}`);
  const content = ['KẾT LUẬN: chưa xong', 'Lệnh nặng đã chạy: test 4 lần, typecheck 2 lần', 'Lỗi phải sửa:', ...errors].join('\n');
  const s = summarizeAgentReport(content, '/x/01-thuc-hien.md');
  assert.ok(s.lines.length <= REPORT_SUMMARY_MAX, String(s.lines.length));
  assert.equal(s.lines[2], 'Lệnh nặng đã chạy: test 4 lần, typecheck 2 lần');
  assert.deepEqual(s.heavy, { test: 4, typecheck: 2 });
});
