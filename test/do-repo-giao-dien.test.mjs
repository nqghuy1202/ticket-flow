// Dò giao diện web, Astryx và lệnh kiểm của hook trên ảnh chụp repo (logic thuần).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { detectAstryx, detectHookChecks, detectRepo, detectWebUi, parseHookChecks } from '../lib/config/detect.mjs';

const snap = (files, contents = {}, git = {}) => ({ files, contents, git });
const pkg = (o) => JSON.stringify(o);

// Tiêu chí 3: có và không có giao diện web.
test('giao diện web: khung giao diện trong phụ thuộc hoặc tệp thành phần thì chắc là có', () => {
  assert.equal(detectWebUi(snap(['package.json'], { 'package.json': pkg({ dependencies: { react: '^19' } }) })).found, true);
  assert.equal(detectWebUi(snap(['package.json'], { 'package.json': pkg({ devDependencies: { vue: '3' } }) })).found, true);
  assert.equal(detectWebUi(snap(['src/App.tsx'])).found, true);
  assert.equal(detectWebUi(snap(['src/Nut.svelte'])).found, true);
  assert.match(detectWebUi(snap(['package.json'], { 'package.json': pkg({ dependencies: { next: '15' } }) })).source, /next/);
});

test('giao diện web: repo công cụ dòng lệnh hoặc thư viện không giao diện thì chắc là không', () => {
  assert.deepEqual(detectWebUi(snap(['package.json', 'bin/cli.mjs', 'lib/a.mjs', 'README.md'], { 'package.json': pkg({ scripts: { test: 'node --test' } }) })), { found: false, source: null });
  assert.equal(detectWebUi(snap(['main.go', 'go.mod'])).found, false);
  assert.equal(detectWebUi(snap(['node_modules/react/index.jsx', '.git/x.tsx'])).found, false, 'bỏ node_modules và .git');
});

test('giao diện web: chỉ có HTML/CSS, công cụ build hoặc package.json hỏng thì không chắc (null)', () => {
  assert.equal(detectWebUi(snap(['docs/index.html'])).found, null);
  assert.equal(detectWebUi(snap(['styles/a.css'])).found, null);
  assert.equal(detectWebUi(snap(['package.json'], { 'package.json': pkg({ devDependencies: { vite: '6' } }) })).found, null);
  assert.equal(detectWebUi(snap(['package.json'], { 'package.json': '{ hỏng' })).found, null);
});

// Tiêu chí 3: có và không có Astryx.
test('Astryx: phụ thuộc @astryxdesign/* hoặc astryx*, hoặc tệp astryx.config.*', () => {
  const r = detectAstryx(snap(['package.json'], { 'package.json': pkg({ dependencies: { '@astryxdesign/core': '1.0.0' } }) }));
  assert.equal(r.found, true);
  assert.match(r.source, /@astryxdesign\/core/);
  assert.equal(detectAstryx(snap(['package.json'], { 'package.json': pkg({ devDependencies: { 'astryx-cli': '1' } }) })).found, true);
  assert.equal(detectAstryx(snap(['web/astryx.config.ts'])).found, true);
});

test('Astryx: repo có giao diện nhưng không dùng Astryx thì chắc là không; mơ hồ thì null', () => {
  assert.deepEqual(detectAstryx(snap(['package.json', 'src/App.tsx'], { 'package.json': pkg({ dependencies: { react: '19', 'react-dom': '19' } }) })), { found: false, source: null });
  assert.equal(detectAstryx(snap(['README.md'])).found, false);
  assert.equal(detectAstryx(snap(['package.json'], { 'package.json': pkg({ scripts: { ui: 'astryx list' } }) })).found, null);
  assert.equal(detectAstryx(snap(['package.json'], { 'package.json': '{' })).found, null);
});

// Tiêu chí 4: lệnh kiểm từ nội dung hook mẫu.
test('hook mẫu: lấy các lệnh kiểm, bỏ dòng không phải lệnh kiểm', () => {
  const hook = [
    '#!/bin/sh',
    '. "$(dirname "$0")/_/husky.sh"',
    'set -e',
    'echo "Đang kiểm..."',
    'git diff --cached --name-only > /tmp/x',
    'npm run lint',
    'if ! npm test; then',
    '  echo "test đỏ" && exit 1',
    'fi',
    'CI=1 pnpm typecheck 2>&1 | tail -5',
    'npx prettier --check . || exit 1',
    'npm ci',
    'node scripts/kiem-tai-lieu.mjs && make check',
    'npm run lint',
  ].join('\n');
  assert.deepEqual(parseHookChecks(hook), ['npm run lint', 'npm test', 'pnpm typecheck', 'npx prettier --check .', 'node scripts/kiem-tai-lieu.mjs', 'make check']);
});

test('hook trong ảnh chụp: đọc pre-commit ở .husky, core.hooksPath và .git/hooks', () => {
  assert.deepEqual(detectHookChecks(snap(['.husky/pre-commit'], { '.husky/pre-commit': 'npm test\n' })), ['npm test']);
  assert.deepEqual(detectHookChecks(snap(['.githooks/pre-commit'], { '.githooks/pre-commit': '#!/bin/sh\ncargo clippy\n' }, { hooksPath: '.githooks/' })), ['cargo clippy']);
  assert.deepEqual(detectHookChecks(snap(['.git/hooks/pre-commit'], { '.git/hooks/pre-commit': 'yarn lint\n' })), ['yarn lint']);
});

test('hook không đọc được lệnh nào thì trả danh sách trống', () => {
  assert.deepEqual(detectHookChecks(snap(['.husky/pre-commit'], { '.husky/pre-commit': '#!/bin/sh\necho xin chào\nexit 0\n' })), []);
  assert.deepEqual(detectHookChecks(snap(['.husky/pre-commit'], { '.husky/pre-commit': '' })), []);
  assert.deepEqual(detectHookChecks(snap(['.husky/pre-commit'])), [], 'có hook nhưng không có nội dung trong ảnh chụp');
  assert.deepEqual(detectHookChecks(snap(['README.md'])), [], 'không có hook');
  assert.deepEqual(parseHookChecks('# npm test\n'), [], 'dòng chú thích không tính');
});

// Dò không chắc thì để trống và đưa vào danh sách cần hỏi.
test('dò toàn bộ: giá trị chắc vào values, giá trị không chắc không vào values mà vào uncertain', () => {
  const chac = detectRepo(snap(['package.json', 'src/App.tsx', '.husky/pre-commit'], { 'package.json': pkg({ dependencies: { react: '19' } }), '.husky/pre-commit': 'npm run lint\nnpm test\n' }));
  assert.equal(chac.values.repo.webUi, true);
  assert.equal(chac.values.repo.astryx, false);
  assert.deepEqual(chac.values.repo.hookChecks, ['npm run lint', 'npm test']);
  assert.deepEqual(chac.uncertain, []);
  assert.match(chac.evidence['repo.webUi'], /react/);
  assert.equal(chac.evidence['repo.hookChecks'], '.husky/pre-commit');
  assert.ok(!('docCouplingRule' in chac.values.repo), 'cách tìm tài liệu ghép không tự điền');

  const mo = detectRepo(snap(['site/index.html', '.husky/pre-commit'], { '.husky/pre-commit': '#!/bin/sh\n./scripts/kiem.sh\n' }));
  assert.ok(!('webUi' in mo.values.repo), 'không chắc thì để trống');
  assert.deepEqual(mo.values.repo.hookChecks, []);
  assert.deepEqual(mo.uncertain.map((u) => u.field).sort(), ['repo.hookChecks', 'repo.webUi']);
  assert.ok(mo.uncertain.every((u) => u.reason));
});

test('dò toàn bộ: repo có tài liệu ghép thì cách tìm tài liệu ghép được gợi ý để người dùng xác nhận', () => {
  const r = detectRepo(snap(['docs/pay.md'], { 'docs/pay.md': '---\ncovers:\n  - src/pay/**\n---\n# Pay\n' }));
  assert.equal(r.values.repo.docCoupling, true);
  const u = r.uncertain.find((x) => x.field === 'repo.docCouplingRule');
  assert.ok(u, 'phải hỏi cách tìm tài liệu ghép');
  assert.match(u.suggestion, /covers/);
  assert.deepEqual(detectRepo(snap(['README.md'])).uncertain.map((x) => x.field), []);
});

// Đọc từ đĩa thật qua tf-config: hook đọc được nội dung, trường đã có thì không hỏi lại.
test('tf-config propose: đọc hook trên đĩa, đưa trường không chắc vào uncertain, bỏ trường đã chốt', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-gd-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const put = (rel, text) => {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  };
  put('package.json', pkg({ scripts: { test: 'node --test' } }));
  put('site/index.html', '<p>x</p>\n');
  put('.husky/pre-commit', 'npm run lint\nnpm test\n');
  const run = (...args) => spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-config.mjs'), 'propose', '--repo', root, ...args], { cwd: os.tmpdir(), encoding: 'utf8' });

  const p = JSON.parse(run().stdout);
  assert.deepEqual(p.config.repo.hookChecks, ['npm run lint', 'npm test']);
  assert.equal(p.config.repo.webUi, false, 'chưa chốt thì giữ mặc định');
  assert.deepEqual(p.uncertain.map((u) => u.field), ['repo.webUi']);

  const chot = JSON.parse(run('--set', 'repo.webUi=true', '--set', 'maxCriteria=4').stdout);
  assert.equal(chot.config.repo.webUi, true);
  assert.equal(chot.config.maxCriteria, 4);
  assert.deepEqual(chot.uncertain, []);
});
