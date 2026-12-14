// Lệnh `ghi-ngoai-muc-tieu` và `doc-ngoai-muc-tieu`: việc ngoài mục tiêu có tệp riêng trong thư mục lô.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { OUT_OF_GOAL_FILE } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

function makeBatch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-ngoai-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const fileOf = (dir) => path.join(dir, OUT_OF_GOAL_FILE);
const entries = (dir) => fs.readFileSync(fileOf(dir), 'utf8').split('\n').filter((l) => l.startsWith('- '));

test('ghi hai việc từ hai nguồn: tệp có hai dòng đúng thứ tự, lệnh đọc in cả hai kèm nguồn và số ticket', (t) => {
  const dir = makeBatch(t);
  const a = run(['ghi-ngoai-muc-tieu', dir, '--nguon', 'review', '--ticket', '3', '--mo-ta', 'dọn tên biến cũ']);
  assert.equal(a.code, 0, a.stderr);
  const b = run(['ghi-ngoai-muc-tieu', dir, '--nguon', 'vòng thử', '--mo-ta', 'trang lỗi thiếu liên kết']);
  assert.equal(b.code, 0, b.stderr);
  assert.deepEqual(entries(dir), ['- [review] ticket 03: dọn tên biến cũ', '- [vòng thử] trang lỗi thiếu liên kết']);
  assert.match(b.stdout, /dọn tên biến cũ/);
  const read = run(['doc-ngoai-muc-tieu', dir]);
  assert.equal(read.code, 0);
  assert.match(read.stdout, /\[review\] ticket 03: dọn tên biến cũ/);
  assert.match(read.stdout, /\[vòng thử\] trang lỗi thiếu liên kết/);
  const json = JSON.parse(run(['doc-ngoai-muc-tieu', dir, '--json']).stdout);
  assert.deepEqual(json.entries.map((e) => [e.source, e.ticket]), [['review', 3], ['vòng thử', null]]);
});

test('đọc khi chưa có tệp: danh sách rỗng, thoát 0, không tạo tệp', (t) => {
  const dir = makeBatch(t);
  const r = run(['doc-ngoai-muc-tieu', dir]);
  assert.equal(r.code, 0);
  assert.ok(!fs.existsSync(fileOf(dir)));
});

test('mô tả rỗng, nhiều dòng, nguồn lạ hay ticket sai thoát 2 và tệp không đổi', (t) => {
  const dir = makeBatch(t);
  assert.equal(run(['ghi-ngoai-muc-tieu', dir, '--nguon', 'review', '--mo-ta', 'một việc']).code, 0);
  const before = fs.readFileSync(fileOf(dir), 'utf8');
  for (const args of [
    ['--nguon', 'review', '--mo-ta', ''],
    ['--nguon', 'review', '--mo-ta', '   '],
    ['--nguon', 'review', '--mo-ta', 'dòng một\ndòng hai'],
    ['--nguon', 'lạ', '--mo-ta', 'x'],
    ['--nguon', 'review', '--ticket', '0', '--mo-ta', 'x'],
    ['--nguon', 'review', '--ticket', 'abc', '--mo-ta', 'x'],
    ['--nguon', 'review'],
  ]) {
    const r = run(['ghi-ngoai-muc-tieu', dir, ...args]);
    assert.equal(r.code, 2, JSON.stringify(args));
    assert.equal(fs.readFileSync(fileOf(dir), 'utf8'), before);
  }
});

test('mô tả bắt đầu bằng dấu gạch ngang được nhận ở cách viết liền bằng dấu bằng', (t) => {
  const dir = makeBatch(t);
  const r = run(['ghi-ngoai-muc-tieu', dir, '--nguon', 'dieu-phoi', '--mo-ta=-xoá cờ cũ']);
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(entries(dir), ['- [người điều phối] -xoá cờ cũ']);
});
