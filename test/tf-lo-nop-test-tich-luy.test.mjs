// Bộ test tích luỹ ở cổng nộp: chạy công cụ thật trên repo git tạm, lệnh test theo tệp là `node --test` (không mạng).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { accumulateTestFiles } from '../lib/deps/submit-check.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const FEATURE = 'tinh-nang';
const GIT_ENV = {
  // NODE_TEST_CONTEXT bị bỏ: `node --test` con chạy trong bộ chạy test cha sẽ không báo thất bại qua mã thoát nếu còn biến này.
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_') && k !== 'NODE_TEST_CONTEXT')),
  GIT_AUTHOR_NAME: 't',
  GIT_AUTHOR_EMAIL: 't@example.com',
  GIT_COMMITTER_NAME: 't',
  GIT_COMMITTER_EMAIL: 't@example.com',
  GIT_CONFIG_GLOBAL: os.devNull,
  GIT_CONFIG_SYSTEM: os.devNull,
};

function git(cwd, ...args) {
  const r = spawnSync('git', ['-C', cwd, ...args], { env: GIT_ENV, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

function cli(args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env: GIT_ENV, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const nn = (n) => String(n).padStart(2, '0');
const PASS = "import test from 'node:test';\ntest('xanh', () => {});\n";
// Tệp test đọc giá trị từ src/v.mjs: đỏ khi giá trị khác 1.
const READS_V = "import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { v } from '../src/v.mjs';\ntest('v bằng 1', () => assert.equal(v(), 1));\n";

const planOf = (files) => `## Kế hoạch thực hiện\n\n${files.map((f) => `- \`${f}\`: đầu vào x, kết quả y`).join('\n')}\n- Commit lúc lập: 9a48881\n\n`;
const ticketText = (n, files) =>
  `# ${n}: Việc ${n}\n\n**What to build:** x\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n**Loại việc:** logic\n\n## Sự kiện đã kiểm\n\n- \`src/v.mjs\`: \`v\`\n\n${planOf(files)}- [ ] một tiêu chí\n`;

/** Repo tạm có nhánh lô; `tickets` là { số: danh sách tệp test kê trong kế hoạch }. Chưa nhận ticket nào. */
function setup(t, tickets, { config = { submitTestCommand: 'node --test' } } = {}) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-tich-luy-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const main = path.join(base, 'repo');
  fs.mkdirSync(path.join(main, 'src'), { recursive: true });
  fs.mkdirSync(path.join(main, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(main, 'src', 'v.mjs'), 'export const v = () => 1;\n');
  fs.writeFileSync(path.join(main, '.gitignore'), 'node_modules\n');
  fs.writeFileSync(path.join(main, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', ...config }));
  git(main, 'init', '-q', '-b', 'main');
  git(main, 'add', '.');
  git(main, 'commit', '-q', '-m', 'init');
  fs.mkdirSync(path.join(main, 'node_modules')); // thư mục phụ thuộc rỗng (được .gitignore) để nhận ticket dựng liên kết
  const lot = path.join(base, 'repo-worktrees', FEATURE, 'lo');
  git(main, 'worktree', 'add', '-q', '-b', `lo/${FEATURE}`, lot, 'main');
  const batch = path.join(base, 'work', FEATURE, 'issues');
  fs.mkdirSync(batch, { recursive: true });
  for (const [n, files] of Object.entries(tickets)) fs.writeFileSync(path.join(batch, `${nn(n)}-viec.md`), ticketText(nn(n), files));
  const env = { base, main, lot, batch, wt: (n) => path.join(base, 'repo-worktrees', FEATURE, nn(n)) };
  return env;
}

function receive(env, n) {
  const r = cli(['nhan-ticket', env.batch, '--ticket', String(n), '--checkout-chinh', env.main, '--thu-muc-lo', env.lot, '--gio', String(1000 + n)]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
}

function commitFiles(dir, files) {
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  }
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'viec');
}

function submit(env, n) {
  const r = cli(['nop-ticket', env.batch, '--ticket', String(n), '--checkout-chinh', env.main, '--thu-muc-lo', env.lot, '--gio', String(2000 + n), '--json']);
  let json = null;
  try {
    json = JSON.parse(r.stdout);
  } catch {
    // không phải JSON
  }
  return { ...r, json, text: json?.text ?? r.stdout };
}

const lotHead = (env) => git(env.lot, 'rev-parse', `lo/${FEATURE}`);
const passing = (files) => Object.fromEntries(files.map((f) => [f, PASS]));

test('hàm thuần accumulateTestFiles: tệp của ticket đang nộp trước, rồi theo thứ tự gộp, bỏ trùng, chủ sở hữu theo ticket', () => {
  const r = accumulateTestFiles(['b', 'b', 'x'], [{ ticket: 1, files: ['a', 'b'] }, { ticket: 2, files: ['a', 'c', 'x'] }]);
  assert.deepEqual(r.files, ['b', 'x', 'a', 'c']);
  assert.deepEqual(r.earlierFiles, ['a', 'c']);
  assert.deepEqual(r.owners.get('a'), [1, 2]);
  assert.equal(r.owners.has('b'), false);
  assert.deepEqual(accumulateTestFiles(['a'], []).files, ['a']);
});

test('ví dụ đã chốt 1: lô 4 ticket, mỗi ticket 2 tệp riêng, nhánh sau chứa nhánh trước: cổng nộp chạy 2, 4, 6, 8 tệp; số tệp của ticket trước 0, 2, 4, 6', (t) => {
  const lists = Object.fromEntries([1, 2, 3, 4].map((n) => [n, [`test/t${n}a.test.mjs`, `test/t${n}b.test.mjs`]]));
  const env = setup(t, lists);
  for (const n of [1, 2, 3, 4]) {
    receive(env, n); // nhánh cắt sau khi ticket trước gộp
    commitFiles(env.wt(n), passing(lists[n]));
    const r = submit(env, n);
    assert.equal(r.code, 0, r.stdout + r.stderr);
    const part = r.json.submitCheck.test;
    assert.equal(part.status, 'xanh');
    assert.equal(part.files.length, 2 * n, `ticket ${n}`);
    assert.equal(part.earlierFiles ?? 0, 2 * (n - 1), `ticket ${n}`);
    assert.match(r.text, new RegExp(`test theo tệp xanh \\(${2 * n} tệp${n > 1 ? `, trong đó ${2 * (n - 1)} của ticket trước` : ''}\\)`));
  }
});

test('ticket sau sửa code làm đỏ tệp test của ticket 1: nộp ticket 2 thoát 8, không gộp, lý do nêu ticket 01', (t) => {
  const env = setup(t, { 1: ['test/t1.test.mjs'], 2: ['test/t2.test.mjs'] });
  receive(env, 1);
  commitFiles(env.wt(1), { 'test/t1.test.mjs': READS_V });
  assert.equal(submit(env, 1).code, 0);
  receive(env, 2);
  commitFiles(env.wt(2), { 'test/t2.test.mjs': PASS, 'src/v.mjs': 'export const v = () => 2;\n' });
  const before = lotHead(env);
  const r = submit(env, 2);
  assert.equal(r.code, 8, r.stdout + r.stderr);
  assert.equal(r.json.result, 'kiem-khi-nop-do');
  assert.match(r.text, /đỏ ở tệp test của ticket đã gộp trước: test\/t1\.test\.mjs \(ticket 01\)/);
  assert.equal(lotHead(env), before, 'không gộp');
  // chính tệp test của ticket 2 xanh thì lý do không đổ cho ticket trước
  assert.doesNotMatch(r.json.submitCheck.test.reason, /t2\.test/);
});

test('ca hỏng: tệp test của ticket đang nộp đỏ thì lý do không đổ cho ticket trước', (t) => {
  const env = setup(t, { 1: ['test/t1.test.mjs'], 2: ['test/t2.test.mjs'] });
  receive(env, 1);
  commitFiles(env.wt(1), passing(['test/t1.test.mjs']));
  assert.equal(submit(env, 1).code, 0);
  receive(env, 2);
  commitFiles(env.wt(2), { 'test/t2.test.mjs': "import test from 'node:test';\nimport assert from 'node:assert/strict';\ntest('do', () => assert.equal(1, 2));\n" });
  const r = submit(env, 2);
  assert.equal(r.code, 8, r.stdout + r.stderr);
  assert.doesNotMatch(r.text, /ticket đã gộp trước/);
});

test('ca hỏng: hai ticket kê cùng một tệp test: tệp chạy một lần', (t) => {
  const env = setup(t, { 1: ['test/a.test.mjs', 'test/b.test.mjs'], 2: ['test/b.test.mjs', 'test/c.test.mjs'] });
  receive(env, 1);
  commitFiles(env.wt(1), passing(['test/a.test.mjs', 'test/b.test.mjs']));
  assert.equal(submit(env, 1).code, 0);
  receive(env, 2);
  commitFiles(env.wt(2), passing(['test/c.test.mjs']));
  const r = submit(env, 2);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(r.json.submitCheck.test.files, ['test/b.test.mjs', 'test/c.test.mjs', 'test/a.test.mjs']);
  assert.equal(r.json.submitCheck.test.earlierFiles, 1);
});

test('ca hỏng: tệp test của ticket trước không có trong worktree đang kiểm (nhánh cắt trước khi ticket kia gộp): bỏ qua, không đỏ', (t) => {
  const env = setup(t, { 1: ['test/t1.test.mjs'], 2: ['test/t2.test.mjs'] });
  receive(env, 1);
  receive(env, 2); // cắt trước khi ticket 1 gộp
  commitFiles(env.wt(1), passing(['test/t1.test.mjs']));
  assert.equal(submit(env, 1).code, 0);
  commitFiles(env.wt(2), passing(['test/t2.test.mjs']));
  const r = submit(env, 2);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(r.json.submitCheck.test.files, ['test/t2.test.mjs']);
  assert.match(r.text, /test theo tệp xanh \(1 tệp\)/);
});

test('ca hỏng: tệp test của ticket đang nộp thiếu trong worktree vẫn đỏ như hiện có (dù ticket trước đã gộp)', (t) => {
  const env = setup(t, { 1: ['test/t1.test.mjs'], 2: ['test/t2.test.mjs'] });
  receive(env, 1);
  commitFiles(env.wt(1), passing(['test/t1.test.mjs']));
  assert.equal(submit(env, 1).code, 0);
  receive(env, 2);
  commitFiles(env.wt(2), { 'src/khac.mjs': 'export const k = 1;\n' });
  const r = submit(env, 2);
  assert.equal(r.code, 8, r.stdout + r.stderr);
  assert.match(r.text, /test\/t2\.test\.mjs/);
});

test('ca hỏng: tệp test của ticket trước có đường dẫn tuyệt đối hay thoát ngoài worktree bị từ chối, đỏ, nêu tệp', (t) => {
  for (const bad of ['/tmp/ngoai/tuyet-doi.test.mjs','../ngoai.test.mjs']) {
    const env = setup(t, { 1: ['test/t1.test.mjs'], 2: ['test/t2.test.mjs'] });
    receive(env, 1);
    commitFiles(env.wt(1), passing(['test/t1.test.mjs']));
    assert.equal(submit(env, 1).code, 0);
    receive(env, 2);
    commitFiles(env.wt(2), passing(['test/t2.test.mjs']));
    // ticket 1 đã gộp rồi mới bị sửa kế hoạch: tệp kê bây giờ thoát ngoài worktree
    fs.writeFileSync(path.join(env.batch, '01-viec.md'), ticketText('01', [bad]));
    const before = lotHead(env);
    const r = submit(env, 2);
    assert.equal(r.code, 8, `${bad}: ${r.stdout}${r.stderr}`);
    assert.match(r.text, /thoát ngoài worktree/);
    assert.ok(r.text.includes(bad), r.text);
    assert.equal(lotHead(env), before);
  }
});

test('ca hỏng: tệp mốc lô chưa có điểm gộp nào: bộ tích luỹ chỉ gồm tệp của ticket đang nộp', (t) => {
  const env = setup(t, { 1: ['test/t1.test.mjs'], 2: ['test/t2.test.mjs'] });
  receive(env, 1);
  receive(env, 2);
  commitFiles(env.wt(2), passing(['test/t1.test.mjs', 'test/t2.test.mjs']));
  const r = submit(env, 2);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(r.json.submitCheck.test.files, ['test/t2.test.mjs']);
});

test('lệnh test theo tệp trống: giữ dòng "không kiểm", không chạy test nào kể cả bộ tích luỹ', (t) => {
  const env = setup(t, { 1: ['test/t1.test.mjs'], 2: ['test/t2.test.mjs'] }, { config: {} });
  receive(env, 1);
  commitFiles(env.wt(1), passing(['test/t1.test.mjs']));
  assert.equal(submit(env, 1).code, 0);
  receive(env, 2);
  commitFiles(env.wt(2), { 'test/t2.test.mjs': PASS, 'src/v.mjs': 'export const v = () => 2;\n' });
  const r = submit(env, 2);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.text, /không kiểm test khi nộp: lệnh test theo tệp trong cấu hình đang trống/);
  assert.equal(r.json.submitCheck.test.status, 'khong-kiem');
});

test('nộp lặp ticket đã gộp: báo đã gộp từ trước, không chạy lại kiểm', (t) => {
  const env = setup(t, { 1: ['test/t1.test.mjs'] });
  receive(env, 1);
  commitFiles(env.wt(1), passing(['test/t1.test.mjs']));
  assert.equal(submit(env, 1).code, 0);
  const again = submit(env, 1);
  assert.equal(again.code, 0, again.stdout + again.stderr);
  assert.equal(again.json.result, 'da-gop-truoc');
  assert.equal(again.json.submitCheck, undefined);
});
