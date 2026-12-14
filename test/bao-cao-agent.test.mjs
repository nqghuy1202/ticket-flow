// Lệnh `nhan-bao-cao`: đọc báo cáo của agent từ tệp, in tóm tắt tối đa 10 dòng, ghi dấu vân tay, gửi lặp thì bỏ qua.
// Chạy công cụ thật trên lô tạm, không mạng, không git.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { REPORT_LEDGER_FILE } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

function makeBatch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-bao-cao-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'bao-cao'));
  return dir;
}
const reportPath = (dir, name) => path.join(dir, 'bao-cao', `${name}.md`);
const outLines = (r) => r.stdout.replace(/\n$/, '').split('\n');
const receive = (dir, form = 'review', extra = []) => run(['nhan-bao-cao', dir, '--ticket', '1', '--dang', form, ...extra]);
const tree = (dir) => fs.readdirSync(dir, { recursive: true }).sort();

/** Báo cáo review 300 dòng: kết luận TRƯỢT, ba lỗi, phần còn lại là dòng tiêu chí. */
function longReport() {
  const lines = ['KẾT LUẬN: TRƯỢT', 'Tiêu chí:'];
  for (let i = 0; i < 150; i += 1) lines.push(`- [x] tiêu chí ${i} — tệp a.mjs`);
  lines.push('Lỗi phải sửa:', '- lỗi một tại a.mjs:10', '- lỗi hai tại b.mjs:20', '- lỗi ba tại c.mjs:30', 'Ghi chú không chặn:');
  while (lines.length < 300) lines.push(`- ghi chú ${lines.length}`);
  return `${lines.join('\n')}\n`;
}

test('báo cáo 300 dòng: tóm tắt không quá 10 dòng, có kết luận, đường dẫn tệp, ba dòng lỗi và ghi nhận dấu vân tay', (t) => {
  const dir = makeBatch(t);
  fs.writeFileSync(reportPath(dir, '01-review'), longReport());
  const r = receive(dir);
  assert.equal(r.code, 0, r.stderr);
  const lines = outLines(r);
  assert.ok(lines.length <= 10, `in ${lines.length} dòng`);
  assert.equal(lines[0], 'KẾT LUẬN: TRƯỢT');
  assert.ok(lines.some((l) => l.includes(reportPath(dir, '01-review'))));
  for (const e of ['lỗi một tại a.mjs:10', 'lỗi hai tại b.mjs:20', 'lỗi ba tại c.mjs:30']) assert.ok(lines.some((l) => l.includes(e)), e);
  assert.ok(!r.stdout.includes('tiêu chí 100'));
  const ledger = JSON.parse(fs.readFileSync(path.join(dir, REPORT_LEDGER_FILE), 'utf8'));
  assert.match(ledger.reports['01-review'].fingerprint, /^[0-9a-f]{64}$/);
});

test('báo cáo có quá nhiều lỗi vẫn không quá 10 dòng', (t) => {
  const dir = makeBatch(t);
  const errors = Array.from({ length: 30 }, (_, i) => `- lỗi số ${i}`);
  fs.writeFileSync(reportPath(dir, '01-review'), ['KẾT LUẬN: TRƯỢT', 'Lỗi phải sửa:', ...errors, 'Ghi chú không chặn:', '- không có'].join('\n'));
  const r = receive(dir);
  assert.equal(r.code, 0, r.stderr);
  assert.ok(outLines(r).length <= 10);
  assert.match(r.stdout, /còn \d+ dòng/);
});

test('gửi lặp 5 lần trên tệp không đổi: lần đầu in tóm tắt, bốn lần sau mỗi lần một dòng bỏ qua, JSON đánh dấu trùng', (t) => {
  const dir = makeBatch(t);
  fs.writeFileSync(reportPath(dir, '01-review'), longReport());
  const first = receive(dir);
  assert.ok(outLines(first).length > 1);
  const ledgerBefore = fs.readFileSync(path.join(dir, REPORT_LEDGER_FILE), 'utf8');
  for (let i = 0; i < 4; i += 1) {
    const r = receive(dir);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(outLines(r).length, 1);
    assert.match(r.stdout, /đã nhận từ trước, bỏ qua/);
    const j = JSON.parse(receive(dir, 'review', ['--json']).stdout);
    assert.equal(j.duplicate, true);
  }
  assert.equal(fs.readFileSync(path.join(dir, REPORT_LEDGER_FILE), 'utf8'), ledgerBefore);
  assert.equal(JSON.parse(receive(dir, 'review', ['--json']).stdout).duplicate, true);
});

test('lần đầu JSON đánh dấu không trùng; tệp bị ghi đè nội dung khác là báo cáo mới', (t) => {
  const dir = makeBatch(t);
  fs.writeFileSync(reportPath(dir, '01-review'), 'KẾT LUẬN: TRƯỢT\nLỗi phải sửa:\n- lỗi cũ\n');
  assert.equal(JSON.parse(receive(dir, 'review', ['--json']).stdout).duplicate, false);
  fs.writeFileSync(reportPath(dir, '01-review'), 'KẾT LUẬN: ĐẠT\nLỗi phải sửa:\n- không có\n');
  const r = receive(dir);
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /KẾT LUẬN: ĐẠT/);
  assert.doesNotMatch(r.stdout, /bỏ qua/);
  assert.match(receive(dir).stdout, /bỏ qua/);
});

test('review cả lô đọc lo-review.md, ticket khác dạng giao có khoá riêng', (t) => {
  const dir = makeBatch(t);
  fs.writeFileSync(reportPath(dir, 'lo-review'), 'KẾT LUẬN: ĐẠT\n');
  fs.writeFileSync(reportPath(dir, '01-thuc-hien'), 'xong\nTệp đã đổi: a\n');
  const lot = run(['nhan-bao-cao', dir, '--review-lo']);
  assert.equal(lot.code, 0, lot.stderr);
  assert.match(lot.stdout, /KẾT LUẬN: ĐẠT/);
  const impl = receive(dir, 'thuc-hien');
  assert.match(impl.stdout, /^xong/);
  assert.doesNotMatch(impl.stdout, /bỏ qua/);
});

test('ca hỏng: chưa có tệp báo cáo thoát 1, nêu đường dẫn đang chờ, không ghi nhận', (t) => {
  const dir = makeBatch(t);
  const r = receive(dir);
  assert.equal(r.code, 1);
  assert.ok(r.stdout.includes(reportPath(dir, '01-review')));
  assert.ok(!fs.existsSync(path.join(dir, REPORT_LEDGER_FILE)));
});

test('ca hỏng: tệp báo cáo rỗng thoát 1, nêu báo cáo rỗng, không ghi nhận', (t) => {
  const dir = makeBatch(t);
  fs.writeFileSync(reportPath(dir, '01-review'), '  \n\n');
  const r = receive(dir);
  assert.equal(r.code, 1);
  assert.match(r.stdout, /rỗng/);
  assert.ok(!fs.existsSync(path.join(dir, REPORT_LEDGER_FILE)));
});

test('ca hỏng: báo cáo không có dòng kết luận thoát 0, in 10 dòng đầu kèm cảnh báo thiếu kết luận', (t) => {
  const dir = makeBatch(t);
  fs.writeFileSync(reportPath(dir, '01-review'), Array.from({ length: 40 }, (_, i) => `dòng thường ${i}`).join('\n'));
  const r = receive(dir);
  assert.equal(r.code, 0, r.stderr);
  const lines = outLines(r);
  for (let i = 0; i < 10; i += 1) assert.ok(lines.includes(`dòng thường ${i}`));
  assert.ok(!lines.includes('dòng thường 10'));
  assert.ok(lines.some((l) => /thiếu dòng kết luận/.test(l)));
  assert.ok(lines.length <= 12);
});

test('ca hỏng: tệp ghi nhận hỏng thoát 2 và không bị ghi đè', (t) => {
  const dir = makeBatch(t);
  fs.writeFileSync(reportPath(dir, '01-review'), 'KẾT LUẬN: ĐẠT\n');
  fs.writeFileSync(path.join(dir, REPORT_LEDGER_FILE), '{không phải json');
  const r = receive(dir);
  assert.equal(r.code, 2);
  assert.equal(fs.readFileSync(path.join(dir, REPORT_LEDGER_FILE), 'utf8'), '{không phải json');
});

test('ca hỏng: số ticket hay dạng giao có ký tự lạ thoát 2, không đọc hay ghi tệp nào ngoài thư mục lô', (t) => {
  const dir = makeBatch(t);
  const outside = path.join(path.dirname(dir), `x-${path.basename(dir)}`);
  fs.writeFileSync(`${outside}.md`, 'KẾT LUẬN: ĐẠT\n');
  t.after(() => fs.rmSync(`${outside}.md`, { force: true }));
  const before = tree(dir);
  for (const args of [
    ['--ticket', '1', '--dang', `../../x-${path.basename(dir)}`],
    ['--ticket', '1', '--dang', 'review '],
    ['--ticket', '1', '--dang', '../x'],
    ['--ticket', '../x', '--dang', 'review'],
    ['--ticket', '1 2', '--dang', 'review'],
    ['--ticket', '1'],
    ['--dang', 'review'],
  ]) {
    const r = run(['nhan-bao-cao', dir, ...args]);
    assert.equal(r.code, 2, `${args.join(' ')}: ${r.stdout}${r.stderr}`);
    assert.doesNotMatch(r.stdout, /ĐẠT/);
  }
  assert.deepEqual(tree(dir), before);
});
