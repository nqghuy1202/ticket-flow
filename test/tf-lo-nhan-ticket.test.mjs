// Lệnh-con `nhan-ticket` của bin/tf-lo.mjs: chạy CLI thật trên repo git tạm (checkout chính, worktree của nhánh lô, lô có một ticket), không mạng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const FEATURE = 'tinh-nang';
const GIT_ENV = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))),
  GIT_AUTHOR_NAME: 't',
  GIT_AUTHOR_EMAIL: 't@example.com',
  GIT_COMMITTER_NAME: 't',
  GIT_COMMITTER_EMAIL: 't@example.com',
  GIT_CONFIG_GLOBAL: os.devNull,
  GIT_CONFIG_SYSTEM: os.devNull,
};

function git(cwd, ...args) {
  const r = spawnSync('git', ['-C', cwd, ...args], { env: GIT_ENV, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

function ticketText({ status = 'ready-for-agent', facts = '- `src/a.mjs`: `docCau`' } = {}) {
  return `# 01: Việc\n\n**What to build:** x\n\n**Blocked by:** None\n\n**Status:** ${status}\n\n**Loại việc:** logic\n\n## Sự kiện đã kiểm\n\n${facts}\n\n- [ ] một tiêu chí\n`;
}

/**
 * Repo tạm: base/repo (nhánh main, có node_modules không theo dõi), nhánh lô và worktree của nó ở base/repo-worktrees/<f>/lo,
 * thư mục lô ticket ở base/work/<f>/issues có ticket 01.
 */
function setup(t, { ticket = ticketText(), mainDeps = true, lotBranch = true, config = null } = {}) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-nhan-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const main = path.join(base, 'repo');
  fs.mkdirSync(path.join(main, 'src'), { recursive: true });
  fs.writeFileSync(path.join(main, 'src', 'a.mjs'), 'export function docCau() {}\n');
  fs.writeFileSync(path.join(main, '.gitignore'), 'node_modules\n');
  if (config !== null) {
    fs.mkdirSync(path.join(main, '.claude'));
    fs.writeFileSync(path.join(main, '.claude', 'ticket-flow.json'), config);
  }
  git(main, 'init', '-q', '-b', 'main');
  git(main, 'add', '.');
  git(main, 'commit', '-q', '-m', 'init');
  if (mainDeps) fs.mkdirSync(path.join(main, 'node_modules'));
  const lot = path.join(base, 'repo-worktrees', FEATURE, 'lo');
  if (lotBranch) git(main, 'worktree', 'add', '-q', '-b', `lo/${FEATURE}`, lot, 'main');
  else fs.mkdirSync(lot, { recursive: true });
  const batch = path.join(base, 'work', FEATURE, 'issues');
  fs.mkdirSync(batch, { recursive: true });
  const file = path.join(batch, '01-viec.md');
  fs.writeFileSync(file, ticket);
  return { base, main, lot, batch, file };
}

function run(env, { batch = env.batch, ticket = '1', main = env.main, lot = env.lot, extra = ['--gio', '1000'] } = {}) {
  const args = [CLI, 'nhan-ticket', batch, '--ticket', ticket, '--checkout-chinh', main, '--thu-muc-lo', lot, ...extra];
  const r = spawnSync(process.execPath, args, { cwd: os.tmpdir(), env: GIT_ENV, encoding: 'utf8' });
  assert.ok(!/Lệnh-con không có/.test(r.stderr), `lệnh-con nhan-ticket chưa có: ${r.stderr}`);
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** Nhánh và danh sách worktree của repo để so trước và sau. */
const repoState = (main) => `${git(main, 'branch', '--list', '--format=%(refname:short) %(objectname)')}\n${git(main, 'worktree', 'list', '--porcelain')}`;
const readTimeline = (batch) => JSON.parse(fs.readFileSync(path.join(batch, 'so-do-lo.json'), 'utf8'));

test('nhận ticket sẵn sàng: worktree riêng trên nhánh ticket cắt từ đầu nhánh lô, phụ thuộc, đang chạy, mở chặng, lời giao việc', (t) => {
  const env = setup(t);
  const wt = path.join(env.base, 'repo-worktrees', FEATURE, '01');
  const r = run(env);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(git(wt, 'rev-parse', '--abbrev-ref', 'HEAD'), `ticket/${FEATURE}/01`);
  assert.equal(git(wt, 'rev-parse', 'HEAD'), git(env.lot, 'rev-parse', `lo/${FEATURE}`));
  assert.equal(fs.readlinkSync(path.join(wt, 'node_modules')), path.join(env.main, 'node_modules'));
  const ticket = fs.readFileSync(env.file, 'utf8');
  assert.match(ticket, /Trạng thái: dang-chay/);
  assert.match(ticket, new RegExp(`Nhánh: ticket/${FEATURE}/01`));
  assert.deepEqual(readTimeline(env.batch).tickets['1'].phases.implement,[{ start: 1000 }]);
  assert.ok(r.stdout.includes(wt) && r.stdout.includes(`ticket/${FEATURE}/01`) && r.stdout.includes(`lo/${FEATURE}`), r.stdout);
  assert.match(r.stdout, /Lời giao việc cho agent thực hiện/);
});

test('chạy lại: không tạo lại nhánh hay worktree, không mở chặng thứ hai, thoát 0, vẫn in lời giao việc', (t) => {
  const env = setup(t);
  assert.equal(run(env).code, 0);
  const wt = path.join(env.base, 'repo-worktrees', FEATURE, '01');
  const stateBefore = repoState(env.main);
  const timelineBefore = fs.readFileSync(path.join(env.batch, 'so-do-lo.json'), 'utf8');
  const ticketBefore = fs.readFileSync(env.file, 'utf8');
  const again = run(env, { extra: ['--gio', '2000', '--json'] });
  assert.equal(again.code, 0, again.stdout + again.stderr);
  const json = JSON.parse(again.stdout);
  assert.equal(json.action, 'da-co');
  assert.ok(json.text.includes(wt));
  assert.equal(repoState(env.main), stateBefore);
  assert.equal(fs.readFileSync(path.join(env.batch, 'so-do-lo.json'), 'utf8'), timelineBefore);
  assert.equal(fs.readFileSync(env.file, 'utf8'), ticketBefore);
});

test('nhánh ticket đã có nhưng chưa có worktree: tạo worktree trên nhánh sẵn có, không cắt lại', (t) => {
  const env = setup(t);
  git(env.main, 'branch', `ticket/${FEATURE}/01`, 'main');
  const tip = git(env.main, 'rev-parse', `ticket/${FEATURE}/01`);
  // Nhánh lô đi tiếp: nếu bị cắt lại thì đầu nhánh ticket sẽ đổi.
  fs.writeFileSync(path.join(env.lot, 'moi.txt'), 'x\n');
  git(env.lot, 'add', 'moi.txt');
  git(env.lot, 'commit', '-q', '-m', 'lo di tiep');
  const wt = path.join(env.base, 'repo-worktrees', FEATURE, '01');
  const r = run(env, { extra: ['--gio', '1000', '--json'] });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(JSON.parse(r.stdout).action, 'gan-nhanh-co');
  assert.equal(git(wt, 'rev-parse', '--abbrev-ref', 'HEAD'), `ticket/${FEATURE}/01`);
  assert.equal(git(wt, 'rev-parse', 'HEAD'), tip);
});

test('sự kiện lệch code: ghi cần người kèm dòng lệch, không có chặng, không worktree, không lời giao việc, mã thoát riêng khác 2', (t) => {
  const env = setup(t, { ticket: ticketText({ facts: '- `src/a.mjs`: `khongCoHam`' }) });
  const stateBefore = repoState(env.main);
  const r = run(env);
  assert.ok(r.code !== 0 && r.code !== 2 && r.code !== 1, `mã thoát ${r.code}`);
  assert.match(r.stdout, /Lệch: src\/a\.mjs: không có ký hiệu "khongCoHam"/);
  assert.ok(!/Lời giao việc cho agent thực hiện/.test(r.stdout));
  const ticket = fs.readFileSync(env.file, 'utf8');
  assert.match(ticket, /Trạng thái: can-nguoi/);
  assert.match(ticket, /khongCoHam/);
  assert.ok(!fs.existsSync(path.join(env.batch, 'so-do-lo.json')));
  assert.equal(repoState(env.main), stateBefore);
});

test('tên tính năng hay số ticket ngoài mẫu: thoát 2, repo không đổi gì', (t) => {
  const env = setup(t);
  const stateBefore = repoState(env.main);
  const ticketBefore = fs.readFileSync(env.file, 'utf8');
  for (const ticket of ['3; rm -rf x', '-1', '..', '1 2', '0', '$(id)']) {
    const r = run(env, { ticket });
    assert.equal(r.code, 2, `ticket ${ticket}: ${r.stdout}${r.stderr}`);
  }
  for (const feature of ['-f', 'a b', 'a;b', 'a..b', '.x']) {
    const batch = path.join(env.base, 'work2', feature, 'issues');
    fs.mkdirSync(batch, { recursive: true });
    fs.writeFileSync(path.join(batch, '01-viec.md'), ticketText());
    const r = run(env, { batch });
    assert.equal(r.code, 2, `tính năng ${feature}: ${r.stdout}${r.stderr}`);
  }
  assert.equal(repoState(env.main), stateBefore);
  assert.equal(fs.readFileSync(env.file, 'utf8'), ticketBefore);
  assert.ok(!fs.existsSync(path.join(env.batch, 'so-do-lo.json')));
});

test('đường dẫn worktree tính ra ngoài thư mục worktree của repo: thoát 2, repo không đổi gì', (t) => {
  const env = setup(t);
  const outside = path.join(env.base, 'cho-khac', 'lo');
  git(env.main, 'worktree', 'add', '-q', '--detach', outside, 'main');
  const stateBefore = repoState(env.main);
  const r = run(env, { lot: outside });
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /ngoài thư mục worktree của repo/);
  assert.equal(repoState(env.main), stateBefore);
  assert.ok(!fs.existsSync(path.join(env.base, 'cho-khac', '01')));
});

test('ticket không ở trạng thái nhận được, không có trong lô, hay nhánh lô không tồn tại: khác 0, nêu nguyên nhân, không tạo worktree', (t) => {
  const done = setup(t, { ticket: ticketText({ status: 'dat' }) });
  const before = repoState(done.main);
  const r1 = run(done);
  assert.ok(r1.code !== 0);
  assert.match(r1.stdout, /trạng thái dat/);
  const r2 = run(done, { ticket: '7' });
  assert.ok(r2.code !== 0);
  assert.match(r2.stdout, /không có trong lô/);
  assert.equal(repoState(done.main), before);

  const noBranch = setup(t, { lotBranch: false });
  const r3 = run(noBranch);
  assert.ok(r3.code !== 0);
  assert.match(r3.stdout + r3.stderr, new RegExp(`lo/${FEATURE}`));
  assert.ok(!fs.existsSync(path.join(noBranch.base, 'repo-worktrees', FEATURE, '01')));
});

test('dựng phụ thuộc lỗi: in lỗi của bước dựng, thoát khác 0, giữ worktree đã tạo', (t) => {
  const env = setup(t, { mainDeps: false });
  const wt = path.join(env.base, 'repo-worktrees', FEATURE, '01');
  const r = run(env);
  assert.ok(r.code !== 0 && r.code !== 2);
  assert.match(r.stdout, /không có thư mục phụ thuộc/);
  assert.ok(fs.existsSync(path.join(wt, '.git')));
  assert.match(fs.readFileSync(env.file, 'utf8'), /Status:\*\* ready-for-agent/);
});

test('lệnh git lỗi lạ: in nguyên phần lỗi của git, thoát khác 0', (t) => {
  const env = setup(t);
  // Thư mục đích đã có và không rỗng nhưng không phải worktree: git từ chối tạo.
  const wt = path.join(env.base, 'repo-worktrees', FEATURE, '01');
  fs.mkdirSync(wt, { recursive: true });
  fs.writeFileSync(path.join(wt, 'chiem-cho.txt'), 'x\n');
  const r = run(env);
  assert.ok(r.code !== 0 && r.code !== 2);
  assert.match(r.stdout, /git worktree add/);
  assert.match(r.stdout, /already exists|đã tồn tại/);
});

test('nhận ticket sau một mốc lô xanh ghi một khoảng nghỉ sau xanh; lần mở chặng sau không ghi thêm', (t) => {
  const env = setup(t);
  const tf = (...args) => {
    const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env: GIT_ENV, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  };
  tf('bat-dau-lo', env.batch, '--gio', '0');
  tf('lo-xanh', env.batch, '--gio', '5657');
  const r = run(env, { extra: ['--gio', '25657'] });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const marksFile = path.join(env.batch, 'moc-lo.json');
  assert.deepEqual(JSON.parse(fs.readFileSync(marksFile, 'utf8')).greenGaps, [{ start: 5657, end: 25657 }]);
  tf('mo-chang', env.batch, '--ticket', '1', '--chang', 'gop', '--gio', '25700');
  assert.deepEqual(JSON.parse(fs.readFileSync(marksFile, 'utf8')).greenGaps, [{ start: 5657, end: 25657 }]);
});

// ---------------------------------------------------------------------------
// Cấu hình repo kiểm trước mọi thao tác ghi.

const cfg = (extra) => JSON.stringify({ targetBranch: 'main', ...extra });
const wtOf = (env) => path.join(env.base, 'repo-worktrees', FEATURE, '01');
const CONFIG_FILE = (env) => path.join(env.lot, '.claude', 'ticket-flow.json');

for (const [name, config, field] of [
  ['danh sách thư mục phụ thuộc rỗng', cfg({ depDirs: [] }), 'depDirs'],
  ['đường dẫn bản đồ hệ thống là chuỗi rỗng', cfg({ repo: { systemMap: '' } }), 'repo.systemMap'],
  ['tệp cấu hình không phải JSON', '{ không phải json', '(tệp)'],
]) {
  test(`cấu hình sai (${name}): thoát 2 nêu tên trường, không worktree, nhánh, chặng hay đổi trạng thái; sửa cấu hình thì nhận được`, (t) => {
    const env = setup(t, { config });
    const stateBefore = repoState(env.main);
    const ticketBefore = fs.readFileSync(env.file, 'utf8');
    const r = run(env);
    assert.equal(r.code, 2, r.stdout + r.stderr);
    assert.ok((r.stdout + r.stderr).includes(field), r.stdout + r.stderr);
    assert.equal(repoState(env.main), stateBefore);
    assert.ok(!fs.existsSync(wtOf(env)));
    assert.equal(git(env.main, 'branch', '--list', `ticket/${FEATURE}/01`), '');
    assert.equal(fs.readFileSync(env.file, 'utf8'), ticketBefore);
    assert.ok(!fs.existsSync(path.join(env.batch, 'so-do-lo.json')));
    // Sửa cấu hình (ở cả hai nơi lệnh đọc) rồi nhận lại: như lần đầu.
    for (const dir of [env.main, env.lot]) fs.writeFileSync(path.join(dir, '.claude', 'ticket-flow.json'), cfg({}));
    const again = run(env);
    assert.equal(again.code, 0, again.stdout + again.stderr);
    assert.match(fs.readFileSync(env.file, 'utf8'), /Trạng thái: dang-chay/);
  });
}

test('cấu hình chỉ sai ở checkout chính (nơi lời giao việc đọc): cũng thoát 2, không tạo gì', (t) => {
  const env = setup(t, { config: cfg({}) });
  fs.writeFileSync(path.join(env.main, '.claude', 'ticket-flow.json'), cfg({ depDirs: [] }));
  const stateBefore = repoState(env.main);
  const r = run(env);
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.match(r.stdout + r.stderr, /depDirs/);
  assert.equal(repoState(env.main), stateBefore);
  assert.ok(!fs.existsSync(wtOf(env)));
});

test('nhận lại ticket đang chạy khi cấu hình đã bị sửa thành sai: thoát 2, không đổi gì', (t) => {
  const env = setup(t, { config: cfg({}) });
  assert.equal(run(env).code, 0);
  fs.writeFileSync(CONFIG_FILE(env), cfg({ depDirs: [] }));
  const ticketBefore = fs.readFileSync(env.file, 'utf8');
  const timelineBefore = fs.readFileSync(path.join(env.batch, 'so-do-lo.json'), 'utf8');
  const stateBefore = repoState(env.main);
  const r = run(env, { extra: ['--gio', '2000'] });
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.equal(fs.readFileSync(env.file, 'utf8'), ticketBefore);
  assert.equal(fs.readFileSync(path.join(env.batch, 'so-do-lo.json'), 'utf8'), timelineBefore);
  assert.equal(repoState(env.main), stateBefore);
});

test('repo không có tệp cấu hình hay có cấu hình đúng: nhận ticket như thường', (t) => {
  for (const config of [null, cfg({ depDirs: ['node_modules'] })]) {
    const env = setup(t, { config });
    const r = run(env);
    assert.equal(r.code, 0, `${config}: ${r.stdout}${r.stderr}`);
    assert.match(fs.readFileSync(env.file, 'utf8'), /Trạng thái: dang-chay/);
    assert.ok(fs.existsSync(path.join(wtOf(env), 'node_modules')));
  }
});
