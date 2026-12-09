// Lệnh-con `nop-ticket` của bin/tf-lo.mjs: chạy CLI thật trên repo git tạm (checkout chính, worktree của nhánh lô, hai ticket đã nhận), không mạng.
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

const ticketText = (n) => `# ${n}: Việc ${n}\n\n**What to build:** x\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n**Loại việc:** logic\n\n## Sự kiện đã kiểm\n\n- \`src/a.mjs\`: \`docCau\`\n\n- [ ] một tiêu chí\n`;

function cli(args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env: GIT_ENV, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** Repo tạm có nhánh lô, worktree lô, hai ticket 01 và 02 đã nhận (worktree riêng, chặng thực hiện đang mở từ giờ 1000). */
function setup(t, { receive = ['1', '2'] } = {}) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-nop-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const main = path.join(base, 'repo');
  fs.mkdirSync(path.join(main, 'src'), { recursive: true });
  fs.writeFileSync(path.join(main, 'src', 'a.mjs'), 'export function docCau() {}\n');
  fs.writeFileSync(path.join(main, 'shared.txt'), 'dong goc\n');
  fs.writeFileSync(path.join(main, '.gitignore'), 'node_modules\n');
  git(main, 'init', '-q', '-b', 'main');
  git(main, 'add', '.');
  git(main, 'commit', '-q', '-m', 'init');
  fs.mkdirSync(path.join(main, 'node_modules'));
  const lot = path.join(base, 'repo-worktrees', FEATURE, 'lo');
  git(main, 'worktree', 'add', '-q', '-b', `lo/${FEATURE}`, lot, 'main');
  const batch = path.join(base, 'work', FEATURE, 'issues');
  fs.mkdirSync(batch, { recursive: true });
  fs.writeFileSync(path.join(batch, '01-viec-mot.md'), ticketText('01'));
  fs.writeFileSync(path.join(batch, '02-viec-hai.md'), ticketText('02'));
  for (const n of receive) {
    const r = cli(['nhan-ticket', batch, '--ticket', n, '--checkout-chinh', main, '--thu-muc-lo', lot, '--gio', '1000']);
    assert.equal(r.code, 0, r.stdout + r.stderr);
  }
  const wt = (n) => path.join(base, 'repo-worktrees', FEATURE, String(n).padStart(2, '0'));
  return { base, main, lot, batch, wt };
}

/** Một commit trong worktree của ticket: ghi `content` vào `file` rồi commit. */
function commitIn(dir, file, content, message = 'viec') {
  fs.writeFileSync(path.join(dir, file), content);
  git(dir, 'add', file);
  git(dir, 'commit', '-q', '-m', message);
}

function nop(env, ticket = '1', extra = ['--gio', '2000'], { batch = env.batch, lot = env.lot } = {}) {
  const r = cli(['nop-ticket', batch, '--ticket', ticket, '--checkout-chinh', env.main, '--thu-muc-lo', lot, ...extra]);
  assert.ok(!/Lệnh-con không có/.test(r.stderr), `lệnh-con nop-ticket chưa có: ${r.stderr}`);
  return r;
}

const timeline = (env) => JSON.parse(fs.readFileSync(path.join(env.batch, 'so-do-lo.json'), 'utf8'));
const lotHead = (env) => git(env.lot, 'rev-parse', `lo/${FEATURE}`);
const failures = (env, n) => timeline(env).tickets[n].failures ?? [];

test('hai ticket cắt từ cùng một đầu: nộp 01 tua nhanh, nộp 02 tạo commit gộp; nhánh lô có cả hai, thư mục lô sạch, chặng đóng, mốc gộp, in điểm gộp', (t) => {
  const env = setup(t);
  commitIn(env.wt(1), 'm1.txt', 'mot\n');
  commitIn(env.wt(2), 'm2.txt', 'hai\n');
  const first = nop(env, '1', ['--gio', '2000', '--json']);
  assert.equal(first.code, 0, first.stdout + first.stderr);
  const j1 = JSON.parse(first.stdout);
  assert.equal(j1.result, 'da-gop');
  assert.equal(j1.fastForward, true);
  assert.equal(j1.commit, lotHead(env));
  assert.equal(j1.commit, git(env.wt(1), 'rev-parse', 'HEAD'));
  const second = nop(env, '2', ['--gio', '3000']);
  assert.equal(second.code, 0, second.stdout + second.stderr);
  const head = lotHead(env);
  assert.ok(second.stdout.includes(head), second.stdout);
  assert.match(second.stdout, /Đã gộp/);
  assert.equal(git(env.lot, 'rev-list', '--parents', '-n', '1', 'HEAD').split(' ').length, 3, 'commit gộp có hai cha');
  assert.ok(fs.existsSync(path.join(env.lot, 'm1.txt')) && fs.existsSync(path.join(env.lot, 'm2.txt')));
  assert.equal(git(env.lot, 'status', '--porcelain'), '');
  const tl = timeline(env);
  assert.deepEqual(tl.tickets['1'].phases.implement, [{ start: 1000, end: 2000 }]);
  assert.deepEqual(tl.tickets['1'].phases.merge, [{ start: 2000, end: 2000 }]);
  assert.deepEqual(tl.tickets['2'].phases.implement, [{ start: 1000, end: 3000 }]);
  assert.deepEqual(tl.tickets['2'].phases.merge, [{ start: 3000, end: 3000 }]);
});

test('không có chặng đang mở (chưa có tệp số đo): vẫn kiểm và gộp, không báo lỗi vì chặng', (t) => {
  const env = setup(t);
  fs.rmSync(path.join(env.batch, 'so-do-lo.json'));
  commitIn(env.wt(1), 'm1.txt', 'mot\n');
  const r = nop(env);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.ok(fs.existsSync(path.join(env.lot, 'm1.txt')));
});

test('thiếu commit: không gộp, thoát 4, một lần trượt thiếu commit, nhánh lô không đổi', (t) => {
  const env = setup(t);
  const before = lotHead(env);
  const r = nop(env, '1', ['--gio', '2000', '--json']);
  assert.equal(r.code, 4, r.stdout + r.stderr);
  assert.equal(JSON.parse(r.stdout).result, 'thieu-commit');
  assert.equal(lotHead(env), before);
  assert.equal(failures(env, 1).length, 1);
  assert.equal(failures(env, 1)[0].kind, 'no-commit');
});

test('worktree còn thay đổi chưa commit hay tệp chưa theo dõi: không gộp, thoát 5 (khác 4), một lần trượt thiếu commit', (t) => {
  const env = setup(t);
  commitIn(env.wt(1), 'm1.txt', 'mot\n');
  fs.writeFileSync(path.join(env.wt(1), 'chua-theo-doi.txt'), 'x\n');
  const before = lotHead(env);
  const r = nop(env, '1', ['--gio', '2000', '--json']);
  assert.equal(r.code, 5, r.stdout + r.stderr);
  assert.equal(JSON.parse(r.stdout).result, 'con-thay-doi');
  assert.match(r.stdout, /chua-theo-doi\.txt/);
  assert.equal(lotHead(env), before);
  assert.deepEqual(failures(env, 1).map((f) => f.kind), ['no-commit']);
  // Thay đổi trên tệp đã theo dõi cũng chặn.
  fs.rmSync(path.join(env.wt(1), 'chua-theo-doi.txt'));
  fs.appendFileSync(path.join(env.wt(1), 'm1.txt'), 'them\n');
  assert.equal(nop(env, '1', ['--gio', '2100']).code, 5);
});

test('xung đột: huỷ gộp, nhánh lô giữ đầu của ticket nộp trước, thư mục lô sạch, lần trượt xung đột có danh sách tệp, thoát 6', (t) => {
  const env = setup(t);
  commitIn(env.wt(1), 'shared.txt', 'dong cua mot\n');
  commitIn(env.wt(2), 'shared.txt', 'dong cua hai\n');
  assert.equal(nop(env, '1').code, 0);
  const head = lotHead(env);
  const r = nop(env, '2', ['--gio', '3000', '--json']);
  assert.equal(r.code, 6, r.stdout + r.stderr);
  const json = JSON.parse(r.stdout);
  assert.equal(json.result, 'xung-dot');
  assert.deepEqual(json.files, ['shared.txt']);
  assert.equal(lotHead(env), head);
  assert.equal(git(env.lot, 'status', '--porcelain'), '');
  assert.equal(fs.readFileSync(path.join(env.lot, 'shared.txt'), 'utf8'), 'dong cua mot\n');
  const list = failures(env, 2);
  assert.equal(list.length, 1);
  assert.equal(list[0].kind, 'conflict');
  assert.match(list[0].reason, /shared\.txt/);
});

test('gộp bị hook của repo chặn: huỷ gộp, lần trượt hook kèm đầu ra của hook, thoát 7, nhánh lô và thư mục lô nguyên vẹn', (t) => {
  const env = setup(t);
  commitIn(env.wt(1), 'm1.txt', 'mot\n');
  commitIn(env.wt(2), 'm2.txt', 'hai\n');
  assert.equal(nop(env, '1').code, 0);
  const hooks = path.join(git(env.main, 'rev-parse', '--git-common-dir').replace(/^(?!\/)/, `${env.main}/`), 'hooks');
  fs.mkdirSync(hooks, { recursive: true });
  const hook = path.join(hooks, 'pre-merge-commit');
  fs.writeFileSync(hook, '#!/bin/sh\necho "HOOK-TU-CHOI-GOP" >&2\nexit 1\n');
  fs.chmodSync(hook, 0o755);
  const head = lotHead(env);
  const r = nop(env, '2', ['--gio', '3000', '--json']);
  assert.equal(r.code, 7, r.stdout + r.stderr);
  assert.equal(JSON.parse(r.stdout).result, 'hook');
  assert.match(r.stdout, /HOOK-TU-CHOI-GOP/);
  assert.equal(lotHead(env), head);
  assert.equal(git(env.lot, 'status', '--porcelain'), '');
  const list = failures(env, 2);
  assert.deepEqual(list.map((f) => f.kind), ['hook']);
  assert.match(list[0].reason, /HOOK-TU-CHOI-GOP/);
});

test('mỗi lần gộp nối một mục (số ticket và điểm gộp) vào thứ tự gộp trong tệp mốc; nộp lặp không thêm mục; tệp mốc hỏng thì không gộp', (t) => {
  const env = setup(t);
  commitIn(env.wt(1), 'm1.txt', 'mot\n');
  commitIn(env.wt(2), 'm2.txt', 'hai\n');
  const marksFile = path.join(env.batch, 'moc-lo.json');
  const first = JSON.parse(nop(env, '1', ['--gio', '2000', '--json']).stdout);
  const second = JSON.parse(nop(env, '2', ['--gio', '3000', '--json']).stdout);
  assert.deepEqual(JSON.parse(fs.readFileSync(marksFile, 'utf8')).merges, [{ ticket: 1, commit: first.commit }, { ticket: 2, commit: second.commit }]);
  assert.equal(nop(env, '1', ['--gio', '9000']).code, 0);
  assert.equal(JSON.parse(fs.readFileSync(marksFile, 'utf8')).merges.length, 2);
  const env2 = setup(t);
  commitIn(env2.wt(1), 'm1.txt', 'mot\n');
  fs.writeFileSync(path.join(env2.batch, 'moc-lo.json'), '{hỏng');
  const head = lotHead(env2);
  assert.equal(nop(env2).code, 2);
  assert.equal(lotHead(env2), head);
  assert.equal(fs.readFileSync(path.join(env2.batch, 'moc-lo.json'), 'utf8'), '{hỏng');
});

test('nộp lặp ticket đã gộp: báo đã gộp từ trước, thoát 0, không gộp lại, không thêm mốc hay lần trượt', (t) => {
  const env = setup(t);
  commitIn(env.wt(1), 'm1.txt', 'mot\n');
  assert.equal(nop(env).code, 0);
  const head = lotHead(env);
  const tlBefore = fs.readFileSync(path.join(env.batch, 'so-do-lo.json'), 'utf8');
  const again = nop(env, '1', ['--gio', '9000']);
  assert.equal(again.code, 0, again.stdout + again.stderr);
  assert.match(again.stdout, /đã gộp từ trước/);
  assert.equal(lotHead(env), head);
  assert.equal(fs.readFileSync(path.join(env.batch, 'so-do-lo.json'), 'utf8'), tlBefore);
});

test('thư mục lô không sạch hay không đứng ở nhánh lô: thoát 2, không gộp, không ghi lần trượt', (t) => {
  const env = setup(t);
  commitIn(env.wt(1), 'm1.txt', 'mot\n');
  const tlBefore = fs.readFileSync(path.join(env.batch, 'so-do-lo.json'), 'utf8');
  const head = lotHead(env);
  fs.writeFileSync(path.join(env.lot, 'rac.txt'), 'x\n');
  const dirty = nop(env);
  assert.equal(dirty.code, 2, dirty.stdout + dirty.stderr);
  assert.match(dirty.stderr, /không sạch/);
  fs.rmSync(path.join(env.lot, 'rac.txt'));
  git(env.lot, 'checkout', '-q', '--detach');
  const detached = nop(env);
  assert.equal(detached.code, 2, detached.stdout + detached.stderr);
  assert.match(detached.stderr, /không phải nhánh lô/);
  git(env.lot, 'checkout', '-q', `lo/${FEATURE}`);
  assert.equal(lotHead(env), head);
  assert.equal(fs.readFileSync(path.join(env.batch, 'so-do-lo.json'), 'utf8'), tlBefore);
});

test('--chi-kiem: thiếu commit (4) và còn thay đổi (5) như thường nhưng không ghi gì; đủ điều kiện thì thoát 0, không gộp, không đổi nhánh lô', (t) => {
  const env = setup(t);
  const head = lotHead(env);
  const tlBefore = fs.readFileSync(path.join(env.batch, 'so-do-lo.json'), 'utf8');
  const check = (extra = []) => nop(env, '1', ['--chi-kiem', '--gio', '2000', ...extra]);
  assert.equal(check().code, 4);
  commitIn(env.wt(1), 'm1.txt', 'mot\n');
  fs.writeFileSync(path.join(env.wt(1), 'chua.txt'), 'x\n');
  assert.equal(check().code, 5);
  fs.rmSync(path.join(env.wt(1), 'chua.txt'));
  const ok = check(['--json']);
  assert.equal(ok.code, 0, ok.stdout + ok.stderr);
  assert.equal(JSON.parse(ok.stdout).result, 'du-dieu-kien');
  assert.equal(lotHead(env), head);
  assert.ok(!fs.existsSync(path.join(env.lot, 'm1.txt')));
  assert.equal(fs.readFileSync(path.join(env.batch, 'so-do-lo.json'), 'utf8'), tlBefore);
});

test('tên tính năng hay số ticket ngoài mẫu: thoát 2, không chạy git', (t) => {
  const env = setup(t);
  commitIn(env.wt(1), 'm1.txt', 'mot\n');
  const head = lotHead(env);
  for (const ticket of ['1;rm', '../1', '0', 'a']) {
    const r = nop(env, ticket);
    assert.equal(r.code, 2, `${ticket}: ${r.stdout}${r.stderr}`);
  }
  const odd = path.join(env.base, 'work', 'te$n', 'issues');
  fs.mkdirSync(odd, { recursive: true });
  const r = nop(env, '1', ['--gio', '2000'], { batch: odd });
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.equal(lotHead(env), head);
});
