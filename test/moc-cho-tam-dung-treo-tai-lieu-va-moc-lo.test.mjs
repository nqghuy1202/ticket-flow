// Khoảng chờ, tạm dừng, sự cố treo, danh sách tài liệu trong tệp số đo (`so-do-lo.json`) và các dạng lệnh mới của mốc lô
// và lượt kiểm đầy đủ (tệp `moc-lo.json`) của `bin/tf-lo.mjs`. Chạy công cụ bằng Node trên thư mục lô tạm; giờ luôn truyền
// cố định (`--gio`) trừ ca kiểm không truyền giờ. Không mạng, không git, không so với đồng hồ thật.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { MARKS_FILE, TIMELINE_FILE, addHang, formatMarks, endPause, finishFullCheck, openWait, setDocs, startFullCheck, startPause, ticketMeasures, updateMarks } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const ticketFile = (n) => `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** dang-chay\n\n- [ ] một\n`;

/** Lô tạm có ticket 01 và 02. */
function makeBatch(t, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-cho-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, '01-a.md'), ticketFile('01'));
  fs.writeFileSync(path.join(dir, '02-b.md'), ticketFile('02'));
  for (const [name, content] of Object.entries(extra)) fs.writeFileSync(path.join(dir, name), content);
  return dir;
}

const readText = (dir, name) => (fs.existsSync(path.join(dir, name)) ? fs.readFileSync(path.join(dir, name), 'utf8') : null);
// Nhật ký ký tự (ky-tu-in.jsonl) lớn thêm mỗi lần lệnh con in ra: không thuộc điều các test này kiểm.
const snapshot = (dir) => Object.fromEntries(fs.readdirSync(dir).filter((n) => n !== 'ky-tu-in.jsonl').map((n) => [n, fs.readFileSync(path.join(dir, n), 'utf8')]));
const ok = (r) => assert.equal(r.code, 0, r.stdout + r.stderr);

const openPhase = (dir, ticket, phase, gio) => run(['mo-chang', dir, '--ticket', String(ticket), '--chang', phase, '--gio', String(gio)]);
const openWaitCli = (dir, ticket, gio) => run(['mo-cho', dir, '--ticket', String(ticket), '--gio', String(gio)]);
const closeWaitCli = (dir, ticket, gio) => run(['dong-cho', dir, '--ticket', String(ticket), '--gio', String(gio)]);
const pause = (dir, gio) => run(['tam-dung', dir, '--gio', String(gio)]);
const resume = (dir, gio) => run(['chay-tiep', dir, '--gio', String(gio)]);
const hang = (dir, ticket, giay) => run(['ghi-treo', dir, '--ticket', String(ticket), '--giay', String(giay)]);
const docs = (dir, ticket, ...names) => run(['ghi-tai-lieu', dir, '--ticket', String(ticket), ...names.flatMap((n) => ['--tai-lieu', n])]);
const measures = (dir, ticket) => {
  const r = run(['giay-chang', dir, '--ticket', String(ticket), '--json']);
  ok(r);
  return JSON.parse(r.stdout);
};

// ---------------------------------------------------------------------------
// Tiêu chí 1: khoảng chờ, khoảng tạm dừng (tính cho mọi ticket đang có chặng mở) và sự cố treo được lệnh chỉ đọc in đúng.

test('kịch bản: hai ticket đang chạy, tạm dừng 1100 chạy tiếp 1160 thì mỗi ticket có tạm dừng 60 giây', (t) => {
  const dir = makeBatch(t);
  ok(openPhase(dir, 1, 'thuc-hien', 1000));
  ok(openPhase(dir, 2, 'thuc-hien', 1000));
  ok(pause(dir, 1100));
  ok(resume(dir, 1160));
  for (const n of [1, 2]) {
    assert.equal(measures(dir, n).pausedSeconds, 60, `ticket ${n}`);
    assert.match(run(['giay-chang', dir, '--ticket', String(n)]).stdout, /tạm dừng: 60\n/);
  }
});

test('tạm dừng chỉ tính cho ticket có chặng mở lúc đó: chặng đã đóng trước và chặng mở sau không được tính', (t) => {
  const dir = makeBatch(t);
  ok(openPhase(dir, 1, 'thuc-hien', 100));
  ok(run(['dong-chang', dir, '--ticket', '1', '--chang', 'thuc-hien', '--gio', '200']));
  ok(openPhase(dir, 2, 'review', 300));
  const p = pause(dir, 400);
  ok(p);
  assert.match(p.stdout, /ticket có chặng mở: 2 /);
  ok(openPhase(dir, 1, 'gop', 450)); // mở sau khi tạm dừng bắt đầu: không được tính
  ok(resume(dir, 500));
  assert.equal(measures(dir, 2).pausedSeconds, 100);
  assert.equal(measures(dir, 1).pausedSeconds, null);
  assert.match(run(['giay-chang', dir, '--ticket', '1']).stdout, /tạm dừng: chưa ghi\n/);
});

test('lô không có chặng mở: tạm dừng và chạy tiếp vẫn ghi được, không ticket nào được tính', (t) => {
  const dir = makeBatch(t);
  const p = pause(dir, 10);
  ok(p);
  assert.match(p.stdout, /không có/);
  ok(resume(dir, 20));
  assert.equal(measures(dir, 1).pausedSeconds, null);
  assert.deepEqual(JSON.parse(readText(dir, TIMELINE_FILE)).pauses, [{ start: 10, end: 20, tickets: [] }]);
});

test('nhiều lần tạm dừng cộng dồn; đang tạm dừng thì chỉ tính khoảng đã đóng và báo đang mở', (t) => {
  const dir = makeBatch(t);
  ok(openPhase(dir, 1, 'thuc-hien', 0));
  ok(pause(dir, 100));
  ok(resume(dir, 130));
  ok(pause(dir, 200));
  ok(resume(dir, 220));
  ok(pause(dir, 300));
  const m = measures(dir, 1);
  assert.equal(m.pausedSeconds, 50);
  assert.equal(m.pausedOpen, true);
  assert.match(run(['giay-chang', dir, '--ticket', '1']).stdout, /tạm dừng: 50 \(đang mở\)\n/);
});

test('khoảng chờ: mở đóng nhiều lần cộng dồn, từng ticket riêng; chưa ghi in "chưa ghi", không in 0', (t) => {
  const dir = makeBatch(t);
  for (const r of [openWaitCli(dir, 1, 100), closeWaitCli(dir, 1, 130), openWaitCli(dir, 1, 200), closeWaitCli(dir, 1, 245), openWaitCli(dir, 2, 5)]) ok(r);
  const one = measures(dir, 1);
  assert.deepEqual([one.waitSeconds, one.waitOpen], [75, false]);
  const two = measures(dir, 2);
  assert.deepEqual([two.waitSeconds, two.waitOpen], [null, true]);
  assert.match(run(['giay-chang', dir, '--ticket', '1']).stdout, /chờ: 75\n/);
  assert.match(run(['giay-chang', dir, '--ticket', '2']).stdout, /chờ: chưa ghi \(đang mở\)\n/);
  const fresh = makeBatch(t);
  const text = run(['giay-chang', fresh, '--ticket', '1']).stdout;
  assert.match(text, /chờ: chưa ghi\n/);
  assert.match(text, /tạm dừng: chưa ghi\n/);
  assert.match(text, /sự cố treo: chưa ghi\n/);
  assert.match(text, /tài liệu cần cập nhật: chưa ghi\n$/);
  assert.doesNotMatch(text, /: 0\b/);
});

test('khoảng chờ 0 giây (mở và đóng cùng giờ) là đã đo, khác với chưa ghi', (t) => {
  const dir = makeBatch(t);
  ok(openWaitCli(dir, 1, 50));
  ok(closeWaitCli(dir, 1, 50));
  assert.equal(measures(dir, 1).waitSeconds, 0);
});

test('sự cố treo: mỗi lần ghi thêm một sự cố, chỉ đọc in đúng số lần và tổng giây; số giây lẻ giữ nguyên', (t) => {
  const dir = makeBatch(t);
  ok(hang(dir, 1, 600));
  ok(hang(dir, 1, '420.5'));
  ok(hang(dir, 2, 0));
  assert.deepEqual(measures(dir, 1).hangs, { count: 2, seconds: 1020.5 });
  assert.deepEqual(measures(dir, 2).hangs, { count: 1, seconds: 0 });
  assert.match(run(['giay-chang', dir, '--ticket', '1']).stdout, /sự cố treo: 2 lần, 1020\.5 giây\n/);
  assert.equal(measures(makeBatch(t), 1).hangs, null);
});

test('các lệnh ghi chờ, tạm dừng, treo, tài liệu không đụng chặng đã ghi, tệp ticket và tệp mốc của lô', (t) => {
  const dir = makeBatch(t, { [MARKS_FILE]: '{"fullChecks":[]}\n' });
  ok(openPhase(dir, 1, 'thuc-hien', 10));
  const before = snapshot(dir);
  const beforeTimeline = JSON.parse(before[TIMELINE_FILE]);
  ok(openWaitCli(dir, 1, 20));
  ok(closeWaitCli(dir, 1, 30));
  ok(pause(dir, 40));
  ok(resume(dir, 50));
  ok(hang(dir, 1, 5));
  ok(docs(dir, 1, 'a.md'));
  const after = snapshot(dir);
  for (const name of Object.keys(before)) if (name !== TIMELINE_FILE) assert.equal(after[name], before[name], name);
  assert.deepEqual(JSON.parse(after[TIMELINE_FILE]).tickets['1'].phases, beforeTimeline.tickets['1'].phases);
  assert.deepEqual(fs.readdirSync(dir).filter((n) => n.endsWith('.tf-tmp')), []);
  const m = measures(dir, 1);
  assert.equal(m.pausedSeconds, 10);
  assert.equal(m.waitSeconds, 10);
});

// ---------------------------------------------------------------------------
// Tiêu chí 2: danh sách tài liệu ghi rồi đọc lại đúng, ghi lại thì thay, rỗng khác chưa ghi.

test('tài liệu: ghi rồi đọc lại đúng thứ tự, dấu phẩy trong tên được giữ nguyên', (t) => {
  const dir = makeBatch(t);
  ok(docs(dir, 1, 'docs/a.md', 'docs/b, c.md', 'README.md'));
  assert.deepEqual(measures(dir, 1).docs, ['docs/a.md', 'docs/b, c.md', 'README.md']);
  const text = run(['giay-chang', dir, '--ticket', '1']).stdout;
  assert.match(text, /tài liệu cần cập nhật \(3\):\n    - docs\/a\.md\n    - docs\/b, c\.md\n    - README\.md\n$/);
  assert.equal(measures(dir, 2).docs, null, 'ticket khác chưa ghi');
});

test('tài liệu: ghi lại thì thay danh sách cũ, không nối thêm', (t) => {
  const dir = makeBatch(t);
  ok(docs(dir, 1, 'cu-1.md', 'cu-2.md'));
  ok(docs(dir, 1, 'moi.md'));
  assert.deepEqual(measures(dir, 1).docs, ['moi.md']);
});

test('tài liệu: danh sách rỗng ghi được, thay danh sách cũ, in "không có" và khác với chưa ghi', (t) => {
  const dir = makeBatch(t);
  assert.equal(measures(dir, 1).docs, null);
  ok(docs(dir, 1));
  assert.deepEqual(measures(dir, 1).docs, []);
  assert.match(run(['giay-chang', dir, '--ticket', '1']).stdout, /tài liệu cần cập nhật: không có\n$/);
  assert.match(run(['giay-chang', dir, '--ticket', '2']).stdout, /tài liệu cần cập nhật: chưa ghi\n$/);
  assert.deepEqual(JSON.parse(readText(dir, TIMELINE_FILE)).tickets['1'].docs, []);
  ok(docs(dir, 2, 'x.md'));
  ok(docs(dir, 2)); // ghi lại rỗng thay danh sách có tên
  assert.deepEqual(measures(dir, 2).docs, []);
});

// ---------------------------------------------------------------------------
// Tiêu chí 3: dạng lệnh mới của mốc lô và lượt kiểm đầy đủ; dạng cũ vẫn chạy.

test('kịch bản: bắt đầu lượt kiểm giờ 5000, kết thúc giờ 5090 kết quả xanh thì tổng hợp có một lượt xanh 90 giây', (t) => {
  const dir = makeBatch(t);
  ok(run(['bat-dau-kiem', dir, '--gio', '5000']));
  ok(run(['ket-thuc-kiem', dir, '--ket-qua', 'xanh', '--gio', '5090']));
  assert.deepEqual(JSON.parse(readText(dir, MARKS_FILE)), { fullChecks: [{ seconds: 90, result: 'xanh' }] });
  const summary = run(['tong-hop', dir, '--json']);
  ok(summary);
  const batch = JSON.parse(summary.stdout).batch;
  assert.deepEqual(batch.fullChecks, [{ seconds: 90, result: 'xanh' }]);
  assert.equal(batch.fullCheckSeconds, 90);
  assert.match(run(['tong-hop', dir]).stdout, /Lượt kiểm đầy đủ sau đợt gộp: 1 lượt \(xanh 1, đỏ 0\)/);
  assert.equal(JSON.parse(readText(dir, TIMELINE_FILE)).fullCheckStartedAt, undefined, 'mốc mở đã xoá khi kết thúc lượt');
});

test('bắt đầu lô và gộp ticket cuối do công cụ lấy giờ cho ra tệp mốc đúng định dạng cũ, giống tệp mốc có sẵn của lô chạy bằng bản cũ', (t) => {
  const fresh = makeBatch(t);
  // Tệp mốc của lô cũ: viết bằng định dạng của gói (updateMarks rồi formatMarks), không qua lệnh nào của công cụ.
  const oldMarks = updateMarks(null, { startedAt: 1000, finishedAt: 1700, addFullChecks: [{ seconds: 60, result: 'do' }, { seconds: 40, result: 'do' }] });
  assert.ok(oldMarks.ok);
  const old = makeBatch(t, { [MARKS_FILE]: formatMarks(oldMarks.marks) });
  ok(run(['bat-dau-lo', fresh, '--gio', '1000']));
  ok(run(['gop-cuoi', fresh, '--gio', '1700']));
  ok(run(['bat-dau-kiem', fresh, '--gio', '1800']));
  ok(run(['ket-thuc-kiem', fresh, '--ket-qua', 'do', '--gio', '1860']));
  ok(run(['bat-dau-kiem', fresh, '--gio', '1900']));
  ok(run(['ket-thuc-kiem', fresh, '--ket-qua', 'đỏ', '--gio', '1940']));
  assert.equal(readText(fresh, MARKS_FILE), readText(old, MARKS_FILE));
  assert.deepEqual(JSON.parse(readText(fresh, MARKS_FILE)), {
    startedAt: 1000,
    finishedAt: 1700,
    fullChecks: [
      { seconds: 60, result: 'do' },
      { seconds: 40, result: 'do' },
    ],
  });
  const a = JSON.parse(run(['tong-hop', fresh, '--json']).stdout).batch;
  const b = JSON.parse(run(['tong-hop', old, '--json']).stdout).batch;
  assert.deepEqual(a, b);
});

test('không có --gio: bat-dau-lo, gop-cuoi, bat-dau-kiem, ket-thuc-kiem chạy và ghi số nguyên không âm (không so với đồng hồ)', (t) => {
  const dir = makeBatch(t);
  ok(run(['bat-dau-lo', dir]));
  ok(run(['gop-cuoi', dir]));
  ok(run(['bat-dau-kiem', dir]));
  ok(run(['ket-thuc-kiem', dir, '--ket-qua', 'xanh']));
  const marks = JSON.parse(readText(dir, MARKS_FILE));
  for (const v of [marks.startedAt, marks.finishedAt, marks.fullChecks[0].seconds]) assert.ok(Number.isSafeInteger(v) && v >= 0, String(v));
  assert.ok(marks.finishedAt >= marks.startedAt);
});

test('tệp mốc có sẵn của lô cũ được các lệnh ghi mốc nối thêm lượt kiểm, không mất mốc và lượt đã có', (t) => {
  const dir = makeBatch(t, {
    [MARKS_FILE]: formatMarks({ startedAt: 100, finishedAt: 900, fullChecks: [{ seconds: 30, result: 'xanh' }] }),
  });
  ok(run(['bat-dau-kiem', dir, '--gio', '1000']));
  ok(run(['ket-thuc-kiem', dir, '--ket-qua', 'xanh', '--gio', '1020']));
  assert.deepEqual(JSON.parse(readText(dir, MARKS_FILE)), {
    startedAt: 100,
    finishedAt: 900,
    fullChecks: [
      { seconds: 30, result: 'xanh' },
      { seconds: 20, result: 'xanh' },
    ],
  });
});

test('bat-dau-lo gọi lại thay mốc cũ và giữ lượt kiểm đã ghi', (t) => {
  const dir = makeBatch(t);
  ok(run(['bat-dau-lo', dir, '--gio', '100']));
  ok(run(['bat-dau-kiem', dir, '--gio', '200']));
  ok(run(['ket-thuc-kiem', dir, '--ket-qua', 'xanh', '--gio', '230']));
  ok(run(['bat-dau-lo', dir, '--gio', '150']));
  assert.deepEqual(JSON.parse(readText(dir, MARKS_FILE)), { startedAt: 150, fullChecks: [{ seconds: 30, result: 'xanh' }] });
});

// ---------------------------------------------------------------------------
// Tiêu chí 4: mọi ca từ chối thoát 2 và không đổi tệp.

/** Dựng lô có: ticket 1 chặng thực hiện mở từ 1000, chờ từ 1050, lô đang tạm dừng từ 1100, lượt kiểm mở từ 5000, mốc lô bắt đầu 900. */
function makeBusyBatch(t) {
  const dir = makeBatch(t, { [MARKS_FILE]: '{"startedAt":900,"fullChecks":[]}\n' });
  ok(openPhase(dir, 1, 'thuc-hien', 1000));
  ok(openWaitCli(dir, 1, 1050));
  ok(pause(dir, 1100));
  ok(run(['bat-dau-kiem', dir, '--gio', '5000']));
  return dir;
}

const LINE_SEPARATOR = String.fromCharCode(0x2028);
const NEXT_LINE = String.fromCharCode(0x85);

const REJECTIONS = [
  { name: 'mở khoảng chờ đang mở', args: ['mo-cho', '--ticket', '1', '--gio', '1200'], say: /ticket 1.*khoảng chờ.*đang mở/ },
  { name: 'đóng khoảng chờ chưa mở', args: ['dong-cho', '--ticket', '2', '--gio', '1200'], say: /ticket 2.*khoảng chờ.*chưa mở/ },
  { name: 'đóng khoảng chờ sớm hơn mốc mở', args: ['dong-cho', '--ticket', '1', '--gio', '1049'], say: /1049.*sớm hơn.*1050/ },
  { name: 'khoảng chờ của ticket không có trong lô', args: ['mo-cho', '--ticket', '99', '--gio', '1200'], say: /ticket không có trong lô: 99/ },
  { name: 'khoảng chờ giờ không phải số', args: ['mo-cho', '--ticket', '2', '--gio', 'abc'], say: /--gio.*abc/ },
  { name: 'khoảng chờ thiếu --ticket', args: ['mo-cho', '--gio', '1200'], say: /--ticket/ },
  { name: 'tạm dừng khi đang tạm dừng (gửi lặp)', args: ['tam-dung', '--gio', '1200'], say: /đang tạm dừng từ 1100/ },
  { name: 'tạm dừng giờ sai', args: ['tam-dung', '--gio', 'x'], say: /--gio.*x/ },
  { name: 'chạy tiếp sớm hơn giờ tạm dừng', args: ['chay-tiep', '--gio', '1099'], say: /1099.*sớm hơn.*1100/ },
  { name: 'chạy tiếp giờ có phần thập phân', args: ['chay-tiep', '--gio', '1.5'], say: /--gio.*1\.5/ },
  { name: 'sự cố treo số giây âm', args: ['ghi-treo', '--ticket', '1', '--giay=-5'], say: /--giay.*-5/ },
  { name: 'sự cố treo số giây không phải số', args: ['ghi-treo', '--ticket', '1', '--giay', 'abc'], say: /--giay.*abc/ },
  { name: 'sự cố treo số giây rỗng', args: ['ghi-treo', '--ticket', '1', '--giay', ''], say: /--giay/ },
  { name: 'sự cố treo thiếu --giay', args: ['ghi-treo', '--ticket', '1'], say: /--giay/ },
  { name: 'sự cố treo ticket không có trong lô', args: ['ghi-treo', '--ticket', '99', '--giay', '5'], say: /ticket không có trong lô: 99/ },
  { name: 'tài liệu ticket không có trong lô', args: ['ghi-tai-lieu', '--ticket', '99', '--tai-lieu', 'a.md'], say: /ticket không có trong lô: 99/ },
  { name: 'tài liệu tên có xuống dòng', args: ['ghi-tai-lieu', '--ticket', '1', '--tai-lieu', 'a.md', '--tai-lieu', 'b\nc.md'], say: /xuống dòng hay ký tự điều khiển/ },
  { name: 'tài liệu tên có xuống dòng ở cuối', args: ['ghi-tai-lieu', '--ticket', '1', '--tai-lieu', 'a.md\n'], say: /xuống dòng hay ký tự điều khiển/ },
  { name: 'tài liệu tên có CR', args: ['ghi-tai-lieu', '--ticket', '1', '--tai-lieu', 'a\r.md'], say: /ký tự điều khiển/ },
  { name: 'tài liệu tên có tab', args: ['ghi-tai-lieu', '--ticket', '1', '--tai-lieu', 'a\t.md'], say: /ký tự điều khiển/ },
  { name: 'tài liệu tên có ký tự điều khiển C1', args: ['ghi-tai-lieu', '--ticket', '1', '--tai-lieu', `a${NEXT_LINE}b`], say: /ký tự điều khiển/ },
  { name: 'tài liệu tên có dấu ngắt dòng Unicode', args: ['ghi-tai-lieu', '--ticket', '1', '--tai-lieu', `a${LINE_SEPARATOR}b`], say: /ký tự điều khiển/ },
  { name: 'tài liệu tên rỗng', args: ['ghi-tai-lieu', '--ticket', '1', '--tai-lieu', ''], say: /không được rỗng/ },
  { name: 'tài liệu tên chỉ có khoảng trắng', args: ['ghi-tai-lieu', '--ticket', '1', '--tai-lieu', '   '], say: /không được rỗng/ },
  { name: 'tài liệu thiếu --ticket', args: ['ghi-tai-lieu', '--tai-lieu', 'a.md'], say: /--ticket/ },
  { name: 'bắt đầu lượt kiểm khi một lượt đang mở', args: ['bat-dau-kiem', '--gio', '6000'], say: /lượt kiểm đầy đủ đang mở từ 5000/ },
  { name: 'kết thúc lượt kiểm kết quả lạ', args: ['ket-thuc-kiem', '--ket-qua', 'vang', '--gio', '5100'], say: /xanh hoặc do.*vang/ },
  { name: 'kết thúc lượt kiểm kết quả rỗng', args: ['ket-thuc-kiem', '--ket-qua', '', '--gio', '5100'], say: /xanh hoặc do/ },
  { name: 'kết thúc lượt kiểm thiếu --ket-qua', args: ['ket-thuc-kiem', '--gio', '5100'], say: /--ket-qua/ },
  { name: 'kết thúc lượt kiểm sớm hơn mốc bắt đầu lượt', args: ['ket-thuc-kiem', '--ket-qua', 'xanh', '--gio', '4999'], say: /4999.*sớm hơn.*5000/ },
  { name: 'kết thúc lượt kiểm giờ không phải số', args: ['ket-thuc-kiem', '--ket-qua', 'xanh', '--gio', 'x'], say: /--gio.*x/ },
  { name: 'bắt đầu lô giờ không phải số', args: ['bat-dau-lo', '--gio', 'x'], say: /--gio.*x/ },
  { name: 'gộp ticket cuối sớm hơn mốc bắt đầu lô', args: ['gop-cuoi', '--gio', '899'], say: /899.*900/ },
];

for (const c of REJECTIONS) {
  test(`từ chối: ${c.name} thì thoát 2, nêu lý do và không đổi tệp nào`, (t) => {
    const dir = makeBusyBatch(t);
    const before = snapshot(dir);
    const r = run([c.args[0], dir, ...c.args.slice(1)]);
    assert.equal(r.code, 2, r.stdout + r.stderr);
    assert.match(r.stderr, c.say);
    assert.deepEqual(snapshot(dir), before);
  });
}

test('từ chối: bắt đầu lô sau mốc kết thúc đã ghi thì thoát 2, tệp mốc không đổi', (t) => {
  const dir = makeBusyBatch(t);
  ok(run(['gop-cuoi', dir, '--gio', '940']));
  const before = snapshot(dir);
  const r = run(['bat-dau-lo', dir, '--gio', '950']);
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /kết thúc.*940.*bắt đầu.*950|950.*940/);
  assert.deepEqual(snapshot(dir), before);
});

test('từ chối: chạy tiếp khi lô không tạm dừng (chưa từng tạm dừng và đã chạy tiếp rồi), tệp không đổi', (t) => {
  const dir = makeBatch(t);
  const absent = run(['chay-tiep', dir, '--gio', '10']);
  assert.equal(absent.code, 2);
  assert.match(absent.stderr, /không đang tạm dừng/);
  assert.equal(readText(dir, TIMELINE_FILE), null, 'không tạo tệp');
  ok(openPhase(dir, 1, 'thuc-hien', 0));
  ok(pause(dir, 10));
  ok(resume(dir, 20));
  const before = snapshot(dir);
  const again = run(['chay-tiep', dir, '--gio', '30']);
  assert.equal(again.code, 2);
  assert.match(again.stderr, /không đang tạm dừng/);
  assert.deepEqual(snapshot(dir), before);
});

test('từ chối: kết thúc lượt kiểm khi chưa có mốc bắt đầu lượt thì thoát 2, tệp mốc của lô không đổi, không tạo tệp', (t) => {
  const dir = makeBatch(t, { [MARKS_FILE]: '{"startedAt":5,"fullChecks":[{"seconds":3,"result":"xanh"}]}\n' });
  const before = snapshot(dir);
  const r = run(['ket-thuc-kiem', dir, '--ket-qua', 'xanh', '--gio', '100']);
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /chưa có mốc bắt đầu lượt kiểm/);
  assert.deepEqual(snapshot(dir), before);
  const fresh = makeBatch(t);
  assert.equal(run(['ket-thuc-kiem', fresh, '--ket-qua', 'xanh']).code, 2);
  assert.equal(readText(fresh, MARKS_FILE), null);
  assert.equal(readText(fresh, TIMELINE_FILE), null);
});

test('từ chối trên lô chưa có tệp số đo thì không tạo tệp số đo hay tệp mốc', (t) => {
  const dir = makeBatch(t);
  for (const args of [
    ['dong-cho', '--ticket', '1', '--gio', '1'],
    ['chay-tiep', '--gio', '1'],
    ['ghi-treo', '--ticket', '1', '--giay', 'x'],
    ['ghi-tai-lieu', '--ticket', '1', '--tai-lieu', 'a\nb'],
    ['ket-thuc-kiem', '--ket-qua', 'xanh'],
    ['bat-dau-lo', '--gio', 'x'],
  ]) {
    assert.equal(run([args[0], dir, ...args.slice(1)]).code, 2, args[0]);
  }
  assert.equal(readText(dir, TIMELINE_FILE), null);
  assert.equal(readText(dir, MARKS_FILE), null);
});

// ---------------------------------------------------------------------------
// Tệp mốc hay tệp số đo hỏng: thoát lỗi, không ghi đè.

const CORRUPT_TIMELINES = [
  { name: 'không phải JSON', content: '{không phải json', say: /không phải JSON/ },
  { name: 'khoảng chờ có mốc âm', content: '{"tickets":{"1":{"phases":{},"waits":[{"start":-1}]}}}\n', say: /tickets\.1\.waits\[0\]\.start/ },
  { name: 'khoảng chờ mốc đóng sớm hơn mốc mở', content: '{"tickets":{"1":{"phases":{},"waits":[{"start":9,"end":4}]}}}\n', say: /tickets\.1\.waits\[0\]\.end/ },
  { name: 'sự cố treo số giây âm', content: '{"tickets":{"1":{"phases":{},"hangs":[{"seconds":-2}]}}}\n', say: /tickets\.1\.hangs\[0\]\.seconds/ },
  { name: 'tài liệu không phải danh sách', content: '{"tickets":{"1":{"phases":{},"docs":"a.md"}}}\n', say: /tickets\.1\.docs/ },
  { name: 'tên tài liệu có xuống dòng', content: '{"tickets":{"1":{"phases":{},"docs":["a\\nb"]}}}\n', say: /tickets\.1\.docs\[0\].*xuống dòng/ },
  { name: 'tạm dừng thiếu danh sách ticket', content: '{"tickets":{},"pauses":[{"start":1}]}\n', say: /pauses\[0\]\.tickets/ },
  { name: 'tạm dừng mốc chạy tiếp sớm hơn mốc tạm dừng', content: '{"tickets":{},"pauses":[{"start":9,"end":4,"tickets":[]}]}\n', say: /pauses\[0\]\.end/ },
  { name: 'tạm dừng đang mở nằm giữa', content: '{"tickets":{},"pauses":[{"start":1,"tickets":[]},{"start":3,"end":5,"tickets":[]}]}\n', say: /pauses\[0\]\.end/ },
  { name: 'mốc mở lượt kiểm là chuỗi', content: '{"tickets":{},"fullCheckStartedAt":"5"}\n', say: /fullCheckStartedAt/ },
  { name: 'trường lạ của ticket', content: '{"tickets":{"1":{"phases":{},"x":1}}}\n', say: /tickets\.1\.x/ },
];

for (const c of CORRUPT_TIMELINES) {
  test(`tệp số đo hỏng (${c.name}): lệnh chờ, tạm dừng, treo, tài liệu, lượt kiểm thoát 2, nêu trường sai, tệp giữ nguyên`, (t) => {
    const dir = makeBatch(t, { [TIMELINE_FILE]: c.content });
    const attempts = [
      ['mo-cho', dir, '--ticket', '2', '--gio', '10'],
      ['dong-cho', dir, '--ticket', '2', '--gio', '10'],
      ['tam-dung', dir, '--gio', '10'],
      ['chay-tiep', dir, '--gio', '10'],
      ['ghi-treo', dir, '--ticket', '2', '--giay', '5'],
      ['ghi-tai-lieu', dir, '--ticket', '2', '--tai-lieu', 'a.md'],
      ['bat-dau-kiem', dir, '--gio', '10'],
      ['ket-thuc-kiem', dir, '--ket-qua', 'xanh', '--gio', '10'],
      ['giay-chang', dir, '--ticket', '2'],
    ];
    for (const args of attempts) {
      const r = run(args);
      assert.equal(r.code, 2, `${args[0]}: ${r.stdout}${r.stderr}`);
      assert.match(r.stderr, c.say, args[0]);
      assert.equal(readText(dir, TIMELINE_FILE), c.content, `${args[0]} không được ghi đè`);
    }
    assert.equal(readText(dir, MARKS_FILE), null, 'không tạo tệp mốc');
    assert.deepEqual(fs.readdirSync(dir).filter((n) => n.endsWith('.tf-tmp')), []);
  });
}

for (const [name, content] of [
  ['không phải JSON', '{hỏng'],
  ['mốc kết thúc sớm hơn mốc bắt đầu', '{"startedAt":9,"finishedAt":3,"fullChecks":[]}\n'],
  ['lượt kiểm kết quả lạ', '{"fullChecks":[{"seconds":3,"result":"vang"}]}\n'],
]) {
  test(`tệp mốc của lô hỏng (${name}): bat-dau-lo, gop-cuoi, bat-dau-kiem, ket-thuc-kiem thoát 2 và không ghi đè`, (t) => {
    const dir = makeBatch(t, { [MARKS_FILE]: content });
    // Có sẵn một lượt kiểm mở trong tệp số đo để ket-thuc-kiem chỉ có thể hỏng vì tệp mốc.
    const timeline = '{"tickets":{},"fullCheckStartedAt":10}\n';
    fs.writeFileSync(path.join(dir, TIMELINE_FILE), timeline);
    for (const args of [
      ['bat-dau-lo', dir, '--gio', '10'],
      ['gop-cuoi', dir, '--gio', '10'],
      ['bat-dau-kiem', dir, '--gio', '10'],
      ['ket-thuc-kiem', dir, '--ket-qua', 'xanh', '--gio', '20'],
    ]) {
      const r = run(args);
      assert.equal(r.code, 2, `${args[0]}: ${r.stdout}${r.stderr}`);
      assert.match(r.stderr, /tệp mốc hiện có không đọc được, không ghi đè/, args[0]);
      assert.equal(readText(dir, MARKS_FILE), content, args[0]);
      assert.equal(readText(dir, TIMELINE_FILE), timeline, args[0]);
    }
  });
}

// ---------------------------------------------------------------------------
// Phần logic thuần: nhận giờ làm đầu vào, không đụng đĩa, không sửa đầu vào.

test('logic thuần: chờ, tạm dừng, treo, tài liệu, lượt kiểm tính đúng và không sửa số đo đầu vào', () => {
  const known = [1, 2];
  const base = { tickets: { 1: { phases: { implement: [{ start: 0 }] } } } };
  const frozen = JSON.stringify(base);
  const w = openWait(base, { ticket: 2, at: 5 }, known);
  assert.equal(w.ok, true);
  assert.equal(JSON.stringify(base), frozen, 'đầu vào không bị sửa');
  const p = startPause(base, { at: 10 });
  assert.deepEqual(p.timeline.pauses, [{ start: 10, tickets: [1] }]);
  const r = endPause(p.timeline, { at: 40 });
  assert.equal(ticketMeasures(r.timeline, 1).pausedSeconds, 30);
  assert.equal(ticketMeasures(r.timeline, 2).pausedSeconds, null);
  assert.equal(endPause(r.timeline, { at: 50 }).ok, false);
  assert.equal(startPause(p.timeline, { at: 20 }).ok, false);
  const h = addHang(base, { ticket: 1, seconds: 12 }, known);
  assert.deepEqual(ticketMeasures(h.timeline, 1).hangs, { count: 1, seconds: 12 });
  assert.equal(addHang(base, { ticket: 3, seconds: 1 }, known).ok, false);
  assert.equal(addHang(base, { ticket: 1, seconds: -1 }, known).ok, false);
  assert.deepEqual(ticketMeasures(setDocs(base, { ticket: 1, docs: [] }, known).timeline, 1).docs, []);
  assert.equal(setDocs(base, { ticket: 1, docs: ['a\nb'] }, known).ok, false);
  const s = startFullCheck(null, { at: 100 });
  assert.equal(startFullCheck(s.timeline, { at: 200 }).ok, false);
  const f = finishFullCheck(s.timeline, null, { at: 160, result: 'Đỏ' });
  assert.deepEqual([f.seconds, f.result, f.marks.fullChecks], [60, 'do', [{ seconds: 60, result: 'do' }]]);
  assert.equal(finishFullCheck(null, null, { at: 160, result: 'xanh' }).ok, false);
  assert.equal(finishFullCheck(s.timeline, null, { at: 50, result: 'xanh' }).ok, false);
});
