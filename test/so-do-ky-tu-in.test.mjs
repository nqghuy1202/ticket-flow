// Số đo ký tự công cụ in ra: hàm thuần (dòng nhật ký, gom phiên, trung bình) và công cụ thật trên lô tạm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { MARKS_FILE } from '../lib/tickets/index.mjs';
import { CHARS_LOG_FILE, formatCharSessions, parseCharLog, passLine, printLine, sessionLine, summarizeSessions } from '../lib/tickets/ky-tu-in.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const run = (args) => {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
};

const build = (...parts) => parts.join('');

test('một phiên 182.000 ký tự, 6 ticket đạt: trung bình 30.333 và đúng dòng của ví dụ', () => {
  const text = build(
    sessionLine(1),
    printLine({ at: 2, command: 'kiem', chars: 100000 }),
    printLine({ at: 3, command: 'tong-hop', chars: 82000 }),
    ...[4, 5, 6, 7, 8, 9].map((at) => passLine(at)),
  );
  const sessions = summarizeSessions(parseCharLog(text));
  assert.deepEqual(sessions, [{ session: 1, chars: 182000, passed: 6, average: 30333 }]);
  assert.deepEqual(formatCharSessions(sessions), ['Phiên 1: công cụ in 182.000 ký tự cho phiên chính, 6 ticket đạt, trung bình 30.333 ký tự mỗi ticket']);
});

test('hai phiên: hai dòng', () => {
  const text = build(sessionLine(1), printLine({ at: 1, command: 'a', chars: 10 }), passLine(2), sessionLine(3), printLine({ at: 3, command: 'b', chars: 20 }), passLine(4), passLine(5));
  const sessions = summarizeSessions(parseCharLog(text));
  assert.equal(sessions.length, 2);
  assert.deepEqual(sessions.map((s) => [s.chars, s.passed, s.average]), [[10, 1, 10], [20, 2, 10]]);
  assert.equal(formatCharSessions(sessions).length, 2);
});

test('phiên không có ticket đạt: không có trung bình', () => {
  const sessions = summarizeSessions(parseCharLog(build(sessionLine(1), printLine({ at: 1, command: 'a', chars: 5 }))));
  assert.equal(sessions[0].average, null);
  assert.doesNotMatch(formatCharSessions(sessions)[0], /trung bình \d/);
});

test('dòng hỏng bị bỏ qua', () => {
  const text = `${sessionLine(1)}khong phai json\n{"at":1,"event":"in","command":"a","chars":"x"}\n{"event":"dat"}\n\n${printLine({ at: 2, command: 'a', chars: 7 })}`;
  assert.deepEqual(summarizeSessions(parseCharLog(text)), [{ session: 1, chars: 7, passed: 0, average: null }]);
});

// ---------- Công cụ thật ----------

const ticket = (n, status) => `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** ${status}\n\n- [ ] một\n`;
function makeLot(t, withMarks) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-ky-tu-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, '01-x.md'), ticket('01', 'dang-chay'));
  if (withMarks) fs.writeFileSync(path.join(dir, MARKS_FILE), JSON.stringify({ startedAt: 100 }));
  return dir;
}
const logOf = (dir) => parseCharLog(fs.readFileSync(path.join(dir, CHARS_LOG_FILE), 'utf8'));

test('lô chưa có tệp mốc: lệnh con không sinh nhật ký ký tự', (t) => {
  const dir = makeLot(t, false);
  assert.equal(run(['kiem', dir]).code, 0);
  assert.equal(fs.existsSync(path.join(dir, CHARS_LOG_FILE)), false);
});

test('lô đã có tệp mốc: mỗi lệnh con thêm một dòng với số ký tự bằng độ dài đầu ra; bat-dau-phien mở phiên', (t) => {
  const dir = makeLot(t, true);
  const a = run(['kiem', dir]);
  const b = run(['kiem-ke-tiep', dir]);
  const entries = logOf(dir);
  assert.deepEqual(entries.map((e) => [e.event, e.command, e.chars]), [['in', 'kiem', a.stdout.length], ['in', 'kiem-ke-tiep', b.stdout.length]]);
  const c = run(['bat-dau-phien', dir, '--gio', '200']);
  const after = logOf(dir);
  assert.deepEqual(after.slice(2).map((e) => e.event), ['phien', 'in']);
  assert.equal(after.at(-1).chars, c.stdout.length);
});

test('ghi trạng thái dat thêm dấu đạt; tong-hop in dòng phiên', (t) => {
  const dir = makeLot(t, true);
  run(['bat-dau-phien', dir, '--gio', '200']);
  const file = path.join(dir, '01-x.md');
  const g = run(['ghi', file, '--trang-thai', 'dat']);
  assert.equal(g.code, 0, g.stderr);
  assert.equal(logOf(dir).filter((e) => e.event === 'dat').length, 1);
  const s = run(['tong-hop', dir]);
  assert.equal(s.code, 0, s.stderr);
  assert.match(s.stdout, /Phiên 1: công cụ in [\d.]+ ký tự cho phiên chính, 1 ticket đạt, trung bình [\d.]+ ký tự mỗi ticket/);
  const j = JSON.parse(run(['tong-hop', dir, '--json']).stdout);
  assert.equal(j.charSessions[0].passed, 1);
});

test('tong-hop lô không có nhật ký: không dòng phiên', (t) => {
  const dir = makeLot(t, false);
  const s = run(['tong-hop', dir]);
  assert.equal(s.code, 0);
  assert.doesNotMatch(s.stdout, /Phiên \d/);
});

test('lỗi ghi nhật ký (đường dẫn nhật ký là thư mục) không đổi mã thoát của lệnh con', (t) => {
  const dir = makeLot(t, true);
  fs.mkdirSync(path.join(dir, CHARS_LOG_FILE));
  const r = run(['kiem', dir]);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /01/);
});

test('nhiều tiến trình cùng thêm dòng nhật ký: đúng N dòng trọn vẹn, tổng ký tự bằng tổng độ dài đầu ra', async (t) => {
  const dir = makeLot(t, true);
  const N = 16;
  const runs = Array.from({ length: N }, () => new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, 'kiem', dir], { cwd: os.tmpdir() });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.on('close', (code) => resolve({ code, out }));
  }));
  const results = await Promise.all(runs);
  assert.ok(results.every((r) => r.code === 0));
  const raw = fs.readFileSync(path.join(dir, CHARS_LOG_FILE), 'utf8');
  const lines = raw.split('\n').filter((l) => l !== '');
  assert.equal(lines.length, N);
  for (const l of lines) assert.doesNotThrow(() => JSON.parse(l));
  const entries = parseCharLog(raw);
  assert.equal(entries.filter((e) => e.event === 'in').length, N);
  assert.equal(entries.reduce((n, e) => n + e.chars, 0), results.reduce((n, r) => n + r.out.length, 0));
});
