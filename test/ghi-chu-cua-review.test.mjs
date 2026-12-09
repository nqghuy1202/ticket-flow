// Ghi chú không chặn của review: chặng "sửa ghi chú", lời giao việc dạng sua-ghi-chu, lệnh ghi-chu-sau và danh sách
// "Ghi chú đáng thành ticket" của tong-hop. Chạy công cụ bằng Node trên lô tạm, giờ truyền cố định, không mạng, không git.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { TIMELINE_FILE, batchNotes, parseTimeline, readMetrics } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const ticketFile = (n) => `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** dang-chay\n\n- [ ] một\n`;

function makeBatch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-ghi-chu-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, '01-a.md'), ticketFile('01'));
  fs.writeFileSync(path.join(dir, '02-b.md'), ticketFile('02'));
  return dir;
}

const ok = (r) => assert.equal(r.code, 0, r.stdout + r.stderr);
const phase = (dir, command, ticket, name, at) => ok(run([command, dir, '--ticket', String(ticket), '--chang', name, '--gio', String(at)]));
const note = (dir, ticket, text) => run(['ghi-chu-sau', dir, '--ticket', String(ticket), `--ghi-chu=${text}`]);
const timelineText = (dir) => (fs.existsSync(path.join(dir, TIMELINE_FILE)) ? fs.readFileSync(path.join(dir, TIMELINE_FILE), 'utf8') : null);

/** Thực hiện 100, review 50, sửa ghi chú `notesSeconds`, không có lần trượt. */
function recordWithNotes(dir, notesSeconds) {
  phase(dir, 'mo-chang', 1, 'thuc-hien', 1000);
  phase(dir, 'dong-chang', 1, 'thuc-hien', 1100);
  phase(dir, 'mo-chang', 1, 'review', 1100);
  phase(dir, 'dong-chang', 1, 'review', 1150);
  phase(dir, 'mo-chang', 1, 'sua-ghi-chu', 1150);
  phase(dir, 'dong-chang', 1, 'sua-ghi-chu', 1150 + notesSeconds);
}

// Tiêu chí 1: chặng sửa ghi chú trong số giây từng chặng, mục kết quả và so với mục tiêu.

test('chặng sửa ghi chú có trong số giây từng chặng (JSON và chữ)', (t) => {
  const dir = makeBatch(t);
  recordWithNotes(dir, 20);
  const json = JSON.parse(run(['giay-chang', dir, '--ticket', '1', '--json']).stdout);
  assert.deepEqual(json.phases.notes, { seconds: 20, open: false });
  assert.match(run(['giay-chang', dir, '--ticket', '1']).stdout, /sửa ghi chú: 20\n/);
});

test('ví dụ: 100 + 50 + 20 ghi vào mục kết quả tổng 170, không vượt mục tiêu 180', (t) => {
  const dir = makeBatch(t);
  recordWithNotes(dir, 20);
  ok(run(['ghi', path.join(dir, '01-a.md'), '--trang-thai', 'dat', '--muc-tieu', '180']));
  const text = fs.readFileSync(path.join(dir, '01-a.md'), 'utf8');
  assert.match(text, /thực hiện 100, test 0, review 50, gộp 0, sửa lại 0, sửa ghi chú 20, tổng 170/);
  assert.doesNotMatch(text, /Vượt mục tiêu/);
  assert.equal(readMetrics(text).timing.notes, 20);
  assert.equal(readMetrics(text).timing.total, 170);
});

test('ví dụ: sửa ghi chú 40 thì tổng 190, vượt mục tiêu 180', (t) => {
  const dir = makeBatch(t);
  recordWithNotes(dir, 40);
  ok(run(['ghi', path.join(dir, '01-a.md'), '--trang-thai', 'dat', '--muc-tieu', '180']));
  const text = fs.readFileSync(path.join(dir, '01-a.md'), 'utf8');
  assert.match(text, /tổng 190/);
  assert.match(text, /Vượt mục tiêu \(giây\): chặng dài nhất thực hiện 100, tổng 190, mục tiêu 180/);
});

test('ticket không có chặng sửa ghi chú: mục kết quả không có thêm chặng đó', (t) => {
  const dir = makeBatch(t);
  phase(dir, 'mo-chang', 1, 'thuc-hien', 1000);
  phase(dir, 'dong-chang', 1, 'thuc-hien', 1100);
  ok(run(['ghi', path.join(dir, '01-a.md'), '--trang-thai', 'dat']));
  assert.doesNotMatch(fs.readFileSync(path.join(dir, '01-a.md'), 'utf8'), /sửa ghi chú/);
});

test('đóng chặng sửa ghi chú khi chưa mở thì từ chối như các chặng khác, không ghi', (t) => {
  const dir = makeBatch(t);
  const r = run(['dong-chang', dir, '--ticket', '1', '--chang', 'sua-ghi-chu', '--gio', '1000']);
  assert.equal(r.code, 2);
  assert.equal(timelineText(dir), null);
});

// Tiêu chí 2: không là lần trượt, không vào giây làm lại.

test('có chặng sửa ghi chú, không có lần trượt: vẫn đạt ngay lượt đầu và giây làm lại bằng 0', (t) => {
  const dir = makeBatch(t);
  recordWithNotes(dir, 20);
  ok(run(['ghi', path.join(dir, '01-a.md'), '--trang-thai', 'dat']));
  note(dir, 1, 'đổi tên biến cho rõ');
  const r = run(['tong-hop', dir, '--json']);
  ok(r);
  const out = JSON.parse(r.stdout);
  assert.equal(out.summary.firstPass, 1);
  assert.equal(out.rework.reworkSeconds, 0);
  assert.equal(out.tickets[0].timing.total, 170);
  assert.deepEqual(out.notes, [{ ticket: 1, note: 'đổi tên biến cho rõ' }]);
  const text = run(['tong-hop', dir]).stdout;
  assert.match(text, /Giây làm lại: 0 giây/);
  assert.match(text, /Ghi chú đáng thành ticket \(1\):\n- ticket 01: đổi tên biến cho rõ/);
});

// Tiêu chí 3: lời giao việc dạng sửa ghi chú.

function makeTicket(t) {
  const dir = makeBatch(t);
  return path.join(dir, '01-a.md');
}
const giaoViec = (file, ...extra) =>
  run(['giao-viec', file, '--dang', 'sua-ghi-chu', '--worktree', '/tmp/wt/01', '--nhanh-lo', 'lo/x', '--nhanh-ticket', 'ticket/x/01', ...extra]);

test('giao-viec dạng sua-ghi-chu có nguyên văn các ghi chú và các câu dặn', (t) => {
  const r = giaoViec(makeTicket(t), '--ghi-chu', 'đổi tên hàm foo, thành bar', '--ghi-chu=- bỏ dòng log thừa');
  ok(r);
  assert.match(r.stdout, /Ghi chú cần sửa \(nguyên văn\)/);
  assert.ok(r.stdout.includes('- đổi tên hàm foo, thành bar'));
  assert.ok(r.stdout.includes('- - bỏ dòng log thừa'));
  assert.match(r.stdout, /Sửa đúng các ghi chú đó/);
  assert.match(r.stdout, /commit MỚI/);
  assert.match(r.stdout, /chạy lại các test liên quan/);
});

test('giao-viec: sua-ghi-chu thiếu ghi chú thì thoát 2; dạng khác nhận ghi chú cũng thoát 2', (t) => {
  const file = makeTicket(t);
  assert.equal(giaoViec(file).code, 2);
  assert.equal(giaoViec(file, '--ghi-chu', '  ').code, 2);
  const other = run(['giao-viec', file, '--dang', 'thuc-hien', '--worktree', '/tmp/wt/01', '--nhanh-lo', 'lo/x', '--nhanh-ticket', 'ticket/x/01', '--ghi-chu', 'a']);
  assert.equal(other.code, 2);
});

// Tiêu chí 4: lệnh ghi-chu-sau.

test('ghi-chu-sau lưu ghi chú kèm số ticket; bắt đầu bằng dấu gạch ngang thì nhận ở dạng có dấu bằng', (t) => {
  const dir = makeBatch(t);
  ok(note(dir, 2, '- gộp hai hàm trùng'));
  const parsed = parseTimeline(timelineText(dir));
  assert.deepEqual(batchNotes(parsed.timeline), [{ ticket: 2, note: '- gộp hai hàm trùng' }]);
  assert.equal(run(['ghi-chu-sau', dir, '--ticket', '2', '--ghi-chu', '-x']).code, 2);
});

test('ghi-chu-sau từ chối ghi chú rỗng, nhiều dòng, quá dài, ticket ngoài lô; không ghi gì', (t) => {
  const dir = makeBatch(t);
  assert.equal(note(dir, 1, '   ').code, 2);
  assert.equal(note(dir, 1, 'dòng một\ndòng hai').code, 2);
  const long = note(dir, 1, 'a'.repeat(201));
  assert.equal(long.code, 2);
  assert.match(long.stderr, /dài 201 ký tự, tối đa 200 ký tự/);
  assert.equal(note(dir, 9, 'ghi chú hợp lệ').code, 2);
  assert.equal(timelineText(dir), null);
  ok(note(dir, 1, 'a'.repeat(200)));
});

test('ghi-chu-sau ghi lặp cùng ghi chú cho cùng ticket không thêm dòng; ticket khác thì thêm', (t) => {
  const dir = makeBatch(t);
  ok(note(dir, 1, 'sửa sau'));
  const again = note(dir, 1, 'sửa sau');
  ok(again);
  assert.match(again.stdout, /đã có/);
  ok(note(dir, 2, 'sửa sau'));
  assert.deepEqual(batchNotes(parseTimeline(timelineText(dir)).timeline), [
    { ticket: 1, note: 'sửa sau' },
    { ticket: 2, note: 'sửa sau' },
  ]);
});

test('ghi-chu-sau với tệp số đo hỏng thoát 2 và không ghi đè', (t) => {
  const dir = makeBatch(t);
  fs.writeFileSync(path.join(dir, TIMELINE_FILE), '{hỏng');
  assert.equal(note(dir, 1, 'x').code, 2);
  assert.equal(timelineText(dir), '{hỏng');
});

// Tiêu chí 5: tong-hop in danh sách.

test('tong-hop: lô không có ghi chú ghi "không có", JSON notes rỗng', (t) => {
  const dir = makeBatch(t);
  const r = run(['tong-hop', dir]);
  ok(r);
  assert.match(r.stdout, /Ghi chú đáng thành ticket: không có\./);
  assert.deepEqual(JSON.parse(run(['tong-hop', dir, '--json']).stdout).notes, []);
});

test('tong-hop: tệp số đo cũ không có chặng sửa ghi chú và ghi chú vẫn đọc được, chặng mới là 0', (t) => {
  const dir = makeBatch(t);
  fs.writeFileSync(path.join(dir, TIMELINE_FILE), JSON.stringify({ tickets: { 1: { phases: { implement: [{ start: 1, end: 11 }] } } } }));
  const r = run(['tong-hop', dir, '--json']);
  ok(r);
  assert.deepEqual(JSON.parse(r.stdout).notes, []);
  const json = JSON.parse(run(['giay-chang', dir, '--ticket', '1', '--json']).stdout);
  assert.deepEqual(json.phases.notes, { seconds: null, open: false });
  assert.equal(json.notes, null);
});
