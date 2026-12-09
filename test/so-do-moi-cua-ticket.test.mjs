// Số đo mới của ticket: chờ, tạm dừng, sự cố treo, vượt mục tiêu, được kiểm bằng, loại lý do "kiểm đợt gộp"
// (lib/tickets/metrics.mjs, lib/tickets/write.mjs, bin/tf-lo.mjs). Thời gian luôn là số truyền vào; không đồng hồ, không mạng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import {
  FAILURE_KIND_NAMES,
  formatMetricLines,
  normalizeFailureKind,
  overTarget,
  readExtraMetrics,
  readMetrics,
  validateMetrics,
  validateResult,
  writeResult,
} from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

const TICKET = `# 06: Số đo mới

**What to build:** Mô tả.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Tiêu chí một
`;

// Tổng năm chặng = 405; chặng dài nhất là "sửa lại" (200).
const DURATIONS = { implement: 120, test: 30, review: 45, merge: 10, fix: 200 };
const NO_EXTRA = { waitSeconds: null, pausedSeconds: null, hangs: null, overTarget: null, verifiedBy: null };

const countResults = (text) => text.split(/\r?\n/).filter((l) => /^#{2,6}\s+(Kết quả|Result|Results)\s*$/i.test(l)).length;

function makeDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-sodo-moi-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function makeTicket(t, content = TICKET) {
  const dir = makeDir(t);
  const file = path.join(dir, '06-t.md');
  fs.writeFileSync(file, content);
  return { dir, file };
}

/** Repo giả (có `.git`) với tệp cấu hình tuỳ chọn; ticket nằm trong thư mục con của nó. */
function makeRepoTicket(t, config) {
  const root = makeDir(t);
  fs.mkdirSync(path.join(root, '.git'));
  if (config !== undefined) {
    fs.mkdirSync(path.join(root, '.claude'));
    fs.writeFileSync(path.join(root, '.claude', 'ticket-flow.json'), JSON.stringify(config));
  }
  const dir = path.join(root, '.scratch', 'lo', 'issues');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, '06-t.md');
  fs.writeFileSync(file, TICKET);
  return { root, file };
}

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** Chạy một lệnh-con ghi mốc của công cụ trên thư mục lô `dir` và kiểm đã ghi được. */
function mark(dir, command, ...args) {
  const r = run([command, dir, ...args]);
  assert.equal(r.code, 0, `${command} ${args.join(' ')}: ${r.stderr.split('\n\n')[0]}`);
  return r;
}

/**
 * Ghi vào tệp số đo của lô (cạnh tệp ticket 06) các chặng: thực hiện 150, review 45, gộp 10, sửa lại `fix`.
 * Chặng test không có mốc nên là 0; tổng 405 khi sửa lại 200. Giờ cố định.
 */
function recordPhases(file, { fix = 200 } = {}) {
  const dir = path.dirname(file);
  let at = 1000;
  for (const [name, seconds] of [['thuc-hien', 150], ['review', 45], ['gop', 10], ['sua-lai', fix]]) {
    mark(dir, 'mo-chang', '--ticket', '6', '--chang', name, '--gio', String(at));
    mark(dir, 'dong-chang', '--ticket', '6', '--chang', name, '--gio', String(at + seconds));
    at += seconds;
  }
}

// ---------------------------------------------------------------------------
// Tiêu chí 1: chờ, tạm dừng, sự cố treo ghi rồi đọc lại; tổng làm vẫn chỉ là tổng năm chặng.

test('ghi chờ, tạm dừng và sự cố treo rồi đọc lại đúng giá trị; tổng làm vẫn là tổng năm chặng', () => {
  const out = writeResult(TICKET, {
    status: 'dat',
    durations: DURATIONS,
    failures: ['hook'],
    waitSeconds: 75.5,
    pausedSeconds: 3360,
    hangs: { count: 2, seconds: 1020 },
  });
  const extra = readExtraMetrics(out);
  assert.equal(extra.waitSeconds, 75.5);
  assert.equal(extra.pausedSeconds, 3360);
  assert.deepEqual(extra.hangs, { count: 2, seconds: 1020 });
  // Chờ và tạm dừng không đi vào tổng: dòng thời gian cũ giữ nguyên, tổng đúng 405.
  assert.equal(readMetrics(out).timing.total, 405);
  assert.match(out, /\n- Thời gian \(giây\): thực hiện 120, test 30, review 45, gộp 10, sửa lại 200, tổng 405\n/);
  assert.match(out, /\n- Chờ và tạm dừng \(giây\): chờ 75\.5, tạm dừng 3360\n/);
  assert.match(out, /\n- Sự cố treo: 2 lần, tổng 1020 giây\n/);
  assert.equal(countResults(out), 1);
  // Sự cố treo không phải lần trượt.
  assert.deepEqual(readMetrics(out).failures, ['hook']);
});

test('chỉ ghi chờ (không ghi tạm dừng) thì tạm dừng đọc lại là rỗng chứ không phải 0; ghi lại thay trọn, không lặp dòng', () => {
  const once = writeResult(TICKET, { status: 'dat', waitSeconds: 12 });
  assert.deepEqual(readExtraMetrics(once), { ...NO_EXTRA, waitSeconds: 12 });
  const twice = writeResult(once, { status: 'dat', pausedSeconds: 30, hangs: { count: 0, seconds: 0 } });
  assert.deepEqual(readExtraMetrics(twice), { ...NO_EXTRA, pausedSeconds: 30, hangs: { count: 0, seconds: 0 } });
  assert.equal(countResults(twice), 1);
  assert.equal(twice.split('\n').filter((l) => l.startsWith('- Chờ và tạm dừng')).length, 1);
});

test('ghi lấy chờ, tạm dừng, sự cố treo từ tệp số đo (mo-cho, tam-dung, ghi-treo), ghi vào mục kết quả, in JSON; chờ và tạm dừng không cộng vào tổng làm', (t) => {
  const { dir, file } = makeTicket(t);
  recordPhases(file);
  mark(dir, 'mo-cho', '--ticket', '6', '--gio', '3000');
  mark(dir, 'dong-cho', '--ticket', '6', '--gio', '3040');
  // Tạm dừng tính cho ticket có chặng mở lúc đó: mở thêm một khoảng của chặng thực hiện (sau mọi mốc khác), tạm dừng 900 giây rồi đóng.
  mark(dir, 'mo-chang', '--ticket', '6', '--chang', 'thuc-hien', '--gio', '4000');
  mark(dir, 'tam-dung', '--gio', '4010');
  mark(dir, 'chay-tiep', '--gio', '4910');
  mark(dir, 'dong-chang', '--ticket', '6', '--chang', 'thuc-hien', '--gio', '4920');
  mark(dir, 'ghi-treo', '--ticket', '6', '--giay', '610');
  const r = run(['ghi', file, '--trang-thai', 'dat', '--sua', '0', '--muc-tieu', '100000', '--json']);
  assert.equal(r.code, 0, r.stderr);
  const json = JSON.parse(r.stdout);
  assert.equal(json.waitSeconds, 40);
  assert.equal(json.pausedSeconds, 900);
  assert.deepEqual(json.hangs, { count: 1, seconds: 610 });
  const text = fs.readFileSync(file, 'utf8');
  const phases = Object.values(json.durations).reduce((a, b) => a + b, 0);
  assert.equal(readMetrics(text).timing.total, phases, 'tổng làm là tổng năm chặng, không gồm chờ và tạm dừng');
  assert.deepEqual(readExtraMetrics(text), { ...NO_EXTRA, waitSeconds: 40, pausedSeconds: 900, hangs: { count: 1, seconds: 610 } });
});

// ---------------------------------------------------------------------------
// Tiêu chí 2: vượt mục tiêu.

test('tổng làm lớn hơn mục tiêu thì ghi dòng vượt mục tiêu kèm đúng chặng dài nhất và số giây', () => {
  const out = writeResult(TICKET, { status: 'dat', durations: DURATIONS, targetSeconds: 300 });
  assert.match(out, /\n- Vượt mục tiêu \(giây\): chặng dài nhất sửa lại 200, tổng 405, mục tiêu 300\n/);
  assert.deepEqual(readExtraMetrics(out).overTarget, { phase: 'fix', seconds: 200, total: 405, target: 300 });
  // Chặng dài nhất đổi theo dữ liệu: cùng mục tiêu, chặng thực hiện dài nhất.
  const other = writeResult(TICKET, { status: 'dat', durations: { implement: 500, test: 10 }, targetSeconds: 300 });
  assert.deepEqual(readExtraMetrics(other).overTarget, { phase: 'implement', seconds: 500, total: 510, target: 300 });
});

test('tổng làm bằng hoặc dưới mục tiêu thì không có dòng vượt mục tiêu', () => {
  for (const target of [405, 406, 1000]) {
    const out = writeResult(TICKET, { status: 'dat', durations: DURATIONS, targetSeconds: target });
    assert.ok(!out.includes('Vượt mục tiêu'), `mục tiêu ${target}`);
    assert.equal(readExtraMetrics(out).overTarget, null);
  }
  assert.equal(overTarget(DURATIONS, 404).total, 405, 'lớn hơn 1 giây đã là vượt');
  // Không truyền mục tiêu hay không có thời gian thì không có gì để so.
  assert.equal(overTarget(DURATIONS, undefined), null);
  assert.equal(overTarget(undefined, 10), null);
  assert.deepEqual(formatMetricLines({ durations: DURATIONS }).filter((l) => l.includes('Vượt')), []);
});

test('chờ và tạm dừng không được tính khi so với mục tiêu', () => {
  const out = writeResult(TICKET, { status: 'dat', durations: { implement: 100 }, waitSeconds: 5000, pausedSeconds: 5000, targetSeconds: 420 });
  assert.equal(readExtraMetrics(out).overTarget, null);
});

test('hai chặng dài bằng nhau thì chọn chặng đứng trước theo thứ tự các chặng', () => {
  const out = writeResult(TICKET, { status: 'dat', durations: { review: 200, test: 200, fix: 200 }, targetSeconds: 100 });
  assert.equal(readExtraMetrics(out).overTarget.phase, 'test');
});

test('ghi qua lệnh: --muc-tieu thắng cấu hình; không có cấu hình thì mặc định 180; cấu hình của repo được dùng', (t) => {
  // Tổng 405: vượt mặc định 180, nên có dòng với mục tiêu 180.
  const plain = makeTicket(t);
  recordPhases(plain.file);
  assert.equal(run(['ghi', plain.file, '--trang-thai', 'dat', '--sua', '0']).code, 0);
  assert.equal(readExtraMetrics(fs.readFileSync(plain.file, 'utf8')).overTarget.target, 180);

  // --muc-tieu 300: có dòng, JSON nêu chặng dài nhất.
  const flag = makeTicket(t);
  recordPhases(flag.file);
  const rf = run(['ghi', flag.file, '--trang-thai', 'dat', '--sua', '0', '--muc-tieu', '300', '--json']);
  assert.equal(rf.code, 0, rf.stderr);
  assert.deepEqual(JSON.parse(rf.stdout).overTarget, { phase: 'fix', seconds: 200, total: 405, target: 300 });
  assert.deepEqual(readExtraMetrics(fs.readFileSync(flag.file, 'utf8')).overTarget, { phase: 'fix', seconds: 200, total: 405, target: 300 });

  // Cấu hình repo ticketTargetSeconds 100 → có dòng; --muc-tieu 1000 ghi đè → không có dòng.
  const repo = makeRepoTicket(t, { ticketTargetSeconds: 100 });
  recordPhases(repo.file);
  assert.equal(run(['ghi', repo.file, '--trang-thai', 'dat', '--sua', '0']).code, 0);
  assert.equal(readExtraMetrics(fs.readFileSync(repo.file, 'utf8')).overTarget.target, 100);
  assert.equal(run(['ghi', repo.file, '--trang-thai', 'dat', '--sua', '0', '--muc-tieu', '1000']).code, 0);
  assert.equal(readExtraMetrics(fs.readFileSync(repo.file, 'utf8')).overTarget, null);

  // Repo có `.git` nhưng không có tệp cấu hình: mặc định 180 (tổng 605 > 180).
  const bare = makeRepoTicket(t);
  recordPhases(bare.file, { fix: 400 });
  assert.equal(run(['ghi', bare.file, '--trang-thai', 'dat', '--sua', '0']).code, 0);
  assert.equal(readExtraMetrics(fs.readFileSync(bare.file, 'utf8')).overTarget.target, 180);
});

test('ghi: --muc-tieu không phải số lớn hơn 0 bị từ chối (thoát 2, tệp không đổi)', (t) => {
  const { file } = makeTicket(t);
  recordPhases(file);
  const before = fs.readFileSync(file, 'utf8');
  for (const v of ['0', 'abc', '-5', '1e3']) {
    const r = run(['ghi', file, '--trang-thai', 'dat', '--sua', '0', `--muc-tieu=${v}`]);
    assert.equal(r.code, 2, v);
    assert.match(r.stderr, /--muc-tieu phải là số giây/);
  }
  assert.equal(fs.readFileSync(file, 'utf8'), before);
});

// ---------------------------------------------------------------------------
// Tiêu chí 3: loại lý do trượt "kiểm đợt gộp".

test('loại lý do trượt "kiểm đợt gộp" được nhận ở dạng có dấu, không dấu và khoá chuẩn', () => {
  for (const raw of ['kiểm đợt gộp', 'Kiểm Đợt Gộp', 'kiem-dot-gop', 'kiem dot gop', 'kiem_dot_gop', 'merge-check']) {
    assert.equal(normalizeFailureKind(raw), 'merge-check', raw);
  }
  assert.ok(FAILURE_KIND_NAMES.includes('kiem-dot-gop'));
  const out = writeResult(TICKET, { status: 'dat', failures: ['kiểm đợt gộp', 'kiem-dot-gop', 'hook'] });
  assert.match(out, /\n- Các lần trượt: kiểm đợt gộp, kiểm đợt gộp, hook\n/);
  assert.deepEqual(readMetrics(out).failures, ['merge-check', 'merge-check', 'hook']);
});

test('loại lạ vẫn bị báo lỗi kèm danh sách hợp lệ có cả kiem-dot-gop', () => {
  const r = validateResult({ status: 'dat', failures: ['kiem-dot-gop', 'lười'] });
  assert.equal(r.ok, false);
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /"lười"/);
  for (const name of FAILURE_KIND_NAMES) assert.ok(r.errors[0].includes(name), `danh sách hợp lệ thiếu ${name}`);
  assert.match(r.errors[0], /kiem-dot-gop/);
});

test('ghi-truot nhận kiem-dot-gop và dạng có dấu, ghi lấy các lần trượt đó; loại lạ thoát 2 kèm danh sách hợp lệ', (t) => {
  const { dir, file } = makeTicket(t);
  for (const [kind, reason] of [['kiem-dot-gop', 'kiểm đợt gộp đỏ'], ['kiểm đợt gộp', 'kiểm đợt gộp đỏ lần hai'], ['test', 'test đỏ']]) {
    mark(dir, 'ghi-truot', '--ticket', '6', '--loai', kind, '--ly-do', reason);
  }
  const r = run(['ghi', file, '--trang-thai', 'dat', '--sua', '3', '--json']);
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).failures, ['merge-check', 'merge-check', 'test']);
  assert.deepEqual(readMetrics(fs.readFileSync(file, 'utf8')).failures, ['merge-check', 'merge-check', 'test']);

  const before = fs.readFileSync(path.join(dir, 'so-do-lo.json'), 'utf8');
  const bad = run(['ghi-truot', dir, '--ticket', '6', '--loai', 'kiem-gop', '--ly-do', 'x']);
  assert.equal(bad.code, 2);
  assert.match(bad.stderr, /"kiem-gop"[^\n]*hook, test, review, xung-dot, thieu-commit, kiem-dot-gop/);
  assert.equal(fs.readFileSync(path.join(dir, 'so-do-lo.json'), 'utf8'), before);
});

// ---------------------------------------------------------------------------
// Tiêu chí 4: dòng "được kiểm bằng gì"; giá trị thời gian sai bị từ chối.

test('dòng được kiểm bằng gì ghi rồi đọc lại; nhiều dòng gộp thành một dòng; trống thì không ghi', () => {
  const text = 'test liên quan (node --test test/a.mjs), hook: không có, lượt kiểm đợt gộp 2';
  const out = writeResult(TICKET, { status: 'dat', verifiedBy: text });
  assert.match(out, /\n- Được kiểm bằng: test liên quan \(node --test test\/a\.mjs\), hook: không có, lượt kiểm đợt gộp 2\n/);
  assert.equal(readExtraMetrics(out).verifiedBy, text, 'dấu hai chấm trong giá trị không làm mất phần sau');
  const multi = writeResult(TICKET, { status: 'dat', verifiedBy: 'dòng một\n## Kết quả\n  dòng hai' });
  assert.equal(countResults(multi), 1, 'giá trị nhiều dòng không được tạo thêm mục kết quả');
  assert.equal(readExtraMetrics(multi).verifiedBy, 'dòng một ## Kết quả dòng hai');
  const empty = writeResult(TICKET, { status: 'dat', verifiedBy: '   ' });
  assert.ok(!empty.includes('Được kiểm bằng'));
  assert.equal(readExtraMetrics(empty).verifiedBy, null);
});

test('ghi qua lệnh: --kiem-bang ghi và đọc lại', (t) => {
  const { file } = makeTicket(t);
  const r = run(['ghi', file, '--trang-thai', 'dat', '--kiem-bang', 'test liên quan, hook, lượt kiểm đợt gộp 1', '--json']);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).verifiedBy, 'test liên quan, hook, lượt kiểm đợt gộp 1');
  assert.equal(readExtraMetrics(fs.readFileSync(file, 'utf8')).verifiedBy, 'test liên quan, hook, lượt kiểm đợt gộp 1');
});

test('thời gian âm hoặc không phải số bị từ chối ở phần logic', () => {
  for (const bad of [-1, NaN, Infinity, '30', {}]) {
    assert.equal(validateMetrics({ waitSeconds: bad }).ok, false, `chờ ${String(bad)}`);
    assert.equal(validateMetrics({ pausedSeconds: bad }).ok, false, `tạm dừng ${String(bad)}`);
    assert.equal(validateMetrics({ hangs: { count: 1, seconds: bad } }).ok, false, `treo ${String(bad)}`);
  }
  for (const bad of [-1, 1.5, '2', NaN]) assert.equal(validateMetrics({ hangs: { count: bad, seconds: 5 } }).ok, false, `số lần treo ${String(bad)}`);
  assert.equal(validateMetrics({ hangs: { count: 0, seconds: 5 } }).ok, false, 'không lần nào mà có giây');
  for (const bad of [0, -3, NaN, 'x']) assert.equal(validateMetrics({ targetSeconds: bad }).ok, false, `mục tiêu ${String(bad)}`);
  assert.throws(() => writeResult(TICKET, { status: 'dat', waitSeconds: -1 }), /thời gian chờ phải là số giây/);
  assert.equal(validateMetrics({ waitSeconds: 0, pausedSeconds: 0, hangs: { count: 0, seconds: 0 } }).ok, true, '0 hợp lệ');
});

test('chờ, tạm dừng, sự cố treo sai giờ hay sai số giây bị từ chối với mã thoát 2 và không ghi tệp số đo', (t) => {
  const { dir, file } = makeTicket(t);
  const before = fs.readFileSync(file, 'utf8');
  const cases = [
    [['mo-cho', '--ticket', '6', '--gio=-3'], /--gio/],
    [['mo-cho', '--ticket', '6', '--gio', 'abc'], /--gio/],
    [['tam-dung', '--gio=-1'], /--gio/],
    [['tam-dung', '--gio', '1e3'], /--gio/],
    [['ghi-treo', '--ticket', '6', '--giay', 'abc'], /--giay phải là số giây/],
    [['ghi-treo', '--ticket', '6', '--giay=-1'], /--giay phải là số giây/],
    [['ghi-treo', '--ticket', '6'], /--giay/],
    [['ghi-treo', '--ticket', '9', '--giay', '5'], /không có trong lô/],
  ];
  for (const [args, pattern] of cases) {
    const r = run([args[0], dir, ...args.slice(1)]);
    assert.equal(r.code, 2, args.join(' '));
    assert.match(r.stderr, pattern, args.join(' '));
  }
  assert.equal(fs.readFileSync(file, 'utf8'), before);
  assert.deepEqual(fs.readdirSync(dir), ['06-t.md'], 'không tạo tệp số đo');
});

test('--help của công cụ nêu các lệnh ghi chờ, tạm dừng, treo, các tuỳ chọn còn lại của ghi và loại lý do mới', () => {
  const r = run(['--help']);
  assert.equal(r.code, 0);
  for (const opt of ['mo-cho', 'dong-cho', 'tam-dung', 'chay-tiep', 'ghi-treo', '--kiem-bang', '--muc-tieu', 'kiem-dot-gop', 'ticketTargetSeconds']) {
    assert.ok(r.stdout.includes(opt), `--help thiếu ${opt}`);
  }
});

// ---------------------------------------------------------------------------
// Tiêu chí 5: ticket của bản trước đọc được với các giá trị mới rỗng.

const OLD_TICKET = `${TICKET}
## Kết quả

- Trạng thái: dat
- Số lần sửa đã dùng: 1
- Kết quả test: xanh
- Thời gian (giây): thực hiện 120, test 30, review 45, gộp 10, sửa lại 200, tổng 405
- Các lần trượt: hook, xung đột
`;

test('ticket của bản trước không có dòng mới nào vẫn đọc được: giá trị mới rỗng (null), số đo cũ nguyên vẹn', () => {
  assert.deepEqual(readExtraMetrics(OLD_TICKET), NO_EXTRA);
  assert.deepEqual(readMetrics(OLD_TICKET), {
    timing: { ...DURATIONS, total: 405 },
    failures: ['hook', 'conflict'],
  });
  // Không có mục kết quả, văn bản trống, hay mục kết quả viết tay: cũng rỗng, không ném lỗi.
  for (const text of [TICKET, '', `${TICKET}\n## Kết quả\n\nxong rồi\n`]) assert.deepEqual(readExtraMetrics(text), NO_EXTRA);
});

test('ghi lên ticket cũ giữ các dòng cũ đúng định dạng và thêm dòng mới sau chúng; dòng mới hỏng thì bị bỏ qua khi đọc', () => {
  const out = writeResult(OLD_TICKET, { status: 'dat', durations: DURATIONS, failures: ['hook'], waitSeconds: 10, verifiedBy: 'hook' });
  const lines = out.split('\n');
  const at = (prefix) => lines.findIndex((l) => l.startsWith(prefix));
  assert.ok(at('- Thời gian (giây)') < at('- Các lần trượt') && at('- Các lần trượt') < at('- Chờ và tạm dừng') && at('- Chờ và tạm dừng') < at('- Được kiểm bằng'));
  const garbled = `${TICKET}\n## Kết quả\n\n- Chờ và tạm dừng (giây): chờ abc, tạm dừng\n- Sự cố treo: nhiều lần\n- Vượt mục tiêu (giây): chặng dài nhất lạ 5, tổng 9\n`;
  assert.deepEqual(readExtraMetrics(garbled), NO_EXTRA);
});
