// Dò đặc điểm repo cho lệnh thiết lập (logic thuần trên ảnh chụp repo).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectAdrDir,
  detectCommitHook,
  detectDocCoupling,
  detectGlossary,
  detectRepo,
  detectTestCommand,
  pickDefaultBranch,
} from '../lib/config/detect.mjs';

const snap = (files, contents = {}, git = {}) => ({ files, contents, git });

test('nhánh mặc định: HEAD của origin trước, rồi main/master có sẵn, rồi nhánh hiện tại', () => {
  assert.equal(pickDefaultBranch({ originHead: 'origin/trunk', localBranches: ['main'] }), 'trunk');
  assert.equal(pickDefaultBranch({ localBranches: ['tinh-nang', 'master'], currentBranch: 'tinh-nang' }), 'master');
  assert.equal(pickDefaultBranch({ localBranches: ['chinh'], initDefaultBranch: 'chinh', currentBranch: 'chinh' }), 'chinh');
  assert.equal(pickDefaultBranch({ localBranches: [], currentBranch: 'abc' }), 'abc');
  assert.equal(pickDefaultBranch({}), null);
});

test('lệnh test: scripts.test của package.json theo trình quản lý gói, bỏ lệnh giữ chỗ của npm', () => {
  const pkg = JSON.stringify({ scripts: { test: 'node --test' } });
  assert.equal(detectTestCommand(snap(['package.json'], { 'package.json': pkg })).command, 'npm test');
  assert.equal(detectTestCommand(snap(['package.json', 'pnpm-lock.yaml'], { 'package.json': pkg })).command, 'pnpm test');
  assert.equal(detectTestCommand(snap(['package.json', 'yarn.lock'], { 'package.json': pkg })).command, 'yarn test');
  const placeholder = JSON.stringify({ scripts: { test: 'echo "Error: no test specified" && exit 1' } });
  assert.equal(detectTestCommand(snap(['package.json'], { 'package.json': placeholder })), null);
});

test('lệnh test: Makefile, Cargo, Go, pytest; không có gì thì null', () => {
  assert.equal(detectTestCommand(snap(['Makefile'], { Makefile: 'build:\n\tcc x.c\ntest: build\n\t./x\n' })).command, 'make test');
  assert.equal(detectTestCommand(snap(['Cargo.toml'])).command, 'cargo test');
  assert.equal(detectTestCommand(snap(['go.mod'])).command, 'go test ./...');
  assert.equal(detectTestCommand(snap(['pyproject.toml'], { 'pyproject.toml': '[tool.pytest.ini_options]\n' })).command, 'pytest');
  assert.equal(detectTestCommand(snap(['README.md'])), null);
});

test('hook commit: core.hooksPath, .husky, hook không phải mẫu trong .git/hooks', () => {
  assert.equal(detectCommitHook(snap(['.githooks/pre-commit'], {}, { hooksPath: '.githooks' })).found, true);
  assert.equal(detectCommitHook(snap(['.husky/pre-commit', '.husky/_/husky.sh'])).found, true);
  assert.equal(detectCommitHook(snap(['.git/hooks/pre-commit'])).found, true);
  assert.equal(detectCommitHook(snap(['.git/hooks/pre-commit.sample', '.git/hooks/commit-msg.sample'])).found, false);
  assert.equal(detectCommitHook(snap(['.pre-commit-config.yaml'])).found, true);
  assert.equal(detectCommitHook(snap(['README.md'], {}, { hooksPath: '.githooks' })).found, false);
});

test('ghép code với tài liệu: chỉ tính trường covers: ở phần đầu tệp .md', () => {
  const coupled = '---\ntitle: Thanh toán\ncovers:\n  - src/pay/**\n---\n# Thanh toán\n';
  const bodyOnly = '# Ghi chú\n\ncovers: chỉ là chữ trong thân bài\n';
  assert.deepEqual(detectDocCoupling(snap(['docs/pay.md'], { 'docs/pay.md': coupled })), { found: true, source: 'docs/pay.md' });
  assert.equal(detectDocCoupling(snap(['docs/note.md'], { 'docs/note.md': bodyOnly })).found, false);
});

test('tệp thuật ngữ và thư mục ADR: lấy cái nằm nông nhất', () => {
  assert.equal(detectGlossary(snap(['docs/sub/GLOSSARY.md', 'CONTEXT.md'])), 'CONTEXT.md');
  assert.equal(detectGlossary(snap(['README.md'])), null);
  assert.equal(detectAdrDir(snap(['docs/decisions/0001-x.md', 'pkg/a/docs/adr/0001-y.md'])), 'docs/decisions');
  assert.equal(detectAdrDir(snap(['docs/adr/README.txt'])), null);
});

test('dò toàn bộ trả giá trị cùng dạng cấu hình kèm nguồn', () => {
  const r = detectRepo(
    snap(
      ['package.json', '.husky/pre-commit', 'docs/adr/0001-a.md', 'GLOSSARY.md'],
      { 'package.json': JSON.stringify({ scripts: { test: 'vitest run' } }) },
      { originHead: 'origin/main' },
    ),
  );
  assert.deepEqual(r.values, {
    targetBranch: 'main',
    testCommand: 'npm test',
    depDirs: ['node_modules'],
    repo: { commitHook: true, docCoupling: false, glossary: 'GLOSSARY.md', adrDir: 'docs/adr', webUi: false, astryx: false, hookChecks: [], docUpdateTiming: 'cuoi-lo' },
  });
  assert.match(r.evidence.testCommand, /vitest run/);
  assert.equal(r.evidence['repo.commitHook'], '.husky/');
});
