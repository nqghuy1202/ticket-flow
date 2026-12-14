// Lệnh-con `cong-nhe` của tf-config chạy thật trên repo git tạm có hook thật.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-config.mjs');
const cli = (args, cwd) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' });
const git = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });

const HOOK = [
  '#!/bin/sh',
  'echo "kiem nhe: ghep tai lieu"',
  'sh scripts/heavy.sh lint',
  'sh scripts/heavy.sh test || exit 1',
  'echo "xong hook"',
  '',
].join('\n');

/** Repo git tạm: hook trong `.githooks` (core.hooksPath), lệnh nặng giả ghi một dòng ra tệp dấu ngoài repo. */
function tempRepo(t, { hook = HOOK, config } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-congnhe-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const mark = path.join(root, '..', `${path.basename(root)}-dau.txt`);
  t.after(() => fs.rmSync(mark, { force: true }));
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'config', 'user.email', 't@example.com');
  git(root, 'config', 'user.name', 'T');
  git(root, 'config', 'core.hooksPath', '.githooks');
  fs.mkdirSync(path.join(root, '.githooks'));
  fs.mkdirSync(path.join(root, 'scripts'));
  fs.writeFileSync(path.join(root, 'scripts', 'heavy.sh'), `echo "$1" >> '${mark}'\n`);
  const hookFile = path.join(root, '.githooks', 'pre-commit');
  fs.writeFileSync(hookFile, hook);
  fs.chmodSync(hookFile, 0o755);
  if (config) {
    fs.mkdirSync(path.join(root, '.claude'));
    fs.writeFileSync(path.join(root, '.claude', 'ticket-flow.json'), JSON.stringify(config));
  }
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '--no-verify', '-m', 'init');
  return { root, hookFile, mark, marks: () => (fs.existsSync(mark) ? fs.readFileSync(mark, 'utf8').split('\n').filter(Boolean) : []) };
}

const CONFIG = { repo: { hookChecks: ['sh scripts/heavy.sh lint', 'sh scripts/heavy.sh test'] } };
let counter = 0;
function commitOn(r, branch) {
  const co = git(r.root, 'checkout', '-q', '-B', branch);
  assert.equal(co.status, 0, co.stderr);
  fs.writeFileSync(path.join(r.root, `f${counter++}.txt`), 'x\n');
  git(r.root, 'add', '-A');
  return git(r.root, 'commit', '-q', '-m', 'doi');
}

test('chế độ xem (mặc định): không ghi gì, in tệp hook, dòng trước và sau và lệnh nặng', (t) => {
  const r = tempRepo(t, { config: CONFIG });
  for (const args of [['cong-nhe'], ['cong-nhe', '--json']]) {
    const res = cli(args, r.root);
    assert.equal(res.status, 0, res.stderr);
    assert.equal(fs.readFileSync(r.hookFile, 'utf8'), HOOK);
    if (args.includes('--json')) {
      const j = JSON.parse(res.stdout);
      assert.equal(j.status, 'xem');
      assert.deepEqual(j.changes.map((c) => [c.line, c.command, c.before]), [
        [3, 'sh scripts/heavy.sh lint', 'sh scripts/heavy.sh lint'],
        [4, 'sh scripts/heavy.sh test', 'sh scripts/heavy.sh test || exit 1'],
      ]);
    } else {
      assert.match(res.stdout, /\.githooks\/pre-commit/);
      assert.match(res.stdout, /Dòng 4 \(lệnh nặng: sh scripts\/heavy\.sh test\)/);
      assert.match(res.stdout, /trước: sh scripts\/heavy\.sh test \|\| exit 1/);
      assert.match(res.stdout, /sau: +case "\$TICKET_FLOW_BRANCH" in/);
    }
  }
});

test('--ghi rồi commit: nhánh ticket/x/01 bỏ qua lệnh nặng, nhánh lô và HEAD rời nhánh chạy đủ', (t) => {
  const r = tempRepo(t, { config: CONFIG });
  const w = cli(['cong-nhe', '--ghi'], r.root);
  assert.equal(w.status, 0, w.stderr);
  const patched = fs.readFileSync(r.hookFile, 'utf8');
  assert.notEqual(patched, HOOK);
  assert.ok(patched.includes('echo "kiem nhe: ghep tai lieu"\n'));
  assert.ok(patched.includes('echo "xong hook"\n'));
  assert.equal(fs.statSync(r.hookFile).mode & 0o111, 0o111, 'giữ quyền thực thi');
  git(r.root, 'add', '-A');
  git(r.root, 'commit', '-q', '--no-verify', '-m', 'bat cong nhe');

  const onTicket = commitOn(r, 'ticket/x/01');
  assert.equal(onTicket.status, 0, onTicket.stderr);
  assert.deepEqual(r.marks(), [], 'nhánh ticket không chạy lệnh nặng');

  const onBatch = commitOn(r, 'lo/x');
  assert.equal(onBatch.status, 0, onBatch.stderr);
  assert.deepEqual(r.marks(), ['lint', 'test']);

  const sha = git(r.root, 'rev-parse', 'HEAD').stdout.trim();
  git(r.root, 'checkout', '-q', '--detach', sha);
  fs.writeFileSync(path.join(r.root, 'rời.txt'), 'x\n');
  git(r.root, 'add', '-A');
  const detached = git(r.root, 'commit', '-q', '-m', 'roi nhanh');
  assert.equal(detached.status, 0, detached.stderr);
  assert.deepEqual(r.marks(), ['lint', 'test', 'lint', 'test'], 'HEAD rời nhánh chạy đủ');
});

test('nhánh có khoảng trắng hoặc ký tự lạ không khớp ticket/* thì chạy đủ, khớp thì bỏ qua', (t) => {
  const r = tempRepo(t, { config: CONFIG });
  assert.equal(cli(['cong-nhe', '--ghi'], r.root).status, 0);
  git(r.root, 'add', '-A');
  git(r.root, 'commit', '-q', '--no-verify', '-m', 'bat');
  const weird = 'x$(touch${IFS}pwn)`touch${IFS}pwn2`\'"y;z';
  const odd = commitOn(r, `lo/${weird}`);
  assert.equal(odd.status, 0, odd.stderr);
  assert.deepEqual(r.marks(), ['lint', 'test']);
  const odd2 = commitOn(r, `ticket/${weird}/01`);
  assert.equal(odd2.status, 0, odd2.stderr);
  assert.deepEqual(r.marks(), ['lint', 'test']);
  assert.equal(fs.existsSync(path.join(r.root, 'pwn')) || fs.existsSync(path.join(r.root, 'pwn2')), false, 'tên nhánh không bị chạy như lệnh');
});

test('--ghi lặp: thoát 0, tệp không đổi, nói đã sửa từ trước; --go trả đúng nội dung và quyền; --go lặp báo không có gì để gỡ', (t) => {
  const r = tempRepo(t, { config: CONFIG });
  assert.equal(cli(['cong-nhe', '--ghi'], r.root).status, 0);
  const once = fs.readFileSync(r.hookFile, 'utf8');
  const again = cli(['cong-nhe', '--ghi'], r.root);
  assert.equal(again.status, 0);
  assert.match(again.stdout, /đã sửa từ trước/);
  assert.equal(fs.readFileSync(r.hookFile, 'utf8'), once);

  fs.chmodSync(r.hookFile, 0o750);
  const go = cli(['cong-nhe', '--go'], r.root);
  assert.equal(go.status, 0, go.stderr);
  assert.equal(fs.readFileSync(r.hookFile, 'utf8'), HOOK);
  assert.equal(fs.statSync(r.hookFile).mode & 0o7777, 0o750);

  const none = cli(['cong-nhe', '--go'], r.root);
  assert.equal(none.status, 0);
  assert.match(none.stdout, /không có gì để gỡ/);
  assert.equal(fs.readFileSync(r.hookFile, 'utf8'), HOOK);
});

test('từ chối với mã 3 và không ghi gì: hook rỗng, lệnh trong cấu trúc nhiều dòng, lệnh không tìm thấy, không có lệnh nặng', (t) => {
  const cases = [
    { hook: '#!/bin/sh\n# chi co chu thich\n', config: CONFIG, reason: /không tìm thấy lệnh nặng trong hook/ },
    { hook: '#!/bin/sh\nif sh scripts/heavy.sh lint; then\n  :\nfi\nsh scripts/heavy.sh test\n', config: CONFIG, reason: /"sh scripts\/heavy\.sh lint" nằm trên dòng mở cấu trúc nhiều dòng/ },
    { hook: HOOK, config: { repo: { hookChecks: ['sh scripts/heavy.sh test', 'npm run typecheck'] } }, reason: /"npm run typecheck": không tìm thấy lệnh nặng/ },
    { hook: HOOK, config: { repo: { hookChecks: [] } }, reason: /không có lệnh nặng nào/ },
    { hook: '#!/bin/sh\n# lefthook\nsh scripts/heavy.sh test\n', config: CONFIG, reason: /công cụ quản hook khác/ },
  ];
  for (const c of cases) {
    const r = tempRepo(t, { hook: c.hook, config: c.config });
    for (const mode of ['--ghi', '--go', null]) {
      if (mode === '--go') continue;
      const res = cli(mode ? ['cong-nhe', mode] : ['cong-nhe'], r.root);
      assert.equal(res.status, 3, `${c.reason} ${res.stdout}`);
      assert.match(res.stderr, c.reason);
      assert.equal(fs.readFileSync(r.hookFile, 'utf8'), c.hook);
    }
  }
});

test('từ chối với mã 3: tệp hook không nằm trong repo, và không tìm thấy tệp hook', (t) => {
  const r = tempRepo(t, { config: CONFIG });
  git(r.root, 'config', '--unset', 'core.hooksPath');
  fs.mkdirSync(path.join(r.root, '.git', 'hooks'), { recursive: true });
  const gitHook = path.join(r.root, '.git', 'hooks', 'pre-commit');
  fs.writeFileSync(gitHook, HOOK);
  const outside = cli(['cong-nhe', '--ghi'], r.root);
  assert.equal(outside.status, 3);
  assert.match(outside.stderr, /không nằm trong repo/);
  assert.equal(fs.readFileSync(gitHook, 'utf8'), HOOK);

  fs.rmSync(gitHook);
  const missing = cli(['cong-nhe', '--ghi'], r.root);
  assert.equal(missing.status, 3);
  assert.match(missing.stderr, /không tìm thấy tệp hook/);
});

test('hook sau khi ghi hỏng cú pháp shell: nội dung cũ được ghi lại nguyên vẹn, thoát 2, nêu lỗi cú pháp', (t) => {
  const bad = '#!/bin/sh\nsh scripts/heavy.sh lint\nsh scripts/heavy.sh test\nfi\n';
  const r = tempRepo(t, { hook: bad, config: CONFIG });
  fs.chmodSync(r.hookFile, 0o755);
  const res = cli(['cong-nhe', '--ghi'], r.root);
  assert.equal(res.status, 2);
  assert.match(res.stderr, /hỏng cú pháp/);
  assert.match(res.stderr, /fi|syntax|unexpected/i);
  assert.equal(fs.readFileSync(r.hookFile, 'utf8'), bad);
  assert.equal(fs.statSync(r.hookFile).mode & 0o111, 0o111);
});

test('repo chưa có cấu hình: lệnh nặng lấy từ kết quả dò hook của gói', (t) => {
  const r = tempRepo(t, { hook: '#!/bin/sh\nnpm run lint\nnpm test || exit 1\n' });
  const res = cli(['cong-nhe', '--json'], r.root);
  assert.equal(res.status, 0, res.stderr);
  assert.deepEqual(JSON.parse(res.stdout).changes.map((c) => c.command), ['npm run lint', 'npm test']);
});

test('--ghi và --go cùng lúc thoát 2; lệnh-con lạ vẫn thoát 2', (t) => {
  const r = tempRepo(t, { config: CONFIG });
  assert.equal(cli(['cong-nhe', '--ghi', '--go'], r.root).status, 2);
  assert.equal(cli(['la'], r.root).status, 2);
  assert.equal(fs.readFileSync(r.hookFile, 'utf8'), HOOK);
});
