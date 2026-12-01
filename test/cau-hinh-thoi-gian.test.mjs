// Bốn trường cấu hình thêm để rút ngắn thời gian lô: mục tiêu thời gian, ngưỡng im lặng,
// thời điểm sửa tài liệu ghép, bản đồ hệ thống; và mức suy luận mặc định mới của chặng thực hiện.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DEFAULTS, DOC_UPDATE_TIMINGS, resolveConfig } from '../lib/config/index.mjs';

const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../bin/tf-config.mjs');
const base = { targetBranch: 'main' };
const fieldsOf = (r) => r.errors.map((e) => e.field);

function tempRepo(config) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-thoigian-'));
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.claude'));
  fs.writeFileSync(path.join(root, '.claude/ticket-flow.json'), JSON.stringify(config));
  return root;
}
const run = (args, cwd) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' });

// Tiêu chí 1: in đủ bốn trường với mặc định, dạng chữ và dạng JSON.
test('tf-config show --json in bốn trường mới với mặc định khi tệp không khai', (t) => {
  const root = tempRepo(base);
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const r = run(['show', '--json'], root);
  assert.equal(r.status, 0, r.stderr);
  const c = JSON.parse(r.stdout);
  assert.equal(c.ticketTargetSeconds, 420);
  assert.equal(c.silenceThresholdSeconds, 600);
  assert.equal(c.repo.docUpdateTiming, 'cung-commit');
  assert.equal(c.repo.systemMap, null);
});

test('tf-config show (chữ) in bốn trường mới, đánh dấu mặc định', (t) => {
  const root = tempRepo(base);
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const r = run(['show'], root);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^ticketTargetSeconds: 420 {2}\(mặc định\)$/m);
  assert.match(r.stdout, /^silenceThresholdSeconds: 600 {2}\(mặc định\)$/m);
  assert.match(r.stdout, /^repo\.docUpdateTiming: "cung-commit" {2}\(mặc định\)$/m);
  assert.match(r.stdout, /^repo\.systemMap: null {2}\(mặc định\)$/m);
});

test('giá trị người dùng khai cho bốn trường được giữ và hiển thị', (t) => {
  const root = tempRepo({ ...base, ticketTargetSeconds: 300, silenceThresholdSeconds: 120, repo: { docUpdateTiming: 'cuoi-lo', systemMap: 'docs/map.md' } });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const c = JSON.parse(run(['show', '--json'], root).stdout);
  assert.deepEqual([c.ticketTargetSeconds, c.silenceThresholdSeconds, c.repo.docUpdateTiming, c.repo.systemMap], [300, 120, 'cuoi-lo', 'docs/map.md']);
  assert.match(run(['show'], root).stdout, /^repo\.systemMap: "docs\/map\.md"$/m);
});

test('mặc định khai trong DEFAULTS và hai giá trị cho phép của thời điểm sửa tài liệu', () => {
  assert.equal(DEFAULTS.ticketTargetSeconds, 420);
  assert.equal(DEFAULTS.silenceThresholdSeconds, 600);
  assert.deepEqual([...DOC_UPDATE_TIMINGS], ['cung-commit', 'cuoi-lo']);
});

// Tiêu chí 2: giá trị sai thì lỗi nêu tên trường, CLI thoát mã 2.
test('giá trị sai của từng trường mới báo lỗi đúng tên trường (logic)', () => {
  const cases = [
    ['ticketTargetSeconds', [0, -5, 1.5, '420', null, NaN]],
    ['silenceThresholdSeconds', [0, -1, 2.5, '600', null]],
    ['repo.docUpdateTiming', ['sau-lo', '', 1, null, 'Cung-commit']],
    ['repo.systemMap', ['', '   ', 5, ['a'], {}]],
  ];
  for (const [field, bads] of cases) {
    for (const bad of bads) {
      const patch = field.startsWith('repo.') ? { repo: { [field.slice(5)]: bad } } : { [field]: bad };
      const r = resolveConfig({ ...base, ...patch });
      assert.equal(r.ok, false, `${field}=${JSON.stringify(bad)} phải bị báo lỗi`);
      assert.deepEqual(fieldsOf(r), [field], `${field}=${JSON.stringify(bad)}`);
    }
  }
});

test('tf-config thoát mã 2 và nêu tên trường với từng giá trị sai', (t) => {
  const bads = [
    ['ticketTargetSeconds', { ticketTargetSeconds: 0 }],
    ['silenceThresholdSeconds', { silenceThresholdSeconds: 'vài phút' }],
    ['repo.docUpdateTiming', { repo: { docUpdateTiming: 'bao-gio-cung-duoc' } }],
    ['repo.systemMap', { repo: { systemMap: '' } }],
  ];
  for (const [field, patch] of bads) {
    const root = tempRepo({ ...base, ...patch });
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    for (const args of [[], ['--json']]) {
      const r = run(args, root);
      assert.equal(r.status, 2, `${field}: ${r.stdout}`);
      assert.ok(r.stderr.includes(`- ${field}: `), `${field}: ${r.stderr}`);
    }
  }
});

test('giá trị đúng ở biên được chấp nhận', () => {
  const r = resolveConfig({ ...base, ticketTargetSeconds: 1, silenceThresholdSeconds: 1, repo: { docUpdateTiming: 'cuoi-lo', systemMap: 'a' } });
  assert.ok(r.ok, JSON.stringify(r.errors));
});

// Tiêu chí 3: mức suy luận mặc định.
test('chặng thực hiện mặc định medium; suy nghĩ và review giữ mặc định cũ', () => {
  assert.equal(DEFAULTS.stages.implementer.effort, 'medium');
  assert.equal(DEFAULTS.stages.thinking.effort, 'medium');
  assert.equal(DEFAULTS.stages.reviewer.effort, 'high');
  const r = resolveConfig(base);
  assert.deepEqual(
    [r.config.stages.thinking.effort, r.config.stages.implementer.effort, r.config.stages.reviewer.effort],
    ['medium', 'medium', 'high'],
  );
});

// Tiêu chí 4: cấu hình mẫu của bản trước.
test('cấu hình bản trước (không trường mới, implementer effort high) hợp lệ và giữ mức high', (t) => {
  const old = {
    targetBranch: 'main',
    testCommand: 'npm test',
    language: { conversation: 'vi', docs: 'vi', commit: 'en' },
    workDir: '.scratch',
    parallel: 3,
    maxFixAttempts: 2,
    maxCriteria: 5,
    stages: {
      thinking: { model: 'claude-fable-5-2', effort: 'medium' },
      implementer: { model: 'claude-sonnet-5-5', effort: 'high' },
      reviewer: { model: 'claude-sonnet-5-5', effort: 'high' },
    },
    repo: { commitHook: false, docCoupling: false, glossary: null, adrDir: null, webUi: false, astryx: false, docCouplingRule: '', hookChecks: [] },
  };
  const r = resolveConfig(old);
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.equal(r.config.stages.implementer.effort, 'high');
  assert.equal(r.config.ticketTargetSeconds, 420);
  assert.equal(r.config.repo.docUpdateTiming, 'cung-commit');
  const root = tempRepo(old);
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const cli = run(['show', '--json'], root);
  assert.equal(cli.status, 0, cli.stderr);
  assert.equal(JSON.parse(cli.stdout).stages.implementer.effort, 'high');
});
