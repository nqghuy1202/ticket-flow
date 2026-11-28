// Lệnh-con `frontier` và `ghi` của `bin/tf-lo.mjs`: chạy bằng Node trên thư mục tạm, không mạng, không git.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

const ticket = (n, { blocked = 'None', status = 'ready-for-agent' } = {}) =>
  `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** ${blocked}\n\n**Status:** ${status}\n\n- [ ] tiêu chí một\n- [ ] tiêu chí hai\n`;

/** Thư mục tạm với các tệp cho trước (đường dẫn tương đối, tạo thư mục con nếu cần). */
function makeDir(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-frontier-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  return dir;
}

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const json = (args) => {
  const r = run([...args, '--json']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  return JSON.parse(r.stdout);
};

const nums = (list) => list.map((x) => x.number);

test('frontier: không có cấu hình thì song song 3; in ticket chạy được, đang chạy, lô chưa xong và tổng kết', (t) => {
  const dir = makeDir(t, {
    '01-a.md': ticket('01', { status: 'dang-chay' }),
    '02-b.md': ticket('02'),
    '03-c.md': ticket('03'),
    '04-d.md': ticket('04'),
    '05-e.md': ticket('05', { blocked: '01' }),
  });
  const out = json(['frontier', dir]);
  assert.equal(out.parallel, 3);
  assert.equal(out.parallelSource, 'mặc định');
  assert.deepEqual(nums(out.frontier), [2, 3]);
  assert.deepEqual(nums(out.runnable), [2, 3, 4]);
  assert.deepEqual(nums(out.running), [1]);
  assert.deepEqual(out.waiting.map((w) => [w.number, w.waitingOn]), [[5, [1]]]);
  assert.equal(out.done, false);
  assert.equal(out.summary['ready-for-agent'], 4);

  const text = run(['frontier', dir]);
  assert.equal(text.code, 0, text.stderr);
  assert.match(text.stdout, /Song song: 3 \(mặc định\)/);
  assert.match(text.stdout, /Chạy được ngay \(2\):\n {2}02 {2}Ticket 02\n {2}03 {2}Ticket 03/);
  assert.match(text.stdout, /Lô chưa xong\./);
  assert.match(text.stdout, /Tổng kết: ready-for-agent 4 \| dang-chay 1/);
});

test('frontier: song song lấy từ cấu hình của repo chứa thư mục lô; --song-song thắng; --repo chỉ repo khác', (t) => {
  const files = { '01-a.md': ticket('01'), '02-b.md': ticket('02'), '03-c.md': ticket('03') };
  const repo = makeDir(t, {
    '.git/HEAD': 'ref: refs/heads/main\n',
    '.claude/ticket-flow.json': JSON.stringify({ parallel: 1 }),
    ...Object.fromEntries(Object.entries(files).map(([k, v]) => [`.scratch/lo/${k}`, v])),
  });
  const dir = path.join(repo, '.scratch', 'lo');
  let out = json(['frontier', dir]);
  assert.equal(out.parallel, 1);
  assert.match(out.parallelSource, /cấu hình/);
  assert.deepEqual(nums(out.frontier), [1]);

  out = json(['frontier', dir, '--song-song', '3']);
  assert.equal(out.parallel, 3);
  assert.deepEqual(nums(out.frontier), [1, 2, 3]);

  const other = makeDir(t, { '.claude/ticket-flow.json': JSON.stringify({ parallel: 2 }) });
  out = json(['frontier', dir, '--repo', other]);
  assert.equal(out.parallel, 2);
  assert.deepEqual(nums(out.frontier), [1, 2]);

  // Worktree: `.git` là tệp.
  const wt = makeDir(t, { '.git': 'gitdir: ../x\n', '.claude/ticket-flow.json': '{"parallel": 2}', 'lo/01-a.md': ticket('01') });
  assert.equal(json(['frontier', path.join(wt, 'lo')]).parallel, 2);
});

test('frontier: ticket phụ thuộc ticket hỏng được báo nên ghi bi-chan kèm lý do; lô xong khi hết việc', (t) => {
  const dir = makeDir(t, {
    '01-a.md': ticket('01', { status: 'hong' }),
    '02-b.md': ticket('02', { blocked: '01' }),
    '03-c.md': ticket('03', { blocked: '02' }),
    '04-d.md': ticket('04', { status: 'dat' }),
  });
  const out = json(['frontier', dir]);
  assert.deepEqual(out.frontier, []);
  assert.deepEqual(out.markBlocked.map((b) => [b.number, b.roots, b.reason]), [
    [2, [1], 'bị chặn bởi ticket hỏng 01'],
    [3, [1], 'bị chặn bởi ticket hỏng 01'],
  ]);
  assert.equal(out.done, true);
  const text = run(['frontier', dir]).stdout;
  assert.match(text, /Nên ghi bi-chan \(2\):\n {2}02 {2}Ticket 02 {2}\| bị chặn bởi ticket hỏng 01/);
  assert.match(text, /Lô đã xong\./);
});

test('frontier: lô có lỗi thì thoát 1 và in lỗi; gọi sai thì thoát 2', (t) => {
  const bad = makeDir(t, { '01-a.md': ticket('01', { blocked: '09' }) });
  const r = run(['frontier', bad]);
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /không có ticket số 09/);

  const ok = makeDir(t, { '01-a.md': ticket('01') });
  const badConfig = makeDir(t, { '.claude/ticket-flow.json': '{"parallel": 0}' });
  const brokenJson = makeDir(t, { '.claude/ticket-flow.json': '{' });
  for (const args of [
    ['frontier', ok, '--song-song', '0'],
    ['frontier', ok, '--song-song', 'ba'],
    ['frontier', ok, '--repo', badConfig],
    ['frontier', ok, '--repo', brokenJson],
    ['frontier', ok, '--repo', path.join(ok, 'khong-co')],
    ['frontier', path.join(ok, '01-a.md')],
  ]) {
    const x = run(args);
    assert.equal(x.code, 2, `${JSON.stringify(args)}: ${x.stdout}${x.stderr}`);
    assert.match(x.stderr, /Cách dùng/);
  }
});

test('ghi: đổi trạng thái, thêm mục kết quả; ghi lần hai chỉ còn một mục; --tich-het và --tich tích tiêu chí', (t) => {
  const dir = makeDir(t, { '01-a.md': ticket('01') });
  const file = path.join(dir, '01-a.md');
  const original = fs.readFileSync(file, 'utf8');

  let r = run(['ghi', file, '--trang-thai', 'dang-chay', '--nhanh', 'lo/01', '--model', 'claude-sonnet-5-5']);
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /Đã ghi 01: trạng thái dang-chay, tiêu chí đã tích 0\/2\./);

  r = run([
    'ghi', file, '--trang-thai', 'dat', '--sua', '1', '--test', 'node --test: xanh', '--review', 'đạt',
    '--model', 'claude-sonnet-5-5', '--nhanh', 'lo/01', '--tich', '2', '--json',
  ]);
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), {
    ok: true, file, status: 'dat', changed: true, criteria: { done: 1, total: 2 },
  });
  const text = fs.readFileSync(file, 'utf8');
  assert.equal(text.match(/^## Kết quả$/gm).length, 1);
  assert.equal(
    text,
    original.replace('**Status:** ready-for-agent', '**Status:** dat').replace('- [ ] tiêu chí hai', '- [x] tiêu chí hai') +
      '\n## Kết quả\n\n- Trạng thái: dat\n- Số lần sửa đã dùng: 1\n- Kết quả test: node --test: xanh\n' +
      '- Nhận xét review: đạt\n- Model: claude-sonnet-5-5\n- Nhánh: lo/01\n',
  );

  r = run(['ghi', file, '--trang-thai', 'dat', '--tich-het']);
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /tiêu chí đã tích 2\/2/);
  assert.deepEqual(fs.readdirSync(dir), ['01-a.md'], 'không để lại tệp tạm');
});

test('ghi: trạng thái sai, thiếu lý do khi hỏng/bị chặn, tuỳ chọn sai thì thoát 2 và không ghi', (t) => {
  const dir = makeDir(t, { '01-a.md': ticket('01') });
  const file = path.join(dir, '01-a.md');
  const original = fs.readFileSync(file, 'utf8');
  for (const args of [
    ['ghi', file],
    ['ghi', file, '--trang-thai', 'xong'],
    ['ghi', file, '--trang-thai', 'hong'],
    ['ghi', file, '--trang-thai', 'bi-chan'],
    ['ghi', file, '--trang-thai', 'dat', '--sua', 'hai'],
    ['ghi', file, '--trang-thai', 'dat', '--tich', '3'],
    ['ghi', file, '--trang-thai', 'dat', '--tich', '0'],
    ['ghi', file, '--trang-thai', 'dat', '--tich', '1', '--tich-het'],
    ['ghi', file, '--trang-thai', 'dat', '--la'],
    ['ghi', dir, '--trang-thai', 'dat'],
    ['ghi', path.join(dir, 'khong-co.md'), '--trang-thai', 'dat'],
  ]) {
    const r = run(args);
    assert.equal(r.code, 2, `${JSON.stringify(args)}: ${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /Cách dùng/);
    assert.equal(fs.readFileSync(file, 'utf8'), original, `${JSON.stringify(args)} không được ghi`);
  }
  assert.deepEqual(fs.readdirSync(dir), ['01-a.md']);

  const r = run(['ghi', file, '--trang-thai', 'hong', '--sua', '2', '--ly-do', 'test đỏ sau 2 lần sửa']);
  assert.equal(r.code, 0, r.stderr);
  assert.match(fs.readFileSync(file, 'utf8'), /- Lý do: test đỏ sau 2 lần sửa\n$/);
});

test('chạy lại sau khi ngắt qua dòng lệnh: ghi trạng thái rồi hỏi frontier ở lần gọi mới vẫn đúng', (t) => {
  const dir = makeDir(t, {
    '01-a.md': ticket('01'),
    '02-b.md': ticket('02', { blocked: '01' }),
    '03-c.md': ticket('03'),
  });
  const f = (n) => path.join(dir, `${n}-${'abc'[Number(n) - 1]}.md`);
  assert.deepEqual(nums(json(['frontier', dir, '--song-song', '1']).frontier), [1]);
  assert.equal(run(['ghi', f('01'), '--trang-thai', 'dang-chay']).code, 0);
  // Ngắt: lần gọi mới chỉ đọc tệp.
  let out = json(['frontier', dir, '--song-song', '1']);
  assert.deepEqual(nums(out.running), [1]);
  assert.deepEqual(out.frontier, []);
  assert.equal(run(['ghi', f('01'), '--trang-thai', 'dat', '--tich-het']).code, 0);
  out = json(['frontier', dir, '--song-song', '1']);
  assert.deepEqual(nums(out.frontier), [2]);
  assert.deepEqual(nums(out.runnable), [2, 3]);
  assert.equal(run(['kiem', dir]).code, 0, 'lô vẫn hợp lệ sau khi ghi');
});
