// Số đo của lô so với đích: mốc lô xanh, lượt review cả lô, tổng hook và commit, câu nói hai số khác nhau khi chạy song song.
// Gọi công cụ dòng lệnh thật với giờ cố định (`--gio`), kiểm đầu ra chữ, JSON và tệp mốc.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { MARKS_FILE } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const ok = (args) => {
  const r = run(args);
  assert.equal(r.code, 0, `${args.join(' ')}: ${r.stderr}`);
  return r;
};

const ticketFile = (n, result) => ({
  name: `${n}-t.md`,
  content: `# ${n}: Ticket ${n}\n\n**Status:** dat\n\n- [ ] một\n\n## Kết quả\n\n- Trạng thái: dat\n${result}\n`,
});

// Lô rỗng không đọc được, nên mặc định có một ticket đã xong không có số đo hook hay commit.
function makeDir(t, files = [ticketFile('01', '- Thời gian (giây): thực hiện 100, tổng 100')]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-lo-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const f of files) fs.writeFileSync(path.join(dir, f.name), f.content);
  return dir;
}

const readMarks = (dir) => JSON.parse(fs.readFileSync(path.join(dir, MARKS_FILE), 'utf8'));
const summary = (dir, extra = []) => {
  const r = ok(['tong-hop', dir, '--json', ...extra]);
  return JSON.parse(r.stdout);
};
const text = (dir, extra = []) => ok(['tong-hop', dir, ...extra]).stdout;

test('lo-xanh ghi mốc vào tệp mốc, mốc sau thay mốc trước', (t) => {
  const dir = makeDir(t);
  ok(['bat-dau-lo', dir, '--gio', '1000']);
  ok(['lo-xanh', dir, '--gio', '1600']);
  assert.equal(readMarks(dir).greenAt, 1600);
  ok(['lo-xanh', dir, '--gio', '1700']);
  assert.equal(readMarks(dir).greenAt, 1700);
  assert.equal(readMarks(dir).startedAt, 1000);
});

test('lo-xanh sớm hơn mốc bắt đầu thì từ chối, thoát khác 0, không ghi', (t) => {
  const dir = makeDir(t);
  ok(['bat-dau-lo', dir, '--gio', '1000']);
  const r = run(['lo-xanh', dir, '--gio', '999']);
  assert.notEqual(r.code, 0);
  assert.match(r.stderr, /mốc lô xanh/);
  assert.equal(readMarks(dir).greenAt, undefined);
});

test('thời gian lô đúng bằng đích thì đạt đích; hơn 1 giây thì vượt 1 giây', (t) => {
  const dir = makeDir(t);
  ok(['bat-dau-lo', dir, '--gio', '1000']);
  ok(['lo-xanh', dir, '--gio', '1600']);
  let s = summary(dir, ['--dich', '600']);
  assert.equal(s.batch.batchSeconds, 600);
  assert.equal(s.batch.targetSeconds, 600);
  assert.equal(s.batch.withinTarget, true);
  assert.equal(s.batch.overTargetSeconds, 0);
  assert.match(text(dir, ['--dich', '600']), /Tổng thời gian lô \(theo đồng hồ\): 600 giây\./);
  assert.match(text(dir, ['--dich', '600']), /đạt đích/);
  ok(['lo-xanh', dir, '--gio', '1601']);
  s = summary(dir, ['--dich', '600']);
  assert.equal(s.batch.batchSeconds, 601);
  assert.equal(s.batch.withinTarget, false);
  assert.equal(s.batch.overTargetSeconds, 1);
  assert.match(text(dir, ['--dich', '600']), /vượt đích 1 giây/);
});

test('kịch bản: lô xanh 1600 đạt đích, ghi lại 1700 thì 700 giây, vượt đích 100 giây', (t) => {
  const dir = makeDir(t);
  ok(['bat-dau-lo', dir, '--gio', '1000']);
  ok(['lo-xanh', dir, '--gio', '1600']);
  assert.match(text(dir, ['--dich', '600']), /đạt đích/);
  ok(['lo-xanh', dir, '--gio', '1700']);
  const s = summary(dir, ['--dich', '600']);
  assert.equal(s.batch.batchSeconds, 700);
  assert.equal(s.batch.overTargetSeconds, 100);
  assert.match(text(dir, ['--dich', '600']), /vượt đích 100 giây/);
});

test('đích lấy mặc định của cấu hình khi không có --dich', (t) => {
  const dir = makeDir(t);
  ok(['bat-dau-lo', dir, '--gio', '1000']);
  ok(['lo-xanh', dir, '--gio', '1500']);
  assert.equal(summary(dir).batch.targetSeconds, 600);
});

test('chưa có mốc lô xanh: thời gian lô "không có", không so với đích, không phải 0', (t) => {
  const dir = makeDir(t);
  ok(['bat-dau-lo', dir, '--gio', '1000']);
  const s = summary(dir, ['--dich', '600']);
  assert.equal(s.batch.batchSeconds, null);
  assert.equal(s.batch.withinTarget, null);
  assert.equal(s.batch.overTargetSeconds, null);
  const out = text(dir, ['--dich', '600']);
  assert.match(out, /Tổng thời gian lô \(theo đồng hồ\): không có\./);
  assert.doesNotMatch(out, /đạt đích|vượt đích/);
});

test('lô cũ chỉ có mốc gộp cuối: tính tới mốc gộp cuối như trước, ghi rõ, không so với đích', (t) => {
  const dir = makeDir(t);
  ok(['bat-dau-lo', dir, '--gio', '1000']);
  ok(['gop-cuoi', dir, '--gio', '1450']);
  const s = summary(dir, ['--dich', '600']);
  assert.equal(s.batch.batchSeconds, 450);
  assert.equal(s.batch.batchBasis, 'gop-cuoi');
  assert.equal(s.batch.withinTarget, null);
  assert.match(text(dir, ['--dich', '600']), /Tổng thời gian lô \(theo đồng hồ\): 450 giây\./);
  assert.match(text(dir, ['--dich', '600']), /Thời gian lô tính tới mốc gộp ticket cuối/);
  ok(['lo-xanh', dir, '--gio', '1500']);
  const after = summary(dir, ['--dich', '600']);
  assert.equal(after.batch.batchSeconds, 500);
  assert.equal(after.batch.batchBasis, 'lo-xanh');
});

test('review cả lô: bắt đầu rồi kết thúc ghi độ dài ở mức lô, các lượt được cộng riêng', (t) => {
  const dir = makeDir(t, [ticketFile('01', '- Thời gian (giây): thực hiện 100, tổng 100')]);
  ok(['bat-dau-lo', dir, '--gio', '1000']);
  ok(['bat-dau-review-lo', dir, '--gio', '1100']);
  ok(['ket-thuc-review-lo', dir, '--gio', '1160']);
  ok(['bat-dau-review-lo', dir, '--gio', '1200']);
  const r = ok(['ket-thuc-review-lo', dir, '--gio', '1240']);
  assert.match(r.stdout, /40 giây/);
  assert.deepEqual(readMarks(dir).reviews, [{ seconds: 60 }, { seconds: 40 }]);
  assert.equal(readMarks(dir).reviewStartedAt, undefined);
  const s = summary(dir);
  assert.equal(s.batch.reviewCount, 2);
  assert.equal(s.batch.reviewSeconds, 100);
  assert.equal(s.batch.workSeconds, 100, 'thời gian review cả lô không vào ticket nào');
  assert.match(text(dir), /Review cả lô: 2 lượt, tổng 100 giây/);
});

test('kết thúc review cả lô khi chưa bắt đầu: từ chối, nêu lý do, thoát khác 0, không ghi', (t) => {
  const dir = makeDir(t);
  ok(['bat-dau-lo', dir, '--gio', '1000']);
  const r = run(['ket-thuc-review-lo', dir, '--gio', '1100']);
  assert.notEqual(r.code, 0);
  assert.match(r.stderr, /chưa bắt đầu lượt review cả lô/);
  assert.equal(readMarks(dir).reviews, undefined);
});

test('bắt đầu review cả lô khi lượt trước chưa kết thúc: từ chối, thoát khác 0, giữ mốc cũ', (t) => {
  const dir = makeDir(t);
  ok(['bat-dau-lo', dir, '--gio', '1000']);
  ok(['bat-dau-review-lo', dir, '--gio', '1100']);
  const r = run(['bat-dau-review-lo', dir, '--gio', '1200']);
  assert.notEqual(r.code, 0);
  assert.equal(readMarks(dir).reviewStartedAt, 1100);
});

test('kết thúc review cả lô sớm hơn giờ bắt đầu lượt thì từ chối', (t) => {
  const dir = makeDir(t);
  ok(['bat-dau-lo', dir, '--gio', '1000']);
  ok(['bat-dau-review-lo', dir, '--gio', '1100']);
  assert.notEqual(run(['ket-thuc-review-lo', dir, '--gio', '1099']).code, 0);
});

test('tổng giây hook và tổng số lần commit của lô cộng từ số đo lượt của các ticket', (t) => {
  const dir = makeDir(t, [
    ticketFile('01', '- Thời gian (giây): thực hiện 100, tổng 100\n- Số đo lượt agent: commit 2, giây hook 30'),
    ticketFile('02', '- Thời gian (giây): thực hiện 100, tổng 100\n- Số đo lượt agent: commit 3, giây hook 45'),
  ]);
  const s = summary(dir);
  assert.equal(s.batch.hookSeconds, 75);
  assert.equal(s.batch.commitCount, 5);
  assert.match(text(dir), /Tổng giây hook của lô: 75 giây; tổng số lần commit của lô: 5\./);
});

test('không ticket nào có số đo hook hay commit: hai tổng ghi "không có"', (t) => {
  const dir = makeDir(t, [ticketFile('01', '- Thời gian (giây): thực hiện 100, tổng 100')]);
  const s = summary(dir);
  assert.equal(s.batch.hookSeconds, null);
  assert.equal(s.batch.commitCount, null);
  assert.match(text(dir), /Tổng giây hook của lô: không có; tổng số lần commit của lô: không có\./);
});

test('hai ticket chạy cùng lúc (làm 600, lô 400): chữ nêu hai số khác nhau vì chạy song song', (t) => {
  const dir = makeDir(t, [
    ticketFile('01', '- Thời gian (giây): thực hiện 300, tổng 300'),
    ticketFile('02', '- Thời gian (giây): thực hiện 300, tổng 300'),
  ]);
  ok(['bat-dau-lo', dir, '--gio', '1000']);
  ok(['lo-xanh', dir, '--gio', '1400']);
  const s = summary(dir, ['--dich', '600']);
  assert.equal(s.batch.workSeconds, 600);
  assert.equal(s.batch.batchSeconds, 400);
  assert.equal(s.batch.parallel, true);
  assert.match(text(dir, ['--dich', '600']), /Phần làm của các ticket \(600 giây\) lớn hơn thời gian lô \(400 giây\): hai số khác nhau vì các ticket chạy cùng lúc\./);
});

test('phần làm không lớn hơn thời gian lô thì không có câu chạy cùng lúc', (t) => {
  const dir = makeDir(t, [ticketFile('01', '- Thời gian (giây): thực hiện 300, tổng 300')]);
  ok(['bat-dau-lo', dir, '--gio', '1000']);
  ok(['lo-xanh', dir, '--gio', '1400']);
  assert.equal(summary(dir).batch.parallel, false);
  assert.doesNotMatch(text(dir), /chạy cùng lúc/);
});
