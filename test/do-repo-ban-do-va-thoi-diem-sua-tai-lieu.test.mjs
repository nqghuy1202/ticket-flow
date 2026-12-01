// Bước dò repo: thời điểm sửa tài liệu ghép (cùng commit hay cuối lô) và bản đồ hệ thống có sẵn.
// Repo mẫu là dữ liệu cố định dựng trong thư mục tạm, không cần mạng.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { DEFAULT_MAP_FILE, detectDocUpdateTiming, detectRepo, detectSystemMap } from '../lib/config/detect.mjs';
import { snapshotRepo } from '../lib/config/disk.mjs';

const COUPLED_DOC = '---\ntitle: Thanh toán\ncovers:\n  - src/pay/**\n---\n# Thanh toán\n';

/** Dựng repo mẫu trong thư mục tạm từ bảng { đường dẫn: nội dung }. */
function sampleRepo(t, files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-mau-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
  return root;
}
const detectDir = (root, hints) => detectRepo(snapshotRepo(root), hints);

// ---------- Tiêu chí 1: cùng commit hay cuối lô ----------

test('repo mẫu có hook commit kiểm tài liệu ghép: đề xuất sửa tài liệu cùng commit, nêu hook làm bằng chứng', (t) => {
  const root = sampleRepo(t, {
    'package.json': JSON.stringify({ scripts: { test: 'node --test' } }),
    '.husky/pre-commit': '#!/bin/sh\nnpm test\nnode scripts/kiem-tai-lieu.mjs\n',
    'docs/pay.md': COUPLED_DOC,
  });
  const r = detectDir(root);
  assert.equal(r.values.repo.commitHook, true);
  assert.equal(r.values.repo.docUpdateTiming, 'cung-commit');
  assert.match(r.evidence['repo.docUpdateTiming'], /\.husky\/pre-commit/);
  assert.equal(r.uncertain.some((u) => u.field === 'repo.docUpdateTiming'), false, 'có bằng chứng thì không hỏi lại');
});

test('hook kiểm last_verified hoặc covers: cũng tính là kiểm tài liệu ghép', () => {
  for (const hook of ['npm test\ngrep -q last_verified docs/*.md\n', 'git diff --cached | grep -q "covers:"\n']) {
    const snap = { files: ['.husky/pre-commit'], contents: { '.husky/pre-commit': hook }, git: {} };
    assert.equal(detectDocUpdateTiming(snap).timing, 'cung-commit', hook);
  }
});

test('repo mẫu không hook và không quy tắc: đề xuất sửa tài liệu cuối lô', (t) => {
  const root = sampleRepo(t, {
    'package.json': JSON.stringify({ scripts: { test: 'node --test' } }),
    'README.md': '# Dự án\n',
    'CLAUDE.md': '# Quy tắc\n\nViết test trước khi sửa code. Commit nhỏ, rõ nghĩa.\n',
  });
  const r = detectDir(root);
  assert.equal(r.values.repo.commitHook, false);
  assert.equal(r.values.repo.docUpdateTiming, 'cuoi-lo');
  assert.match(r.evidence['repo.docUpdateTiming'], /cuối lô/);
  assert.equal(r.uncertain.some((u) => u.field === 'repo.docUpdateTiming'), false, 'không có tài liệu ghép thì không cần hỏi');
});

test('hook có nhưng không kiểm tài liệu (chỉ chạy lint và test): vẫn đề xuất cuối lô', () => {
  const snap = { files: ['.husky/pre-commit'], contents: { '.husky/pre-commit': 'npm run lint\nnpm test\n' }, git: {} };
  assert.equal(detectDocUpdateTiming(snap).timing, 'cuoi-lo');
  assert.equal(detectDocUpdateTiming({ files: ['.husky/pre-commit'], contents: { '.husky/pre-commit': '# kiem-tai-lieu bi tat\nnpm test\n' }, git: {} }).timing, 'cuoi-lo', 'dòng chú thích không tính');
  assert.equal(detectDocUpdateTiming({ files: ['.githooks/pre-commit'], contents: { '.githooks/pre-commit': 'node scripts/check-docs.mjs\n' }, git: { hooksPath: '.githooks' } }).timing, 'cung-commit', 'hook ở core.hooksPath');
});

test('tệp hướng dẫn buộc sửa tài liệu cùng commit: đề xuất cùng commit (tiếng Việt và tiếng Anh)', () => {
  const cases = [
    ['CLAUDE.md', '# Quy tắc\n\n- Sửa code thì sửa tài liệu ghép ngay trong cùng commit.\n'],
    ['AGENTS.md', '# Rules\n\nUpdate the docs in the same commit as the code change.\n'],
    ['CLAUDE.md', 'Mọi thay đổi code phải sửa tài liệu liên quan\ncùng commit với code.\n'],
  ];
  for (const [file, text] of cases) {
    const r = detectDocUpdateTiming({ files: [file], contents: { [file]: text }, git: {} });
    assert.equal(r.timing, 'cung-commit', text);
    assert.match(r.source, new RegExp(file.replace('.', '\\.')));
  }
});

test('cụm "cùng commit" không nói về tài liệu thì không tính; tệp không phải hướng dẫn cũng không tính', () => {
  assert.equal(detectDocUpdateTiming({ files: ['CLAUDE.md'], contents: { 'CLAUDE.md': 'Gộp bản sửa lỗi chính tả vào cùng commit với tính năng.\n' }, git: {} }).timing, 'cuoi-lo');
  assert.equal(detectDocUpdateTiming({ files: ['docs/quy-trinh.md'], contents: { 'docs/quy-trinh.md': 'Sửa tài liệu cùng commit.\n' }, git: {} }).timing, 'cuoi-lo');
});

test('cấu hình cũ bật ghép tài liệu và docCouplingRule nhắc cùng commit thì đề xuất cùng commit', (t) => {
  const root = sampleRepo(t, { 'README.md': '# x\n', 'docs/pay.md': COUPLED_DOC });
  const khongGoiY = detectDir(root);
  assert.equal(khongGoiY.values.repo.docUpdateTiming, 'cuoi-lo');
  const coGoiY = detectDir(root, { docCoupling: true, docCouplingRule: 'Bảng ghép trong docs/map.md; sửa tài liệu cùng commit với code' });
  assert.equal(coGoiY.values.repo.docUpdateTiming, 'cung-commit');
  assert.match(coGoiY.evidence['repo.docUpdateTiming'], /docCouplingRule/);
  const tat = detectDocUpdateTiming({ files: [], contents: {}, git: {} }, { docCoupling: false, docCouplingRule: 'cùng commit' });
  assert.equal(tat.timing, 'cuoi-lo', 'ghép tài liệu không bật thì quy tắc cũ không tính');
});

test('repo có tài liệu ghép mà không thấy bằng chứng nào: đề xuất cuối lô và đưa vào uncertain để hỏi lại', (t) => {
  const root = sampleRepo(t, { 'docs/pay.md': COUPLED_DOC });
  const r = detectDir(root);
  assert.equal(r.values.repo.docCoupling, true);
  assert.equal(r.values.repo.docUpdateTiming, 'cuoi-lo');
  const u = r.uncertain.find((x) => x.field === 'repo.docUpdateTiming');
  assert.ok(u, 'phải hỏi lại');
  assert.equal(u.suggestion, 'cuoi-lo');
  assert.ok(u.reason);
});

// ---------- Tiêu chí 2: bản đồ hệ thống ----------

test('repo mẫu có bộ tài liệu mô tả hệ thống: đề xuất trỏ repo.systemMap tới đó', (t) => {
  const cases = [
    [{ 'docs/app-map.md': '# Bản đồ\n' }, 'docs/app-map.md'],
    [{ 'docs/architecture.md': '# Kiến trúc\n' }, 'docs/architecture.md'],
    [{ 'ARCHITECTURE.md': '# Kiến trúc\n' }, 'ARCHITECTURE.md'],
    [{ 'docs/he-thong.md': '# Hệ thống\n' }, 'docs/he-thong.md'],
    [{ 'docs/map-he-thong.md': '# Map\n' }, 'docs/map-he-thong.md'],
    [{ 'docs/architecture/tong-quan.md': '# a\n', 'docs/architecture/du-lieu.md': '# b\n' }, 'docs/architecture'],
    [{ [DEFAULT_MAP_FILE]: '# Bản đồ hệ thống\n' }, DEFAULT_MAP_FILE],
    [{ 'docs/pay.md': COUPLED_DOC, 'docs/auth.md': COUPLED_DOC.replace('Thanh toán', 'Đăng nhập') }, 'docs'],
  ];
  for (const [files, expected] of cases) {
    const root = sampleRepo(t, { 'package.json': '{}', ...files });
    const r = detectDir(root);
    assert.equal(r.values.repo.systemMap, expected, JSON.stringify(Object.keys(files)));
    assert.ok(r.evidence['repo.systemMap'], 'phải nêu dò từ đâu');
  }
});

test('thư mục tài liệu khai covers: không nằm trong docs/ thì trỏ tới thư mục chứa nó; ở gốc thì trỏ tới chính tệp', () => {
  const sub = detectSystemMap({ files: ['tai-lieu/pay.md'], contents: { 'tai-lieu/pay.md': COUPLED_DOC }, git: {} });
  assert.deepEqual([sub.found, sub.path], [true, 'tai-lieu']);
  const goc = detectSystemMap({ files: ['HE-THONG.md'], contents: { 'HE-THONG.md': COUPLED_DOC }, git: {} });
  assert.deepEqual([goc.found, goc.path], [true, 'HE-THONG.md']);
});

test('bản đồ có tên đúng kiểu được ưu tiên hơn thư mục covers:; node_modules và .git bị bỏ qua', () => {
  const both = detectSystemMap({ files: ['docs/architecture.md', 'docs/pay.md'], contents: { 'docs/pay.md': COUPLED_DOC }, git: {} });
  assert.equal(both.path, 'docs/architecture.md');
  assert.equal(detectSystemMap({ files: ['node_modules/x/ARCHITECTURE.md', 'node_modules/x/docs/architecture.md', '.git/docs/map.md'], contents: {}, git: {} }).found, false);
  assert.equal(detectSystemMap({ files: ['docs/mapping-notes.md', 'docs/architecture.png', 'src/architecture.md'], contents: {}, git: {} }).found, false, 'tên gần giống nhưng không đúng kiểu');
});

test('repo mẫu không có bản đồ: không điền repo.systemMap, đề xuất để gói lập bản đồ ở tên tệp mặc định', (t) => {
  const root = sampleRepo(t, { 'package.json': JSON.stringify({ scripts: { test: 'node --test' } }), 'README.md': '# x\n', 'src/a.mjs': 'export {};\n' });
  const r = detectDir(root);
  assert.ok(!('systemMap' in r.values.repo), 'không chắc thì để trống, mặc định null');
  assert.match(r.evidence['repo.systemMap'], /để gói lập bản đồ/);
  assert.ok(r.evidence['repo.systemMap'].includes(DEFAULT_MAP_FILE));
});

// ---------- Qua CLI trên đĩa: bản đề xuất mang cả hai phần ----------

test('tf-config propose trên repo mẫu: có bản đồ và hook kiểm tài liệu thì trỏ bản đồ và cùng commit; trống thì null, cuối lô và ghi chú để gói lập', (t) => {
  const run = (root, ...args) => JSON.parse(spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-config.mjs'), 'propose', '--repo', root, ...args], { cwd: os.tmpdir(), encoding: 'utf8' }).stdout);

  const coBanDo = sampleRepo(t, {
    'package.json': JSON.stringify({ scripts: { test: 'node --test' } }),
    '.husky/pre-commit': 'npm test\nnode scripts/check-docs.mjs\n',
    'docs/architecture.md': '# Kiến trúc\n',
  });
  const a = run(coBanDo);
  assert.equal(a.config.repo.systemMap, 'docs/architecture.md');
  assert.equal(a.config.repo.docUpdateTiming, 'cung-commit');
  assert.ok(!a.notes.some((n) => /bản đồ/.test(n)));

  const trong = sampleRepo(t, { 'package.json': JSON.stringify({ scripts: { test: 'node --test' } }), 'README.md': '# x\n' });
  const b = run(trong);
  assert.equal(b.config.repo.systemMap, null);
  assert.equal(b.config.repo.docUpdateTiming, 'cuoi-lo');
  assert.ok(b.notes.some((n) => /để gói lập bản đồ/.test(n)));

  const chot = run(trong, '--set', 'targetBranch=main', '--set', 'repo.systemMap=docs/ban-do-he-thong.md', '--set', 'repo.docUpdateTiming=cung-commit');
  assert.equal(chot.config.repo.systemMap, 'docs/ban-do-he-thong.md');
  assert.equal(chot.config.repo.docUpdateTiming, 'cung-commit');
  assert.deepEqual(chot.errors, []);
});

test('tf-config propose với cấu hình cũ: docCouplingRule cũ nhắc cùng commit được dùng làm bằng chứng; giá trị cũ vẫn thắng', (t) => {
  const root = sampleRepo(t, {
    'docs/pay.md': COUPLED_DOC,
    '.claude/ticket-flow.json': JSON.stringify({ targetBranch: 'main', repo: { docCoupling: true, docCouplingRule: 'sửa tài liệu cùng commit với code' } }),
  });
  const p = JSON.parse(spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-config.mjs'), 'propose', '--repo', root], { cwd: os.tmpdir(), encoding: 'utf8' }).stdout);
  assert.equal(p.config.repo.docUpdateTiming, 'cung-commit');
  assert.equal(p.uncertain.some((u) => u.field === 'repo.docUpdateTiming'), false);

  fs.writeFileSync(path.join(root, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', repo: { docUpdateTiming: 'cuoi-lo', systemMap: 'docs/tu-khai.md' } }));
  const giu = JSON.parse(spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-config.mjs'), 'propose', '--repo', root], { cwd: os.tmpdir(), encoding: 'utf8' }).stdout);
  assert.equal(giu.config.repo.docUpdateTiming, 'cuoi-lo');
  assert.equal(giu.config.repo.systemMap, 'docs/tu-khai.md', 'bản đồ người dùng đã khai không bị dò đè');
});
