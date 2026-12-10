// Số đo ở mức cả lô: mốc của lô (các lệnh-con `bat-dau-lo`, `gop-cuoi`, `bat-dau-kiem`, `ket-thuc-kiem`, tệp `moc-lo.json`)
// và phần tổng hợp cả lô (lệnh-con `tong-hop`, khoá "batch"). Mọi mốc là giờ truyền vào (`--gio`); không đồng hồ, không mạng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import {
  MARKS_FILE,
  aggregateBatch,
  aggregateMetrics,
  batchMetrics,
  formatBatchSummary,
  parseMarks,
  readBatch,
  updateMarks,
  validateMarks,
} from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

/**
 * Ghi mốc của lô bằng các lệnh ghi mốc (giờ cố định): bắt đầu lô, từng lượt kiểm đầy đủ (bắt đầu rồi kết thúc, dài `seconds` giây,
 * lượt sau bắt đầu sau lượt trước), rồi mốc ticket cuối gộp xong. Bỏ qua mốc nào không truyền.
 */
function writeMarks(dir, { startedAt, finishedAt, checks = [] }) {
  const step = (args) => {
    const r = run([args[0], dir, ...args.slice(1)]);
    assert.equal(r.code, 0, `${args.join(' ')}: ${r.stderr.split('\n\n')[0]}`);
    return r;
  };
  if (startedAt !== undefined) step(['bat-dau-lo', '--gio', String(startedAt)]);
  let at = (startedAt ?? 0) + 100;
  for (const { seconds, result } of checks) {
    step(['bat-dau-kiem', '--gio', String(at)]);
    step(['ket-thuc-kiem', '--ket-qua', result, '--gio', String(at + seconds)]);
    at += seconds + 100;
  }
  if (finishedAt !== undefined) step(['gop-cuoi', '--gio', String(finishedAt)]);
}

const ticketFile = (n, status, result = '') => ({
  name: `${n}-t.md`,
  content: `# ${n}: Ticket ${n}\n\n**Status:** ${status}\n\n- [ ] một\n${result ? `\n## Kết quả\n\n${result}\n` : ''}`,
});

function makeDir(t, files = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-lo-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const f of files) fs.writeFileSync(path.join(dir, f.name), f.content);
  return dir;
}

/**
 * Lô mẫu có số đo mới. Số cần có:
 *   làm: 01 = 120, 02 = 500, 03 = 450 (04 thiếu, 05 đang chạy không tính) → 1070
 *   chờ: 01 = 30, 02 = 70 → 100 (03, 04 thiếu); tạm dừng: 01 = 0, 02 = 3360 → 3360
 *   vượt mục tiêu: 02 (chặng dài nhất sửa lại 300) và 03 (thực hiện 450)
 */
const NEW_SAMPLE = [
  ticketFile('01', 'dat', '- Trạng thái: dat\n- Thời gian (giây): thực hiện 100, test 20, tổng 120\n- Các lần trượt: không có\n- Chờ và tạm dừng (giây): chờ 30, tạm dừng 0'),
  ticketFile(
    '02',
    'dat',
    '- Trạng thái: dat\n- Thời gian (giây): thực hiện 200, sửa lại 300, tổng 500\n- Các lần trượt: hook\n' +
      '- Chờ và tạm dừng (giây): chờ 70, tạm dừng 3360\n- Vượt mục tiêu (giây): chặng dài nhất sửa lại 300, tổng 500, mục tiêu 420',
  ),
  ticketFile('03', 'hong', '- Trạng thái: hong\n- Thời gian (giây): thực hiện 450, tổng 450\n- Vượt mục tiêu (giây): chặng dài nhất thực hiện 450, tổng 450, mục tiêu 420'),
  ticketFile('04', 'dat', '- Trạng thái: dat\n- Số lần sửa đã dùng: 0'),
  ticketFile('05', 'dang-chay', '- Chờ và tạm dừng (giây): chờ 999, tạm dừng 999\n- Thời gian (giây): thực hiện 999, tổng 999'),
];

/** Lô mẫu của bản trước: không mốc lô, không dòng số đo mới. */
const OLD_SAMPLE = [
  ticketFile('01', 'dat', '- Trạng thái: dat\n- Thời gian (giây): thực hiện 100, test 20, tổng 120\n- Các lần trượt: không có'),
  ticketFile('02', 'dat', '- Trạng thái: dat\n- Thời gian (giây): thực hiện 100, test 40, review 30, sửa lại 130, tổng 300\n- Các lần trượt: hook, test'),
  ticketFile('03', 'hong', '- Trạng thái: hong\n- Thời gian (giây): thực hiện 200, sửa lại 130, tổng 330\n- Các lần trượt: review, xung đột, thiếu commit'),
  ticketFile('04', 'dat', '- Trạng thái: dat\n- Số lần sửa đã dùng: 0'),
  ticketFile('05', 'dang-chay'),
];

// ---------------------------------------------------------------------------
// Tiêu chí 1: ghi mốc bắt đầu, mốc kết thúc và hai lượt kiểm đầy đủ rồi đọc lại; không cộng vào ticket nào.

test('các lệnh ghi mốc lô ghi mốc bắt đầu, mốc kết thúc và hai lượt kiểm đầy đủ vào một tệp rồi đọc lại đúng', (t) => {
  const dir = makeDir(t, NEW_SAMPLE);
  assert.equal(run(['bat-dau-lo', dir, '--gio', '1000']).code, 0);
  // Mỗi lượt kiểm nối thêm vào danh sách; chấp nhận cả "đỏ" lẫn "do".
  assert.equal(run(['bat-dau-kiem', dir, '--gio', '2000']).code, 0);
  assert.equal(run(['ket-thuc-kiem', dir, '--ket-qua', 'đỏ', '--gio', '2060']).code, 0);
  assert.equal(run(['bat-dau-kiem', dir, '--gio', '3000']).code, 0);
  assert.equal(run(['ket-thuc-kiem', dir, '--ket-qua', 'xanh', '--gio', '3046']).code, 0);
  const last = run(['gop-cuoi', dir, '--gio', '4600', '--json']);
  assert.equal(last.code, 0, last.stderr);
  const expected = { startedAt: 1000, finishedAt: 4600, fullChecks: [{ seconds: 60, result: 'do' }, { seconds: 46, result: 'xanh' }] };
  assert.deepEqual(JSON.parse(last.stdout).marks, expected);

  const file = path.join(dir, MARKS_FILE);
  const parsed = parseMarks(fs.readFileSync(file, 'utf8'));
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.marks, expected);
  // Lượt kiểm ghi trên lô chưa có mốc nào khác vẫn tạo tệp mốc đúng.
  const other = makeDir(t);
  writeMarks(other, { checks: [{ seconds: 10, result: 'xanh' }, { seconds: 20, result: 'do' }] });
  assert.deepEqual(parseMarks(fs.readFileSync(path.join(other, MARKS_FILE), 'utf8')).marks.fullChecks, [
    { seconds: 10, result: 'xanh' },
    { seconds: 20, result: 'do' },
  ]);
});

test('mốc mới thay mốc bắt đầu và kết thúc cũ; tệp mốc không bị đọc nhầm là ticket (kiem vẫn xanh)', (t) => {
  const dir = makeDir(t, [ticketFile('01', 'ready-for-agent')]);
  writeMarks(dir, { startedAt: 100, finishedAt: 200 });
  assert.equal(run(['gop-cuoi', dir, '--gio', '300']).code, 0);
  assert.deepEqual(parseMarks(fs.readFileSync(path.join(dir, MARKS_FILE), 'utf8')).marks, { startedAt: 100, finishedAt: 300, fullChecks: [] });
  const kiem = JSON.parse(run(['kiem', dir, '--json']).stdout);
  assert.equal(kiem.ok, true);
  assert.equal(kiem.tickets.length, 1);
});

test('lệnh ghi mốc lô: đầu vào sai thoát 2 và không ghi (giờ âm hay không phải số, kết quả lạ, kết thúc sớm hơn bắt đầu, kết thúc lượt chưa bắt đầu)', (t) => {
  const dir = makeDir(t);
  const file = path.join(dir, MARKS_FILE);
  for (const args of [
    ['bat-dau-lo', '--gio=-5'],
    ['bat-dau-lo', '--gio', 'abc'],
    ['gop-cuoi', '--gio', '1e3'],
    ['ket-thuc-kiem', '--ket-qua', 'xanh', '--gio', '30'],
    ['ket-thuc-kiem', '--gio', '30'],
  ]) {
    const r = run([args[0], dir, ...args.slice(1)]);
    assert.equal(r.code, 2, args.join(' '));
    assert.ok(!fs.existsSync(file), `không được ghi: ${args.join(' ')}`);
  }
  // Lượt đang mở mà kết quả lạ hay giờ kết thúc sớm hơn giờ bắt đầu: từ chối, không ghi mốc.
  assert.equal(run(['bat-dau-kiem', dir, '--gio', '100']).code, 0);
  for (const args of [['--ket-qua', 'vàng', '--gio', '130'], ['--ket-qua', 'xanh', '--gio', '50']]) {
    const r = run(['ket-thuc-kiem', dir, ...args]);
    assert.equal(r.code, 2, args.join(' '));
    assert.ok(!fs.existsSync(file), `không được ghi: ${args.join(' ')}`);
  }
  // Kết thúc sớm hơn mốc bắt đầu đã ghi trước đó cũng bị từ chối, tệp giữ nguyên.
  assert.equal(run(['bat-dau-lo', dir, '--gio', '500']).code, 0);
  const before = fs.readFileSync(file, 'utf8');
  const r = run(['gop-cuoi', dir, '--gio', '100']);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /không được sớm hơn/);
  assert.equal(fs.readFileSync(file, 'utf8'), before);
  // Tệp mốc cũ hỏng không bị ghi đè.
  fs.writeFileSync(file, '{không phải json');
  assert.equal(run(['bat-dau-lo', dir, '--gio', '1']).code, 2);
  assert.equal(fs.readFileSync(file, 'utf8'), '{không phải json');
});

test('logic mốc: validateMarks và updateMarks kiểm đúng và không xem đồng hồ', () => {
  assert.deepEqual(validateMarks({ startedAt: 5, finishedAt: 5 }).marks, { startedAt: 5, finishedAt: 5, fullChecks: [] });
  assert.equal(validateMarks({ startedAt: 5, finishedAt: 4 }).ok, false);
  assert.equal(validateMarks({ fullChecks: [{ seconds: 1, result: 'vàng' }] }).ok, false);
  assert.equal(validateMarks({ fullChecks: 'x' }).ok, false);
  assert.equal(validateMarks(null).ok, false);
  const once = updateMarks(null, { startedAt: 10, addFullChecks: [{ seconds: 3, result: 'xanh' }] });
  const twice = updateMarks(once.marks, { finishedAt: 50, addFullChecks: [{ seconds: 4, result: 'do' }] });
  assert.deepEqual(twice.marks, { startedAt: 10, finishedAt: 50, fullChecks: [{ seconds: 3, result: 'xanh' }, { seconds: 4, result: 'do' }] });
  assert.equal(parseMarks('[]').ok, false);
});

test('thời gian lượt kiểm đầy đủ không bị cộng vào ticket nào: phần làm vẫn chỉ là tổng các ticket', (t) => {
  const dir = makeDir(t, NEW_SAMPLE);
  const before = JSON.parse(run(['tong-hop', dir, '--json']).stdout);
  writeMarks(dir, { checks: [{ seconds: 600, result: 'do' }, { seconds: 400, result: 'xanh' }] });
  const after = JSON.parse(run(['tong-hop', dir, '--json']).stdout);
  assert.equal(after.batch.fullCheckSeconds, 1000);
  assert.equal(after.batch.workSeconds, 1070);
  // Số đo từng ticket và phần tổng hợp cũ không đổi vì có lượt kiểm.
  assert.deepEqual(after.tickets, before.tickets);
  assert.deepEqual(after.summary, before.summary);
  assert.equal(after.summary.meanSeconds, 356.67); // (120 + 500 + 450) / 3, không có 1000 giây kiểm đầy đủ
});

// ---------------------------------------------------------------------------
// Tiêu chí 2: tổng hợp trên lô mẫu, dạng chữ và dạng JSON.

function sampleDir(t) {
  const dir = makeDir(t, NEW_SAMPLE);
  writeMarks(dir, { startedAt: 1000, finishedAt: 4600, checks: [{ seconds: 60, result: 'do' }, { seconds: 45, result: 'xanh' }] });
  return dir;
}

test('tong-hop --json trên lô mẫu trả đúng tổng thời gian lô, làm, chờ, tạm dừng, kiểm đầy đủ và ticket vượt mục tiêu', (t) => {
  const dir = sampleDir(t);
  const r = run(['tong-hop', dir, '--json']);
  assert.equal(r.code, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.deepEqual(out.batch, {
    batchBasis: 'gop-cuoi',
    targetSeconds: 600,
    withinTarget: null,
    overTargetSeconds: null,
    reviewCount: 0,
    reviewSeconds: null,
    queueWaitCount: 0,
    queueWaitSeconds: null,
    hookSeconds: null,
    commitCount: null,
    parallel: false,
    batchSeconds: 3600,
    workSeconds: 1070,
    waitSeconds: 100,
    pausedSeconds: 3360,
    workMissing: [4],
    waitMissing: [3, 4],
    pausedMissing: [3, 4],
    interruptionSeconds: null,
    interruptionCount: null,
    fullChecks: [{ seconds: 60, result: 'do' }, { seconds: 45, result: 'xanh' }],
    fullCheckSeconds: 105,
    overTargetCount: 2,
    overTarget: [
      { number: 2, phase: 'fix', seconds: 300, total: 500, target: 420 },
      { number: 3, phase: 'implement', seconds: 450, total: 450, target: 420 },
    ],
  });
  assert.deepEqual(out.marks, { startedAt: 1000, finishedAt: 4600, fullChecks: out.batch.fullChecks });
  // Số đo từng ticket có thêm phần đọc được từ các dòng mới.
  const t1 = out.tickets.find((x) => x.number === 1);
  assert.equal(t1.extra.waitSeconds, 30);
  assert.equal(t1.extra.pausedSeconds, 0);
  assert.equal(out.tickets.find((x) => x.number === 4).extra.waitSeconds, null);
  // Khoá cũ giữ nguyên.
  assert.equal(out.summary.finished, 4);
  assert.equal(out.summary.timed, 3);
});

test('tong-hop dạng chữ trên lô mẫu hiện đủ các số tổng hợp cả lô và ticket vượt mục tiêu', (t) => {
  const dir = sampleDir(t);
  const r = run(['tong-hop', dir]);
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /Tổng thời gian lô \(theo đồng hồ\): 3\.600 giây\./);
  assert.match(r.stdout, /Phần làm: 1\.070 giây; phần chờ: 100 giây; phần tạm dừng: 3\.360 giây\./);
  assert.match(r.stdout, /Lượt kiểm đầy đủ sau đợt gộp: 2 lượt \(xanh 1, đỏ 1\), tổng 105 giây\./);
  assert.match(r.stdout, /Ticket vượt mục tiêu: 2: 02 \(chặng dài nhất sửa lại 300 giây, tổng 500, mục tiêu 420\); 03 \(chặng dài nhất thực hiện 450 giây, tổng 450, mục tiêu 420\)\./);
  assert.match(r.stdout, /Ticket thiếu thời gian chờ, không tính vào tổng: 03, 04\./);
  assert.match(r.stdout, /Ticket thiếu thời gian làm, không tính vào tổng: 04\./);
  // Phần tổng hợp cũ vẫn còn.
  assert.match(r.stdout, /Ticket đã xong: 4 \(có số đo: 3, chưa có số đo: 1\)/);
});

test('aggregateBatch thuần: thiếu một mốc thì tổng thời gian lô là null; mốc kết thúc bằng bắt đầu thì là 0', () => {
  const entries = batchMetrics(readBatch(NEW_SAMPLE).tickets, NEW_SAMPLE);
  assert.equal(aggregateBatch(entries, { startedAt: 10, fullChecks: [] }).batchSeconds, null);
  assert.equal(aggregateBatch(entries, { finishedAt: 10, fullChecks: [] }).batchSeconds, null);
  assert.equal(aggregateBatch(entries, { startedAt: 10, finishedAt: 10, fullChecks: [] }).batchSeconds, 0);
  // Có mốc mà chưa ghi lượt kiểm nào: tổng thời gian kiểm đầy đủ là null, không phải 0.
  assert.equal(aggregateBatch(entries, { startedAt: 10, fullChecks: [] }).fullCheckSeconds, null);
});

test('ticket đang chạy không được tính vào tổng làm, chờ và tạm dừng', () => {
  const entries = batchMetrics(readBatch(NEW_SAMPLE).tickets, NEW_SAMPLE);
  const b = aggregateBatch(entries, null);
  assert.equal(b.workSeconds, 1070);
  assert.equal(b.waitSeconds, 100);
  assert.equal(b.pausedSeconds, 3360);
});

// ---------------------------------------------------------------------------
// Tiêu chí 3: lô của bản trước vẫn cho phần tổng hợp cũ; số mới là không có, không phải 0.

test('lô cũ không mốc, không số đo mới: phần tổng hợp cũ y nguyên, các số mới là null và hiện "không có"', (t) => {
  const dir = makeDir(t, OLD_SAMPLE);
  const out = JSON.parse(run(['tong-hop', dir, '--json']).stdout);
  assert.deepEqual(out.summary, {
    finished: 4,
    measured: 3,
    unmeasured: [4],
    timed: 3,
    meanSeconds: 250,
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
  const b = out.batch;
  for (const key of ['batchSeconds', 'waitSeconds', 'pausedSeconds', 'fullCheckSeconds', 'overTargetCount']) {
    assert.equal(b[key], null, `${key} phải là null, không phải 0`);
  }
  assert.deepEqual(b.fullChecks, []);
  assert.deepEqual(b.overTarget, []);
  assert.equal(out.marks, null);
  assert.equal(b.workSeconds, 750, 'thời gian làm đọc được từ dòng thời gian cũ');
  assert.deepEqual(b.waitMissing, [1, 2, 3, 4]);

  const text = run(['tong-hop', dir]).stdout;
  assert.match(text, /Ticket đã xong: 4 \(có số đo: 3, chưa có số đo: 1\)/);
  assert.match(text, /Tổng thời gian lô \(theo đồng hồ\): không có\./);
  assert.match(text, /Phần làm: 750 giây; phần chờ: không có; phần tạm dừng: không có\./);
  assert.match(text, /Lượt kiểm đầy đủ sau đợt gộp: không có\./);
  assert.match(text, /Ticket vượt mục tiêu: không có\./);
  assert.ok(!/Ticket thiếu thời gian chờ/.test(text), 'cả lô đều thiếu thì không liệt kê từng ticket');
});

test('lô không có số đo nào: mọi số làm, chờ, tạm dừng là null chứ không phải 0, không NaN', () => {
  const none = [ticketFile('01', 'dat'), ticketFile('02', 'hong')];
  const entries = batchMetrics(readBatch(none).tickets, none);
  const b = aggregateBatch(entries, null);
  assert.equal(b.workSeconds, null);
  assert.equal(b.waitSeconds, null);
  assert.equal(b.pausedSeconds, null);
  assert.deepEqual(b.workMissing, [1, 2]);
  assert.deepEqual(aggregateMetrics(entries).unmeasured, [1, 2]);
  assert.match(formatBatchSummary(b), /Phần làm: không có; phần chờ: không có; phần tạm dừng: không có\./);
});

test('có mốc hoặc số đo mới mà không ticket nào vượt mục tiêu thì số ticket vượt là 0, khác với không có dữ liệu', () => {
  const files = [ticketFile('01', 'dat', '- Thời gian (giây): thực hiện 100, tổng 100\n- Chờ và tạm dừng (giây): chờ 5, tạm dừng 6')];
  const entries = batchMetrics(readBatch(files).tickets, files);
  const b = aggregateBatch(entries, null);
  assert.equal(b.overTargetCount, 0);
  assert.deepEqual(b.overTarget, []);
  assert.match(formatBatchSummary(b), /Ticket vượt mục tiêu: 0\./);
  // Chỉ có mốc lô (ticket không có dòng mới) cũng coi là lô có số đo mới.
  const old = [ticketFile('01', 'dat', '- Thời gian (giây): thực hiện 100, tổng 100')];
  assert.equal(aggregateBatch(batchMetrics(readBatch(old).tickets, old), null).overTargetCount, null);
  assert.equal(aggregateBatch(batchMetrics(readBatch(old).tickets, old), { startedAt: 1, finishedAt: 2, fullChecks: [] }).overTargetCount, 0);
});

test('tệp mốc hỏng: tong-hop vẫn chạy, bỏ qua mốc và nêu lỗi (không thoát lỗi)', (t) => {
  const dir = makeDir(t, NEW_SAMPLE);
  fs.writeFileSync(path.join(dir, MARKS_FILE), '{"startedAt": "sáng"}');
  const r = run(['tong-hop', dir, '--json']);
  assert.equal(r.code, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.batch.batchSeconds, null);
  assert.match(out.marksError, /mốc bắt đầu phải là số giây epoch/);
  assert.match(run(['tong-hop', dir]).stdout, /Tệp mốc lô không đọc được, bỏ qua mốc/);
});

test('trợ giúp của công cụ nêu các lệnh ghi mốc lô, và moc-lo không còn tuỳ chọn nào', () => {
  const help = run(['--help']).stdout;
  assert.match(help, /moc-lo <thư-mục-lô> \[--json\]/);
  for (const cmd of ['bat-dau-lo', 'gop-cuoi', 'bat-dau-kiem', 'ket-thuc-kiem']) assert.ok(help.includes(`  ${cmd} <thư-mục-lô>`), cmd);
  for (const opt of ['--bat-dau', '--ket-thuc', '--kiem-day-du']) assert.ok(!help.includes(opt), opt);
});
