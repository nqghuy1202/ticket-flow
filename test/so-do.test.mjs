// Số đo của ticket: thời gian từng chặng, loại lý do trượt, tổng hợp lô (lib/tickets/metrics.mjs + bin/tf-lo.mjs).
// Thời gian luôn là số truyền vào; test không đo đồng hồ, không mạng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import {
  aggregateMetrics,
  batchMetrics,
  readBatch,
  readMetrics,
  validateResult,
  writeResult,
} from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

const TICKET = `# 03: Số đo

**What to build:** Mô tả.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Tiêu chí một
- [x] Tiêu chí hai
`;

const DURATIONS = { implement: 120, test: 30, review: 45, merge: 10, fix: 200 };

const countResults = (text) => text.split(/\r?\n/).filter((l) => /^#{2,6}\s+(Kết quả|Result|Results)\s*$/i.test(l)).length;

// ---------------------------------------------------------------------------
// Tiêu chí 1: ghi rồi đọc lại đúng; phần còn lại giữ nguyên; một mục kết quả.

test('ghi thời gian từng chặng và các lần trượt rồi đọc lại ra đúng giá trị; tổng là tổng các chặng', () => {
  const out = writeResult(TICKET, { status: 'dat', durations: DURATIONS, failures: ['hook', 'test', 'hook'] });
  assert.deepEqual(readMetrics(out), {
    timing: { ...DURATIONS, total: 405 },
    failures: ['hook', 'test', 'hook'],
  });
  assert.match(out, /\n- Thời gian \(giây\): thực hiện 120, test 30, review 45, gộp 10, sửa lại 200, tổng 405\n/);
  assert.match(out, /\n- Các lần trượt: hook, test, hook\n/);
});

test('chỉ ghi một số chặng: đọc lại đúng các chặng đó, tổng cộng các chặng có; thập phân được', () => {
  const out = writeResult(TICKET, { status: 'dat', durations: { implement: 12.5, test: 0 }, failures: [] });
  assert.deepEqual(readMetrics(out), { timing: { implement: 12.5, test: 0, total: 12.5 }, failures: [] });
  assert.match(out, /- Các lần trượt: không có\n/);
});

test('ghi nhiều lần: đúng một mục kết quả, mọi dòng ngoài dòng trạng thái và mục kết quả giữ nguyên từng ký tự', () => {
  const once = writeResult(TICKET, { status: 'dang-chay', model: 'm' });
  const twice = writeResult(once, { status: 'dat', durations: DURATIONS, failures: ['review'] });
  const thrice = writeResult(twice, { status: 'dat', durations: { implement: 1 }, failures: [] });
  for (const out of [once, twice, thrice]) assert.equal(countResults(out), 1);
  const head = (text) => text.slice(0, text.indexOf('## Kết quả'));
  assert.equal(head(twice), `${TICKET.replace('ready-for-agent', 'dat')}\n`);
  assert.equal(head(thrice), head(twice));
  assert.deepEqual(readMetrics(thrice), { timing: { implement: 1, total: 1 }, failures: [] });
  assert.equal(writeResult(thrice, { status: 'dat', durations: { implement: 1 }, failures: [] }), thrice, 'ghi lại y hệt thì tệp không đổi');
  // Số đo của lần ghi trước không dính sang lần sau khi lần sau không truyền.
  assert.deepEqual(readMetrics(writeResult(thrice, { status: 'dat' })), { timing: null, failures: null });
});

test('ghi số đo giữ CRLF, và nhận loại lý do tiếng Việt có dấu, không dấu hay khoá tiếng Anh', () => {
  const crlf = TICKET.replace(/\n/g, '\r\n');
  const out = writeResult(crlf, { status: 'dat', durations: { test: 3 }, failures: ['xung đột', 'thieu-commit', 'conflict', 'no-commit'] });
  assert.ok(!/[^\r]\n/.test(out), 'mọi dòng dùng CRLF');
  assert.deepEqual(readMetrics(out).failures, ['conflict', 'no-commit', 'conflict', 'no-commit']);
  assert.match(out, /- Các lần trượt: xung đột, thiếu commit, xung đột, thiếu commit\r\n/);
});

test('số đo trong lời nhận xét nhiều dòng (thụt vào) không bị đọc thành số đo', () => {
  const out = writeResult(TICKET, { status: 'dat', review: 'Ghi chú:\n- Thời gian (giây): test 999\n- Các lần trượt: hook' });
  assert.deepEqual(readMetrics(out), { timing: null, failures: null });
  const out2 = writeResult(TICKET, { status: 'dat', review: 'Ghi chú:\n- Các lần trượt: hook', durations: { test: 5 } });
  assert.deepEqual(readMetrics(out2), { timing: { test: 5, total: 5 }, failures: null });
});

// ---------------------------------------------------------------------------
// Tiêu chí 2: giá trị sai bị từ chối kèm thông báo rõ.

test('loại lý do ngoài tập cố định bị từ chối, thông báo nêu loại sai và các loại hợp lệ', () => {
  const checked = validateResult({ status: 'dat', failures: ['hook', 'lười'] });
  assert.equal(checked.ok, false);
  assert.match(checked.errors.join(';'), /loại lý do trượt không có: "lười"/);
  assert.match(checked.errors.join(';'), /hook, test, review, xung-dot, thieu-commit/);
  assert.throws(() => writeResult(TICKET, { status: 'dat', failures: ['lười'] }), TypeError);
});

test('thời gian không phải số không âm bị từ chối kèm tên chặng; chặng lạ cũng bị từ chối', () => {
  for (const bad of [-1, NaN, Infinity, '12', null, {}]) {
    const checked = validateResult({ status: 'dat', durations: { test: bad } });
    assert.equal(checked.ok, false, String(bad));
    assert.match(checked.errors.join(';'), /thời gian chặng test phải là số giây từ 0 trở lên/);
  }
  const unknown = validateResult({ status: 'dat', durations: { ngu: 3 } });
  assert.equal(unknown.ok, false);
  assert.match(unknown.errors.join(';'), /chặng không có: "ngu"/);
  assert.equal(validateResult({ status: 'dat', durations: { test: 0 } }).ok, true, '0 là hợp lệ');
});

// ---------------------------------------------------------------------------
// Tiêu chí 3: ticket thiếu số đo đọc được, trả giá trị rỗng.

test('ticket cũ không có số đo, không có mục kết quả, hay có dòng hỏng: trả rỗng, không lỗi', () => {
  const empty = { timing: null, failures: null };
  assert.deepEqual(readMetrics(TICKET), empty);
  assert.deepEqual(readMetrics(''), empty);
  const old = writeResult(TICKET, { status: 'dat', fixAttempts: 1, test: 'xanh', model: 'm', branch: 'b' });
  assert.deepEqual(readMetrics(old), empty);
  const garbled = `${TICKET}\n## Kết quả\n\n- Thời gian (giây): abc, test x, -5\n- Các lần trượt: nhăng nhít\n`;
  assert.deepEqual(readMetrics(garbled), { timing: null, failures: [] });
});

// ---------------------------------------------------------------------------
// Tiêu chí 4: tổng hợp của lô mẫu.

const ticketFile = (n, status, result = '') => ({
  name: `${n}-t.md`,
  content: `# ${n}: Ticket ${n}\n\n**Status:** ${status}\n\n- [ ] một\n${result ? `\n## Kết quả\n\n${result}\n` : ''}`,
});

/** Lô mẫu: 01 đạt ngay, 02 sửa hai lần (hook, test), 03 hỏng (review, xung đột, thiếu commit), 04 đạt nhưng thiếu số đo, 05 đang chạy. */
const SAMPLE = [
  ticketFile('01', 'dat', '- Trạng thái: dat\n- Thời gian (giây): thực hiện 100, test 20, tổng 120\n- Các lần trượt: không có'),
  ticketFile('02', 'dat', '- Trạng thái: dat\n- Thời gian (giây): thực hiện 100, test 40, review 30, sửa lại 130, tổng 300\n- Các lần trượt: hook, test'),
  ticketFile('03', 'hong', '- Trạng thái: hong\n- Thời gian (giây): thực hiện 200, sửa lại 130, tổng 330\n- Các lần trượt: review, xung đột, thiếu commit'),
  ticketFile('04', 'dat', '- Trạng thái: dat\n- Số lần sửa đã dùng: 0'),
  ticketFile('05', 'dang-chay'),
];

test('tổng hợp lô mẫu: trung bình, trung vị, tỉ lệ đạt ngay, số lần trượt theo loại, ticket thiếu số đo', () => {
  const batch = readBatch(SAMPLE);
  assert.equal(batch.ok, true, JSON.stringify(batch.errors));
  const summary = aggregateMetrics(batchMetrics(batch.tickets, SAMPLE));
  assert.deepEqual(summary, {
    finished: 4,
    measured: 3,
    unmeasured: [4],
    timed: 3,
    meanSeconds: 250, // (120 + 300 + 330) / 3
    medianSeconds: 300,
    firstPass: 1,
    firstPassRate: 0.33,
    failuresByKind: { hook: 1, test: 1, review: 1, conflict: 1, 'no-commit': 1, 'merge-check': 0 },
    failureTotal: 5,
    failureReasons: [
      { kind: 'hook', reason: null, tickets: [2] },
      { kind: 'test', reason: null, tickets: [2] },
      { kind: 'review', reason: null, tickets: [3] },
      { kind: 'conflict', reason: null, tickets: [3] },
      { kind: 'no-commit', reason: null, tickets: [3] },
    ],
  });
});

test('trung vị của số chẵn ticket là trung bình hai giá trị giữa; lô không có số đo trả rỗng chứ không NaN', () => {
  const four = [10, 20, 30, 41].map((s, i) => ticketFile(`0${i + 1}`, 'dat', `- Thời gian (giây): test ${s}`));
  const s = aggregateMetrics(batchMetrics(readBatch(four).tickets, four));
  assert.equal(s.medianSeconds, 25);
  assert.equal(s.meanSeconds, 25.25);
  assert.equal(s.firstPassRate, 1, 'có thời gian mà không ghi lần trượt thì tính là không trượt');

  const none = [ticketFile('01', 'dat'), ticketFile('02', 'hong')];
  assert.deepEqual(aggregateMetrics(batchMetrics(readBatch(none).tickets, none)), {
    finished: 2, measured: 0, unmeasured: [1, 2], timed: 0, meanSeconds: null, medianSeconds: null,
    firstPass: 0, firstPassRate: null, failuresByKind: { hook: 0, test: 0, review: 0, conflict: 0, 'no-commit': 0, 'merge-check': 0 }, failureTotal: 0,
    failureReasons: [],
  });
});

test('tổng hợp đọc đúng từ tệp do writeResult ghi (vòng ghi → đọc → tổng hợp)', () => {
  const files = [
    { name: '01-a.md', content: writeResult(ticketFile('01', 'ready-for-agent').content, { status: 'dat', durations: { implement: 60, test: 40 }, failures: [] }) },
    { name: '02-b.md', content: writeResult(ticketFile('02', 'ready-for-agent').content, { status: 'dat', durations: { implement: 100, merge: 100 }, failures: ['hook'] }) },
  ];
  const s = aggregateMetrics(batchMetrics(readBatch(files).tickets, files));
  assert.equal(s.meanSeconds, 150);
  assert.equal(s.medianSeconds, 150);
  assert.equal(s.firstPass, 1);
  assert.equal(s.failuresByKind.hook, 1);
});

// ---------------------------------------------------------------------------
// Tiêu chí 5: lệnh dòng lệnh lô.

function makeDir(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-sodo-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const f of files) fs.writeFileSync(path.join(dir, f.name), f.content);
  return dir;
}

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** Ghi một mốc bằng lệnh-con của công cụ (giờ cố định) và kiểm đã ghi được. */
function mark(dir, args) {
  const r = run([args[0], dir, ...args.slice(1)]);
  assert.equal(r.code, 0, `${args.join(' ')}: ${r.stderr.split('\n\n')[0]}`);
}

/** Mở rồi đóng một chặng của một ticket giữa hai giờ cố định. */
function phase(dir, ticket, name, from, to) {
  mark(dir, ['mo-chang', '--ticket', String(ticket), '--chang', name, '--gio', String(from)]);
  mark(dir, ['dong-chang', '--ticket', String(ticket), '--chang', name, '--gio', String(to)]);
}

test('ghi lấy số đo từ tệp số đo (mo-chang, dong-chang, ghi-truot), ghi đúng vào mục kết quả, in JSON số đo; đọc lại bằng tong-hop', (t) => {
  const dir = makeDir(t, [ticketFile('01', 'ready-for-agent'), ticketFile('02', 'ready-for-agent')]);
  const f1 = path.join(dir, '01-t.md');
  const f2 = path.join(dir, '02-t.md');
  // Ticket 01: thực hiện 100, review 30, gộp 5, sửa lại 45; hai lần trượt (hook, xung đột) có lý do. Chặng test không có mốc, luôn 0.
  phase(dir, 1, 'thuc-hien', 1000, 1100);
  phase(dir, 1, 'review', 1100, 1130);
  phase(dir, 1, 'gop', 1130, 1135);
  phase(dir, 1, 'sua-lai', 1135, 1180);
  mark(dir, ['ghi-truot', '--ticket', '1', '--loai', 'hook', '--ly-do', 'hook chặn lúc gộp']);
  mark(dir, ['ghi-truot', '--ticket', '1', '--loai', 'xung-dot', '--ly-do', 'xung đột ở tệp dùng chung']);
  const r1 = run(['ghi', f1, '--trang-thai', 'dat', '--sua', '2', '--json']);
  assert.equal(r1.code, 0, r1.stderr);
  const j1 = JSON.parse(r1.stdout);
  assert.deepEqual(j1.durations, { implement: 100, test: 0, review: 30, merge: 5, fix: 45 });
  assert.deepEqual(j1.failures, ['hook', 'conflict']);
  assert.deepEqual(readMetrics(fs.readFileSync(f1, 'utf8')), {
    timing: { implement: 100, test: 0, review: 30, merge: 5, fix: 45, total: 180 },
    failures: ['hook', 'conflict'],
  });

  // Ticket 02: không trượt lần nào; ghi hai lần vẫn một mục kết quả.
  assert.equal(run(['ghi', f2, '--trang-thai', 'dang-chay']).code, 0);
  phase(dir, 2, 'thuc-hien', 2000, 2051);
  assert.equal(run(['ghi', f2, '--trang-thai', 'dat', '--sua', '0']).code, 0);
  const text2 = fs.readFileSync(f2, 'utf8');
  assert.equal(countResults(text2), 1);
  assert.deepEqual(readMetrics(text2), { timing: { implement: 51, test: 0, review: 0, merge: 0, fix: 0, total: 51 }, failures: [] });

  const out = JSON.parse(run(['tong-hop', dir, '--json']).stdout);
  assert.equal(out.ok, true);
  assert.deepEqual(out.summary.unmeasured, []);
  assert.equal(out.summary.meanSeconds, 115.5);
  assert.equal(out.summary.firstPass, 1);
  assert.deepEqual(out.summary.failuresByKind, { hook: 1, test: 0, review: 0, conflict: 1, 'no-commit': 0, 'merge-check': 0 });
  assert.deepEqual(out.tickets.map((x) => x.number), [1, 2]);
  assert.deepEqual(out.tickets[0].timing.total, 180);
});

test('ghi: số đo không còn truyền qua tham số (giá trị sai hay đúng đều thoát 2, tệp không đổi); loại lý do lạ bị từ chối ở ghi-truot', (t) => {
  const dir = makeDir(t, [ticketFile('01', 'ready-for-agent')]);
  const f = path.join(dir, '01-t.md');
  const before = fs.readFileSync(f, 'utf8');
  for (const args of [['--tg-test=-3'], ['--tg-test', 'abc'], ['--tg-gop', '1e3'], ['--tg-gop', '3'], ['--truot', 'hook,lười']]) {
    const r = run(['ghi', f, '--trang-thai', 'dat', ...args]);
    assert.equal(r.code, 2, args.join(' '));
    assert.match(r.stderr.split('\n\n')[0], /đã bỏ khỏi lệnh-con ghi/);
  }
  const bad = run(['ghi-truot', dir, '--ticket', '1', '--loai', 'lười', '--ly-do', 'x']);
  assert.equal(bad.code, 2);
  assert.match(bad.stderr.split('\n\n')[0], /lười/);
  assert.equal(fs.readFileSync(f, 'utf8'), before);
  assert.ok(!fs.existsSync(path.join(dir, 'so-do-lo.json')), 'lần ghi-truot sai không tạo tệp số đo');
});

test('lệnh ghi cũ không truyền số đo vẫn chạy như cũ: không thêm dòng số đo', (t) => {
  const dir = makeDir(t, [ticketFile('01', 'ready-for-agent')]);
  const f = path.join(dir, '01-t.md');
  const r = run(['ghi', f, '--trang-thai', 'dat', '--sua', '1', '--test', 'xanh']);
  assert.equal(r.code, 0, r.stderr);
  const text = fs.readFileSync(f, 'utf8');
  assert.ok(!/Thời gian|Các lần trượt/.test(text));
  const json = JSON.parse(run(['ghi', f, '--trang-thai', 'dat', '--json']).stdout);
  assert.ok(!('durations' in json) && !('failures' in json));
});

test('tong-hop in dạng đọc được và dạng JSON trên lô mẫu; lô có lỗi thì thoát 1', (t) => {
  const dir = makeDir(t, SAMPLE);
  const text = run(['tong-hop', dir]);
  assert.equal(text.code, 0, text.stderr);
  assert.match(text.stdout, /Ticket đã xong: 4 \(có số đo: 3, chưa có số đo: 1\)/);
  assert.match(text.stdout, /trung bình 250 giây, trung vị 300 giây/);
  assert.match(text.stdout, /Đạt ngay lượt đầu: 1\/3 \(33%\)/);
  assert.match(text.stdout, /hook 1, test 1, review 1, xung đột 1, thiếu commit 1/);
  assert.match(text.stdout, /Chưa có số đo: 04/);

  const json = JSON.parse(run(['tong-hop', dir, '--json']).stdout);
  assert.equal(json.summary.medianSeconds, 300);
  assert.equal(json.summary.failureTotal, 5);
  const t4 = json.tickets.find((x) => x.number === 4);
  assert.deepEqual([t4.timing, t4.failures], [null, null]);

  const broken = makeDir(t, [ticketFile('01', 'ready-for-agent', ''), { name: '02-x.md', content: '# 02: x\n\n**Status:** lung tung\n' }]);
  const bad = run(['tong-hop', broken]);
  assert.equal(bad.code, 1);
  assert.match(bad.stdout, /trạng thái không hợp lệ/);
});
