// Kiểm đầy đủ sau gộp: hàm quyết định việc kiểm kế tiếp (thuần), lệnh con kiem-ke-tiep, lệnh bat-dau-kiem / ket-thuc-kiem
// lưu điểm kiểm và ticket được phủ, lệnh lo-xanh từ chối khi còn ticket chưa được phủ, cấu hình fullCheckTiming.
// Chạy công cụ bằng Node trên thư mục lô tạm, giờ truyền cố định; không mạng, không git.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { MARKS_FILE, TIMELINE_FILE } from '../lib/tickets/index.mjs';
import { greenCoverage, nextCheck } from '../lib/tickets/kiem-sau-gop.mjs';
import { DEFAULTS, formatConfig } from '../lib/config/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

// ---------- Hàm thuần ----------

const m = (ticket) => ({ ticket, commit: `c${ticket}` });
const MERGES = [m(2), m(3), m(4)];
const run1 = (result, tickets, merged, commit) => ({ result, tickets, merged, commit });
const next = (over) => nextCheck({ merges: MERGES, checks: [], timing: 'moi-dot', ...over });

test('chưa ticket nào gộp: không có gì để kiểm', () => {
  assert.equal(nextCheck({ merges: [], checks: [], timing: 'moi-dot' }).kind, 'khong-co-gi');
});

test('lượt đang chạy: không có gì để kiểm, nêu lượt đang chạy', () => {
  const r = next({ running: { tickets: [2] } });
  assert.equal(r.kind, 'khong-co-gi');
  assert.equal(r.running, true);
  assert.deepEqual(r.tickets, [2]);
});

test('ví dụ chốt 1: 02 xanh, 03 và 04 gộp trong lúc kiểm thì việc kế tiếp là kiểm nhóm 03 và 04 ở trạng thái mới nhất', () => {
  const r = next({ checks: [run1('xanh', [2], 1, 'c2')] });
  assert.equal(r.kind, 'kiem-nhom');
  assert.deepEqual(r.tickets, [3, 4]);
  assert.equal(r.point, null);
});

test('mọi ticket đã gộp nằm trong lượt xanh: không có gì để kiểm', () => {
  assert.equal(next({ checks: [run1('xanh', [2, 3, 4], 3, 'c4')] }).kind, 'khong-co-gi');
});

const groupRed = run1('do', [3, 4], 3, 'c4');
const base = run1('xanh', [2], 1, 'c2');

test('ví dụ chốt 2: nhóm 03 và 04 đỏ thì kiểm điểm gộp của 03', () => {
  const r = next({ checks: [base, groupRed] });
  assert.equal(r.kind, 'tim-thu-pham');
  assert.equal(r.point, 'c3');
  assert.deepEqual(r.tickets, [3]);
});

test('nhóm hai đỏ, điểm gộp ticket đầu đỏ: thủ phạm là ticket đầu', () => {
  const r = next({ checks: [base, groupRed, run1('do', [3], 3, 'c3')] });
  assert.equal(r.kind, 'da-co-thu-pham');
  assert.equal(r.culprit, 3);
});

test('nhóm hai đỏ, điểm gộp ticket đầu xanh: thủ phạm là ticket sau, không cần kiểm thêm', () => {
  const r = next({ checks: [base, groupRed, run1('xanh', [3], 3, 'c3')] });
  assert.equal(r.kind, 'da-co-thu-pham');
  assert.equal(r.culprit, 4);
});

test('nhóm ba ticket đỏ, hai điểm gộp đầu xanh: thủ phạm là ticket thứ ba', () => {
  const merges = [m(1), m(2), m(3)];
  const checks = [run1('do', [1, 2, 3], 3, 'c3'), run1('xanh', [1], 3, 'c1'), run1('xanh', [2], 3, 'c2')];
  const r = nextCheck({ merges, checks, timing: 'moi-dot' });
  assert.equal(r.culprit, 3);
  // Mới xanh được điểm đầu: kế tiếp là điểm gộp của ticket thứ hai.
  const mid = nextCheck({ merges, checks: checks.slice(0, 2), timing: 'moi-dot' });
  assert.equal(mid.kind, 'tim-thu-pham');
  assert.equal(mid.point, 'c2');
});

test('mọi điểm gộp của nhóm xanh mà trạng thái nhóm đỏ: không tìm ra thủ phạm trong nhóm', () => {
  const merges = [m(3), m(4)];
  const checks = [run1('do', [3, 4], 2, 'dau-nhanh-khac'), run1('xanh', [3], 2, 'c3'), run1('xanh', [4], 2, 'c4')];
  const r = nextCheck({ merges, checks, timing: 'moi-dot' });
  assert.equal(r.kind, 'da-co-thu-pham');
  assert.equal(r.culprit, null);
  assert.match(r.reason, /không tìm ra thủ phạm/);
});

test('nhóm một ticket đỏ: ticket đó là thủ phạm ngay', () => {
  const r = nextCheck({ merges: [m(2)], checks: [run1('do', [2], 1, 'dau-nhanh')], timing: 'moi-dot' });
  assert.equal(r.kind, 'da-co-thu-pham');
  assert.equal(r.culprit, 2);
});

test('thủ phạm sửa và gộp lại: lần gộp mới là mục mới chưa được phủ, kế tiếp là kiểm nhóm gồm nó và các ticket chưa phủ', () => {
  const merges = [m(2), m(3), m(4), { ticket: 4, commit: 'c4b' }, m(5)];
  const checks = [base, groupRed, run1('xanh', [3], 3, 'c3')];
  const r = nextCheck({ merges, checks, timing: 'moi-dot' });
  assert.equal(r.kind, 'kiem-nhom');
  assert.deepEqual(r.tickets, [4, 5]);
});

test('cuoi-lo: còn ticket cho agent chưa gộp thì không có gì để kiểm; gộp đủ thì kiểm nhóm; moi-dot kiểm ngay', () => {
  const some = { merges: [m(2), m(3)], checks: [] };
  assert.equal(nextCheck({ ...some, timing: 'cuoi-lo', agentTickets: [2, 3, 4] }).kind, 'khong-co-gi');
  assert.equal(nextCheck({ ...some, timing: 'moi-dot', agentTickets: [2, 3, 4] }).kind, 'kiem-nhom');
  const all = nextCheck({ ...some, timing: 'cuoi-lo', agentTickets: [2, 3] });
  assert.equal(all.kind, 'kiem-nhom');
  assert.deepEqual(all.tickets, [2, 3]);
});

test('hàm không sửa đầu vào và cho cùng kết quả khi gọi lại', () => {
  const input = { merges: MERGES, checks: [base, groupRed], timing: 'moi-dot' };
  const copy = structuredClone(input);
  assert.deepEqual(nextCheck(input), nextCheck(input));
  assert.deepEqual(input, copy);
});

test('greenCoverage: lô cũ không có thông tin phủ không bị chặn; ticket chưa phủ xanh hay lượt gần nhất đỏ thì bị nêu', () => {
  assert.deepEqual(greenCoverage({ merges: [], checks: [{ seconds: 1, result: 'do' }] }), { legacy: true, uncovered: [], latestRed: false });
  assert.deepEqual(greenCoverage({ merges: MERGES, checks: [] }).uncovered, [2, 3, 4]);
  assert.deepEqual(greenCoverage({ merges: MERGES, checks: [{ seconds: 1, result: 'xanh' }] }).uncovered, [2, 3, 4]);
  assert.deepEqual(greenCoverage({ merges: MERGES, checks: [base] }).uncovered, [3, 4]);
  assert.equal(greenCoverage({ merges: MERGES, checks: [run1('xanh', [2, 3, 4], 3, 'c4')] }).uncovered.length, 0);
  assert.equal(greenCoverage({ merges: MERGES, checks: [run1('xanh', [2, 3, 4], 3, 'c4'), groupRed] }).latestRed, true);
});

// ---------- Lệnh ----------

const ticketFile = (n) => `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** dang-chay\n\n- [ ] một\n`;
function makeLot(t, numbers = ['02', '03', '04'], marks) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-kiem-sau-gop-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const n of numbers) fs.writeFileSync(path.join(dir, `${n}-x.md`), ticketFile(n));
  if (marks) fs.writeFileSync(path.join(dir, MARKS_FILE), JSON.stringify(marks));
  return dir;
}
const readMarks = (dir) => JSON.parse(fs.readFileSync(path.join(dir, MARKS_FILE), 'utf8'));
const hasFile = (dir, name) => fs.existsSync(path.join(dir, name));
const ask = (dir, ...extra) => {
  const r = run(['kiem-ke-tiep', dir, '--json', ...extra]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  return JSON.parse(r.stdout);
};
const MERGED = { merges: [m(2), m(3), m(4)] };

test('kịch bản: hỏi, 02 xanh, nhóm 03 04 đỏ, điểm gộp 03 xanh: không có gì, kiểm nhóm, kiểm điểm 03, thủ phạm 04', (t) => {
  const dir = makeLot(t, undefined, MERGED);
  assert.equal(run(['bat-dau-kiem', dir, '--diem-kiem', 'c2', '--phu', '2', '--gio', '100']).code, 0);
  const a = ask(dir);
  assert.equal(a.kind, 'khong-co-gi');
  assert.equal(run(['ket-thuc-kiem', dir, '--ket-qua', 'xanh', '--gio', '160']).code, 0);
  const b = ask(dir);
  assert.equal(b.kind, 'kiem-nhom');
  assert.deepEqual(b.tickets, [3, 4]);
  assert.equal(run(['bat-dau-kiem', dir, '--diem-kiem', 'c4', '--phu', '3,4', '--gio', '200']).code, 0);
  assert.equal(run(['ket-thuc-kiem', dir, '--ket-qua', 'do', '--gio', '230']).code, 0);
  const c = ask(dir);
  assert.equal(c.kind, 'tim-thu-pham');
  assert.equal(c.point, 'c3');
  assert.equal(run(['bat-dau-kiem', dir, '--diem-kiem', 'c3', '--phu', '3', '--gio', '300']).code, 0);
  assert.equal(run(['ket-thuc-kiem', dir, '--ket-qua', 'xanh', '--gio', '320']).code, 0);
  const d = ask(dir);
  assert.equal(d.kind, 'da-co-thu-pham');
  assert.equal(d.culprit, 4);
  const text = run(['kiem-ke-tiep', dir]);
  assert.equal(text.code, 0);
  assert.match(text.stdout, /thủ phạm: ticket 4/);
});

test('bat-dau-kiem lưu điểm kiểm và ticket được phủ cùng lượt; ket-thuc-kiem chuyển chúng vào lượt đã ghi', (t) => {
  const dir = makeLot(t, undefined, MERGED);
  assert.equal(run(['bat-dau-kiem', dir, '--diem-kiem', 'abc123', '--phu', '2,3', '--gio', '100']).code, 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, TIMELINE_FILE), 'utf8')).fullCheckOpen, { commit: 'abc123', tickets: [2, 3], merged: 3 });
  assert.equal(run(['ket-thuc-kiem', dir, '--ket-qua', 'xanh', '--gio', '190']).code, 0);
  assert.deepEqual(readMarks(dir).fullChecks, [{ seconds: 90, result: 'xanh', commit: 'abc123', tickets: [2, 3], merged: 3 }]);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, TIMELINE_FILE), 'utf8')).fullCheckOpen, undefined);
});

test('gọi theo cách cũ (không điểm kiểm, không ticket) vẫn chạy như trước', (t) => {
  const dir = makeLot(t);
  assert.equal(run(['bat-dau-kiem', dir, '--gio', '100']).code, 0);
  assert.equal(run(['ket-thuc-kiem', dir, '--ket-qua', 'do', '--gio', '130']).code, 0);
  assert.deepEqual(readMarks(dir).fullChecks, [{ seconds: 30, result: 'do' }]);
});

test('danh sách ticket có số không thuộc lô: thoát 2 và không ghi gì (cả lúc bắt đầu lẫn lúc kết thúc)', (t) => {
  const dir = makeLot(t);
  const bad = run(['bat-dau-kiem', dir, '--phu', '2,9', '--gio', '100']);
  assert.equal(bad.code, 2, bad.stdout + bad.stderr);
  assert.match(bad.stderr, /9/);
  assert.equal(hasFile(dir, TIMELINE_FILE), false);
  assert.equal(run(['bat-dau-kiem', dir, '--phu', 'a,b', '--gio', '100']).code, 2);
  assert.equal(run(['bat-dau-kiem', dir, '--gio', '100']).code, 0);
  const before = fs.readFileSync(path.join(dir, TIMELINE_FILE), 'utf8');
  assert.equal(run(['ket-thuc-kiem', dir, '--ket-qua', 'xanh', '--phu', '9', '--gio', '150']).code, 2);
  assert.equal(fs.readFileSync(path.join(dir, TIMELINE_FILE), 'utf8'), before);
  assert.equal(hasFile(dir, MARKS_FILE), false);
});

test('gửi lặp bắt đầu khi lượt trước chưa kết thúc: thoát 2, không ghi gì', (t) => {
  const dir = makeLot(t);
  assert.equal(run(['bat-dau-kiem', dir, '--phu', '2', '--diem-kiem', 'c2', '--gio', '100']).code, 0);
  const before = fs.readFileSync(path.join(dir, TIMELINE_FILE), 'utf8');
  const again = run(['bat-dau-kiem', dir, '--phu', '3', '--diem-kiem', 'c3', '--gio', '120']);
  assert.equal(again.code, 2);
  assert.equal(fs.readFileSync(path.join(dir, TIMELINE_FILE), 'utf8'), before);
});

test('tệp mốc hỏng: kiem-ke-tiep và các lệnh ghi thoát 2, không ghi đè', (t) => {
  const dir = makeLot(t);
  fs.writeFileSync(path.join(dir, MARKS_FILE), '{hỏng');
  for (const args of [['kiem-ke-tiep', dir], ['bat-dau-kiem', dir, '--gio', '1'], ['lo-xanh', dir, '--gio', '1']]) {
    assert.equal(run(args).code, 2, args[0]);
  }
  assert.equal(fs.readFileSync(path.join(dir, MARKS_FILE), 'utf8'), '{hỏng');
});

test('cuoi-lo trong cấu hình: kiem-ke-tiep chỉ trả kiểm nhóm khi mọi ticket cho agent đã gộp', (t) => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-kiem-cfg-'));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.mkdirSync(path.join(repo, '.claude'));
  fs.writeFileSync(path.join(repo, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', fullCheckTiming: 'cuoi-lo' }));
  const partial = makeLot(t, undefined, { merges: [m(2), m(3)] });
  const waiting = ask(partial, '--repo', repo);
  assert.equal(waiting.kind, 'khong-co-gi');
  assert.equal(waiting.timing, 'cuoi-lo');
  assert.equal(ask(partial).kind, 'kiem-nhom'); // không --repo: mặc định moi-dot
  const full = makeLot(t, undefined, MERGED);
  assert.deepEqual(ask(full, '--repo', repo).tickets, [2, 3, 4]);
});

test('lo-xanh từ chối và nêu số ticket khi còn ticket đã gộp chưa nằm trong lượt xanh; phủ đủ xanh thì ghi được', (t) => {
  const dir = makeLot(t, undefined, { ...MERGED, fullChecks: [{ seconds: 5, result: 'xanh', commit: 'c2', tickets: [2], merged: 1 }] });
  const before = fs.readFileSync(path.join(dir, MARKS_FILE), 'utf8');
  const refused = run(['lo-xanh', dir, '--gio', '500']);
  assert.equal(refused.code, 2);
  assert.match(refused.stderr, /3, 4/);
  assert.equal(fs.readFileSync(path.join(dir, MARKS_FILE), 'utf8'), before);
  const done = makeLot(t, undefined, { ...MERGED, fullChecks: [{ seconds: 5, result: 'xanh', commit: 'c4', tickets: [2, 3, 4], merged: 3 }] });
  assert.equal(run(['lo-xanh', done, '--gio', '500']).code, 0);
  assert.equal(readMarks(done).greenAt, 500);
});

test('lo-xanh từ chối khi lượt gần nhất phủ trạng thái hiện tại bị đỏ', (t) => {
  const dir = makeLot(t, undefined, {
    ...MERGED,
    fullChecks: [
      { seconds: 5, result: 'xanh', commit: 'c4', tickets: [2, 3, 4], merged: 3 },
      { seconds: 5, result: 'do', commit: 'c4', tickets: [3, 4], merged: 3 },
    ],
  });
  const r = run(['lo-xanh', dir, '--gio', '500']);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /đỏ/);
});

test('lo-xanh từ chối khi lô đã có mục gộp mà chưa lượt xanh nào phủ (không lượt kiểm, hay chỉ lượt kiểm cũ)', (t) => {
  for (const extra of [{}, { fullChecks: [{ seconds: 5, result: 'xanh' }] }]) {
    const dir = makeLot(t, undefined, { ...MERGED, ...extra });
    const before = fs.readFileSync(path.join(dir, MARKS_FILE), 'utf8');
    const r = run(['lo-xanh', dir, '--gio', '500']);
    assert.equal(r.code, 2);
    assert.match(r.stderr, /2, 3, 4/);
    assert.equal(fs.readFileSync(path.join(dir, MARKS_FILE), 'utf8'), before);
  }
});

test('lô cũ không có mục gộp và không thông tin phủ: lo-xanh ghi được như trước', (t) => {
  const dir = makeLot(t, undefined, { fullChecks: [{ seconds: 5, result: 'xanh' }] });
  assert.equal(run(['lo-xanh', dir, '--gio', '500']).code, 0);
  const none = makeLot(t);
  assert.equal(run(['lo-xanh', none, '--gio', '500']).code, 0);
});

// ---------- Cấu hình ----------

test('hiện cấu hình: trường fullCheckTiming không còn dòng chú "không còn tác dụng", hai giá trị vẫn hợp lệ', () => {
  for (const value of ['moi-dot', 'cuoi-lo']) {
    const out = formatConfig({ ...DEFAULTS, fullCheckTiming: value }, { fullCheckTiming: value });
    const line = out.split('\n').find((l) => l.startsWith('fullCheckTiming:'));
    assert.equal(line, `fullCheckTiming: "${value}"`);
  }
});
