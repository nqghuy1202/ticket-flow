// Kiểm khi nộp và tệp do hook sinh của `nop-ticket`: chạy CLI thật trên repo git tạm, lệnh test và lint là kịch bản Node giả cục bộ, không mạng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { DEFAULTS, KNOWN_KEYS, resolveConfig } from '../lib/config/index.mjs';
import { matchesAny, splitCommand } from '../lib/deps/submit-check.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const CONFIG_CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-config.mjs');
const FEATURE = 'tinh-nang';
const GIT_ENV = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))),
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

const PLAN = (tests, impactTests = []) =>
  `## Kế hoạch thực hiện\n\n${tests.map((f) => `- \`${f}\`: đầu vào x, kết quả y`).join('\n')}\n- Commit lúc lập: 9a48881\n\n## Vùng ảnh hưởng\n\n${impactTests.map((f) => `- \`src/a.mjs\`: \`docCau\` — phải giữ (test: \`${f}\`)`).join('\n')}\n- Cách tìm: grep -rn "docCau" src\n\n`;

const ticketText = (n, plan = '') =>
  `# ${n}: Việc ${n}\n\n**What to build:** x\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n**Loại việc:** logic\n\n## Sự kiện đã kiểm\n\n- \`src/a.mjs\`: \`docCau\`\n\n${plan}- [ ] một tiêu chí\n`;

/**
 * Repo tạm: checkout chính (có cấu hình), nhánh lô, ticket 01 đã nhận. `fakes` là thư mục kịch bản giả: mỗi kịch bản ghi các tham số
 * nhận được vào tệp nhật ký và thoát theo mã đọc từ tệp `<tên>.code`.
 */
function setup(t, { plan = '', config = {} } = {}) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-kiem-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const fakes = path.join(base, 'gia lap');
  fs.mkdirSync(fakes);
  for (const name of ['test', 'lint']) {
    fs.writeFileSync(path.join(fakes, `${name}.code`), '0');
    fs.writeFileSync(
      path.join(fakes, `${name}.mjs`),
      `import fs from 'node:fs';\nimport path from 'node:path';\nimport { fileURLToPath } from 'node:url';\nconst here = path.dirname(fileURLToPath(import.meta.url));\n` +
        `fs.writeFileSync(path.join(here, '${name}.log'), JSON.stringify({ cwd: process.cwd(), args: process.argv.slice(2) }));\n` +
        `console.log('dong dau cua ${name}');\nconsole.error('loi cuoi cua ${name}');\nprocess.exit(Number(fs.readFileSync(path.join(here, '${name}.code'), 'utf8')));\n`,
    );
  }
  const main = path.join(base, 'repo');
  fs.mkdirSync(path.join(main, 'src'), { recursive: true });
  fs.mkdirSync(path.join(main, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(main, 'src', 'a.mjs'), 'export function docCau() {}\n');
  fs.writeFileSync(path.join(main, '.gitignore'), 'node_modules\n');
  fs.writeFileSync(path.join(main, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', ...config }));
  git(main, 'init', '-q', '-b', 'main');
  git(main, 'add', '.');
  git(main, 'commit', '-q', '-m', 'init');
  fs.mkdirSync(path.join(main, 'node_modules'));
  const lot = path.join(base, 'repo-worktrees', FEATURE, 'lo');
  git(main, 'worktree', 'add', '-q', '-b', `lo/${FEATURE}`, lot, 'main');
  const batch = path.join(base, 'work', FEATURE, 'issues');
  fs.mkdirSync(batch, { recursive: true });
  fs.writeFileSync(path.join(batch, '01-viec-mot.md'), ticketText('01', plan));
  const r = cli(['nhan-ticket', batch, '--ticket', '1', '--checkout-chinh', main, '--thu-muc-lo', lot, '--gio', '1000']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const wt = path.join(base, 'repo-worktrees', FEATURE, '01');
  const fake = (name) => `"${process.execPath}" "${path.join(fakes, `${name}.mjs`)}"`;
  const setCode = (name, code) => fs.writeFileSync(path.join(fakes, `${name}.code`), String(code));
  const log = (name) => {
    const file = path.join(fakes, `${name}.log`);
    return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  };
  return { base, main, lot, batch, wt, fake, setCode, log };
}

function writeConfig(env, config) {
  fs.writeFileSync(path.join(env.main, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', ...config }));
}

function commitIn(dir, file, content) {
  fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  fs.writeFileSync(path.join(dir, file), content);
  git(dir, 'add', file);
  git(dir, 'commit', '-q', '-m', 'viec');
}

function nop(env, extra = ['--gio', '2000']) {
  return cli(['nop-ticket', env.batch, '--ticket', '1', '--checkout-chinh', env.main, '--thu-muc-lo', env.lot, ...extra]);
}

const timeline = (env) => JSON.parse(fs.readFileSync(path.join(env.batch, 'so-do-lo.json'), 'utf8'));
const lotHead = (env) => git(env.lot, 'rev-parse', `lo/${FEATURE}`);
const mainHead = (env) => git(env.main, 'rev-parse', 'main');

// ---------- Cấu hình ----------

test('cấu hình: ba trường mới mặc định trống; cấu hình cũ thiếu ba trường vẫn hợp lệ; sai kiểu thì lỗi nêu tên trường', () => {
  assert.equal(DEFAULTS.submitTestCommand, '');
  assert.equal(DEFAULTS.submitLintCommand, '');
  assert.deepEqual(DEFAULTS.generatedFilePatterns, []);
  for (const key of ['submitTestCommand', 'submitLintCommand', 'generatedFilePatterns']) assert.ok(KNOWN_KEYS.includes(key), key);
  const old = resolveConfig({ targetBranch: 'main' });
  assert.equal(old.ok, true);
  assert.deepEqual([old.config.submitTestCommand, old.config.submitLintCommand, old.config.generatedFilePatterns], ['', '', []]);
  for (const [key, bad] of [['submitTestCommand', 5], ['submitLintCommand', ['x']], ['generatedFilePatterns', 'a.log'], ['generatedFilePatterns', ['']], ['generatedFilePatterns', [1]]]) {
    const r = resolveConfig({ targetBranch: 'main', [key]: bad });
    assert.equal(r.ok, false, `${key}=${JSON.stringify(bad)}`);
    assert.ok(r.errors.some((e) => e.field === key), `${key}: ${JSON.stringify(r.errors)}`);
  }
});

test('công cụ cấu hình: show hiện ba trường (mặc định trống), write --set ghi được cả ba', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-cfg3-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, '.claude'));
  fs.writeFileSync(path.join(root, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main' }));
  const run = (args) => spawnSync(process.execPath, [CONFIG_CLI, ...args], { cwd: root, encoding: 'utf8' });
  const shown = JSON.parse(run(['show', '--json']).stdout);
  assert.deepEqual([shown.submitTestCommand, shown.submitLintCommand, shown.generatedFilePatterns], ['', '', []]);
  const w = run(['write', '--set', 'submitTestCommand=npx vitest run', '--set', 'submitLintCommand=npx eslint', '--set', 'generatedFilePatterns=["*.tsbuildinfo","dist/"]']);
  assert.equal(w.status, 0, w.stderr);
  const saved = JSON.parse(fs.readFileSync(path.join(root, '.claude', 'ticket-flow.json'), 'utf8'));
  assert.equal(saved.submitTestCommand, 'npx vitest run');
  assert.equal(saved.submitLintCommand, 'npx eslint');
  assert.deepEqual(saved.generatedFilePatterns, ['*.tsbuildinfo', 'dist/']);
  assert.match(run(['show']).stdout, /^generatedFilePatterns: \["\*\.tsbuildinfo","dist\/"\]$/m);
});

test('splitCommand và matchesAny: nháy gom một tham số; mẫu không có "/" khớp theo tên ở mọi cấp', () => {
  assert.deepEqual(splitCommand('node "a b/x.mjs" --k=\'v w\''), ['node', 'a b/x.mjs', '--k=v w']);
  assert.deepEqual(splitCommand('   '), []);
  assert.equal(splitCommand('node "x'), null);
  assert.equal(matchesAny(['*.log'], 'a/b/c.log'), true);
  assert.equal(matchesAny(['*.log'], 'a/b/c.txt'), false);
  assert.equal(matchesAny(['dist/'], 'dist/x/y.js'), true);
  assert.equal(matchesAny(['dist/'], 'src/dist.js'), false);
  assert.equal(matchesAny(['gen/*.js'], 'gen/a.js'), true);
  assert.equal(matchesAny(['gen/*.js'], 'gen/sub/a.js'), false);
  assert.equal(matchesAny([], 'a.log'), false);
});

// ---------- Kiểm khi nộp ----------

test('test xanh và lint xanh: chạy đúng một lần mỗi lệnh, đúng danh sách tệp (test của kế hoạch và vùng ảnh hưởng; tệp đổi của ticket), trong worktree; ticket gộp', (t) => {
  const env = setup(t, { plan: PLAN(['test/a.test.mjs'], ['test/b.test.mjs']) });
  writeConfig(env, { submitTestCommand: env.fake('test'), submitLintCommand: env.fake('lint') });
  commitIn(env.wt, 'test/a.test.mjs', 'x\n');
  commitIn(env.wt, 'test/b.test.mjs', 'y\n');
  commitIn(env.wt, 'src/moi.mjs', 'z\n');
  const r = nop(env);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const out = JSON.parse(cli(['nop-ticket', env.batch, '--ticket', '1', '--checkout-chinh', env.main, '--thu-muc-lo', env.lot, '--json']).stdout);
  assert.equal(out.alreadyMerged, true);
  const testRun = env.log('test');
  assert.deepEqual(testRun.args, ['test/a.test.mjs', 'test/b.test.mjs']);
  assert.equal(fs.realpathSync(testRun.cwd), fs.realpathSync(env.wt));
  assert.deepEqual(env.log('lint').args.sort(), ['src/moi.mjs', 'test/a.test.mjs', 'test/b.test.mjs']);
  assert.notEqual(lotHead(env), mainHead(env));
  assert.match(r.stdout, /Đã gộp ticket 01/);
});

test('lệnh test thoát khác 0: kiểm khi nộp đỏ, thoát 8, in phần cuối đầu ra, không gộp, ghi đúng một lần trượt loại test; sửa xong nộp lại thì gộp', (t) => {
  const env = setup(t, { plan: PLAN(['test/a.test.mjs']) });
  writeConfig(env, { submitTestCommand: env.fake('test'), submitLintCommand: env.fake('lint') });
  commitIn(env.wt, 'test/a.test.mjs', 'x\n');
  const before = lotHead(env);
  env.setCode('test', 1);
  const r = nop(env);
  assert.equal(r.code, 8, r.stdout + r.stderr);
  assert.match(r.stdout, /kiểm khi nộp đỏ ở phần test/);
  assert.match(r.stdout, /loi cuoi cua test/);
  assert.equal(lotHead(env), before);
  assert.equal(env.log('lint'), null, 'lint không chạy khi test đã đỏ');
  const failures = timeline(env).tickets[1].failures;
  assert.equal(failures.length, 1);
  assert.equal(failures[0].kind, 'test');
  env.setCode('test', 0);
  const again = nop(env, ['--gio', '2100']);
  assert.equal(again.code, 0, again.stdout + again.stderr);
  assert.notEqual(lotHead(env), before);
  assert.equal(timeline(env).tickets[1].failures.length, 1);
});

test('lệnh lint thoát khác 0: đỏ, đầu ra nêu phần lint, mã thoát 8, một lần trượt loại test', (t) => {
  const env = setup(t, { plan: PLAN(['test/a.test.mjs']) });
  writeConfig(env, { submitTestCommand: env.fake('test'), submitLintCommand: env.fake('lint') });
  commitIn(env.wt, 'test/a.test.mjs', 'x\n');
  env.setCode('lint', 3);
  const r = nop(env);
  assert.equal(r.code, 8, r.stdout + r.stderr);
  assert.match(r.stdout, /phần lint/);
  assert.match(r.stdout, /loi cuoi cua lint/);
  assert.deepEqual(timeline(env).tickets[1].failures.map((f) => f.kind), ['test']);
});

test('lệnh khai trong cấu hình không chạy được: đỏ kèm thông báo lệnh không chạy được, không coi là xanh', (t) => {
  const env = setup(t, { plan: PLAN(['test/a.test.mjs']) });
  writeConfig(env, { submitTestCommand: path.join(env.base, 'khong-co-chuong-trinh-nay') });
  commitIn(env.wt, 'test/a.test.mjs', 'x\n');
  const before = lotHead(env);
  const r = nop(env);
  assert.equal(r.code, 8, r.stdout + r.stderr);
  assert.match(r.stdout, /không chạy được/);
  assert.equal(lotHead(env), before);
  assert.equal(timeline(env).tickets[1].failures.length, 1);
});

test('tệp test kê trong ticket không có trong worktree: đỏ, nêu tên tệp thiếu, lệnh test không chạy', (t) => {
  const env = setup(t, { plan: PLAN(['test/thieu.test.mjs']), config: {} });
  writeConfig(env, { submitTestCommand: env.fake('test') });
  commitIn(env.wt, 'src/moi.mjs', 'z\n');
  const r = nop(env);
  assert.equal(r.code, 8, r.stdout + r.stderr);
  assert.match(r.stdout, /test\/thieu\.test\.mjs/);
  assert.equal(env.log('test'), null);
  assert.equal(timeline(env).tickets[1].failures.length, 1);
});

test('tệp test kê trong ticket có đường dẫn thoát ngoài worktree: từ chối tệp đó, đỏ, lệnh test không chạy', (t) => {
  const env = setup(t, { plan: PLAN(['../ngoai.test.mjs']) });
  writeConfig(env, { submitTestCommand: env.fake('test') });
  commitIn(env.wt, 'src/moi.mjs', 'z\n');
  fs.writeFileSync(path.join(path.dirname(env.wt), 'ngoai.test.mjs'), 'x\n'); // tồn tại ngoài worktree: vẫn bị từ chối
  const r = nop(env);
  assert.equal(r.code, 8, r.stdout + r.stderr);
  assert.match(r.stdout, /thoát ngoài worktree/);
  assert.match(r.stdout, /\.\.\/ngoai\.test\.mjs/);
  assert.equal(env.log('test'), null);
});

test('trường lệnh test trống: bỏ phần test, kết quả ghi không kiểm test, ticket vẫn gộp; lint vẫn chạy', (t) => {
  const env = setup(t, { plan: PLAN(['test/a.test.mjs']) });
  writeConfig(env, { submitLintCommand: env.fake('lint') });
  commitIn(env.wt, 'test/a.test.mjs', 'x\n');
  const r = nop(env);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /không kiểm test khi nộp/);
  assert.equal(env.log('test'), null);
  assert.deepEqual(env.log('lint').args, ['test/a.test.mjs']);
  assert.deepEqual(timeline(env).tickets[1].failures ?? [], []);
  assert.notEqual(lotHead(env), mainHead(env));
});

test('ticket không kê tệp test nào: bỏ phần test, ghi rõ lý do, vẫn gộp (dạng --chi-kiem cũng ghi và không gộp)', (t) => {
  const env = setup(t, { plan: '' });
  writeConfig(env, { submitTestCommand: env.fake('test') });
  commitIn(env.wt, 'src/moi.mjs', 'z\n');
  const only = nop(env, ['--chi-kiem']);
  assert.equal(only.code, 0, only.stdout + only.stderr);
  assert.match(only.stdout, /không kiểm test khi nộp: ticket không kê tệp test nào/);
  assert.equal(lotHead(env), mainHead(env));
  const r = nop(env);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(env.log('test'), null);
  assert.notEqual(lotHead(env), mainHead(env));
});

test('tên tệp có dấu cách và ký tự đặc biệt của shell được truyền nguyên vẹn như một tham số', (t) => {
  // Tệp test kê trong ticket không chứa khoảng trắng (mục kế hoạch tách theo khoảng trắng); tên có dấu cách đi qua danh sách tệp đã đổi của lint.
  const odd = 'test/a$(x)&y;*.test.mjs';
  const spaced = 'src/co dau cach.mjs';
  const env = setup(t, { plan: PLAN([odd]) });
  writeConfig(env, { submitTestCommand: env.fake('test'), submitLintCommand: env.fake('lint') });
  commitIn(env.wt, odd, 'x\n');
  commitIn(env.wt, spaced, 'y\n');
  const r = nop(env);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(env.log('test').args, [odd]);
  assert.deepEqual(env.log('lint').args.sort(), [spaced, odd]);
});

test('dạng --chi-kiem: kiểm đỏ thoát 8 nhưng không ghi lần trượt, không gộp', (t) => {
  const env = setup(t, { plan: PLAN(['test/a.test.mjs']) });
  writeConfig(env, { submitTestCommand: env.fake('test') });
  commitIn(env.wt, 'test/a.test.mjs', 'x\n');
  env.setCode('test', 1);
  const r = nop(env, ['--chi-kiem']);
  assert.equal(r.code, 8, r.stdout + r.stderr);
  assert.equal(fs.existsSync(path.join(env.batch, 'so-do-lo.json')) ? (timeline(env).tickets[1].failures ?? []).length : 0, 0);
  assert.equal(lotHead(env), mainHead(env));
});

test('thời gian kiểm khi nộp nằm trong chặng thực hiện: chặng đóng ở giờ lấy sau khi kiểm xong', (t) => {
  const env = setup(t, { plan: PLAN(['test/a.test.mjs']) });
  const slow = path.join(env.base, 'cham.mjs');
  fs.writeFileSync(slow, 'const end = Date.now() + 2100;\nwhile (Date.now() < end) {}\n');
  writeConfig(env, { submitTestCommand: `${process.execPath} ${slow}` });
  commitIn(env.wt, 'test/a.test.mjs', 'x\n');
  const nowS = Math.floor(Date.now() / 1000);
  const r = nop(env, []);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const [span] = timeline(env).tickets[1].phases.implement;
  assert.ok(span.end >= nowS + 2, `chặng đóng sớm hơn lúc kiểm xong: ${JSON.stringify(span)}`);
});

// ---------- Tệp do hook sinh ----------

test('worktree chỉ bẩn vì tệp khớp mẫu máy sinh (đã theo dõi sửa, chưa theo dõi mới): trả về như cũ rồi đi tiếp; dạng --chi-kiem báo đủ điều kiện', (t) => {
  const env = setup(t, { config: { generatedFilePatterns: ['*.gen', 'out/'] } });
  commitIn(env.wt, 'rac.gen', 'goc\n');
  fs.writeFileSync(path.join(env.wt, 'rac.gen'), 'hook sua\n');
  fs.mkdirSync(path.join(env.wt, 'out', 'sub'), { recursive: true });
  fs.writeFileSync(path.join(env.wt, 'out', 'sub', 'x.js'), 'moi\n');
  fs.writeFileSync(path.join(env.wt, 'a.gen'), 'moi\n');
  const r = nop(env, ['--chi-kiem']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(fs.readFileSync(path.join(env.wt, 'rac.gen'), 'utf8'), 'goc\n');
  assert.equal(fs.existsSync(path.join(env.wt, 'out')), false);
  assert.equal(fs.existsSync(path.join(env.wt, 'a.gen')), false);
  assert.equal(git(env.wt, 'status', '--porcelain'), '');
});

test('worktree bẩn vì tệp khớp mẫu và một tệp khác: từ chối thoát 5 nêu tên tệp khác, không trả lại gì', (t) => {
  const env = setup(t, { config: { generatedFilePatterns: ['*.gen'] } });
  commitIn(env.wt, 'rac.gen', 'goc\n');
  fs.writeFileSync(path.join(env.wt, 'rac.gen'), 'hook sua\n');
  fs.writeFileSync(path.join(env.wt, 'that.txt'), 'viec dang do\n');
  const r = nop(env);
  assert.equal(r.code, 5, r.stdout + r.stderr);
  assert.match(r.stdout, /that\.txt/);
  assert.equal(fs.readFileSync(path.join(env.wt, 'rac.gen'), 'utf8'), 'hook sua\n');
  assert.equal(fs.existsSync(path.join(env.wt, 'that.txt')), true);
});

test('danh sách mẫu trống: hành vi như hiện nay (tệp bẩn dù tên giống tệp sinh vẫn bị từ chối, không trả lại)', (t) => {
  const env = setup(t);
  commitIn(env.wt, 'rac.gen', 'goc\n');
  fs.writeFileSync(path.join(env.wt, 'rac.gen'), 'hook sua\n');
  const r = nop(env);
  assert.equal(r.code, 5, r.stdout + r.stderr);
  assert.match(r.stdout, /rac\.gen/);
  assert.equal(fs.readFileSync(path.join(env.wt, 'rac.gen'), 'utf8'), 'hook sua\n');
});

test('nộp lặp ticket đã gộp: báo đã gộp từ trước, thoát 0, không chạy lại kiểm', (t) => {
  const env = setup(t, { plan: PLAN(['test/a.test.mjs']) });
  writeConfig(env, { submitTestCommand: env.fake('test') });
  commitIn(env.wt, 'test/a.test.mjs', 'x\n');
  assert.equal(nop(env).code, 0);
  fs.rmSync(path.join(env.base, 'gia lap', 'test.log'), { force: true });
  env.setCode('test', 1);
  const r = nop(env, ['--gio', '3000']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /đã gộp từ trước/);
  assert.equal(env.log('test'), null);
});
