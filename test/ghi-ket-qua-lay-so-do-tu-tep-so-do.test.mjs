// Lệnh `ghi` của `bin/tf-lo.mjs`: số đo luôn lấy từ tệp số đo của lô (năm chặng, chờ, tạm dừng, sự cố treo, gián đoạn, các lần
// trượt kèm lý do), từ chối khi còn chặng mở hay số lần trượt lệch số lần sửa, không còn nhận tham số thời gian của bản cũ, và
// giữ hiện trạng khi đọc mục kết quả dạng cũ. Chạy công cụ bằng Node trên thư mục lô tạm, giờ truyền cố định, không mạng, không git.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import {
  TIMELINE_FILE,
  readExtraMetrics,
  readFailureReasons,
  readInterruptions,
  readMetrics,
  timelineResultMetrics,
  writeResult,
} from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const ticketFile = (n) => `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** dang-chay\n\n- [ ] một\n`;

/** Lô tạm có ticket 01 và 02. */
function makeBatch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-ghi-so-do-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, '01-a.md'), ticketFile('01'));
  fs.writeFileSync(path.join(dir, '02-b.md'), ticketFile('02'));
  return dir;
}

const ok = (r) => assert.equal(r.code, 0, r.stdout + r.stderr);
const message = (r) => r.stderr.split('\n\n')[0];
const read = (dir, name) => fs.readFileSync(path.join(dir, name), 'utf8');
const snapshot = (dir) => Object.fromEntries(fs.readdirSync(dir).map((n) => [n, read(dir, n)]));
const mark = (dir, command, ticket, at, ...more) => ok(run([command, dir, '--ticket', String(ticket), '--gio', String(at), ...more]));
const phase = (dir, command, ticket, name, at) => mark(dir, command, ticket, at, '--chang', name);
const failure = (dir, ticket, kind, reason) => ok(run(['ghi-truot', dir, '--ticket', String(ticket), '--loai', kind, '--ly-do', reason]));
const ghi = (dir, ...args) => run(['ghi', path.join(dir, '01-a.md'), ...args]);
const resultLines = (dir, name = '01-a.md') => read(dir, name).split('## Kết quả\n')[1].trim().split('\n').filter(Boolean);

/** Kịch bản của ticket: thực hiện 300, review 60, một lần trượt review, sửa lại 100, review thêm 40, gộp 5. */
function recordPassAfterOneFix(dir, { withFailure = true } = {}) {
  phase(dir, 'mo-chang', 1, 'thuc-hien', 1000);
  phase(dir, 'dong-chang', 1, 'thuc-hien', 1300);
  phase(dir, 'mo-chang', 1, 'review', 1300);
  phase(dir, 'dong-chang', 1, 'review', 1360);
  if (withFailure) failure(dir, 1, 'review', 'thiếu test cho ca rỗng');
  phase(dir, 'mo-chang', 1, 'sua-lai', 1360);
  phase(dir, 'dong-chang', 1, 'sua-lai', 1460);
  phase(dir, 'mo-chang', 1, 'review', 1460);
  phase(dir, 'dong-chang', 1, 'review', 1500);
  phase(dir, 'mo-chang', 1, 'gop', 1500);
  phase(dir, 'dong-chang', 1, 'gop', 1505);
}

// ---------------------------------------------------------------------------
// Tiêu chí 1: ghi kết quả không kèm tham số thời gian, số đo lấy từ tệp số đo.

test('kịch bản: ticket đạt sau một lần sửa; thực hiện 300, test 0, review 100, gộp 5, sửa lại 100, tổng 505, lý do trượt và vượt mục tiêu 420', (t) => {
  const dir = makeBatch(t);
  recordPassAfterOneFix(dir);
  const r = ghi(dir, '--trang-thai', 'dat', '--sua', '1', '--muc-tieu', '420');
  ok(r);
  const lines = resultLines(dir);
  assert.ok(lines.includes('- Thời gian (giây): thực hiện 300, test 0, review 100, gộp 5, sửa lại 100, tổng 505'), lines.join('\n'));
  assert.ok(lines.includes('- Các lần trượt: review (thiếu test cho ca rỗng)'), lines.join('\n'));
  assert.ok(lines.includes('- Vượt mục tiêu (giây): chặng dài nhất thực hiện 300, tổng 505, mục tiêu 420'), lines.join('\n'));
  assert.ok(lines.includes('- Số lần sửa đã dùng: 1'));
  assert.ok(!lines.some((l) => l.startsWith('- Gián đoạn')), 'không gián đoạn thì không có dòng gián đoạn');
});

test('ghi kết quả lấy đủ chờ, tạm dừng, sự cố treo và gián đoạn từ tệp số đo; dòng gián đoạn chỉ có khi lớn hơn 0', (t) => {
  const dir = makeBatch(t);
  // Ngắt giữa chặng thực hiện: phiên mới đóng chặng ở mốc cuối rồi ghi 3000 giây gián đoạn cho ticket.
  phase(dir, 'mo-chang', 1, 'thuc-hien', 1000);
  ok(run(['bat-dau-phien', dir, '--gio', '4000']));
  phase(dir, 'mo-chang', 1, 'thuc-hien', 4000);
  ok(run(['tam-dung', dir, '--gio', '4100']));
  ok(run(['chay-tiep', dir, '--gio', '4160']));
  phase(dir, 'dong-chang', 1, 'thuc-hien', 4300);
  mark(dir, 'mo-cho', 1, 4300);
  mark(dir, 'dong-cho', 1, 4330);
  ok(run(['ghi-treo', dir, '--ticket', '1', '--giay', '600']));
  ok(ghi(dir, '--trang-thai', 'dat', '--sua', '0'));
  const lines = resultLines(dir);
  assert.ok(lines.includes('- Thời gian (giây): thực hiện 300, test 0, review 0, gộp 0, sửa lại 0, tổng 300'), lines.join('\n'));
  assert.ok(lines.includes('- Các lần trượt: không có'));
  assert.ok(lines.includes('- Chờ và tạm dừng (giây): chờ 30, tạm dừng 60'), lines.join('\n'));
  assert.ok(lines.includes('- Sự cố treo: 1 lần, tổng 600 giây'), lines.join('\n'));
  assert.ok(lines.includes('- Gián đoạn (giây): 3000, 1 lần'), lines.join('\n'));
  // Mục kết quả đọc lại được bằng các bộ đọc.
  const text = read(dir, '01-a.md');
  assert.deepEqual(readInterruptions(text), { seconds: 3000, count: 1 });
  assert.deepEqual(readExtraMetrics(text).hangs, { count: 1, seconds: 600 });
  assert.equal(readExtraMetrics(text).waitSeconds, 30);
  assert.equal(readExtraMetrics(text).pausedSeconds, 60);
  assert.equal(readMetrics(text).timing.total, 300);
});

test('ticket khác trong lô không bị ghi nhầm số đo: ticket 02 chỉ lấy sự kiện của chính nó', (t) => {
  const dir = makeBatch(t);
  recordPassAfterOneFix(dir);
  phase(dir, 'mo-chang', 2, 'thuc-hien', 2000);
  phase(dir, 'dong-chang', 2, 'thuc-hien', 2050);
  ok(run(['ghi', path.join(dir, '02-b.md'), '--trang-thai', 'dat', '--sua', '0']));
  const lines = resultLines(dir, '02-b.md');
  assert.ok(lines.includes('- Thời gian (giây): thực hiện 50, test 0, review 0, gộp 0, sửa lại 0, tổng 50'), lines.join('\n'));
  assert.ok(lines.includes('- Các lần trượt: không có'));
});

test('lý do trượt chứa dấu phẩy và ngoặc vẫn đọc lại đúng từng lần trượt', (t) => {
  const dir = makeBatch(t);
  recordPassAfterOneFix(dir, { withFailure: false });
  failure(dir, 1, 'review', 'thiếu test (ca rỗng), tiêu chí 2');
  failure(dir, 1, 'kiem-dot-gop', 'không rõ (phiên trước bị ngắt)');
  ok(ghi(dir, '--trang-thai', 'hong', '--sua', '1', '--ly-do', 'hết lượt sửa'));
  const text = read(dir, '01-a.md');
  assert.deepEqual(readFailureReasons(text), [
    { kind: 'review', reason: 'thiếu test (ca rỗng), tiêu chí 2' },
    { kind: 'merge-check', reason: 'không rõ (phiên trước bị ngắt)' },
  ]);
  assert.deepEqual(readMetrics(text).failures, ['review', 'merge-check']);
});

// ---------------------------------------------------------------------------
// Tiêu chí 2: từ chối khi còn chặng mở và khi số lần trượt lệch số lần sửa; tệp ticket không đổi.

test('ghi kết quả bị từ chối khi ticket còn chặng đang mở, nêu tên chặng; tệp không đổi', (t) => {
  const dir = makeBatch(t);
  recordPassAfterOneFix(dir);
  phase(dir, 'mo-chang', 1, 'review', 1600);
  const before = snapshot(dir);
  const r = ghi(dir, '--trang-thai', 'dat', '--sua', '1');
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.match(message(r), /đang mở: chặng review/);
  assert.deepEqual(snapshot(dir), before);
  // Đóng chặng rồi ghi được.
  phase(dir, 'dong-chang', 1, 'review', 1620);
  ok(ghi(dir, '--trang-thai', 'dat', '--sua', '1'));
});

test('ghi kết quả bị từ chối khi còn khoảng chờ đang mở', (t) => {
  const dir = makeBatch(t);
  recordPassAfterOneFix(dir);
  mark(dir, 'mo-cho', 1, 1600);
  const before = snapshot(dir);
  const r = ghi(dir, '--trang-thai', 'dat', '--sua', '1');
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.match(message(r), /khoảng chờ/);
  assert.deepEqual(snapshot(dir), before);
});

test('kịch bản: quên ghi lý do trượt; ghi đạt với --sua 1 bị từ chối, nêu số lần sửa 1 và số lần trượt 0; tệp ticket không đổi', (t) => {
  const dir = makeBatch(t);
  recordPassAfterOneFix(dir, { withFailure: false });
  const before = snapshot(dir);
  const r = ghi(dir, '--trang-thai', 'dat', '--sua', '1');
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.match(message(r), /số lần sửa 1 .*số lần trượt đã ghi 0/);
  assert.deepEqual(snapshot(dir), before);
});

test('luật đạt: số lần trượt nhiều hơn số lần sửa cũng bị từ chối; luật hỏng: số lần trượt phải bằng số lần sửa cộng một', (t) => {
  const dir = makeBatch(t);
  recordPassAfterOneFix(dir);
  const before = snapshot(dir);
  let r = ghi(dir, '--trang-thai', 'dat', '--sua', '0');
  assert.equal(r.code, 2);
  assert.match(message(r), /số lần sửa 0 .*số lần trượt đã ghi 1/);
  // Hỏng với 1 lần sửa cần 2 lần trượt; mới có 1 thì từ chối.
  r = ghi(dir, '--trang-thai', 'hong', '--sua', '1', '--ly-do', 'hết lượt sửa');
  assert.equal(r.code, 2);
  assert.match(message(r), /số lần trượt đã ghi 1 .*số lần sửa 1 .*\(2\)/);
  assert.deepEqual(snapshot(dir), before);
  // Hỏng với 0 lần sửa và 1 lần trượt thì khớp.
  ok(ghi(dir, '--trang-thai', 'hong', '--sua', '0', '--ly-do', 'trượt review ngay lần đầu'));
  assert.match(read(dir, '01-a.md'), /- Các lần trượt: review \(thiếu test cho ca rỗng\)/);
  // Hỏng với 1 lần sửa và 2 lần trượt cũng khớp.
  failure(dir, 1, 'test', 'test đỏ sau lần sửa');
  ok(ghi(dir, '--trang-thai', 'hong', '--sua', '1', '--ly-do', 'hết lượt sửa'));
  assert.match(read(dir, '01-a.md'), /- Các lần trượt: review \(thiếu test cho ca rỗng\), test \(test đỏ sau lần sửa\)/);
});

test('luật khớp không áp cho trạng thái khác dat và hong (đang chạy, bị chặn)', (t) => {
  const dir = makeBatch(t);
  recordPassAfterOneFix(dir, { withFailure: false });
  ok(ghi(dir, '--trang-thai', 'bi-chan', '--sua', '3', '--ly-do', 'chờ ticket 02'));
});

test('tệp số đo hỏng thì từ chối ghi kết quả không kèm tham số cũ, tệp không đổi', (t) => {
  const dir = makeBatch(t);
  fs.writeFileSync(path.join(dir, TIMELINE_FILE), '{ không phải json');
  const before = snapshot(dir);
  const r = ghi(dir, '--trang-thai', 'dat', '--sua', '0');
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.match(message(r), /không đọc được/);
  assert.deepEqual(snapshot(dir), before);
});

// ---------------------------------------------------------------------------
// Tiêu chí 3: hiện trạng giữ, mục kết quả dạng cũ có đúng các dòng như trước; tham số cũ bị từ chối trước mọi việc khác.

// Đầu ra của chính lệnh này trước khi bỏ tham số cũ (chạy trên bản ở commit 7e38bd0), nguyên văn.
const LEGACY_RESULT = [
  '- Trạng thái: dat',
  '- Số lần sửa đã dùng: 1',
  '- Kết quả test: ok',
  '- Thời gian (giây): thực hiện 300, test 0, review 100, gộp 5, sửa lại 100, tổng 505',
  '- Các lần trượt: review',
  '- Chờ và tạm dừng (giây): chờ 20, tạm dừng 60',
  '- Sự cố treo: 1 lần, tổng 600 giây',
  '- Vượt mục tiêu (giây): chặng dài nhất thực hiện 300, tổng 505, mục tiêu 420',
  '- Được kiểm bằng: test liên quan',
];

test('hiện trạng: mục kết quả dạng cũ (loại trượt không lý do) do phần logic viết ra có đúng các dòng như trước', () => {
  const out = writeResult(ticketFile('01'), {
    status: 'dat',
    fixAttempts: 1,
    test: 'ok',
    durations: { implement: 300, test: 0, review: 100, merge: 5, fix: 100 },
    failures: ['review'],
    waitSeconds: 20,
    pausedSeconds: 60,
    hangs: { count: 1, seconds: 600 },
    targetSeconds: 420,
    verifiedBy: 'test liên quan',
  });
  assert.deepEqual(out.split('## Kết quả\n')[1].trim().split('\n').filter(Boolean), LEGACY_RESULT);
});

test('tham số thời gian cũ bị từ chối trước mọi việc khác: kể cả tệp số đo hỏng hay có chặng còn mở, tệp ticket và tệp số đo không đổi', (t) => {
  const broken = makeBatch(t);
  fs.writeFileSync(path.join(broken, TIMELINE_FILE), '{ hỏng');
  const open = makeBatch(t);
  phase(open, 'mo-chang', 1, 'thuc-hien', 1000);
  const cleanBatch = makeBatch(t);
  for (const dir of [broken, open, cleanBatch]) {
    const before = snapshot(dir);
    const r = ghi(dir, '--trang-thai', 'dat', '--sua', '1', '--tg-thuc-hien', '300', '--treo', '1,600', '--muc-tieu', '420');
    assert.equal(r.code, 2, r.stdout + r.stderr);
    assert.match(message(r), /--tg-thuc-hien đã bỏ.*mo-chang.*dong-chang/);
    assert.deepEqual(snapshot(dir), before);
  }
  // Chỉ một tham số cũ cũng đủ để từ chối: không có dòng nào lấy từ tệp số đo.
  const single = makeBatch(t);
  recordPassAfterOneFix(single);
  const before = snapshot(single);
  const r = ghi(single, '--trang-thai', 'dat', '--sua', '0', '--tg-cho', '7');
  assert.equal(r.code, 2);
  assert.match(message(r), /--tg-cho đã bỏ.*mo-cho.*dong-cho/);
  assert.deepEqual(snapshot(single), before);
});

// ---------------------------------------------------------------------------
// Tiêu chí 4: hiện trạng giữ, mục kết quả dạng cũ đọc được, tổng hợp cho cùng con số; ticket không có sự kiện vẫn ghi được.

test('mục kết quả dạng cũ đọc được: loại trượt không lý do, không dòng gián đoạn', () => {
  const old = writeResult(ticketFile('01'), { status: 'dat', fixAttempts: 2, durations: { implement: 10, review: 5 }, failures: ['hook', 'xung-dot'] });
  assert.deepEqual(readMetrics(old), { timing: { implement: 10, review: 5, total: 15 }, failures: ['hook', 'conflict'] });
  assert.deepEqual(readFailureReasons(old), [{ kind: 'hook', reason: null }, { kind: 'conflict', reason: null }]);
  assert.equal(readInterruptions(old), null);
  assert.equal(readFailureReasons(ticketFile('01')), null);
  assert.deepEqual(readFailureReasons(writeResult(ticketFile('01'), { status: 'dat', failures: [] })), []);
});

test('dạng mới đọc được đủ: loại kèm lý do, dòng gián đoạn; lệnh tong-hop cho cùng con số trên lô dạng cũ và lô dạng mới', (t) => {
  // Lô dạng cũ: hai ticket có mục kết quả dạng cũ (như lệnh ghi bản cũ viết ra), không tệp số đo.
  const old = makeBatch(t);
  fs.writeFileSync(
    path.join(old, '01-a.md'),
    writeResult(ticketFile('01'), { status: 'dat', fixAttempts: 1, durations: { implement: 300, review: 100 }, failures: ['review'] }),
  );
  fs.writeFileSync(path.join(old, '02-b.md'), writeResult(ticketFile('02'), { status: 'dat', fixAttempts: 0, durations: { implement: 200 }, failures: [] }));
  const oldOut = JSON.parse(run(['tong-hop', old, '--json']).stdout);
  assert.equal(oldOut.summary.medianSeconds, 300);
  assert.equal(oldOut.summary.firstPass, 1);
  assert.deepEqual(oldOut.summary.failuresByKind.review, 1);

  // Lô dạng mới: cùng số, ghi bằng số đo từ tệp số đo.
  const fresh = makeBatch(t);
  phase(fresh, 'mo-chang', 1, 'thuc-hien', 1000);
  phase(fresh, 'dong-chang', 1, 'thuc-hien', 1300);
  phase(fresh, 'mo-chang', 1, 'review', 1300);
  phase(fresh, 'dong-chang', 1, 'review', 1400);
  failure(fresh, 1, 'review', 'lý do, có dấu phẩy');
  mark(fresh, 'mo-chang', 2, 2000, '--chang', 'thuc-hien');
  phase(fresh, 'dong-chang', 2, 'thuc-hien', 2200);
  ok(run(['ghi', path.join(fresh, '01-a.md'), '--trang-thai', 'dat', '--sua', '1']));
  ok(run(['ghi', path.join(fresh, '02-b.md'), '--trang-thai', 'dat', '--sua', '0']));
  const freshOut = JSON.parse(run(['tong-hop', fresh, '--json']).stdout);
  // Mọi số như lô cũ; chỉ phần lý do trượt khác: lô cũ không lý do, lô mới có lý do nguyên văn.
  const { failureReasons: freshReasons, ...freshNumbers } = freshOut.summary;
  const { failureReasons: oldReasons, ...oldNumbers } = oldOut.summary;
  assert.deepEqual(freshNumbers, oldNumbers);
  assert.deepEqual(oldReasons, [{ kind: 'review', reason: null, tickets: [1] }]);
  assert.deepEqual(freshReasons, [{ kind: 'review', reason: 'lý do, có dấu phẩy', tickets: [1] }]);
});

test('ticket không có sự kiện nào trong tệp số đo vẫn ghi được: phần số đo để trống, luật khớp không áp', (t) => {
  const dir = makeBatch(t);
  // Tệp số đo chỉ có sự kiện của ticket 02.
  phase(dir, 'mo-chang', 2, 'thuc-hien', 1000);
  phase(dir, 'dong-chang', 2, 'thuc-hien', 1100);
  ok(ghi(dir, '--trang-thai', 'dat', '--sua', '1'));
  assert.deepEqual(resultLines(dir), ['- Trạng thái: dat', '- Số lần sửa đã dùng: 1']);
  // Không có tệp số đo nào cũng vậy, kể cả ghi hỏng với 0 lần sửa.
  const bare = makeBatch(t);
  ok(ghi(bare, '--trang-thai', 'hong', '--sua', '0', '--ly-do', 'hỏng'));
  assert.ok(!fs.existsSync(path.join(bare, TIMELINE_FILE)), 'ghi kết quả không tạo tệp số đo');
  const text = read(bare, '01-a.md');
  assert.deepEqual(readMetrics(text), { timing: null, failures: null });
  assert.equal(readExtraMetrics(text).waitSeconds, null);
});

// ---------------------------------------------------------------------------
// Logic thuần.

test('timelineResultMetrics: không sự kiện thì hasEvents false; chặng không có mốc là 0; ticket null không tra được', () => {
  assert.deepEqual(timelineResultMetrics(null, 1), { ok: true, hasEvents: false });
  assert.deepEqual(timelineResultMetrics({ tickets: {} }, 1), { ok: true, hasEvents: false });
  assert.deepEqual(timelineResultMetrics({ tickets: { 1: { phases: { review: [{ start: 1, end: 2 }] } } } }, null), { ok: true, hasEvents: false });
  const m = timelineResultMetrics({ tickets: { 1: { phases: { review: [{ start: 1, end: 3 }] } } } }, 1);
  assert.deepEqual(m.durations, { implement: 0, test: 0, review: 2, merge: 0, fix: 0 });
  assert.equal(m.interruptions, null);
  assert.deepEqual(m.hangs, { count: 0, seconds: 0 });
});
