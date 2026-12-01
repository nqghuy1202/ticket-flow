// Bước quét đĩa không đi vào worktree tạm của agent (.claude/worktrees), nên giới hạn tệp/độ sâu chỉ dành cho phần thật.
// Repo mẫu dựng trên đĩa thật trong thư mục tạm; dữ liệu cố định, không cần mạng.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { detectRepo, inAgentWorktree, isAgentWorktreeDir } from '../lib/config/detect.mjs';
import { snapshotRepo } from '../lib/config/disk.mjs';

function sampleRepo(t, files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-quet-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
  return root;
}
const inWorktree = (f) => /(^|\/)\.claude\/worktrees\//.test(f);

// Tiêu chí 1
test('ảnh chụp không chứa tệp nào trong worktree tạm, kể cả lồng sâu', (t) => {
  const root = sampleRepo(t, {
    'package.json': '{}',
    'src/a.js': '',
    '.claude/worktrees/t1/src/a.js': '',
    '.claude/worktrees/t1/docs/x.md': '# x\n',
    'packages/app/.claude/worktrees/t2/b/c/d.js': '',
  });
  const { files } = snapshotRepo(root);
  assert.deepEqual(files.filter(inWorktree), []);
  assert.ok(files.includes('package.json') && files.includes('src/a.js'));
});

test('thư mục tên gần giống và tệp khác của thư mục cấu hình vẫn được quét', (t) => {
  const kept = [
    '.claude/ticket-flow.json',
    '.claude/commands/lenh.md',
    '.claude/worktrees-old/a.js',
    'my.claude/worktrees/b.js',
    '.claude/sub/worktrees/c.js',
    'worktrees/.claude/d.js',
    '.claude-x/worktrees/e.js',
  ];
  const root = sampleRepo(t, { ...Object.fromEntries(kept.map((f) => [f, ''])), '.claude/worktrees/t1/z.js': '' });
  const { files } = snapshotRepo(root);
  for (const f of kept) assert.ok(files.includes(f), f);
  assert.ok(!files.includes('.claude/worktrees/t1/z.js'));
});

// Tiêu chí 2
test('worktree tạm vượt giới hạn tệp: ảnh chụp vẫn có tệp thật và bước dò vẫn đề xuất bản đồ thật', (t) => {
  const files = {
    'package.json': JSON.stringify({ scripts: { test: 'node --test' } }),
    'docs/ban-do/index.md': '# Bản đồ\n',
    'src/a.js': '',
  };
  for (let i = 0; i < 60; i++) files[`.claude/worktrees/t1/f${i}.js`] = '';
  const root = sampleRepo(t, files);
  const limit = 10;
  const snap = snapshotRepo(root, limit);
  for (const f of ['package.json', 'docs/ban-do/index.md', 'src/a.js']) assert.ok(snap.files.includes(f), f);
  assert.deepEqual(snap.files.filter(inWorktree), []);
  assert.equal(detectRepo(snap).values.repo.systemMap, 'docs/ban-do');
});

test('giới hạn tệp vẫn áp cho phần thật của dự án', (t) => {
  const files = {};
  for (let i = 0; i < 30; i++) files[`src/f${i}.js`] = '';
  const root = sampleRepo(t, files);
  assert.equal(snapshotRepo(root, 5).files.filter((f) => f.startsWith('src/')).length, 5);
});

// Tiêu chí 3
test('bước quét và bước dò dùng chung một quy tắc', () => {
  assert.equal(isAgentWorktreeDir('.claude/worktrees'), true);
  assert.equal(isAgentWorktreeDir('pkg/.claude/worktrees'), true);
  for (const d of ['.claude', 'worktrees', '.claude/worktrees-old', 'my.claude/worktrees', '.claude/sub/worktrees', 'worktrees/.claude']) {
    assert.equal(isAgentWorktreeDir(d), false, d);
  }
  assert.equal(inAgentWorktree('pkg/.claude/worktrees/a/b.md'), true);
  assert.equal(inAgentWorktree('.claude/worktrees-old/b.md'), false);
  assert.equal(inAgentWorktree('.claude/worktrees'), false);
});

test('repo không có worktree tạm cho ảnh chụp và đề xuất như trước', (t) => {
  const root = sampleRepo(t, {
    'package.json': JSON.stringify({ scripts: { test: 'node --test' } }),
    '.claude/ticket-flow.json': '{}',
    'docs/ban-do/index.md': '# Bản đồ\n',
    'src/a.js': '',
  });
  const snap = snapshotRepo(root);
  assert.deepEqual(snap.files.filter((f) => !f.startsWith('.git/')), ['.claude/ticket-flow.json', 'docs/ban-do/index.md', 'package.json', 'src/a.js']);
  assert.equal(detectRepo(snap).values.repo.systemMap, 'docs/ban-do');
});
