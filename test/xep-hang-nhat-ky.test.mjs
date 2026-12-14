// xep-hang --nhat-ky: chạy CLI thật, lệnh được chạy là tiến trình node; thư mục khoá tạm; không mạng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const NODE = process.execPath;

function tmp(t) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tf-nhat-ky-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  return base;
}
const emit = (lines, code, errLines = 0) => [NODE, '-e', `for(let i=1;i<=${lines};i++)console.log('dong '+i);for(let i=1;i<=${errLines};i++)console.error('loi '+i);process.exitCode=${code}`];
function queue(base, cmd, extra = []) {
  const r = spawnSync(NODE, [CLI, 'xep-hang', '--thu-muc-khoa', path.join(base, 'khoa'), '--so-cho', '1', ...extra, '--', ...cmd], { encoding: 'utf8', cwd: base });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

test('xanh không in gì: tệp nhật ký rỗng được tạo, in một dòng xanh với đường dẫn', (t) => {
  const base = tmp(t);
  const log = path.join(base, 'nk.log');
  const r = queue(base, emit(0, 0), ['--nhat-ky', log]);
  assert.equal(r.code, 0);
  assert.equal(fs.readFileSync(log, 'utf8'), '');
  const lines = r.stdout.trimEnd().split('\n');
  assert.equal(lines.length, 1);
  assert.match(lines[0], /xanh \d+ giây/);
  assert.ok(lines[0].includes(log));
});

test('xanh có đầu ra: đầu ra chuẩn và đầu ra lỗi nằm trọn trong tệp, màn hình một dòng', (t) => {
  const base = tmp(t);
  const log = path.join(base, 'nk.log');
  const r = queue(base, emit(30, 0, 3), ['--nhat-ky', log]);
  assert.equal(r.code, 0);
  const body = fs.readFileSync(log, 'utf8');
  assert.match(body, /dong 30/);
  assert.match(body, /loi 3/);
  assert.equal(r.stdout.trimEnd().split('\n').length, 1);
  assert.doesNotMatch(r.stdout, /dong 5/);
});

test('đỏ in 5 dòng: in cả 5 kèm mã thoát và đường dẫn', (t) => {
  const base = tmp(t);
  const log = path.join(base, 'nk.log');
  const r = queue(base, emit(5, 1), ['--nhat-ky', log]);
  assert.equal(r.code, 1);
  for (let i = 1; i <= 5; i += 1) assert.match(r.stdout, new RegExp(`dong ${i}\\b`));
  assert.match(r.stdout, /mã thoát 1/);
  assert.ok(r.stdout.includes(log));
});

test('đỏ in 500 dòng: in đúng 20 dòng cuối, tệp có đủ 500 dòng, mã thoát 1', (t) => {
  const base = tmp(t);
  const log = path.join(base, 'nk.log');
  const r = queue(base, emit(500, 1), ['--nhat-ky', log]);
  assert.equal(r.code, 1);
  const shown = r.stdout.split('\n').filter((l) => /^dong \d+$/.test(l));
  assert.equal(shown.length, 20);
  assert.equal(shown[0], 'dong 481');
  assert.equal(shown.at(-1), 'dong 500');
  assert.equal(fs.readFileSync(log, 'utf8').trimEnd().split('\n').length, 500);
  assert.match(r.stdout, /mã thoát 1/);
});

test('mã thoát khác của lệnh được giữ nguyên', (t) => {
  const base = tmp(t);
  assert.equal(queue(base, emit(1, 7), ['--nhat-ky', path.join(base, 'nk.log')]).code, 7);
});

test('lệnh không chạy được: thoát 127 như cũ, tệp nhật ký rỗng, không dòng xanh', (t) => {
  const base = tmp(t);
  const log = path.join(base, 'nk.log');
  const r = queue(base, ['chuong-trinh-khong-co-xyz'], ['--nhat-ky', log]);
  assert.equal(r.code, 127);
  assert.match(r.stderr, /không chạy được lệnh/);
  assert.equal(fs.readFileSync(log, 'utf8'), '');
  assert.doesNotMatch(r.stdout, /xanh/);
});

test('hết thời hạn chờ: thoát 75, lệnh không chạy, không dòng xanh', (t) => {
  const base = tmp(t);
  const lock = path.join(base, 'khoa');
  fs.mkdirSync(lock);
  fs.writeFileSync(path.join(lock, 'cho-0'), `${process.pid}\n`); // chỗ do tiến trình đang sống giữ
  const marker = path.join(base, 'da-chay');
  const log = path.join(base, 'nk.log');
  const r = queue(base, [NODE, '-e', `require('node:fs').writeFileSync(${JSON.stringify(marker)},'x')`], ['--nhat-ky', log, '--cho-toi-da', '0']);
  assert.equal(r.code, 75);
  assert.equal(fs.existsSync(marker), false);
  assert.doesNotMatch(r.stdout, /xanh/);
});

test('thư mục của tệp nhật ký không tồn tại: thoát 2 trước khi xếp hàng, lệnh không chạy', (t) => {
  const base = tmp(t);
  const marker = path.join(base, 'da-chay');
  const r = queue(base, [NODE, '-e', `require('node:fs').writeFileSync(${JSON.stringify(marker)},'x')`], ['--nhat-ky', path.join(base, 'khong', 'nk.log')]);
  assert.equal(r.code, 2);
  assert.equal(fs.existsSync(marker), false);
});

test('đường dẫn nhật ký có ký tự đặc biệt dùng nguyên văn, không qua shell', (t) => {
  const base = tmp(t);
  const log = path.join(base, 'a b;$(touch hack).log');
  const r = queue(base, emit(1, 0), ['--nhat-ky', log]);
  assert.equal(r.code, 0);
  assert.match(fs.readFileSync(log, 'utf8'), /dong 1/);
  assert.equal(fs.existsSync(path.join(base, 'hack')), false);
});

test('không có --nhat-ky: đầu ra chuyển nguyên như cũ, không dòng xanh', (t) => {
  const base = tmp(t);
  const r = queue(base, emit(3, 0));
  assert.equal(r.code, 0);
  assert.equal(r.stdout, 'dong 1\ndong 2\ndong 3\n');
  assert.doesNotMatch(r.stdout, /xanh/);
});
