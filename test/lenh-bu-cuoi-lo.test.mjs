// Lệnh bù cuối lô: lệnh-con `kiem` báo lỗi khi cổng commit nhẹ bật mà lượt kiểm đầy đủ thiếu lệnh của hook. Chạy CLI thật trên lô và cấu hình tạm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { BATCH_ERROR_CODES, missingFullCheckCommands, readBatch } from '../lib/tickets/batch.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const HOOKS = ['npm run lint', 'npm run typecheck', 'npm test'];
const TICKET = '# 01: Việc một\n\n**What to build:** x\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n- [ ] một tiêu chí\n';

/** Lô tạm + repo tạm; `config` là đối tượng (ghi JSON), chuỗi (ghi nguyên văn) hoặc null (không có tệp cấu hình). */
function setup(t, config) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-bu-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const repo = path.join(base, 'repo');
  const batch = path.join(base, 'lo');
  fs.mkdirSync(path.join(repo, '.claude'), { recursive: true });
  fs.mkdirSync(batch);
  fs.writeFileSync(path.join(batch, '01-viec-mot.md'), TICKET);
  if (config !== null) {
    fs.writeFileSync(path.join(repo, '.claude', 'ticket-flow.json'), typeof config === 'string' ? config : JSON.stringify({ targetBranch: 'main', ...config }));
  }
  return { repo, batch };
}

function kiem({ repo, batch }) {
  const r = spawnSync(process.execPath, [CLI, 'kiem', batch, '--repo', repo, '--json'], { cwd: os.tmpdir(), encoding: 'utf8' });
  let json = null;
  try {
    json = JSON.parse(r.stdout);
  } catch {
    // lỗi dùng sai in ra stderr, không có JSON
  }
  return { code: r.status, stdout: r.stdout, stderr: r.stderr, json };
}

const gate = (over = {}) => ({ repo: { commitHook: true, lightCommitGate: true, hookChecks: HOOKS }, fullCheckCommands: ['npm test'], ...over });

test('ví dụ đã chốt 2: cổng nhẹ bật, hook bỏ ba lệnh, kiểm đầy đủ chỉ khai npm test: kiem thoát 1 và nêu đủ hai lệnh thiếu', (t) => {
  const r = kiem(setup(t, gate()));
  assert.equal(r.code, 1, r.stdout + r.stderr);
  const errors = r.json.errors.filter((e) => e.code === 'thieu-lenh-bu');
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /"npm run lint"/);
  assert.match(errors[0].message, /"npm run typecheck"/);
  assert.doesNotMatch(errors[0].message, /"npm test"/);
  assert.match(errors[0].message, /fullCheckCommands/);
  assert.match(errors[0].message, /tf-config/);
});

test('ca hỏng: cổng nhẹ bật, fullCheckCommands trống: không lỗi lô', (t) => {
  const r = kiem(setup(t, gate({ fullCheckCommands: [] })));
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.json.errors.length, 0);
});

test('ca hỏng: cổng nhẹ bật, repo.hookChecks trống: không lỗi lô', (t) => {
  const r = kiem(setup(t, gate({ repo: { commitHook: true, lightCommitGate: true, hookChecks: [] } })));
  assert.equal(r.code, 0, r.stdout + r.stderr);
});

test('ca hỏng: lệnh hook có khoảng trắng thừa đầu cuối so với danh sách kiểm đầy đủ: coi là cùng lệnh', (t) => {
  const r = kiem(setup(t, gate({ repo: { commitHook: true, lightCommitGate: true, hookChecks: ['  npm run lint ', 'npm test\t'] }, fullCheckCommands: ['npm run lint', ' npm test '] })));
  assert.equal(r.code, 0, r.stdout + r.stderr);
});

test('ca hỏng: repo không có tệp cấu hình: luật lệnh bù không chạy, kiem chạy như cũ', (t) => {
  const r = kiem(setup(t, null));
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(r.json.errors.length, 0);
});

test('ca hỏng: tệp cấu hình hỏng: kiem báo lỗi cấu hình (thoát 2, nêu tệp), không văng lỗi lạ', (t) => {
  const r = kiem(setup(t, '{ không phải json'));
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /cấu hình .*ticket-flow\.json sai/);
  assert.doesNotMatch(r.stderr, /at .*\.mjs:\d+/);
});

test('cờ cổng nhẹ tắt: thiếu lệnh hook cũng không lỗi', (t) => {
  const r = kiem(setup(t, gate({ repo: { commitHook: true, lightCommitGate: false, hookChecks: HOOKS } })));
  assert.equal(r.code, 0, r.stdout + r.stderr);
});

test('lời lệnh thiết lập: nói hệ quả khi để trống lệnh test theo tệp và đề xuất bổ sung lệnh hook thiếu khi bật cổng nhẹ', () => {
  const setup = fs.readFileSync(path.join(PACKAGE_ROOT, 'commands', 'setup.md'), 'utf8');
  assert.match(setup, /để trống thì cổng nộp của ticket không chạy được test nào, kể cả bộ test tích luỹ/);
  assert.match(setup, /thiếu lệnh nào của `repo\.hookChecks`[^.]*đề xuất bổ sung đúng các lệnh thiếu vào bản cấu hình/);
});

test('hàm thuần missingFullCheckCommands và mã lỗi có trong BATCH_ERROR_CODES; readBatch không truyền lightGate thì không xét', () => {
  assert.ok('thieu-lenh-bu' in BATCH_ERROR_CODES);
  assert.deepEqual(missingFullCheckCommands({ lightCommitGate: true, hookChecks: HOOKS, fullCheckCommands: ['npm test'] }), ['npm run lint', 'npm run typecheck']);
  assert.deepEqual(missingFullCheckCommands({ lightCommitGate: true, hookChecks: ['a', 'a', ' b'], fullCheckCommands: ['x'] }), ['a', 'b']);
  assert.deepEqual(missingFullCheckCommands({ lightCommitGate: false, hookChecks: HOOKS, fullCheckCommands: ['npm test'] }), []);
  assert.deepEqual(missingFullCheckCommands({}), []);
  const files = [{ name: '01-viec-mot.md', content: TICKET }];
  assert.equal(readBatch(files).ok, true);
  assert.equal(readBatch(files, { lightGate: { lightCommitGate: true, hookChecks: ['a'], fullCheckCommands: ['b'] } }).ok, false);
});
