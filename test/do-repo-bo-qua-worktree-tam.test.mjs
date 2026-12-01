// Bước dò repo bỏ qua bản sao repo nằm trong worktree tạm của agent (.claude/worktrees/...).
// Repo mẫu là dữ liệu cố định, không cần mạng.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_MAP_FILE, detectAstryx, detectDocCoupling, detectDocUpdateTiming, detectRepo, detectSystemMap, detectWebUi } from '../lib/config/detect.mjs';
import { snapshotRepo } from '../lib/config/disk.mjs';

const COUPLED_DOC = '---\ntitle: Thanh toán\ncovers:\n  - src/pay/**\n---\n# Thanh toán\n';
const WT = '.claude/worktrees/ticket-01';
const snap = (files, contents = {}) => ({ files, contents, git: {} });

function sampleRepo(t, files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-mau-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
  return root;
}
const detectDir = (root) => detectRepo(snapshotRepo(root));

// Tiêu chí 1: bản đồ.
test('bản đồ thật và bản sao trong worktree tạm: đề xuất trỏ tới bản thật', (t) => {
  const root = sampleRepo(t, {
    'package.json': JSON.stringify({ scripts: { test: 'node --test' } }),
    'docs/ban-do/index.md': '# Bản đồ\n',
    [`${WT}/ARCHITECTURE.md`]: '# Bản sao\n',
    [`${WT}/docs/app-map/index.md`]: '# Bản sao\n',
  });
  const r = detectDir(root);
  assert.equal(r.values.repo.systemMap, 'docs/ban-do');
  assert.equal(detectSystemMap(snap(['ARCHITECTURE.md', `${WT}/ARCHITECTURE.md`])).path, 'ARCHITECTURE.md');
  // Bản sao nông hơn bản thật về độ sâu vẫn không được chọn.
  assert.equal(detectSystemMap(snap(['docs/he-thong/a/b.md', '.claude/worktrees/x/docs/app-map.md'])).path, 'docs/he-thong');
});

test('chỉ có bản sao bản đồ trong worktree tạm: không đề xuất, để gói lập bản đồ', (t) => {
  const root = sampleRepo(t, {
    'package.json': JSON.stringify({ scripts: { test: 'node --test' } }),
    [`${WT}/ARCHITECTURE.md`]: '# Bản sao\n',
    [`${WT}/docs/app-map.md`]: '# Bản sao\n',
  });
  const r = detectDir(root);
  assert.equal(detectSystemMap(snapshotRepo(root)).found, false);
  assert.equal(r.values.repo.systemMap, undefined);
  assert.match(r.evidence['repo.systemMap'], new RegExp(DEFAULT_MAP_FILE.replace('.', '\\.')));
});

// Tiêu chí 2: tài liệu ghép, hướng dẫn, giao diện web, lồng sâu.
test('tài liệu ghép chỉ có trong worktree tạm: không kích hoạt (kể cả khi suy ra bản đồ)', () => {
  const s = snap([`${WT}/docs/pay.md`], { [`${WT}/docs/pay.md`]: COUPLED_DOC });
  assert.deepEqual(detectDocCoupling(s), { found: false, source: null });
  assert.equal(detectSystemMap(s).found, false);
  assert.equal(detectRepo(s).values.repo.docCoupling, false);
});

test('tệp hướng dẫn chỉ có trong worktree tạm: không kích hoạt cùng commit', () => {
  const s = snap([`${WT}/CLAUDE.md`], { [`${WT}/CLAUDE.md`]: 'Sửa tài liệu trong cùng commit với code.\n' });
  assert.equal(detectDocUpdateTiming(s).timing, 'cuoi-lo');
  const that = snap(['CLAUDE.md'], { 'CLAUDE.md': 'Sửa tài liệu trong cùng commit với code.\n' });
  assert.equal(detectDocUpdateTiming(that).timing, 'cung-commit');
});

test('giao diện web và Astryx chỉ có trong worktree tạm: không kích hoạt', () => {
  assert.equal(detectWebUi(snap([`${WT}/src/App.tsx`])).found, false);
  assert.equal(detectWebUi(snap([`${WT}/site/index.html`])).found, false);
  assert.equal(detectAstryx(snap([`${WT}/web/astryx.config.ts`])).found, false);
});

test('thuật ngữ và thư mục ADR chỉ có trong worktree tạm: không dò ra', () => {
  const r = detectRepo(snap([`${WT}/GLOSSARY.md`, `${WT}/docs/adr/0001.md`]));
  assert.equal(r.values.repo.glossary, null);
  assert.equal(r.values.repo.adrDir, null);
});

test('worktree tạm lồng ở cấp sâu cũng bị bỏ qua', () => {
  const deep = 'packages/app/.claude/worktrees/a/b';
  const s = snap([`${deep}/docs/pay.md`, `${deep}/src/App.tsx`], { [`${deep}/docs/pay.md`]: COUPLED_DOC });
  assert.equal(detectDocCoupling(s).found, false);
  assert.equal(detectWebUi(s).found, false);
});

// Tiêu chí 3: không bỏ nhầm; repo không có worktree tạm giữ nguyên.
test('thư mục thật tên gần giống không bị bỏ qua nhầm', () => {
  for (const dir of ['my.claude/worktrees', '.claude/worktrees-old', '.claude-x/worktrees', 'worktrees/.claude', '.claude/sub/worktrees', 'src/.claude-worktrees']) {
    const f = `${dir}/docs/pay.md`;
    assert.equal(detectDocCoupling(snap([f], { [f]: COUPLED_DOC })).found, true, dir);
    assert.equal(detectWebUi(snap([`${dir}/App.tsx`])).found, true, dir);
  }
});

test('repo không có worktree tạm cho kết quả như trước khi sửa', (t) => {
  const root = sampleRepo(t, {
    'package.json': JSON.stringify({ scripts: { test: 'node --test' } }),
    'docs/pay.md': COUPLED_DOC,
    'GLOSSARY.md': '# Thuật ngữ\n',
    'CLAUDE.md': 'Sửa tài liệu trong cùng commit với code.\n',
  });
  const r = detectDir(root);
  assert.equal(r.values.repo.docCoupling, true);
  assert.equal(r.values.repo.glossary, 'GLOSSARY.md');
  assert.equal(r.values.repo.docUpdateTiming, 'cung-commit');
  assert.equal(r.values.repo.systemMap, 'docs');
});
