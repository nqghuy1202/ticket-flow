// Lệnh-con `xep-hang` của bin/tf-lo.mjs: chạy CLI thật với thư mục khoá tạm, không mạng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const NODE = process.execPath;

function tmp(t) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-hang-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  return base;
}

const args = (lock, slots, cmd, extra = []) => ['xep-hang', '--thu-muc-khoa', lock, '--so-cho', String(slots), ...extra, '--', ...cmd];

function runSync(argv, opts = {}) {
  return spawnSync(NODE, [CLI, ...argv], { encoding: 'utf8', cwd: os.tmpdir(), ...opts });
}

function runAsync(argv) {
  return new Promise((resolve) => {
    const child = spawn(NODE, [CLI, ...argv], { cwd: os.tmpdir() });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('close', (code, signal) => resolve({ code, signal, stdout, stderr, child }));
  });
}

/** Lệnh thử: ghi giờ bắt đầu và kết thúc (ms) vào `file` quanh một giấc ngủ `ms`. */
const stamp = (file, ms) => [
  NODE,
  '-e',
  `const fs=require('node:fs');const s=Date.now();setTimeout(()=>{fs.writeFileSync(process.argv[1],s+' '+Date.now())},${ms})`,
  file,
];
const readStamp = (file) => fs.readFileSync(file, 'utf8').split(' ').map(Number);

test('số chỗ 1: hai lệnh gọi cùng lúc chạy nối nhau, không chồng nhau; không còn chỗ bị giữ', async (t) => {
  const base = tmp(t);
  const lock = path.join(base, 'khoa');
  const a = path.join(base, 'a.txt');
  const b = path.join(base, 'b.txt');
  const [ra, rb] = await Promise.all([runAsync(args(lock, 1, stamp(a, 600))), runAsync(args(lock, 1, stamp(b, 600)))]);
  assert.equal(ra.code, 0, ra.stderr);
  assert.equal(rb.code, 0, rb.stderr);
  const [x, y] = [readStamp(a), readStamp(b)].sort((p, q) => p[0] - q[0]);
  assert.ok(y[0] >= x[1], `khoảng chạy chồng nhau: ${x} và ${y}`);
  assert.deepEqual(fs.readdirSync(lock), []);
});

test('số chỗ 2: hai lệnh gọi cùng lúc chạy cùng lúc', async (t) => {
  const base = tmp(t);
  const lock = path.join(base, 'khoa');
  const a = path.join(base, 'a.txt');
  const b = path.join(base, 'b.txt');
  const [ra, rb] = await Promise.all([runAsync(args(lock, 2, stamp(a, 1500))), runAsync(args(lock, 2, stamp(b, 1500)))]);
  assert.equal(ra.code, 0, ra.stderr);
  assert.equal(rb.code, 0, rb.stderr);
  const [x, y] = [readStamp(a), readStamp(b)].sort((p, q) => p[0] - q[0]);
  assert.ok(y[0] < x[1], `hai khoảng chạy không chồng nhau: ${x} và ${y}`);
});

test('hàng đợi trống: số giây chờ là 0; chỗ bận: số giây chờ lớn hơn 0', async (t) => {
  const base = tmp(t);
  const lock = path.join(base, 'khoa');
  const empty = runSync(args(lock, 1, [NODE, '-e', '0']));
  assert.equal(empty.status, 0);
  assert.match(empty.stderr, /Đã chờ trong hàng đợi: 0 giây/);

  const holder = runAsync(args(lock, 1, [NODE, '-e', 'setTimeout(()=>{},1200)']));
  await new Promise((r) => setTimeout(r, 400));
  const waiter = await runAsync(args(lock, 1, [NODE, '-e', '0']));
  assert.equal(waiter.code, 0);
  const m = /Đã chờ trong hàng đợi: (\d+) giây/.exec(waiter.stderr);
  assert.ok(m && Number(m[1]) > 0, waiter.stderr);
  await holder;
});

test('lệnh thoát mã 3: lệnh con thoát mã 3, chuyển nguyên đầu ra, trả chỗ', (t) => {
  const lock = path.join(tmp(t), 'khoa');
  const r = runSync(args(lock, 1, [NODE, '-e', "console.log('xin chao');console.error('loi');process.exit(3)"]));
  assert.equal(r.status, 3);
  assert.equal(r.stdout, 'xin chao\n');
  assert.match(r.stderr, /loi/);
  assert.deepEqual(fs.readdirSync(lock), []);
});

test('lệnh không tồn tại: báo lỗi nêu tên lệnh, thoát khác 0, trả chỗ', (t) => {
  const lock = path.join(tmp(t), 'khoa');
  const r = runSync(args(lock, 1, ['lenh-khong-ton-tai-xyz']));
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /lenh-khong-ton-tai-xyz/);
  assert.deepEqual(fs.readdirSync(lock), []);
});

test('lệnh con bị ngắt bằng tín hiệu: trả chỗ trước khi thoát', async (t) => {
  const lock = path.join(tmp(t), 'khoa');
  const p = runAsync(args(lock, 1, [NODE, '-e', 'setTimeout(()=>{},30000)']));
  // đợi tới khi chỗ bị giữ
  const deadline = Date.now() + 5000;
  while (!(fs.existsSync(lock) && fs.readdirSync(lock).length === 1) && Date.now() < deadline) await new Promise((r) => setTimeout(r, 50));
  assert.equal(fs.readdirSync(lock).length, 1);
  const holderPid = Number(fs.readFileSync(path.join(lock, 'cho-0'), 'utf8'));
  process.kill(holderPid, 'SIGTERM');
  const r = await p;
  assert.equal(r.code, 128 + 15);
  assert.deepEqual(fs.readdirSync(lock), []);
});

test('chỗ do tiến trình đã chết để lại được nhận lại', (t) => {
  const lock = path.join(tmp(t), 'khoa');
  fs.mkdirSync(lock, { recursive: true });
  const dead = spawnSync(NODE, ['-e', '0']);
  assert.equal(dead.status, 0);
  fs.writeFileSync(path.join(lock, 'cho-0'), `${dead.pid}\n`);
  const r = runSync(args(lock, 1, [NODE, '-e', "console.log('da chay')"], ['--cho-toi-da', '5']));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'da chay\n');
  assert.deepEqual(fs.readdirSync(lock), []);
});

test('thư mục khoá chưa có thì tự tạo', (t) => {
  const lock = path.join(tmp(t), 'a', 'b', 'khoa');
  const r = runSync(args(lock, 1, [NODE, '-e', '0']));
  assert.equal(r.status, 0);
  assert.ok(fs.statSync(lock).isDirectory());
});

test('không truyền lệnh sau dấu phân cách: từ chối, thoát 2', (t) => {
  const lock = path.join(tmp(t), 'khoa');
  for (const argv of [['xep-hang', '--thu-muc-khoa', lock, '--'], ['xep-hang', '--thu-muc-khoa', lock]]) {
    const r = runSync(argv);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /dấu phân cách/);
  }
});

test('số chỗ không hợp lệ: từ chối, thoát 2, không chạy lệnh', (t) => {
  const base = tmp(t);
  const marker = path.join(base, 'da-chay');
  for (const bad of ['0', '-1', 'abc', '1.5', '']) {
    const r = runSync(args(path.join(base, 'khoa'), bad, [NODE, '-e', `require('node:fs').writeFileSync(${JSON.stringify(marker)},'x')`]));
    assert.equal(r.status, 2, `--so-cho ${JSON.stringify(bad)}`);
    assert.match(r.stderr, /--so-cho/);
  }
  assert.equal(fs.existsSync(marker), false);
});

test('thư mục khoá không ghi được: báo lỗi nêu đường dẫn, thoát khác 0, không chạy lệnh', (t) => {
  const base = tmp(t);
  const file = path.join(base, 'la-tep');
  fs.writeFileSync(file, 'x');
  const lock = path.join(file, 'khoa'); // cha là tệp: không tạo được
  const marker = path.join(base, 'da-chay');
  const r = runSync(args(lock, 1, [NODE, '-e', `require('node:fs').writeFileSync(${JSON.stringify(marker)},'x')`]));
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, new RegExp(lock.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.equal(fs.existsSync(marker), false);
});

test('chờ quá thời hạn chờ tối đa: báo hết thời hạn, thoát 75, không chạy lệnh', async (t) => {
  const base = tmp(t);
  const lock = path.join(base, 'khoa');
  const marker = path.join(base, 'da-chay');
  const holder = runAsync(args(lock, 1, [NODE, '-e', 'setTimeout(()=>{},1500)']));
  await new Promise((r) => setTimeout(r, 400));
  const r = await runAsync(args(lock, 1, [NODE, '-e', `require('node:fs').writeFileSync(${JSON.stringify(marker)},'x')`], ['--cho-toi-da', '0.3']));
  assert.equal(r.code, 75);
  assert.match(r.stderr, /Hết thời hạn chờ/);
  assert.equal(fs.existsSync(marker), false);
  await holder;
});

test('tham số có ký tự đặc biệt của shell tới lệnh nguyên văn', (t) => {
  const lock = path.join(tmp(t), 'khoa');
  const tricky = ['$HOME', '`id`', 'a;b', '$(echo x)', '*', 'a b  c', "it's", '"q"', '&& echo hi', '>file'];
  const r = runSync(args(lock, 1, [NODE, '-e', 'console.log(JSON.stringify(process.argv.slice(1)))', ...tricky]));
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), tricky);
});

/** Repo tạm có cấu hình `config`; trả về gốc repo (lệnh chạy với cwd ở đó để công cụ đọc cấu hình). */
function repoWith(t, config) {
  const root = tmp(t);
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.claude'));
  fs.writeFileSync(path.join(root, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  fs.writeFileSync(path.join(root, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', ...config }));
  return root;
}

function runIn(cwd, argv) {
  return new Promise((resolve) => {
    const child = spawn(NODE, [CLI, ...argv], { cwd });
    let stderr = '';
    child.stderr.on('data', (d) => (stderr += d));
    child.on('close', (code) => resolve({ code, stderr }));
  });
}

test('số chỗ lấy từ heavySlots của cấu hình, không lấy từ parallel: parallel 3 mà heavySlots 1 thì hai lệnh vẫn chạy nối nhau', async (t) => {
  const root = repoWith(t, { parallel: 3, heavySlots: 1 });
  const lock = path.join(root, 'khoa');
  const a = path.join(root, 'a.txt');
  const b = path.join(root, 'b.txt');
  const call = (file) => runIn(root, ['xep-hang', '--thu-muc-khoa', lock, '--', ...stamp(file, 600)]);
  const [ra, rb] = await Promise.all([call(a), call(b)]);
  assert.equal(ra.code, 0, ra.stderr);
  assert.equal(rb.code, 0, rb.stderr);
  const [x, y] = [readStamp(a), readStamp(b)].sort((p, q) => p[0] - q[0]);
  assert.ok(y[0] >= x[1], `khoảng chạy chồng nhau dù heavySlots là 1: ${x} và ${y}`);
});

test('heavySlots 2: hai lệnh gọi cùng lúc chạy cùng lúc dù parallel là 1', async (t) => {
  const root = repoWith(t, { parallel: 1, heavySlots: 2 });
  const lock = path.join(root, 'khoa');
  const a = path.join(root, 'a.txt');
  const b = path.join(root, 'b.txt');
  const call = (file) => runIn(root, ['xep-hang', '--thu-muc-khoa', lock, '--', ...stamp(file, 1500)]);
  const [ra, rb] = await Promise.all([call(a), call(b)]);
  assert.equal(ra.code, 0, ra.stderr);
  assert.equal(rb.code, 0, rb.stderr);
  const [x, y] = [readStamp(a), readStamp(b)].sort((p, q) => p[0] - q[0]);
  assert.ok(y[0] < x[1], `hai khoảng chạy không chồng nhau dù heavySlots là 2: ${x} và ${y}`);
});

/** Lô tạm có một ticket đã xong, để `tong-hop` chạy được. */
function lotDir(t) {
  const root = repoWith(t, {});
  const dir = path.join(root, 'lo');
  fs.mkdirSync(dir);
  fs.writeFileSync(
    path.join(dir, '01-a.md'),
    '# 01: Việc\n\n**What to build:** x\n\n**Blocked by:** None\n\n**Status:** dat\n\n- [x] một tiêu chí\n\n## Kết quả\n\n- Trạng thái: dat\n',
  );
  return { root, dir };
}

test('--lo: mỗi lần chạy nối số giây chờ vào mốc lô; tong-hop cộng thành queueWaitSeconds và đếm queueWaitCount', async (t) => {
  const { root, dir } = lotDir(t);
  const lock = path.join(root, 'khoa');
  const before = JSON.parse(runSync(['tong-hop', dir, '--json']).stdout).batch;
  assert.deepEqual([before.queueWaitCount, before.queueWaitSeconds], [0, null], 'chưa ghi lần nào thì là không có, không phải 0 giây');
  const first = runSync(['xep-hang', '--thu-muc-khoa', lock, '--so-cho', '1', '--lo', dir, '--', NODE, '-e', '0']);
  assert.equal(first.status, 0, first.stderr);
  // Chỗ bận 2 giây: lệnh thứ hai phải chờ, số giây chờ in ra cũng là số được ghi.
  const holder = runAsync(args(lock, 1, [NODE, '-e', 'setTimeout(()=>{},2000)']));
  await new Promise((r) => setTimeout(r, 400));
  const second = runSync(['xep-hang', '--thu-muc-khoa', lock, '--so-cho', '1', '--lo', dir, '--', NODE, '-e', '0']);
  await holder;
  assert.equal(second.status, 0, second.stderr);
  const waited = Number(/Đã chờ trong hàng đợi: (\d+) giây/.exec(second.stderr)[1]);
  assert.ok(waited > 0, second.stderr);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'moc-lo.json'), 'utf8')).queueWaits, [0, waited]);
  const after = JSON.parse(runSync(['tong-hop', dir, '--json']).stdout).batch;
  assert.deepEqual([after.queueWaitCount, after.queueWaitSeconds], [2, waited]);
  assert.match(runSync(['tong-hop', dir]).stdout, new RegExp(`Chờ hàng đợi lệnh nặng: 2 lần, tổng ${waited} giây`));
});

test('--lo không phải thư mục: từ chối, thoát 2, không chạy lệnh; không có --lo thì không ghi mốc lô nào', (t) => {
  const { root, dir } = lotDir(t);
  const lock = path.join(root, 'khoa');
  const out = path.join(root, 'ran.txt');
  const bad = runSync(['xep-hang', '--thu-muc-khoa', lock, '--lo', path.join(root, 'khong-co'), '--', NODE, '-e', `require('node:fs').writeFileSync(${JSON.stringify(out)},'x')`]);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /--lo không phải thư mục/);
  assert.equal(fs.existsSync(out), false);
  assert.equal(runSync(args(lock, 1, [NODE, '-e', '0'])).status, 0);
  assert.equal(fs.existsSync(path.join(dir, 'moc-lo.json')), false);
});
