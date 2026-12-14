// Mở chặng review tự đóng chặng thực hiện/sửa lại/sửa ghi chú của chính ticket; tổng thời gian lô trừ khoảng nghỉ sau xanh.
// Gọi công cụ dòng lệnh thật với giờ cố định (`--gio`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext } from '../lib/check/index.mjs';
import { readMainWithSplits } from '../lib/check/tep-tach.mjs';
import { MARKS_FILE, TIMELINE_FILE } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}
const ok = (args) => {
  const r = run(args);
  assert.equal(r.code, 0, `${args.join(' ')}: ${r.stderr}${r.stdout}`);
  return r;
};

const ticket = (n) => ({
  name: `${n}-t.md`,
  content: `# ${n}: Ticket ${n}\n\n**Status:** dat\n\n- [ ] một\n\n## Kết quả\n\n- Trạng thái: dat\n- Thời gian (giây): thực hiện 100, tổng 100\n`,
});
function makeDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-lo-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const f of [ticket('01'), ticket('02')]) fs.writeFileSync(path.join(dir, f.name), f.content);
  return dir;
}
const readJson = (dir, f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const open = (dir, n, chang, gio, extra = []) => run(['mo-chang', dir, '--ticket', String(n), '--chang', chang, '--gio', String(gio), ...extra]);

test('mở review tự đóng chặng thực hiện của chính ticket tại cùng giờ, nêu chặng đã đóng', (t) => {
  const dir = makeDir(t);
  ok(['mo-chang', dir, '--ticket', '1', '--chang', 'thuc-hien', '--gio', '1000']);
  ok(['mo-chang', dir, '--ticket', '2', '--chang', 'thuc-hien', '--gio', '1000']);
  const r = ok(['mo-chang', dir, '--ticket', '1', '--chang', 'review', '--gio', '1100', '--json']);
  assert.deepEqual(JSON.parse(r.stdout).closed, ['implement']);
  assert.equal(open(dir, 1, 'review', 1100).code, 2); // gửi lặp: bị từ chối vì review đang mở
});

test('ví dụ 1000/1100: thực hiện 100 giây, review mở từ 1100, ticket khác giữ nguyên', (t) => {
  const dir = makeDir(t);
  ok(['mo-chang', dir, '--ticket', '1', '--chang', 'thuc-hien', '--gio', '1000']);
  ok(['mo-chang', dir, '--ticket', '2', '--chang', 'thuc-hien', '--gio', '1000']);
  const r = ok(['mo-chang', dir, '--ticket', '1', '--chang', 'review', '--gio', '1100']);
  assert.match(r.stdout, /tự đóng chặng thực hiện/);
  const tl = readJson(dir, TIMELINE_FILE);
  assert.deepEqual(tl.tickets['1'].phases.implement, [{ start: 1000, end: 1100 }]);
  assert.deepEqual(tl.tickets['1'].phases.review, [{ start: 1100 }]);
  assert.deepEqual(tl.tickets['2'].phases.implement, [{ start: 1000 }]);
});

test('không có chặng nào mở: chỉ mở review; sửa lại và sửa ghi chú đang mở cũng tự đóng', (t) => {
  const dir = makeDir(t);
  const r = ok(['mo-chang', dir, '--ticket', '1', '--chang', 'review', '--gio', '50', '--json']);
  assert.deepEqual(JSON.parse(r.stdout).closed, []);
  const dir2 = makeDir(t);
  ok(['mo-chang', dir2, '--ticket', '1', '--chang', 'sua-lai', '--gio', '10']);
  ok(['mo-chang', dir2, '--ticket', '1', '--chang', 'sua-ghi-chu', '--gio', '20']);
  const r2 = ok(['mo-chang', dir2, '--ticket', '1', '--chang', 'review', '--gio', '30', '--json']);
  assert.deepEqual(JSON.parse(r2.stdout).closed.sort(), ['fix', 'notes']);
  const ph = readJson(dir2, TIMELINE_FILE).tickets['1'].phases;
  assert.equal(ph.fix[0].end, 30);
  assert.equal(ph.notes[0].end, 30);
});

test('từ chối khi review đang mở hay giờ sớm hơn giờ mở của chặng bị đóng: không ghi gì', (t) => {
  const dir = makeDir(t);
  ok(['mo-chang', dir, '--ticket', '1', '--chang', 'thuc-hien', '--gio', '1000']);
  const before = fs.readFileSync(path.join(dir, TIMELINE_FILE), 'utf8');
  const early = open(dir, 1, 'review', 900);
  assert.equal(early.code, 2);
  assert.equal(fs.readFileSync(path.join(dir, TIMELINE_FILE), 'utf8'), before);
  ok(['mo-chang', dir, '--ticket', '1', '--chang', 'review', '--gio', '1100']);
  const after = fs.readFileSync(path.join(dir, TIMELINE_FILE), 'utf8');
  const again = open(dir, 1, 'review', 1200);
  assert.equal(again.code, 2);
  assert.equal(fs.readFileSync(path.join(dir, TIMELINE_FILE), 'utf8'), after);
});

test('tệp số đo hỏng: thoát 2, không ghi đè', (t) => {
  const dir = makeDir(t);
  fs.writeFileSync(path.join(dir, TIMELINE_FILE), '{hỏng');
  assert.equal(open(dir, 1, 'review', 5).code, 2);
  assert.equal(fs.readFileSync(path.join(dir, TIMELINE_FILE), 'utf8'), '{hỏng');
});

test('mở chặng khác (không phải review) không tự đóng chặng nào', (t) => {
  const dir = makeDir(t);
  ok(['mo-chang', dir, '--ticket', '1', '--chang', 'thuc-hien', '--gio', '10']);
  ok(['mo-chang', dir, '--ticket', '1', '--chang', 'gop', '--gio', '20']);
  assert.deepEqual(readJson(dir, TIMELINE_FILE).tickets['1'].phases.implement, [{ start: 10 }]);
});

function greenFlow(dir) {
  ok(['bat-dau-lo', dir, '--gio', '0']);
  ok(['lo-xanh', dir, '--gio', '5657']);
}

test('ví dụ lô mở lại: tổng 6414, nghỉ sau xanh 20000 giây một lần, chữ và JSON', (t) => {
  const dir = makeDir(t);
  greenFlow(dir);
  ok(['mo-chang', dir, '--ticket', '1', '--chang', 'thuc-hien', '--gio', '25657']);
  ok(['mo-chang', dir, '--ticket', '1', '--chang', 'gop', '--gio', '25700']); // chặng mở nữa: không thêm khoảng nghỉ
  ok(['lo-xanh', dir, '--gio', '26414']);
  const marks = readJson(dir, MARKS_FILE);
  assert.deepEqual(marks.greenGaps, [{ start: 5657, end: 25657 }]);
  assert.equal(marks.greenAt, 26414);
  const j = JSON.parse(ok(['tong-hop', dir, '--json']).stdout);
  assert.equal(j.batch.batchSeconds, 6414);
  assert.equal(j.batch.greenGapSeconds, 20000);
  assert.equal(j.batch.greenGapCount, 1);
  assert.match(ok(['tong-hop', dir]).stdout, /Khoảng nghỉ sau xanh: 20\.000 giây trong 1 lần/);
  assert.match(ok(['tong-hop', dir]).stdout, /Tổng thời gian lô \(theo đồng hồ\): 6\.414 giây/);
});

test('đích so với số đã trừ; lô không mở lại và xanh hai lần liền như cũ, không dòng nghỉ', (t) => {
  const dir = makeDir(t);
  greenFlow(dir);
  ok(['lo-xanh', dir, '--gio', '7000']);
  assert.equal(readJson(dir, MARKS_FILE).greenGaps, undefined);
  const j = JSON.parse(ok(['tong-hop', dir, '--json']).stdout);
  assert.equal(j.batch.batchSeconds, 7000);
  assert.equal('greenGapCount' in j.batch, false);
  assert.doesNotMatch(ok(['tong-hop', dir]).stdout, /Khoảng nghỉ sau xanh/);
  const dir2 = makeDir(t);
  greenFlow(dir2);
  ok(['mo-chang', dir2, '--ticket', '1', '--chang', 'thuc-hien', '--gio', '25657']);
  ok(['lo-xanh', dir2, '--gio', '26414']);
  const j2 = JSON.parse(ok(['tong-hop', dir2, '--json', '--dich', '6500']).stdout);
  assert.equal(j2.batch.withinTarget, true);
});

test('lệnh ghi mốc khác giữ khoảng nghỉ; tệp mốc cũ không có khoảng đọc được; tệp mốc hỏng thì thoát 2', (t) => {
  const dir = makeDir(t);
  greenFlow(dir);
  ok(['mo-chang', dir, '--ticket', '1', '--chang', 'thuc-hien', '--gio', '25657']);
  ok(['gop-cuoi', dir, '--gio', '26000']);
  assert.deepEqual(readJson(dir, MARKS_FILE).greenGaps, [{ start: 5657, end: 25657 }]);
  const old = makeDir(t);
  fs.writeFileSync(path.join(old, MARKS_FILE), JSON.stringify({ startedAt: 0, greenAt: 100, fullChecks: [] }));
  assert.equal(JSON.parse(ok(['tong-hop', old, '--json']).stdout).batch.batchSeconds, 100);
  const bad = makeDir(t);
  fs.writeFileSync(path.join(bad, MARKS_FILE), '{hỏng');
  assert.equal(open(bad, 1, 'thuc-hien', 5).code, 2);
  assert.equal(fs.existsSync(path.join(bad, TIMELINE_FILE)), false);
});

test('lô đã mở lại nhưng chưa xanh lần hai: khoảng nghỉ đang treo không bị trừ, tổng không âm', (t) => {
  const dir = makeDir(t);
  greenFlow(dir);
  ok(['mo-chang', dir, '--ticket', '1', '--chang', 'thuc-hien', '--gio', '25657']);
  assert.deepEqual(readJson(dir, MARKS_FILE).greenGaps, [{ start: 5657, end: 25657 }]);
  const j = JSON.parse(ok(['tong-hop', dir, '--json', '--dich', '6500']).stdout);
  assert.equal(j.batch.batchSeconds, 5657);
  assert.equal(j.batch.withinTarget, true);
  assert.equal('greenGapSeconds' in j.batch, false);
  assert.equal('greenGapCount' in j.batch, false);
  assert.doesNotMatch(ok(['tong-hop', dir]).stdout, /Khoảng nghỉ sau xanh/);
});

test('lời lệnh chạy lô, lời lệnh xem kết quả và hướng dẫn nói hai hành vi mới', () => {
  const read = (f) => fs.readFileSync(path.join(PACKAGE_ROOT, f), 'utf8');
  const begin = readMainWithSplits(createContext(PACKAGE_ROOT));
  assert.match(begin, /mo-chang --chang review` tự đóng/);
  assert.match(begin, /khoảng nghỉ sau xanh/);
  assert.match(read('commands/review.md'), /greenGapSeconds/);
  assert.match(read('docs/huong-dan.md'), /greenGapCount/);
  assert.match(read('docs/huong-dan.md'), /tự đóng, tại cùng giờ/);
});
