// Trường cấu hình thời điểm lượt kiểm đầy đủ (`fullCheckTiming`: moi-dot | cuoi-lo):
// công cụ cấu hình in, đặt, từ chối giá trị lạ; lệnh thiết lập hỏi và nêu cái giá của `cuoi-lo`.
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
  assert.match(text.stdout, new RegExp(`^${FIELD}: "moi-dot" {2}\\(mặc định\\)$`, 'm'));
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
  assert.match(shown.stdout, new RegExp(`^${FIELD}: "cuoi-lo"$`, 'm'));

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

// ---------- Tiêu chí 3: lệnh thiết lập hỏi trường, nêu ba cái giá, lệnh mẫu chạy được ----------

const ctx = createContext(PACKAGE_ROOT);
const body = parseFrontmatter(ctx.read('commands/setup.md')).body;
const section = (n) => {
  const start = body.indexOf(`## Bước ${n}:`);
  const next = body.indexOf('## Bước ', start + 1);
  return body.slice(start, next === -1 ? undefined : next);
};

test('lệnh thiết lập hỏi trường cùng nhóm các trường tốc độ, nêu mặc định lấy từ cấu hình', () => {
  const s3 = section(3);
  const speed = s3.slice(s3.indexOf('11. Hai trường số mới'), s3.indexOf('Một câu gộp cho phần còn lại'));
  assert.ok(speed.includes('`ticketTargetSeconds`') && speed.includes('`silenceThresholdSeconds`'));
  assert.ok(speed.includes(`\`${FIELD}\``), 'trường phải nằm trong cùng mục với các trường tốc độ');
  assert.match(speed, new RegExp(`\`${FIELD}\`[^\\n]*mặc định \`${DEFAULTS[FIELD]}\``));
  assert.match(speed, /`moi-dot`[^\n]*sau mỗi đợt gộp/);
  assert.match(speed, /`cuoi-lo`[^\n]*một lần/);
});

test('lệnh thiết lập nêu đủ ba cái giá của cuoi-lo', () => {
  const s3 = section(3);
  assert.match(s3, /khi đỏ phải dò qua mọi điểm gộp của lô/);
  assert.match(s3, /worktree của ticket giữ tới cuối lô/);
  assert.match(s3, /lỗi của ticket đầu lô chỉ lộ ở cuối/);
});

test('lệnh thiết lập nêu trường trong bản cấu hình trình duyệt và trong câu gộp phần còn lại', () => {
  assert.ok(section(4).includes(`\`${FIELD}\``), 'bước 4 phải trình trường để duyệt');
  const s3 = section(3);
  const gop = s3.slice(s3.indexOf('Một câu gộp cho phần còn lại'), s3.indexOf('Mục "môi trường thử"'));
  assert.ok(gop.includes(`\`${FIELD}\``), 'câu gộp phải nhắc trường đã hỏi riêng');
});

test('lệnh đặt giá trị mẫu ghi trong lời lệnh thiết lập chạy được thật trên repo tạm', (t) => {
  const mau = [...body.matchAll(/--set (['"]?)(fullCheckTiming=[^\s'",`]+)\1/g)].map((m) => m[2]);
  assert.ok(mau.length >= 1, 'lời lệnh phải có lệnh mẫu --set fullCheckTiming=...');
  for (const assignment of new Set(mau)) {
    const root = tempRepo(t);
    const w = run(root, ['write', '--set', assignment]);
    assert.equal(w.status, 0, `${assignment}: ${w.stderr}`);
    const expected = assignment.split('=')[1];
    assert.equal(JSON.parse(run(root, ['show', '--json']).stdout)[FIELD], expected);
  }
  assert.ok(mau.includes(`${FIELD}=cuoi-lo`), 'lệnh mẫu phải đặt cuoi-lo');
});
