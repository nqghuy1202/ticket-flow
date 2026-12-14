// Số đo của lượt agent (lượt gọi công cụ, token, commit, giây hook): lệnh-con ghi-luot cộng dồn vào tệp số đo, lệnh ghi viết tổng vào
// mục kết quả, giay-chang đọc lại, tong-hop in trung vị và tổng; lô cũ không có số vẫn tổng hợp được. Chạy công cụ thật trên thư mục lô tạm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { TIMELINE_FILE, readTurnMetrics } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const ticketFile = (n) => `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** dang-chay\n\n- [ ] một\n`;

function makeBatch(t, count = 2) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-so-do-luot-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (let i = 1; i <= count; i++) fs.writeFileSync(path.join(dir, `0${i}-t.md`), ticketFile(`0${i}`));
  return dir;
}

const ok = (r) => assert.equal(r.code, 0, r.stdout + r.stderr);
const read = (dir, name) => fs.readFileSync(path.join(dir, name), 'utf8');
const snapshot = (dir) => Object.fromEntries(fs.readdirSync(dir).map((n) => [n, read(dir, n)]));
const luot = (dir, ticket, ...args) => run(['ghi-luot', dir, '--ticket', String(ticket), ...args]);
const json = (r) => JSON.parse(r.stdout);

/** Ca xấu: thoát 2, không ghi (lô y nguyên), thông báo chứa `needle`. */
function rejects(t, args, needle, { setup } = {}) {
  const dir = makeBatch(t);
  setup?.(dir);
  const before = snapshot(dir);
  const r = run(['ghi-luot', dir, ...args]);
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.ok(r.stderr.includes(needle), r.stderr);
  assert.deepEqual(snapshot(dir), before, 'không được ghi gì');
}

// ---------------------------------------------------------------------------
// Tiêu chí 1: ghi-luot cộng dồn bốn số; ca xấu thoát 2 không ghi.

test('ghi-luot cộng dồn bốn số của nhiều lượt và đọc lại bằng giay-chang (text và --json)', (t) => {
  const dir = makeBatch(t);
  ok(luot(dir, 1, '--goi-cong-cu', '120', '--token', '900000', '--commit', '1', '--giay-hook', '8'));
  ok(luot(dir, 1, '--goi-cong-cu', '20', '--token', '150000'));
  const last = luot(dir, 1, '--goi-cong-cu', '30', '--token', '200000', '--commit', '1', '--giay-hook', '6', '--json');
  ok(last);
  assert.deepEqual(json(last).turns, { toolCalls: 170, tokens: 1250000, commits: 2, hookSeconds: 14, testRuns: null, typecheckRuns: null });
  const timeline = JSON.parse(read(dir, TIMELINE_FILE));
  assert.deepEqual(timeline.tickets['1'].turns, { toolCalls: 170, tokens: 1250000, commits: 2, hookSeconds: 14 });
  const read1 = run(['giay-chang', dir, '--ticket', '1', '--json']);
  ok(read1);
  assert.deepEqual(json(read1).turns, { toolCalls: 170, tokens: 1250000, commits: 2, hookSeconds: 14, testRuns: null, typecheckRuns: null });
  const text = run(['giay-chang', dir, '--ticket', '1']).stdout;
  assert.match(text, /lượt gọi công cụ 170, token 1250000, commit 2, giây hook 14/);
});

test('ghi-luot: số nào chưa có lần ghi nào vẫn là null (chưa có), không phải 0', (t) => {
  const dir = makeBatch(t);
  ok(luot(dir, 1, '--token', '5'));
  const r = run(['giay-chang', dir, '--ticket', '1', '--json']);
  assert.deepEqual(json(r).turns, { toolCalls: null, tokens: 5, commits: null, hookSeconds: null, testRuns: null, typecheckRuns: null });
  assert.match(run(['giay-chang', dir, '--ticket', '1']).stdout, /lượt gọi công cụ chưa có, token 5, commit chưa có, giây hook chưa có/);
  // Ticket khác chưa ghi gì: cả bốn là null.
  assert.deepEqual(json(run(['giay-chang', dir, '--ticket', '2', '--json'])).turns, { toolCalls: null, tokens: null, commits: null, hookSeconds: null, testRuns: null, typecheckRuns: null });
});

test('ghi-luot: số rất lớn (token hàng triệu, hàng tỉ) ghi và cộng đúng, không làm tròn', (t) => {
  const dir = makeBatch(t);
  ok(luot(dir, 1, '--token', '4000000000'));
  const r = luot(dir, 1, '--token', '3000000001', '--json');
  ok(r);
  assert.equal(json(r).turns.tokens, 7000000001);
});

test('ghi-luot: gọi lặp cùng lượt thì cộng hai lần', (t) => {
  const dir = makeBatch(t);
  ok(luot(dir, 1, '--commit', '1'));
  ok(luot(dir, 1, '--commit', '1'));
  assert.equal(json(run(['giay-chang', dir, '--ticket', '1', '--json'])).turns.commits, 2);
});

for (const [label, value] of [['số âm', '-5'], ['số thập phân', '1.5'], ['không phải số', 'abc'], ['rỗng', '']]) {
  test(`ghi-luot: ${label} thoát 2, nêu tên tham số, không ghi`, (t) => {
    rejects(t, ['--ticket', '1', '--token', `${value}`], '--token');
  });
}

test('ghi-luot: số âm của tham số khác nêu đúng tên tham số đó', (t) => {
  rejects(t, ['--ticket', '1', '--giay-hook', '5', '--commit', '-1'], '--commit');
});

test('ghi-luot: không truyền số nào thoát 2, không ghi', (t) => {
  rejects(t, ['--ticket', '1'], 'không có số nào');
});

test('ghi-luot: ticket không có trong lô hay thiếu --ticket thoát 2, không ghi', (t) => {
  rejects(t, ['--ticket', '9', '--token', '5'], 'ticket không có trong lô');
  rejects(t, ['--token', '5'], '--ticket');
});

test('ghi-luot: tệp số đo hỏng thì thoát 2 và không ghi đè', (t) => {
  rejects(t, ['--ticket', '1', '--token', '5'], 'không ghi đè', { setup: (dir) => fs.writeFileSync(path.join(dir, TIMELINE_FILE), '{hỏng') });
});

test('ghi-luot: tổng cộng dồn vượt số nguyên an toàn thì thoát 2, không ghi', (t) => {
  const dir = makeBatch(t);
  ok(luot(dir, 1, '--token', String(Number.MAX_SAFE_INTEGER)));
  const before = snapshot(dir);
  const r = luot(dir, 1, '--token', '1');
  assert.equal(r.code, 2);
  assert.deepEqual(snapshot(dir), before);
});

// ---------------------------------------------------------------------------
// Tiêu chí 2: lệnh ghi kết quả ghi tổng vào mục kết quả; số không có lần ghi nào hiện "chưa có".

test('ghi ghi tổng bốn số vào mục kết quả (kịch bản hai lượt thực hiện, một review, một sửa lại)', (t) => {
  const dir = makeBatch(t);
  ok(luot(dir, 1, '--goi-cong-cu', '120', '--token', '900000', '--commit', '1', '--giay-hook', '8'));
  ok(luot(dir, 1, '--goi-cong-cu', '20', '--token', '150000'));
  ok(luot(dir, 1, '--goi-cong-cu', '30', '--token', '200000', '--commit', '1', '--giay-hook', '6'));
  const r = run(['ghi', path.join(dir, '01-t.md'), '--trang-thai', 'dat', '--json']);
  ok(r);
  const content = read(dir, '01-t.md');
  assert.ok(content.includes('- Số đo lượt agent: lượt gọi công cụ 170, token 1250000, commit 2, giây hook 14'), content);
  assert.deepEqual(readTurnMetrics(content), { toolCalls: 170, tokens: 1250000, commits: 2, hookSeconds: 14, testRuns: null, typecheckRuns: null });
  assert.deepEqual(json(r).turns, { toolCalls: 170, tokens: 1250000, commits: 2, hookSeconds: 14 });
});

test('ghi: số không có lần ghi nào hiện "chưa có" trong mục kết quả', (t) => {
  const dir = makeBatch(t);
  ok(luot(dir, 1, '--token', '7'));
  ok(run(['ghi', path.join(dir, '01-t.md'), '--trang-thai', 'dat']));
  const content = read(dir, '01-t.md');
  assert.ok(content.includes('- Số đo lượt agent: lượt gọi công cụ chưa có, token 7, commit chưa có, giây hook chưa có'), content);
  assert.deepEqual(readTurnMetrics(content), { toolCalls: null, tokens: 7, commits: null, hookSeconds: null, testRuns: null, typecheckRuns: null });
});

test('ghi: ticket không có lần ghi lượt nào thì mục kết quả không có dòng số đo lượt và đọc ra bốn null', (t) => {
  const dir = makeBatch(t);
  ok(run(['ghi', path.join(dir, '01-t.md'), '--trang-thai', 'dat']));
  const content = read(dir, '01-t.md');
  assert.ok(!content.includes('Số đo lượt agent'), content);
  assert.deepEqual(readTurnMetrics(content), { toolCalls: null, tokens: null, commits: null, hookSeconds: null, testRuns: null, typecheckRuns: null });
});

// ---------------------------------------------------------------------------
// Tiêu chí 3: tong-hop in trung vị và tổng từng số trên các ticket có số, cùng số ticket có số.

function finishWith(dir, number, turnArgs) {
  if (turnArgs) ok(luot(dir, number, ...turnArgs));
  ok(run(['ghi', path.join(dir, `0${number}-t.md`), '--trang-thai', 'dat']));
}

test('tong-hop in trung vị, tổng và số ticket có số của từng số; ticket không có số bị bỏ ra', (t) => {
  const dir = makeBatch(t, 3);
  finishWith(dir, 1, ['--goi-cong-cu', '100', '--token', '1000000', '--commit', '1']);
  finishWith(dir, 2, ['--goi-cong-cu', '300', '--token', '3000000', '--giay-hook', '10']);
  finishWith(dir, 3, null);
  const r = run(['tong-hop', dir, '--json']);
  ok(r);
  const { turns } = json(r);
  assert.deepEqual(turns.toolCalls, { count: 2, median: 200, total: 400 });
  assert.deepEqual(turns.tokens, { count: 2, median: 2000000, total: 4000000 });
  assert.deepEqual(turns.commits, { count: 1, median: 1, total: 1 });
  assert.deepEqual(turns.hookSeconds, { count: 1, median: 10, total: 10 });
  const text = run(['tong-hop', dir]).stdout;
  assert.match(text, /lượt gọi công cụ: trung vị 200, tổng 400 \(2 ticket có số\)/);
  assert.match(text, /token: trung vị 2\.000\.000, tổng 4\.000\.000 \(2 ticket có số\)/);
  assert.match(text, /giây hook: trung vị 10, tổng 10 \(1 ticket có số\)/);
});

test('tong-hop: trung vị của số ticket chẵn là trung bình hai giá trị giữa; số lớn in không làm tròn, có dấu ngăn hàng nghìn', (t) => {
  const dir = makeBatch(t);
  finishWith(dir, 1, ['--token', '5000000001']);
  finishWith(dir, 2, ['--token', '3']);
  const text = run(['tong-hop', dir]).stdout;
  assert.match(text, /token: trung vị 2\.500\.000\.002, tổng 5\.000\.000\.004 \(2 ticket có số\)/);
});

// ---------------------------------------------------------------------------
// Tiêu chí 4: lô cũ không có bốn số vẫn tổng hợp được, hiện "chưa có", không lỗi.

test('lô cũ (không tệp số đo, mục kết quả không có số đo lượt) vẫn tổng hợp: chưa có, thoát 0', (t) => {
  const dir = makeBatch(t);
  fs.writeFileSync(
    path.join(dir, '01-t.md'),
    `${ticketFile('01').replace('dang-chay', 'dat')}\n## Kết quả\n\n- Trạng thái: dat\n- Thời gian (giây): thực hiện 100, tổng 100\n`,
  );
  const r = run(['tong-hop', dir, '--json']);
  ok(r);
  const out = json(r);
  for (const key of ['toolCalls', 'tokens', 'commits', 'hookSeconds', 'testRuns', 'typecheckRuns']) assert.deepEqual(out.turns[key], { count: 0, median: null, total: null });
  assert.equal(out.summary.finished, 1);
  const text = run(['tong-hop', dir]).stdout;
  assert.match(text, /Số đo lượt agent, lượt gọi công cụ: chưa có\./);
  assert.match(text, /Số đo lượt agent, token: chưa có\./);
  assert.match(text, /Số đo lượt agent, giây hook: chưa có\./);
});

test('lô cũ: giay-chang vẫn chạy, số đo lượt là chưa ghi', (t) => {
  const dir = makeBatch(t);
  const r = run(['giay-chang', dir, '--ticket', '1', '--json']);
  ok(r);
  assert.deepEqual(json(r).turns, { toolCalls: null, tokens: null, commits: null, hookSeconds: null, testRuns: null, typecheckRuns: null });
  assert.match(run(['giay-chang', dir, '--ticket', '1']).stdout, /số đo lượt agent: chưa ghi/);
});

// ---------------------------------------------------------------------------
// Tiêu chí 5: đọc lại bằng giay-chang có bốn số mới và --json (đã phủ ở trên); ticket lạ thoát 2.

test('giay-chang: ticket không có trong lô thoát 2', (t) => {
  const dir = makeBatch(t);
  assert.equal(run(['giay-chang', dir, '--ticket', '9', '--json']).code, 2);
});
