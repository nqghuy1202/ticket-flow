// Mốc nghỉ sạch: hàm thuần theo ví dụ đã chốt, lệnh kiem-ke-tiep trả tín hiệu, lệnh ghi-moc-nghi tắt tín hiệu.
// Chạy công cụ bằng Node trên thư mục lô tạm; không mạng, không git.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { MARKS_FILE, parseMarks } from '../lib/tickets/index.mjs';
import { cleanBreakSignal } from '../lib/tickets/moc-nghi.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const run = (args) => {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
};

const sig = (passed, recorded = null) => cleanBreakSignal({ passed, every: 5, mode: 'nhac', recorded });

test('ví dụ chốt: 4 ticket đạt, khoảng 5: không có tín hiệu', () => {
  assert.equal(sig(4).signal, false);
});
test('ví dụ chốt: 5 ticket đạt: có tín hiệu, mốc 5', () => {
  const s = sig(5);
  assert.equal(s.signal, true);
  assert.equal(s.point, 5);
});
test('ví dụ chốt: đã ghi nhận 5, 6 tới 9 ticket đạt: không có tín hiệu', () => {
  for (const n of [6, 7, 8, 9]) assert.equal(sig(n, 5).signal, false, String(n));
});
test('ví dụ chốt: 10 ticket đạt, đã ghi nhận 5: có tín hiệu, mốc 10', () => {
  const s = sig(10, 5);
  assert.equal(s.signal, true);
  assert.equal(s.point, 10);
});
test('ví dụ chốt: 12 ticket đạt sau khi ghi nhận mốc 10: không có tín hiệu', () => {
  assert.equal(sig(12, 10).signal, false);
});
test('ví dụ chốt: bỏ lỡ lượt hỏi, 7 ticket đạt, chưa ghi nhận: có tín hiệu, mốc 5', () => {
  const s = sig(7);
  assert.equal(s.signal, true);
  assert.equal(s.point, 5);
});
test('không ticket nào đạt: không có tín hiệu; chế độ được chuyển nguyên', () => {
  const s = cleanBreakSignal({ passed: 0, every: 5, mode: 'dung' });
  assert.equal(s.signal, false);
  assert.equal(s.mode, 'dung');
});

// ---------- Lệnh ----------

const ticket = (n, status) => `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** ${status}\n\n- [x] một\n`;
function makeLot(t, passed, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-moc-nghi-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (let i = 1; i <= 7; i += 1) {
    const n = String(i).padStart(2, '0');
    fs.writeFileSync(path.join(dir, `${n}-x.md`), ticket(n, i <= passed ? 'dat' : 'dang-chay'));
  }
  fs.writeFileSync(path.join(dir, MARKS_FILE), JSON.stringify({ startedAt: 100, ...extra }));
  return dir;
}
const ask = (dir, ...extra) => {
  const r = run(['kiem-ke-tiep', dir, '--json', ...extra]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  return JSON.parse(r.stdout);
};
const marksText = (dir) => fs.readFileSync(path.join(dir, MARKS_FILE), 'utf8');

test('lô có 5 ticket đạt: kiem-ke-tiep có tín hiệu mốc 5 kèm chế độ nhắc; ghi-moc-nghi tắt tín hiệu; gọi lặp tệp mốc không đổi', (t) => {
  const dir = makeLot(t, 5);
  const first = ask(dir).cleanBreak;
  assert.equal(first.signal, true);
  assert.equal(first.point, 5);
  assert.equal(first.mode, 'nhac');
  assert.match(run(['kiem-ke-tiep', dir]).stdout, /mốc nghỉ sạch 5/);
  assert.equal(run(['ghi-moc-nghi', dir]).code, 0);
  assert.equal(JSON.parse(marksText(dir)).cleanBreakAt, 5);
  assert.equal(ask(dir).cleanBreak.signal, false);
  const before = marksText(dir);
  const again = run(['ghi-moc-nghi', dir]);
  assert.equal(again.code, 0);
  assert.equal(marksText(dir), before);
});

test('chế độ lấy từ cấu hình của repo', (t) => {
  const dir = makeLot(t, 5);
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-moc-nghi-cfg-'));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.mkdirSync(path.join(repo, '.claude'));
  fs.writeFileSync(path.join(repo, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', cleanBreakEvery: 3, cleanBreakMode: 'dung' }));
  const s = ask(dir, '--repo', repo).cleanBreak;
  assert.equal(s.mode, 'dung');
  assert.equal(s.point, 3);
});

test('chưa đủ ticket đạt: ghi-moc-nghi thoát 0 và tệp mốc không đổi', (t) => {
  const dir = makeLot(t, 4);
  const before = marksText(dir);
  assert.equal(run(['ghi-moc-nghi', dir]).code, 0);
  assert.equal(marksText(dir), before);
});

test('bỏ lỡ lượt hỏi: 7 ticket đạt, ghi nhận mốc 5', (t) => {
  const dir = makeLot(t, 7);
  assert.equal(ask(dir).cleanBreak.point, 5);
  run(['ghi-moc-nghi', dir]);
  assert.equal(JSON.parse(marksText(dir)).cleanBreakAt, 5);
});

test('tệp mốc hỏng: kiem-ke-tiep và ghi-moc-nghi thoát 2', (t) => {
  const dir = makeLot(t, 5);
  fs.writeFileSync(path.join(dir, MARKS_FILE), '{hỏng');
  assert.equal(run(['kiem-ke-tiep', dir]).code, 2);
  assert.equal(run(['ghi-moc-nghi', dir]).code, 2);
});

test('tệp mốc cũ không có cleanBreakAt vẫn đọc được; giá trị sai bị từ chối', () => {
  assert.equal(parseMarks('{"fullChecks":[]}').ok, true);
  assert.equal(parseMarks('{"cleanBreakAt":-1}').ok, false);
  assert.equal(parseMarks('{"cleanBreakAt":5}').marks.cleanBreakAt, 5);
});
