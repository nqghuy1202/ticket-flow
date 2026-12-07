// Ba trường cấu hình mới (thư mục phụ thuộc, lệnh typecheck, lệnh lượt kiểm đầy đủ), mặc định mới
// (600 giây, 3 tiêu chí) và trường số song song không còn của gói.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DEFAULTS, KNOWN_KEYS, parseAssignment, resolveConfig, serializeConfig, withDefaults } from '../lib/config/index.mjs';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-config.mjs');
const base = { targetBranch: 'main' };
const fieldsOf = (r) => r.errors.map((e) => e.field);

function tempRepo(config) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-rutngan-'));
  fs.mkdirSync(path.join(root, '.claude'));
  fs.writeFileSync(path.join(root, '.claude', 'ticket-flow.json'), JSON.stringify(config));
  return root;
}
const run = (args, cwd) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' });

// --- Khoá hiện trạng (xanh cả trước lẫn sau khi đổi) ---

test('khoá: cấu hình cũ ghi 420 và 5 vẫn ra 420 và 5, khoá lạ được giữ khi ghi lại', () => {
  const r = resolveConfig({ ...base, ticketTargetSeconds: 420, maxCriteria: 5, khoaLa: { a: 1 } });
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.equal(r.config.ticketTargetSeconds, 420);
  assert.equal(r.config.maxCriteria, 5);
  const again = JSON.parse(serializeConfig(withDefaults(JSON.parse(serializeConfig(r.config)))));
  assert.deepEqual(again.khoaLa, { a: 1 });
  assert.equal(again.ticketTargetSeconds, 420);
});

test('khoá: lệnh hiện cấu hình của repo cũ có trường số song song thoát 0, không báo lỗi trường nào', (t) => {
  const root = tempRepo({ targetBranch: 'main', parallel: 2, ticketTargetSeconds: 420 });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const r = run(['show', '--json', '--repo', root], os.tmpdir());
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).ticketTargetSeconds, 420);
  assert.doesNotMatch(r.stderr, /parallel/);
});

test('khoá: trường số song song cũ (kể cả giá trị xấu) đọc không lỗi, giá trị bị bỏ qua', () => {
  for (const parallel of [2, 0, 'x']) {
    const r = resolveConfig({ ...base, parallel });
    assert.ok(r.ok, `parallel=${JSON.stringify(parallel)}: ${JSON.stringify(r.errors)}`);
  }
});

// --- Hành vi mới ---

test('cấu hình mới không ghi gì: 600, 3, thư mục phụ thuộc gốc, typecheck trống, lượt kiểm đầy đủ trống', () => {
  const r = resolveConfig(base);
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.equal(r.config.ticketTargetSeconds, 600);
  assert.equal(r.config.maxCriteria, 3);
  assert.deepEqual(r.config.depDirs, ['node_modules']);
  assert.equal(r.config.typecheckCommand, '');
  assert.deepEqual(r.config.fullCheckCommands, []);
  assert.equal('parallel' in r.config, false);
  assert.equal(KNOWN_KEYS.includes('parallel'), false);
});

test('cấu hình mới: lệnh hiện cấu hình không in trường số song song, có in ba trường mới', (t) => {
  const root = tempRepo({ targetBranch: 'main' });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const text = run(['show', '--repo', root], os.tmpdir());
  assert.equal(text.status, 0, text.stderr);
  assert.doesNotMatch(text.stdout, /parallel/);
  assert.match(text.stdout, /^depDirs: \["node_modules"\] {2}\(mặc định\)$/m);
  assert.match(text.stdout, /^typecheckCommand: \(trống\)/m);
  assert.match(text.stdout, /^fullCheckCommands: \[\]/m);
  const json = JSON.parse(run(['show', '--json', '--repo', root], os.tmpdir()).stdout);
  assert.equal('parallel' in json, false);
});

test('cấu hình cũ đã ghi mục tiêu và giới hạn tiêu chí giữ nguyên giá trị', () => {
  const r = resolveConfig({ ...base, ticketTargetSeconds: 300, maxCriteria: 8 });
  assert.equal(r.config.ticketTargetSeconds, 300);
  assert.equal(r.config.maxCriteria, 8);
});

test('kiểm kiểu ba trường mới: sai thì lỗi nêu đúng tên trường', () => {
  const bad = [
    ['depDirs', 'node_modules'],
    ['depDirs', []],
    ['depDirs', ['']],
    ['depDirs', [3]],
    ['depDirs', ['/abs/node_modules']],
    ['depDirs', ['C:\\x']],
    ['depDirs', ['../ngoai']],
    ['depDirs', ['svc/../../ngoai']],
    ['typecheckCommand', 5],
    ['typecheckCommand', ['tsc']],
    ['typecheckCommand', null],
    ['fullCheckCommands', 'npm test'],
    ['fullCheckCommands', ['']],
    ['fullCheckCommands', [1]],
    ['fullCheckCommands', null],
  ];
  for (const [field, value] of bad) {
    const r = resolveConfig({ ...base, [field]: value });
    assert.equal(r.ok, false, `${field}=${JSON.stringify(value)}`);
    assert.deepEqual(fieldsOf(r), [field], `${field}=${JSON.stringify(value)}`);
  }
  const good = resolveConfig({
    ...base,
    depDirs: ['node_modules', 'svc/api/node_modules'],
    typecheckCommand: 'npx tsc --noEmit',
    fullCheckCommands: ['npm run lint', 'npm test'],
  });
  assert.ok(good.ok, JSON.stringify(good.errors));
});

test('--set đặt được ba trường mới qua lệnh write; đặt parallel bị từ chối như khoá lạ', (t) => {
  assert.deepEqual(parseAssignment('typecheckCommand=npx tsc'), { ok: true, key: 'typecheckCommand', value: 'npx tsc' });
  assert.deepEqual(parseAssignment('depDirs=["node_modules","a/node_modules"]'), { ok: true, key: 'depDirs', value: ['node_modules', 'a/node_modules'] });
  const bad = parseAssignment('parallel=2');
  assert.equal(bad.ok, false);
  assert.match(bad.error, /khoá lạ "parallel"/);

  const root = tempRepo({ targetBranch: 'main', testCommand: 'npm test' });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const w = run(
    ['write', '--repo', root, '--set', 'typecheckCommand=npx tsc', '--set', 'depDirs=["node_modules","svc/node_modules"]', '--set', 'fullCheckCommands=["npm run lint","npm test"]'],
    os.tmpdir(),
  );
  assert.equal(w.status, 0, w.stderr);
  const written = JSON.parse(fs.readFileSync(path.join(root, '.claude', 'ticket-flow.json'), 'utf8'));
  assert.equal(written.typecheckCommand, 'npx tsc');
  assert.deepEqual(written.depDirs, ['node_modules', 'svc/node_modules']);
  assert.deepEqual(written.fullCheckCommands, ['npm run lint', 'npm test']);

  const rejected = run(['write', '--repo', root, '--set', 'parallel=2'], os.tmpdir());
  assert.equal(rejected.status, 2);
  assert.match(rejected.stderr, /khoá lạ "parallel"/);
});

test('tf-lo --help không in "undefined" (mô tả frontier không còn dùng DEFAULTS.parallel)', () => {
  const r = spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs'), '--help'], { encoding: 'utf8' });
  assert.doesNotMatch(r.stdout + r.stderr, /undefined/);
  assert.match(r.stdout + r.stderr, /không có thì 3\./);
});

test('DEFAULTS mới là hằng bất biến, không còn parallel', () => {
  assert.equal('parallel' in DEFAULTS, false);
  assert.equal(Object.isFrozen(DEFAULTS.depDirs), true);
});
