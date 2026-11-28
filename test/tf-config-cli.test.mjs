// Lệnh dòng lệnh tf-config chạy thật bằng Node trên thư mục tạm.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-config.mjs');

function tempRepo(files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-cauhinh-'));
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), content);
  }
  return root;
}

const run = (args, cwd) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' });
const readConfig = (root) => JSON.parse(fs.readFileSync(path.join(root, '.claude', 'ticket-flow.json'), 'utf8'));

// Tiêu chí 4: chưa có cấu hình thì thoát khác 0 và báo rõ.
test('repo chưa có cấu hình: thoát mã 1, báo rõ và chỉ lệnh thiết lập', (t) => {
  const root = tempRepo({ 'README.md': '# x\n' });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const r of [run([], root), run(['show', '--json', '--repo', root], os.tmpdir())]) {
    assert.equal(r.status, 1);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /chưa có cấu hình ticket-flow/);
    assert.match(r.stderr, /\.claude\/ticket-flow\.json/);
    assert.match(r.stderr, /\/ticket-flow:setup/);
  }
});

test('có cấu hình: in cấu hình hiệu lực (văn bản và --json), điền mặc định', (t) => {
  const root = tempRepo({ '.claude/ticket-flow.json': JSON.stringify({ targetBranch: 'main', parallel: 2 }) });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const json = run(['--json'], root);
  assert.equal(json.status, 0, json.stderr);
  const config = JSON.parse(json.stdout);
  assert.equal(config.parallel, 2);
  assert.equal(config.maxFixAttempts, 2);
  assert.deepEqual(config.stages.thinking, { model: 'claude-fable-5-2', effort: 'medium' });

  const text = run(['show', '--repo', root], os.tmpdir());
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, /^parallel: 2$/m);
  assert.match(text.stdout, /^stages\.reviewer\.effort: "high" {2}\(mặc định\)$/m);
});

test('cấu hình sai: thoát mã 2, lỗi nêu tên trường', (t) => {
  const root = tempRepo({ '.claude/ticket-flow.json': JSON.stringify({ targetBranch: '', parallel: 0 }) });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const r = run([], root);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /targetBranch: nhánh đích trống/);
  assert.match(r.stderr, /parallel: /);
});

test('propose dò repo mà không ghi; write chỉ ghi khi bản đề xuất hợp lệ', (t) => {
  const root = tempRepo({
    'package.json': JSON.stringify({ scripts: { test: 'node --test' } }),
    'docs/adr/0001-chon-csdl.md': '# ADR 1\n',
    '.husky/pre-commit': 'npm test\n',
  });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const p = run(['propose', '--repo', root], os.tmpdir());
  assert.equal(p.status, 0, p.stderr);
  const proposal = JSON.parse(p.stdout);
  assert.equal(proposal.isNew, true);
  assert.equal(proposal.config.testCommand, 'npm test');
  assert.equal(proposal.config.repo.adrDir, 'docs/adr');
  assert.equal(proposal.config.repo.commitHook, true);
  assert.ok(!fs.existsSync(path.join(root, '.claude')), 'propose không được ghi tệp');

  // Thư mục tạm không phải repo git có nhánh: thiếu nhánh đích thì write từ chối.
  if (!proposal.config.targetBranch) {
    const refused = run(['write', '--repo', root], os.tmpdir());
    assert.equal(refused.status, 2);
    assert.match(refused.stderr, /targetBranch/);
    assert.ok(!fs.existsSync(path.join(root, '.claude', 'ticket-flow.json')));
  }

  const w = run(['write', '--repo', root, '--set', 'targetBranch=main', '--set', 'parallel=1'], os.tmpdir());
  assert.equal(w.status, 0, w.stderr);
  assert.match(w.stdout, /chưa commit/);
  const written = readConfig(root);
  assert.equal(written.targetBranch, 'main');
  assert.equal(written.parallel, 1);
  assert.equal(written.testCommand, 'npm test');
});

test('chạy lại write giữ trường người dùng sửa tay và khoá lạ', (t) => {
  const root = tempRepo({
    'package.json': JSON.stringify({ scripts: { test: 'node --test' } }),
    '.claude/ticket-flow.json': JSON.stringify({ targetBranch: 'develop', testCommand: 'npm run test:ci', parallel: 5, ghiChu: 'nhóm A' }),
  });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const p = JSON.parse(run(['propose'], root).stdout);
  assert.equal(p.isNew, false);
  assert.ok(p.conflicts.some((c) => c.field === 'testCommand' && c.detected === 'npm test'));

  const w = run(['write'], root);
  assert.equal(w.status, 0, w.stderr);
  const written = readConfig(root);
  assert.equal(written.targetBranch, 'develop');
  assert.equal(written.testCommand, 'npm run test:ci');
  assert.equal(written.parallel, 5);
  assert.equal(written.ghiChu, 'nhóm A');
  assert.equal(written.maxFixAttempts, 2);
});

test('write không có lệnh test thì báo cổng kiểm chỉ còn review', (t) => {
  const root = tempRepo({ 'README.md': '# x\n' });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const w = run(['write', '--set', 'targetBranch=main'], root);
  assert.equal(w.status, 0, w.stderr);
  assert.match(w.stdout, /chỉ còn bước review/);
  assert.equal(readConfig(root).testCommand, '');
});

test('tham số sai: khoá --set lạ, lệnh-con lạ, tệp cấu hình hỏng đều thoát mã 2', (t) => {
  const root = tempRepo({ '.claude/ticket-flow.json': '{ hỏng' });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  assert.equal(run(['propose', '--set', 'paralel=2'], root).status, 2);
  assert.equal(run(['xoa'], root).status, 2);
  const broken = run(['propose'], root);
  assert.equal(broken.status, 2);
  assert.match(broken.stderr, /hỏng/);
});
