// Lệnh "bat-dau-phien" của `bin/tf-lo.mjs` và khoảng gián đoạn trong tệp số đo. Chạy công cụ bằng Node trên thư mục lô tạm;
// giờ luôn truyền cố định (`--gio`). Không mạng, không git, không so với đồng hồ thật.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { MARKS_FILE, TIMELINE_FILE } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const ticketFile = (n) => `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** dang-chay\n\n- [ ] một\n`;

/** Lô tạm có ticket 01 và 02. */
function makeBatch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-phien-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, '01-a.md'), ticketFile('01'));
  fs.writeFileSync(path.join(dir, '02-b.md'), ticketFile('02'));
  return dir;
}

const readText = (dir, name) => (fs.existsSync(path.join(dir, name)) ? fs.readFileSync(path.join(dir, name), 'utf8') : null);
const readJson = (dir, name) => JSON.parse(readText(dir, name));
// Nhật ký ký tự (ky-tu-in.jsonl) lớn thêm mỗi lần lệnh con in ra: không thuộc điều các test này kiểm.
const snapshot = (dir) => Object.fromEntries(fs.readdirSync(dir).filter((n) => n !== 'ky-tu-in.jsonl').map((n) => [n, fs.readFileSync(path.join(dir, n), 'utf8')]));
const ok = (r) => assert.equal(r.code, 0, r.stdout + r.stderr);
const bad = (r) => assert.equal(r.code, 2, r.stdout + r.stderr);

const session = (dir, gio) => run(['bat-dau-phien', dir, '--gio', String(gio)]);
const open = (dir, ticket, phase, gio) => run(['mo-chang', dir, '--ticket', String(ticket), '--chang', phase, '--gio', String(gio)]);
const close = (dir, ticket, phase, gio) => run(['dong-chang', dir, '--ticket', String(ticket), '--chang', phase, '--gio', String(gio)]);
const openWait = (dir, ticket, gio) => run(['mo-cho', dir, '--ticket', String(ticket), '--gio', String(gio)]);
const closeWait = (dir, ticket, gio) => run(['dong-cho', dir, '--ticket', String(ticket), '--gio', String(gio)]);
const measures = (dir, ticket) => {
  const r = run(['giay-chang', dir, '--ticket', String(ticket), '--json']);
  ok(r);
  return JSON.parse(r.stdout);
};
const seconds = (m, phase) => m.phases[phase].seconds;

// ---------------------------------------------------------------------------
// Tiêu chí 1: kịch bản "ngắt giữa chặng rồi chạy lại" cho đúng số giây chặng, gián đoạn, chờ; mốc cũ còn nguyên.

test('kịch bản: ngắt giữa chặng thực hiện rồi chạy lại ra chặng 160, gián đoạn 3000, chờ 20, mốc bắt đầu lô 1000', (t) => {
  const dir = makeBatch(t);
  ok(session(dir, 1000));
  ok(open(dir, 1, 'thuc-hien', 1010));
  ok(openWait(dir, 1, 1050));
  ok(closeWait(dir, 1, 1070));
  const beforeInterrupt = readJson(dir, TIMELINE_FILE);

  const s = session(dir, 4070);
  ok(s);
  assert.match(s.stdout, /3000/);

  ok(open(dir, 1, 'thuc-hien', 4100));
  ok(close(dir, 1, 'thuc-hien', 4200));

  const m = measures(dir, 1);
  assert.equal(seconds(m, 'implement'), 160, 'chặng thực hiện: 60 trước khi ngắt (tới mốc cuối 1070) cộng 100 sau khi chạy lại');
  assert.equal(m.waitSeconds, 20);
  assert.deepEqual(m.interruptions, { count: 1, seconds: 3000 });
  assert.equal(readJson(dir, MARKS_FILE).startedAt, 1000, 'mốc bắt đầu lô giữ nguyên');

  // Mọi mốc ghi trước khi ngắt còn nguyên: khoảng chờ và mốc mở của chặng không đổi.
  const after = readJson(dir, TIMELINE_FILE);
  assert.deepEqual(after.tickets['1'].waits, beforeInterrupt.tickets['1'].waits);
  assert.deepEqual(after.tickets['1'].phases.implement[0], { start: 1010, end: 1070 });
  assert.deepEqual(after.tickets['1'].phases.implement[1], { start: 4100, end: 4200 });

  // Lệnh chỉ đọc in thêm gián đoạn của ticket.
  assert.match(run(['giay-chang', dir, '--ticket', '1']).stdout, /gián đoạn: 3000/);
});

test('lệnh chỉ đọc của ticket không bị ngắt không có gián đoạn: JSON null, không in dòng gián đoạn', (t) => {
  const dir = makeBatch(t);
  ok(session(dir, 1000));
  ok(open(dir, 1, 'thuc-hien', 1010));
  ok(close(dir, 1, 'thuc-hien', 1100));
  assert.equal(measures(dir, 1).interruptions, null);
  assert.doesNotMatch(run(['giay-chang', dir, '--ticket', '1']).stdout, /gián đoạn/);
});

test('gián đoạn ghi cho từng ticket có chặng hay khoảng bị đóng và một lần cho cả lô', (t) => {
  const dir = makeBatch(t);
  ok(session(dir, 1000));
  ok(open(dir, 1, 'thuc-hien', 1010));
  ok(open(dir, 2, 'review', 1020));
  ok(openWait(dir, 2, 1030));
  const s = run(['bat-dau-phien', dir, '--gio', '2000', '--json']);
  ok(s);
  const out = JSON.parse(s.stdout);
  assert.deepEqual(out.interruption, { from: 1030, to: 2000, seconds: 970, tickets: [1, 2] });
  const file = readJson(dir, TIMELINE_FILE);
  assert.equal(file.interruptions.length, 1, 'cả lô một lần');
  assert.deepEqual(file.interruptions[0], { start: 1030, end: 2000, tickets: [1, 2] });
  assert.deepEqual(file.tickets['1'].phases.implement, [{ start: 1010, end: 1030 }]);
  assert.deepEqual(file.tickets['2'].phases.review, [{ start: 1020, end: 1030 }]);
  assert.deepEqual(file.tickets['2'].waits, [{ start: 1030, end: 1030 }]);
  for (const n of [1, 2]) assert.deepEqual(measures(dir, n).interruptions, { count: 1, seconds: 970 }, `ticket ${n}`);
});

test('chỉ ticket có chặng bị đóng mới có gián đoạn', (t) => {
  const dir = makeBatch(t);
  ok(session(dir, 1000));
  ok(open(dir, 1, 'thuc-hien', 1010));
  ok(close(dir, 1, 'thuc-hien', 1050));
  ok(open(dir, 2, 'thuc-hien', 1060));
  ok(session(dir, 2000));
  assert.equal(measures(dir, 1).interruptions, null);
  assert.deepEqual(measures(dir, 2).interruptions, { count: 1, seconds: 940 });
});

test('mở lại cùng chặng sau khi bắt đầu phiên thành một khoảng mới của chặng đó', (t) => {
  const dir = makeBatch(t);
  ok(session(dir, 1000));
  ok(open(dir, 1, 'review', 1010));
  ok(session(dir, 1500));
  ok(open(dir, 1, 'review', 1600));
  ok(close(dir, 1, 'review', 1650));
  const spans = readJson(dir, TIMELINE_FILE).tickets['1'].phases.review;
  assert.deepEqual(spans, [{ start: 1010, end: 1010 }, { start: 1600, end: 1650 }]);
  assert.equal(seconds(measures(dir, 1), 'review'), 50);
});

// ---------------------------------------------------------------------------
// Tiêu chí 2: lần đầu ghi mốc bắt đầu lô; mốc đã có thì giữ; gọi lặp không ghi thêm gián đoạn.

test('lô rỗng: ghi mốc bắt đầu lô, không ghi gián đoạn, không tạo tệp số đo, thoát 0', (t) => {
  const dir = makeBatch(t);
  const s = session(dir, 1000);
  ok(s);
  assert.deepEqual(readJson(dir, MARKS_FILE), { startedAt: 1000, fullChecks: [] });
  assert.equal(readText(dir, TIMELINE_FILE), null);
  assert.match(s.stdout, /1000/);
});

test('mốc bắt đầu lô đã có thì giữ, không ghi lại; không có gì mở thì không ghi gián đoạn', (t) => {
  const dir = makeBatch(t);
  ok(session(dir, 1000));
  ok(open(dir, 1, 'thuc-hien', 1010));
  ok(close(dir, 1, 'thuc-hien', 1100));
  const before = snapshot(dir);
  const s = session(dir, 5000);
  ok(s);
  assert.deepEqual(snapshot(dir), before, 'không đổi tệp nào; mốc cũ còn nguyên');
  assert.equal(readJson(dir, MARKS_FILE).startedAt, 1000);
  assert.match(s.stdout, /Không có gì đang mở/);
});

test('gọi lặp hai lần liên tiếp: lần hai không ghi thêm gián đoạn và không đổi mốc bắt đầu lô', (t) => {
  const dir = makeBatch(t);
  ok(session(dir, 1000));
  ok(open(dir, 1, 'thuc-hien', 1010));
  ok(session(dir, 2000));
  const afterFirst = snapshot(dir);
  const second = session(dir, 2500);
  ok(second);
  assert.deepEqual(snapshot(dir), afterFirst);
  assert.equal(readJson(dir, TIMELINE_FILE).interruptions.length, 1);
  assert.equal(readJson(dir, MARKS_FILE).startedAt, 1000);
  assert.deepEqual(measures(dir, 1).interruptions, { count: 1, seconds: 990 });
});

test('--json in những gì đã đóng và số giây gián đoạn', (t) => {
  const dir = makeBatch(t);
  ok(session(dir, 1000));
  ok(open(dir, 1, 'thuc-hien', 1010));
  ok(openWait(dir, 1, 1050));
  const r = run(['bat-dau-phien', dir, '--gio', '1100', '--json']);
  ok(r);
  const out = JSON.parse(r.stdout);
  assert.equal(out.ok, true);
  assert.equal(out.startedBatch, false);
  assert.deepEqual(out.closed.phases, [{ ticket: 1, phase: 'implement', start: 1010, end: 1050 }]);
  assert.deepEqual(out.closed.waits, [{ ticket: 1, start: 1050, end: 1050 }]);
  assert.equal(out.closed.pause, null);
  assert.equal(out.closed.fullCheckDropped, null);
  assert.equal(out.interruption.seconds, 50);
});

// ---------------------------------------------------------------------------
// Tiêu chí 3: khoảng chờ, khoảng tạm dừng và lượt kiểm đầy đủ đang mở lúc ngắt xử lý đúng bảng "Ca hỏng".

test('khoảng chờ đang mở đóng tại mốc cuối cùng; phần sau là gián đoạn, không phải chờ', (t) => {
  const dir = makeBatch(t);
  ok(session(dir, 1000));
  ok(open(dir, 1, 'thuc-hien', 1010));
  ok(openWait(dir, 1, 1040));
  ok(session(dir, 3000));
  const m = measures(dir, 1);
  assert.equal(m.waitSeconds, 0, 'chờ đóng ngay tại mốc cuối 1040');
  assert.equal(m.waitOpen, false);
  assert.equal(seconds(m, 'implement'), 30);
  assert.deepEqual(m.interruptions, { count: 1, seconds: 1960 });
});

test('lô đang tạm dừng lúc bị ngắt: khoảng tạm dừng đóng tại mốc cuối cùng, phần sau là gián đoạn', (t) => {
  const dir = makeBatch(t);
  ok(session(dir, 1000));
  ok(open(dir, 1, 'thuc-hien', 1010));
  ok(run(['tam-dung', dir, '--gio', '1100']));
  ok(open(dir, 2, 'review', 1160)); // mốc cuối cùng trên đĩa; ticket 2 mở sau tạm dừng nên không được tính
  const s = session(dir, 2000);
  ok(s);
  const file = readJson(dir, TIMELINE_FILE);
  assert.deepEqual(file.pauses, [{ start: 1100, end: 1160, tickets: [1] }]);
  const m1 = measures(dir, 1);
  assert.equal(m1.pausedSeconds, 60, 'tạm dừng tới mốc cuối 1160, không tới 2000');
  assert.equal(m1.pausedOpen, false);
  assert.deepEqual(m1.interruptions, { count: 1, seconds: 840 });
  assert.equal(seconds(m1, 'implement'), 150);
  assert.equal(measures(dir, 2).pausedSeconds, null);
  // Lô không còn đang tạm dừng: tạm dừng mới được.
  ok(run(['tam-dung', dir, '--gio', '2100']));
});

test('lượt kiểm đầy đủ đang mở lúc ngắt bị bỏ, không ghi thành một lượt', (t) => {
  const dir = makeBatch(t);
  ok(session(dir, 1000));
  ok(run(['bat-dau-kiem', dir, '--gio', '1200']));
  const s = run(['bat-dau-phien', dir, '--gio', '3000', '--json']);
  ok(s);
  const out = JSON.parse(s.stdout);
  assert.equal(out.closed.fullCheckDropped, 1200);
  assert.equal(readJson(dir, TIMELINE_FILE).fullCheckStartedAt, undefined);
  assert.deepEqual(readJson(dir, MARKS_FILE).fullChecks, [], 'không ghi lượt dở thành một lượt');
  assert.deepEqual(readJson(dir, TIMELINE_FILE).interruptions, [{ start: 1200, end: 3000, tickets: [] }]);
  // Bắt đầu lượt kiểm mới được (lượt cũ không còn mở).
  ok(run(['bat-dau-kiem', dir, '--gio', '3100']));
});

test('khoảng gián đoạn không cộng vào chặng nào: tổng các chặng giữ nguyên', (t) => {
  const dir = makeBatch(t);
  ok(session(dir, 0));
  ok(open(dir, 1, 'thuc-hien', 10));
  ok(close(dir, 1, 'thuc-hien', 40));
  ok(open(dir, 1, 'review', 50));
  ok(session(dir, 10_000));
  const m = measures(dir, 1);
  assert.equal(seconds(m, 'implement'), 30);
  assert.equal(seconds(m, 'review'), 0);
  assert.deepEqual(m.interruptions, { count: 1, seconds: 9950 });
});

// ---------------------------------------------------------------------------
// Tiêu chí 4: giờ lùi và tệp hỏng bị từ chối, không đổi tệp.

test('giờ hiện tại sớm hơn mốc cuối cùng trên đĩa bị từ chối, nêu hai mốc, không đổi tệp', (t) => {
  const dir = makeBatch(t);
  ok(session(dir, 1000));
  ok(open(dir, 1, 'thuc-hien', 1500));
  const before = snapshot(dir);
  const r = session(dir, 1200);
  bad(r);
  assert.match(r.stderr, /1200/);
  assert.match(r.stderr, /1500/);
  assert.deepEqual(snapshot(dir), before);
});

test('giờ lùi so với mốc của tệp mốc lô cũng bị từ chối, không đổi tệp', (t) => {
  const dir = makeBatch(t);
  ok(run(['bat-dau-lo', dir, '--gio', '1000']));
  ok(run(['gop-cuoi', dir, '--gio', '2000']));
  const before = snapshot(dir);
  const r = session(dir, 1500);
  bad(r);
  assert.match(r.stderr, /1500/);
  assert.match(r.stderr, /2000/);
  assert.deepEqual(snapshot(dir), before);
});

test('tệp số đo hỏng: thoát lỗi nêu tên trường, không ghi đè', (t) => {
  const dir = makeBatch(t);
  fs.writeFileSync(path.join(dir, TIMELINE_FILE), JSON.stringify({ tickets: { 1: { phases: { implement: [{ start: -5 }] } } } }));
  const before = snapshot(dir);
  const r = session(dir, 1000);
  bad(r);
  assert.match(r.stderr, /tickets\.1\.phases\.implement\[0\]\.start/);
  assert.deepEqual(snapshot(dir), before, 'cả tệp mốc cũng không được tạo');
});

test('tệp mốc lô hỏng: thoát lỗi, không ghi đè, không đổi tệp số đo', (t) => {
  const dir = makeBatch(t);
  ok(open(dir, 1, 'thuc-hien', 1010));
  fs.writeFileSync(path.join(dir, MARKS_FILE), JSON.stringify({ startedAt: -1 }));
  const before = snapshot(dir);
  const r = session(dir, 1000);
  bad(r);
  assert.match(r.stderr, /tệp mốc hiện có không đọc được, không ghi đè: .*mốc bắt đầu/);
  assert.deepEqual(snapshot(dir), before);
});

test('tệp số đo có khoảng gián đoạn hỏng bị báo kèm tên trường', (t) => {
  const dir = makeBatch(t);
  fs.writeFileSync(path.join(dir, TIMELINE_FILE), JSON.stringify({ tickets: {}, interruptions: [{ start: 10, end: 5, tickets: [] }] }));
  const r = run(['giay-chang', dir, '--ticket', '1']);
  bad(r);
  assert.match(r.stderr, /interruptions\[0\]\.end/);
});

test('--gio sai hoặc thư mục không phải thư mục lô bị từ chối', (t) => {
  const dir = makeBatch(t);
  const before = snapshot(dir);
  bad(run(['bat-dau-phien', dir, '--gio', '-3']));
  bad(run(['bat-dau-phien', dir, '--gio', 'abc']));
  bad(run(['bat-dau-phien', path.join(dir, 'khong-co')]));
  assert.deepEqual(snapshot(dir), before);
});
