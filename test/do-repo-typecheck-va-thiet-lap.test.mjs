// Dò lệnh typecheck, thư mục phụ thuộc lồng, danh sách lệnh lượt kiểm đầy đủ; lời lệnh thiết lập bỏ hỏi `parallel`.
// Repo mẫu là dữ liệu cố định tạo trong thư mục tạm, không cần mạng.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { buildProposal } from '../lib/config/index.mjs';
import { detectRepo, detectTestCommand } from '../lib/config/detect.mjs';
import { snapshotRepo } from '../lib/config/disk.mjs';

const snap = (files, contents = {}) => ({ files, contents, git: {} });
const pkg = (scripts) => JSON.stringify({ scripts });

function sampleRepo(t, files, dirs = []) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-mau-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
  for (const d of dirs) fs.mkdirSync(path.join(root, d), { recursive: true });
  return root;
}

// ---------- Tiêu chí 1: khoá hiện trạng dò lệnh test ----------

test('khoá hiện trạng: dò lệnh test ra đúng kết quả cũ cho các repo mẫu', () => {
  const cases = [
    [snap(['package.json', 'package-lock.json'], { 'package.json': pkg({ test: 'node --test' }) }), 'npm test', 'package.json scripts.test (node --test)'],
    [snap(['package.json', 'pnpm-lock.yaml'], { 'package.json': pkg({ test: 'vitest' }) }), 'pnpm test', 'package.json scripts.test (vitest)'],
    [snap(['package.json', 'yarn.lock'], { 'package.json': pkg({ test: 'jest' }) }), 'yarn test', 'package.json scripts.test (jest)'],
    [snap(['package.json', 'bun.lockb'], { 'package.json': pkg({ test: 'bun test' }) }), 'bun run test', 'package.json scripts.test (bun test)'],
    [snap(['Makefile'], { Makefile: 'test:\n\techo\n' }), 'make test', 'Makefile có đích test'],
    [snap(['justfile'], { justfile: 'test:\n  echo\n' }), 'just test', 'justfile có công thức test'],
    [snap(['deno.json'], { 'deno.json': '{"tasks":{"test":"deno test"}}' }), 'deno task test', 'deno.json có tác vụ test'],
    [snap(['Cargo.toml']), 'cargo test', 'Cargo.toml'],
    [snap(['go.mod']), 'go test ./...', 'go.mod'],
    [snap(['pytest.ini']), 'pytest', 'pytest.ini'],
  ];
  for (const [s, command, source] of cases) assert.deepEqual(detectTestCommand(s), { command, source });
  assert.equal(detectTestCommand(snap(['package.json'], { 'package.json': pkg({ test: 'echo "no test specified" && exit 1' }) })), null);
  // Qua detectRepo vẫn ra cùng giá trị.
  assert.equal(detectRepo(cases[1][0]).values.testCommand, 'pnpm test');
});

// ---------- Tiêu chí 2: lệnh typecheck ----------

test('script typecheck: lệnh theo đúng trình chạy của tệp khoá, kèm bằng chứng nguồn', () => {
  const run = (lock, scripts) => detectRepo(snap(['package.json', ...lock], { 'package.json': pkg(scripts) }));
  const npm = run(['package-lock.json'], { typecheck: 'tsc --noEmit' });
  assert.equal(npm.values.typecheckCommand, 'npm run typecheck');
  assert.match(npm.evidence.typecheckCommand, /scripts\.typecheck \(tsc --noEmit\)/);
  assert.equal(run(['pnpm-lock.yaml'], { typecheck: 'tsc' }).values.typecheckCommand, 'pnpm run typecheck');
  assert.equal(run(['yarn.lock'], { typecheck: 'tsc' }).values.typecheckCommand, 'yarn run typecheck');
  assert.equal(run(['bun.lock'], { typecheck: 'tsc' }).values.typecheckCommand, 'bun run typecheck');
  // Tên tương đương.
  assert.equal(run([], { 'type-check': 'tsc' }).values.typecheckCommand, 'npm run type-check');
  assert.equal(run([], { 'check-types': 'tsc' }).values.typecheckCommand, 'npm run check-types');
});

test('không có script typecheck: để trống (không có trong values), bằng chứng nói rõ', () => {
  const r = detectRepo(snap(['package.json'], { 'package.json': pkg({ test: 'node --test', build: 'tsc' }) }));
  assert.equal('typecheckCommand' in r.values, false);
  assert.match(r.evidence.typecheckCommand, /không thấy script typecheck/);
  assert.equal('typecheckCommand' in detectRepo(snap([])).values, false);
  // package.json hỏng hoặc script rỗng: không đoán.
  assert.equal('typecheckCommand' in detectRepo(snap(['package.json'], { 'package.json': '{hỏng' })).values, false);
  assert.equal('typecheckCommand' in detectRepo(snap(['package.json'], { 'package.json': pkg({ typecheck: '  ' }) })).values, false);
});

// ---------- Tiêu chí 3: thư mục phụ thuộc ----------

test('thư mục phụ thuộc: luôn có gốc, thêm thư mục lồng dưới một mức dịch vụ con, không đi vào bên trong', (t) => {
  const root = sampleRepo(
    t,
    { 'package.json': pkg({ test: 'x' }), 'services/api/package.json': '{}', 'web/package.json': '{}', 'solo/readme.txt': 'x' },
    [
      'node_modules/pkg/node_modules', // lồng trong thư mục phụ thuộc: bỏ
      'web/node_modules/dep/node_modules',
      'api/node_modules',
      'services/api/node_modules', // hai mức dưới gốc: bỏ
      '.claude/worktrees/x/node_modules', // worktree tạm: bỏ
      'vendor/node_modules', // thư mục bị bỏ qua khi quét: bỏ
    ],
  );
  const r = detectRepo(snapshotRepo(root));
  assert.deepEqual(r.values.depDirs, ['node_modules', 'api/node_modules', 'web/node_modules']);
  assert.match(r.evidence.depDirs, /api\/node_modules/);
});

test('repo không có thư mục phụ thuộc nào ở checkout: vẫn có thư mục ở gốc', (t) => {
  const root = sampleRepo(t, { 'package.json': pkg({ test: 'x' }) });
  assert.deepEqual(detectRepo(snapshotRepo(root)).values.depDirs, ['node_modules']);
  assert.deepEqual(detectRepo(snap([])).values.depDirs, ['node_modules']);
});

// ---------- Tiêu chí 4: danh sách lệnh lượt kiểm đầy đủ ----------

test('danh sách lệnh lượt kiểm đầy đủ: lint, typecheck, test theo thứ tự, chỉ gồm lệnh dò được', () => {
  const full = (scripts, lock = ['pnpm-lock.yaml']) => detectRepo(snap(['package.json', ...lock], { 'package.json': pkg(scripts) })).values.fullCheckCommands;
  assert.deepEqual(full({ test: 'vitest', lint: 'eslint .', typecheck: 'tsc' }), ['pnpm run lint', 'pnpm run typecheck', 'pnpm test']);
  assert.deepEqual(full({ test: 'x', typecheck: 'tsc' }, []), ['npm run typecheck', 'npm test']);
  assert.deepEqual(full({ lint: 'eslint .' }, []), ['npm run lint']);
  assert.equal(detectRepo(snap([])).values.fullCheckCommands, undefined);
});

test('cấu hình cũ đã có giá trị thì thắng giá trị dò được', () => {
  const detected = detectRepo(snap(['package.json'], { 'package.json': pkg({ test: 'x', lint: 'l', typecheck: 't' }) })).values;
  const existing = { typecheckCommand: 'tsc -p web', fullCheckCommands: ['make ci'], depDirs: ['node_modules', 'ui/node_modules'] };
  const kept = buildProposal({ existing, detected }).config;
  assert.equal(kept.typecheckCommand, 'tsc -p web');
  assert.deepEqual(kept.fullCheckCommands, ['make ci']);
  assert.deepEqual(kept.depDirs, ['node_modules', 'ui/node_modules']);
  // Chưa có thì lấy giá trị dò được.
  const fresh = buildProposal({ existing: {}, detected }).config;
  assert.equal(fresh.typecheckCommand, 'npm run typecheck');
  assert.deepEqual(fresh.fullCheckCommands, ['npm run lint', 'npm run typecheck', 'npm test']);
});

test('kịch bản: repo có test, lint, typecheck và dịch vụ con có thư mục phụ thuộc riêng', (t) => {
  const root = sampleRepo(
    t,
    { 'package.json': pkg({ test: 'node --test', lint: 'eslint .', typecheck: 'tsc --noEmit' }), 'package-lock.json': '{}', 'svc/package.json': '{}' },
    ['node_modules', 'svc/node_modules'],
  );
  const p = buildProposal({ existing: null, detected: detectRepo(snapshotRepo(root)).values, overrides: { targetBranch: 'main' } });
  assert.equal(p.config.typecheckCommand, 'npm run typecheck');
  assert.deepEqual(p.config.depDirs, ['node_modules', 'svc/node_modules']);
  assert.deepEqual(p.config.fullCheckCommands, ['npm run lint', 'npm run typecheck', 'npm test']);
  assert.deepEqual(p.errors, []);
});

// ---------- Tiêu chí 5: lời lệnh thiết lập ----------

const body = parseFrontmatter(createContext(PACKAGE_ROOT).read('commands/setup.md')).body;

test('lời lệnh thiết lập không còn nói số agent song song (số chỗ song song `parallel` được đưa lại ở lô 10 phút)', () => {
  assert.doesNotMatch(body, /agent song song/);
});

test('lời lệnh thiết lập hỏi ba trường mới và nêu chúng được dò', () => {
  const start = body.indexOf('\n14. ');
  assert.ok(start !== -1, 'thiếu câu hỏi số 14 về ba trường mới');
  const asked = body.slice(start, body.indexOf('\nMỗi quyết định khác', start));
  for (const field of ['typecheckCommand', 'fullCheckCommands', 'depDirs']) {
    assert.ok(asked.includes(`- \`${field}\`:`), `câu hỏi phải nêu ${field}`);
    assert.match(asked, new RegExp(`--set '${field}=`), `thiếu ví dụ --set ${field}`);
  }
});
