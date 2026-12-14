// Tệp đổi ngoài kế hoạch: hàm thuần `filesOutsidePlan`, lệnh `nop-ticket` ghi danh sách (không chặn nộp), lời giao review in đúng danh sách.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { filesOutsidePlan } from '../lib/tickets/plan.mjs';
import { parseTicket } from '../lib/tickets/index.mjs';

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

function git(cwd, ...args) {
  const r = spawnSync('git', ['-C', cwd, ...args], { env: GIT_ENV, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

function cli(args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env: GIT_ENV, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const PLANNED = (n) =>
  [
    `# ${n}: Việc ${n}`, '', '**What to build:** x', '', '**Blocked by:** None', '', '**Status:** ready-for-agent', '', '**Loại việc:** logic', '',
    '## Sự kiện đã kiểm', '', '- `src/a.mjs`: `docCau`', '',
    '## Kế hoạch thực hiện', '', '- `src/a.mjs`: `docCau`', '- `test/a.test.mjs` (tạo mới): đầu vào x, kết quả y', '',
    '## Vùng ảnh hưởng', '', '- `src/b.mjs`: `ham` — phải giữ (test: `test/b.test.mjs`)', '- Cách tìm: grep -rn "docCau" src', '',
    '- [ ] một tiêu chí', '',
  ].join('\n');

const DOC = (n) => `# ${n}: Tài liệu ${n}\n\n**What to build:** x\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n**Loại việc:** tài liệu\n\n- [ ] một tiêu chí\n`;

test('hàm thuần: tệp trong kế hoạch và tệp test trong vùng ảnh hưởng không tính, chỉ tệp lạ', () => {
  const { ticket } = parseTicket('01-a.md', PLANNED('01'));
  const r = filesOutsidePlan(['src/a.mjs', 'test/a.test.mjs', 'test/b.test.mjs', 'src/b.mjs', 'src/la.mjs', './src/la.mjs'], ticket);
  assert.equal(r.counted, true);
  assert.deepEqual(r.files, ['src/la.mjs']);
});

test('hàm thuần: ticket loại tài liệu không tính, danh sách rỗng kèm ghi chú; ticket không có kế hoạch cũng không tính', () => {
  const { ticket } = parseTicket('01-a.md', DOC('01'));
  const r = filesOutsidePlan(['docs/x.md', 'src/la.mjs'], ticket);
  assert.equal(r.counted, false);
  assert.deepEqual(r.files, []);
  assert.match(r.note, /tài liệu: không tính/);
  const old = parseTicket('01-a.md', DOC('01').replace('**Loại việc:** tài liệu\n\n', '')).ticket;
  assert.equal(filesOutsidePlan(['src/la.mjs'], old).counted, false);
});

/** Repo git tạm: checkout chính, worktree lô, ticket 01 có kế hoạch và 02 loại tài liệu, đã nhận. */
function setup(t) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-ngoai-kh-')));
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
  fs.writeFileSync(path.join(batch, '01-viec-mot.md'), PLANNED('01'));
  fs.writeFileSync(path.join(batch, '02-viec-hai.md'), DOC('02'));
  for (const n of ['1', '2']) {
    const r = cli(['nhan-ticket', batch, '--ticket', n, '--checkout-chinh', main, '--thu-muc-lo', lot, '--gio', '1000']);
    assert.equal(r.code, 0, r.stdout + r.stderr);
  }
  const wt = (n) => path.join(base, 'repo-worktrees', FEATURE, String(n).padStart(2, '0'));
  return { base, main, lot, batch, wt };
}

function commitFiles(dir, files) {
  for (const f of files) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), `${f}\n`);
  }
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'viec');
}

const nop = (env, n, ...extra) => cli(['nop-ticket', env.batch, '--ticket', n, '--checkout-chinh', env.main, '--thu-muc-lo', env.lot, '--gio', '2000', ...extra]);

test('nop-ticket --chi-kiem: tệp đổi ngoài kế hoạch được ghi, nêu số lượng, thoát 0; lời giao review in đúng tệp đó', (t) => {
  const env = setup(t);
  commitFiles(env.wt(1), ['src/a.mjs', 'test/a.test.mjs', 'test/b.test.mjs', 'src/tep-la.mjs']);
  const r = nop(env, '1', '--chi-kiem');
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Tệp đổi ngoài kế hoạch: 1 \(src\/tep-la\.mjs\)/);
  const saved = JSON.parse(fs.readFileSync(path.join(env.batch, 'ngoai-ke-hoach', '01.json'), 'utf8'));
  assert.deepEqual(saved.files, ['src/tep-la.mjs']);
  const review = cli(['giao-viec', path.join(env.batch, '01-viec-mot.md'), '--dang', 'review', '--worktree', env.wt(1), '--nhanh-lo', `lo/${FEATURE}`, '--nhanh-ticket', `ticket/${FEATURE}/01`]);
  assert.equal(review.code, 0, review.stderr);
  const block = review.stdout.slice(review.stdout.indexOf('## Tệp đổi ngoài kế hoạch'));
  assert.ok(block.startsWith('## Tệp đổi ngoài kế hoạch'), 'có khối');
  assert.match(block, /- src\/tep-la\.mjs/);
  assert.ok(!/- src\/a\.mjs/.test(block.split('## Cấu hình')[0]), 'tệp trong kế hoạch không có trong khối');
  assert.match(block, /không phục vụ tiêu chí nào của ticket thì kết luận TRƯỢT/);
  const lo = cli(['giao-viec-lo', env.batch, '--worktree', env.lot, '--nhanh-lo', `lo/${FEATURE}`, '--nhanh-dich', 'main']);
  assert.equal(lo.code, 0, lo.stderr);
  assert.match(lo.stdout, /## Tệp đổi ngoài kế hoạch[\s\S]*- \[ticket 01\] src\/tep-la\.mjs/);
});

test('nop-ticket thật (không --chi-kiem): vẫn gộp dù có tệp ngoài kế hoạch, ghi danh sách mới đè danh sách cũ', (t) => {
  const env = setup(t);
  commitFiles(env.wt(1), ['src/tep-la.mjs']);
  assert.equal(nop(env, '1', '--chi-kiem').code, 0);
  commitFiles(env.wt(1), ['src/tep-la-hai.mjs']);
  const r = nop(env, '1');
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Đã gộp/);
  assert.match(r.stdout, /Tệp đổi ngoài kế hoạch: 2/);
  const saved = JSON.parse(fs.readFileSync(path.join(env.batch, 'ngoai-ke-hoach', '01.json'), 'utf8'));
  assert.deepEqual(saved.files.sort(), ['src/tep-la-hai.mjs', 'src/tep-la.mjs']);
});

test('ticket loại tài liệu: nộp không tính danh sách, lời giao review không có khối', (t) => {
  const env = setup(t);
  commitFiles(env.wt(2), ['docs/x.md', 'src/lung-tung.mjs']);
  const r = nop(env, '2', '--chi-kiem');
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Tệp đổi ngoài kế hoạch: không tính/);
  const review = cli(['giao-viec', path.join(env.batch, '02-viec-hai.md'), '--dang', 'review', '--worktree', env.wt(2), '--nhanh-lo', `lo/${FEATURE}`, '--nhanh-ticket', `ticket/${FEATURE}/02`]);
  assert.equal(review.code, 0, review.stderr);
  assert.ok(!review.stdout.includes('## Tệp đổi ngoài kế hoạch'));
});

test('chưa nộp lần nào: lời giao review không có khối tệp ngoài kế hoạch', (t) => {
  const env = setup(t);
  const review = cli(['giao-viec', path.join(env.batch, '01-viec-mot.md'), '--dang', 'review', '--worktree', env.wt(1), '--nhanh-lo', `lo/${FEATURE}`, '--nhanh-ticket', `ticket/${FEATURE}/01`]);
  assert.equal(review.code, 0, review.stderr);
  assert.ok(!review.stdout.includes('## Tệp đổi ngoài kế hoạch'));
});

test('nhan-ticket --ra-tep: lời giao vào tệp, đầu ra chuẩn gọn', (t) => {
  const env = setup(t);
  const r = cli(['nhan-ticket', env.batch, '--ticket', '1', '--checkout-chinh', env.main, '--thu-muc-lo', env.lot, '--gio', '1000', '--ra-tep']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.ok(r.stdout.trimEnd().split('\n').length <= 6);
  const file = path.join(env.batch, 'loi-giao', '01-thuc-hien.md');
  assert.ok(r.stdout.includes(file));
  assert.ok(fs.readFileSync(file, 'utf8').includes(path.join(env.batch, 'bao-cao', '01-thuc-hien.md')));
});
