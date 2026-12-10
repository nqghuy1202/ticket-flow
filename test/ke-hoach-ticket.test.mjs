// Ba mục mới của ticket (Kế hoạch thực hiện, Vùng ảnh hưởng, Mẫu thật đã xem): đọc, kiểm lô, kiểm với code ở lệnh kiem-su-kien và nhan-ticket.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { parseTicket } from '../lib/tickets/ticket.mjs';
import { readBatch } from '../lib/tickets/batch.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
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

const PLAN = [
  '- `src/a.mjs`: `docCau`',
  '- `src/moi.mjs` (tạo mới): đọc cấu trúc',
  '- `test/a.test.mjs`: đầu vào `x`, kết quả `y`',
  '- Commit lúc lập: 9a48881',
].join('\n');
const IMPACT = [
  '- `src/b.mjs`: `goiA` — phải sửa theo',
  '- `src/c.mjs`: `goiB` — phải giữ (test: `test/c.test.mjs`)',
  '- Cách tìm: grep -rn "docCau" src',
].join('\n');
const SAMPLES = '- cấu trúc tệp `x.json` đã xem';

/** Ticket logic số 01; mỗi mục mới là chuỗi (đề mục kèm nội dung), hoặc null để bỏ mục. */
function ticketText({ kind = 'logic', status = 'ready-for-agent', plan = PLAN, impact = IMPACT, samples = SAMPLES } = {}) {
  const sec = (title, body) => (body === null ? '' : `\n## ${title}\n\n${body}\n`);
  return (
    `# 01: Việc\n\n**What to build:** x\n\n**Blocked by:** None\n\n**Status:** ${status}\n\n**Vùng chạm:** a\n\n**Loại việc:** ${kind}\n` +
    sec('Ca hỏng', '| Ca | Kết quả |\n| --- | --- |\n| a | b |') +
    sec('Ví dụ đã chốt', '- không có quy tắc có đơn vị') +
    sec('Sự kiện đã kiểm', '- `src/a.mjs`: `docCau`\n- Commit lúc kiểm: 9a48881') +
    sec('Kế hoạch thực hiện', plan) +
    sec('Vùng ảnh hưởng', impact) +
    sec('Mẫu thật đã xem', samples) +
    '\n- [ ] một tiêu chí\n'
  );
}

const batchOf = (opts) => readBatch([{ name: '01-viec.md', content: ticketText(opts) }]);
const codes = (list) => list.map((e) => e.code);

test('đọc ba mục mới: tệp và ký hiệu phải sửa, tệp tạo mới, tệp test, vùng ảnh hưởng kèm nhãn và test, mẫu thật', () => {
  const { ticket } = parseTicket('01-viec.md', ticketText());
  assert.deepEqual(ticket.plan.edits.map((e) => [e.file, e.symbols]), [['src/a.mjs', ['docCau']]]);
  assert.deepEqual(ticket.plan.creates.map((c) => c.file), ['src/moi.mjs']);
  assert.deepEqual(ticket.plan.testFiles, ['test/a.test.mjs']);
  assert.equal(ticket.plan.commit, '9a48881');
  assert.deepEqual(
    ticket.impact.entries.map((e) => [e.file, e.symbols, e.label, e.tests]),
    [
      ['src/b.mjs', ['goiA'], 'phai-sua-theo', []],
      ['src/c.mjs', ['goiB'], 'phai-giu', ['test/c.test.mjs']],
    ],
  );
  assert.deepEqual(ticket.impact.testFiles, ['test/c.test.mjs']);
  assert.match(ticket.impact.search, /grep -rn/);
  assert.deepEqual(ticket.realSamples, ['cấu trúc tệp `x.json` đã xem']);
});

test('ticket không có ba mục: các trường là null', () => {
  const { ticket } = parseTicket('01-viec.md', ticketText({ plan: null, impact: null, samples: null }));
  assert.equal(ticket.plan, null);
  assert.equal(ticket.impact, null);
  assert.equal(ticket.realSamples, null);
});

test('ticket đủ ba mục: không lỗi, không cảnh báo mới', () => {
  const b = batchOf();
  assert.deepEqual(b.errors, []);
  assert.deepEqual(codes(b.warnings), []);
});

test('thiếu kế hoạch, thiếu vùng ảnh hưởng, "chưa có mẫu thật": cảnh báo, lô vẫn hợp lệ', () => {
  const b = batchOf({ plan: null, impact: null, samples: '- chưa có mẫu thật' });
  assert.equal(b.ok, true, JSON.stringify(b.errors));
  assert.deepEqual(codes(b.warnings).sort(), ['chua-co-mau-that', 'thieu-ke-hoach', 'thieu-vung-anh-huong']);
});

test('mục kế hoạch hoặc vùng ảnh hưởng có đề mục nhưng rỗng: cảnh báo như thiếu, không lỗi', () => {
  const b = batchOf({ plan: '', impact: '' });
  assert.equal(b.ok, true, JSON.stringify(b.errors));
  assert.deepEqual(codes(b.warnings).sort(), ['thieu-ke-hoach', 'thieu-vung-anh-huong']);
});

test('vùng ảnh hưởng chỉ có "không có nơi gọi nào" và "Cách tìm": hợp lệ', () => {
  const b = batchOf({ impact: '- không có nơi gọi nào\n- Cách tìm: grep -rn "x" src' });
  assert.deepEqual(b.errors, []);
  assert.deepEqual(codes(b.warnings), []);
});

test('ticket loại tài liệu không có ba mục: không cảnh báo', () => {
  const content = '# 01: Việc\n\n**What to build:** x\n\n**Status:** ready-for-agent\n\n**Vùng chạm:** a\n\n**Loại việc:** tài liệu\n\n- [ ] một tiêu chí\n';
  const b = readBatch([{ name: '01-viec.md', content }]);
  assert.deepEqual(b.errors, []);
  assert.deepEqual(b.warnings, []);
});

test('ticket đã đạt, hỏng hay bị chặn không bị xét cảnh báo hay lỗi', () => {
  for (const status of ['dat', 'hong', 'bi-chan']) {
    const b = batchOf({ status, plan: '- `src/a.mjs`: `docCau`', impact: '- `src/c.mjs`: `x` — phải giữ', samples: '- chưa có mẫu thật' });
    assert.deepEqual(b.errors, [], status);
    assert.deepEqual(codes(b.warnings), [], status);
  }
});

test('kế hoạch thiếu commit lúc lập: lỗi lô nêu số ticket', () => {
  const b = batchOf({ plan: PLAN.replace('- Commit lúc lập: 9a48881', '') });
  assert.deepEqual(codes(b.errors), ['ke-hoach-thieu-commit']);
  assert.match(b.errors[0].message, /ticket 01/);
});

test('dòng "phải giữ" không kèm test: lỗi lô nêu số ticket và dòng', () => {
  const b = batchOf({ impact: IMPACT.replace(' (test: `test/c.test.mjs`)', '') });
  assert.deepEqual(codes(b.errors), ['phai-giu-thieu-test']);
  assert.match(b.errors[0].message, /ticket 01/);
  assert.equal(typeof b.errors[0].line, 'number');
  assert.match(ticketText({ impact: IMPACT.replace(' (test: `test/c.test.mjs`)', '') }).split('\n')[b.errors[0].line - 1], /phải giữ/);
});

test('vùng ảnh hưởng có dòng nhưng thiếu "Cách tìm": lỗi lô', () => {
  const b = batchOf({ impact: '- `src/b.mjs`: `goiA` — phải sửa theo' });
  assert.deepEqual(codes(b.errors), ['vung-thieu-cach-tim']);
  assert.match(b.errors[0].message, /ticket 01/);
});

test('lệnh kiem của lô: cảnh báo thoát 0, lỗi thoát 1', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-kh-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const kiem = () => spawnSync(process.execPath, [CLI, 'kiem', dir], { cwd: os.tmpdir(), env: GIT_ENV, encoding: 'utf8' });
  fs.writeFileSync(path.join(dir, '01-viec.md'), ticketText({ plan: null, impact: null }));
  const warn = kiem();
  assert.equal(warn.status, 0, warn.stdout + warn.stderr);
  assert.match(warn.stdout, /Kế hoạch thực hiện/);
  fs.writeFileSync(path.join(dir, '01-viec.md'), ticketText({ plan: PLAN.replace('- Commit lúc lập: 9a48881', '') }));
  const bad = kiem();
  assert.equal(bad.status, 1, bad.stdout + bad.stderr);
});

/** Repo tạm (không cần git) với ticket có kế hoạch cho trước; chạy kiem-su-kien. */
function kiemSuKien(t, plan, files = { 'src/a.mjs': 'export function docCau() {}\n' }) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-kh-'));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(repo, name)), { recursive: true });
    fs.writeFileSync(path.join(repo, name), content);
  }
  const ticketFile = path.join(repo, '01-viec.md');
  fs.writeFileSync(ticketFile, ticketText({ plan }));
  const r = spawnSync(process.execPath, [CLI, 'kiem-su-kien', ticketFile, '--repo', repo, '--json'], { cwd: os.tmpdir(), env: GIT_ENV, encoding: 'utf8' });
  return { code: r.status, json: JSON.parse(r.stdout) };
}

test('kiem-su-kien: kế hoạch khớp thì thoát 0', (t) => {
  const r = kiemSuKien(t, PLAN);
  assert.equal(r.code, 0, JSON.stringify(r.json));
});

test('kiem-su-kien: kế hoạch lệch (tệp thiếu, ký hiệu thiếu, tạo mới đã có, đường dẫn ngoài repo) báo từng dòng và thoát 1', (t) => {
  const plan = [
    '- `src/khong-co.mjs`: `x`',
    '- `src/a.mjs`: `docCau`, `thieuKyHieu`',
    '- `src/a.mjs` (tạo mới): x',
    '- `../ngoai.mjs`: `y`',
    '- `/etc/hosts`: `z`',
    '- Commit lúc lập: 9a48881',
  ].join('\n');
  const r = kiemSuKien(t, plan);
  assert.equal(r.code, 1);
  const byCode = Object.fromEntries(r.json.mismatches.map((m) => [`${m.file}|${m.symbol ?? ''}`, m.code]));
  assert.equal(byCode['src/khong-co.mjs|'], 'khong-co-tep');
  assert.equal(byCode['src/a.mjs|thieuKyHieu'], 'thieu-ky-hieu');
  assert.equal(byCode['src/a.mjs|'], 'da-co-tep');
  assert.equal(byCode['../ngoai.mjs|'], 'ngoai-repo');
  assert.equal(byCode['/etc/hosts|'], 'ngoai-repo');
});

// ---- nhan-ticket ----
function git(cwd, ...args) {
  const r = spawnSync('git', ['-C', cwd, ...args], { env: GIT_ENV, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

function setupNhan(t, plan) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-khn-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const main = path.join(base, 'repo');
  fs.mkdirSync(path.join(main, 'src'), { recursive: true });
  fs.writeFileSync(path.join(main, 'src', 'a.mjs'), 'export function docCau() {}\n');
  fs.writeFileSync(path.join(main, '.gitignore'), 'node_modules\n');
  git(main, 'init', '-q', '-b', 'main');
  git(main, 'add', '.');
  git(main, 'commit', '-q', '-m', 'init');
  fs.mkdirSync(path.join(main, 'node_modules'));
  const lot = path.join(base, 'repo-worktrees', FEATURE, 'lo');
  git(main, 'worktree', 'add', '-q', '-b', `lo/${FEATURE}`, lot, 'main');
  const batch = path.join(base, 'work', FEATURE, 'issues');
  fs.mkdirSync(batch, { recursive: true });
  const file = path.join(batch, '01-viec.md');
  fs.writeFileSync(file, ticketText({ plan }));
  return { base, main, lot, batch, file };
}

const nhan = (env) =>
  spawnSync(process.execPath, [CLI, 'nhan-ticket', env.batch, '--ticket', '1', '--checkout-chinh', env.main, '--thu-muc-lo', env.lot, '--gio', '1000'], {
    cwd: os.tmpdir(),
    env: GIT_ENV,
    encoding: 'utf8',
  });

test('nhan-ticket: kế hoạch lệch ghi cần người kèm dòng lệch, không tạo worktree, thoát 3; sửa cho khớp rồi nhận được', (t) => {
  const env = setupNhan(t, PLAN.replace('`docCau`', '`khongCoHam`'));
  const worktrees = git(env.main, 'worktree', 'list', '--porcelain');
  const r = nhan(env);
  assert.equal(r.status, 3, r.stdout + r.stderr);
  assert.match(r.stdout, /khongCoHam/);
  assert.equal(git(env.main, 'worktree', 'list', '--porcelain'), worktrees);
  assert.equal(fs.existsSync(path.join(env.base, 'repo-worktrees', FEATURE, '01')), false);
  const text = fs.readFileSync(env.file, 'utf8');
  assert.match(text, /Trạng thái: can-nguoi/);
  assert.match(text, /khongCoHam/);

  fs.writeFileSync(env.file, ticketText({ plan: PLAN }));
  const again = nhan(env);
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.ok(fs.existsSync(path.join(env.base, 'repo-worktrees', FEATURE, '01')));
  assert.match(fs.readFileSync(env.file, 'utf8'), /Trạng thái: dang-chay/);
});

test('nhan-ticket: tệp tạo mới đã có hoặc đường dẫn ngoài repo là lệch, thoát 3, không tạo worktree', (t) => {
  for (const line of ['- `src/a.mjs` (tạo mới): x', '- `../x.mjs`: `y`']) {
    const env = setupNhan(t, `${PLAN}\n${line}`);
    const r = nhan(env);
    assert.equal(r.status, 3, `${line}: ${r.stdout}${r.stderr}`);
    assert.equal(fs.existsSync(path.join(env.base, 'repo-worktrees', FEATURE, '01')), false, line);
  }
});

test('nhan-ticket: ticket không có kế hoạch vẫn được nhận như trước', (t) => {
  const env = setupNhan(t, null);
  const r = nhan(env);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
