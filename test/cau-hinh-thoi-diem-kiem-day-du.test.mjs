// Trường cấu hình thời điểm lượt kiểm đầy đủ (`fullCheckTiming`: moi-dot | cuoi-lo):
// công cụ cấu hình in, đặt, từ chối giá trị lạ; lệnh thiết lập không còn hỏi trường này.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { DEFAULTS, KNOWN_KEYS } from '../lib/config/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-config.mjs');
const FIELD = 'fullCheckTiming';
const CONFIG_REL = path.join('.claude', 'ticket-flow.json');

function tempRepo(t, config = { targetBranch: 'main' }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-kiem-day-du-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.claude'));
  fs.writeFileSync(path.join(root, CONFIG_REL), JSON.stringify(config));
  return root;
}
const run = (root, args) => spawnSync(process.execPath, [CLI, ...args, '--repo', root], { encoding: 'utf8' });
const readConfig = (root) => fs.readFileSync(path.join(root, CONFIG_REL), 'utf8');

// ---------- Tiêu chí 1: cấu hình thiếu trường in moi-dot; đặt cuoi-lo rồi in lại ra cuoi-lo ----------

test('cấu hình cũ thiếu trường: show --json in moi-dot, show (chữ) đánh dấu mặc định', (t) => {
  const root = tempRepo(t);
  const json = run(root, ['show', '--json']);
  assert.equal(json.status, 0, json.stderr);
  assert.equal(JSON.parse(json.stdout)[FIELD], 'moi-dot');
  const text = run(root, ['show']);
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, new RegExp(`^${FIELD}: "moi-dot" {2}\\(mặc định\\)`, 'm'));
  assert.equal(DEFAULTS[FIELD], 'moi-dot');
  assert.ok(KNOWN_KEYS.includes(FIELD));
});

test('đặt cuoi-lo bằng write --set rồi in lại ra cuoi-lo; đặt lại moi-dot cũng được', (t) => {
  const root = tempRepo(t);
  const w = run(root, ['write', '--set', `${FIELD}=cuoi-lo`]);
  assert.equal(w.status, 0, w.stderr);
  assert.equal(JSON.parse(readConfig(root))[FIELD], 'cuoi-lo');
  const show = run(root, ['show', '--json']);
  assert.equal(show.status, 0, show.stderr);
  assert.equal(JSON.parse(show.stdout)[FIELD], 'cuoi-lo');
  const shown = run(root, ['show']);
  assert.match(shown.stdout, new RegExp(`^${FIELD}: "cuoi-lo"`, 'm'));

  const back = run(root, ['write', '--set', `${FIELD}=moi-dot`]);
  assert.equal(back.status, 0, back.stderr);
  assert.equal(JSON.parse(run(root, ['show', '--json']).stdout)[FIELD], 'moi-dot');
});

test('propose đưa trường vào bản đề xuất với mặc định moi-dot và nhận --set cuoi-lo', (t) => {
  const root = tempRepo(t);
  const propose = (...extra) => JSON.parse(run(root, ['propose', ...extra]).stdout);
  assert.equal(propose().config[FIELD], 'moi-dot');
  assert.equal(propose('--set', `${FIELD}=cuoi-lo`).config[FIELD], 'cuoi-lo');
});

// ---------- Tiêu chí 2: giá trị lạ bị từ chối, mã thoát 2, có tên trường, tệp không đổi ----------

test('write --set giá trị lạ: thoát 2, lời báo nêu tên trường và hai giá trị cho phép, tệp không đổi', (t) => {
  const root = tempRepo(t, { targetBranch: 'main', [FIELD]: 'cuoi-lo' });
  const before = readConfig(root);
  for (const bad of ['bat-ky', 'moi_dot', 'MOI-DOT', '""', '1', 'true']) {
    const r = run(root, ['write', '--set', `${FIELD}=${bad}`]);
    assert.equal(r.status, 2, `giá trị ${bad} phải bị từ chối: ${r.stdout}`);
    assert.match(r.stderr, new RegExp(FIELD));
    assert.match(r.stderr, /moi-dot/);
    assert.match(r.stderr, /cuoi-lo/);
    assert.equal(readConfig(root), before, `tệp không đổi sau ${bad}`);
  }
});

test('write --set giá trị lạ trên repo chưa có trường: tệp cấu hình giữ nguyên byte', (t) => {
  const root = tempRepo(t);
  const before = readConfig(root);
  const r = run(root, ['write', '--set', `${FIELD}=khac`]);
  assert.equal(r.status, 2);
  assert.match(r.stderr, new RegExp(FIELD));
  assert.match(r.stderr, /moi-dot.*cuoi-lo|cuoi-lo.*moi-dot/s);
  assert.equal(readConfig(root), before);
});

test('propose với giá trị lạ báo lỗi ở đúng trường; show trên tệp sửa tay sai thoát 2 kèm tên trường', (t) => {
  const root = tempRepo(t);
  const p = JSON.parse(run(root, ['propose', '--set', `${FIELD}=khac`]).stdout);
  assert.deepEqual(p.errors.map((e) => e.field), [FIELD]);
  assert.match(p.errors[0].message, /một trong moi-dot\|cuoi-lo/);

  const sai = tempRepo(t, { targetBranch: 'main', [FIELD]: 'khac' });
  const r = run(sai, ['show']);
  assert.equal(r.status, 2);
  assert.match(r.stderr, new RegExp(`- ${FIELD}: phải là một trong moi-dot\\|cuoi-lo`));
});

// ---------- Lệnh thiết lập hỏi trường theo nghĩa mới ----------

const ctx = createContext(PACKAGE_ROOT);
const body = parseFrontmatter(ctx.read('commands/setup.md')).body;

test('lệnh thiết lập hỏi thời điểm lượt kiểm đầy đủ theo nghĩa mới và không còn ba cái giá cũ của cuoi-lo', () => {
  assert.ok(body.includes(`\`${FIELD}\``), 'lời lệnh phải hỏi trường');
  assert.match(body, /--set fullCheckTiming=cuoi-lo/);
  assert.doesNotMatch(body, /worktree của ticket giữ tới cuối lô/);
  assert.doesNotMatch(body, /khi đỏ phải dò qua mọi điểm gộp/);
});
