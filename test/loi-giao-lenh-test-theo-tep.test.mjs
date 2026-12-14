// Lời giao in sẵn lệnh test theo tệp của ticket, lời dặn không chạy lệnh nặng cho agent review, và lời dặn gom thay đổi khi hook nặng.
// Chạy lệnh con `giao-viec` và `giao-viec-lo` của `bin/tf-lo.mjs` trên repo tạm; không mạng, không git, không đồng hồ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const WORKTREE = '/tmp/lg-tep/lo-thu/03';
const HOOK = { commitHook: true, hookChecks: ['npm run lint', 'npm run typecheck', 'npm test'] };

const ticketText = (withTests) =>
  [
    '# 03: Việc thử',
    '',
    '**What to build:** Làm thử.',
    '',
    '**Blocked by:** None',
    '',
    '**Status:** ready-for-agent',
    '',
    '**Vùng chạm:** Lô ticket',
    '',
    ...(withTests ? ['## Kế hoạch thực hiện', '', '- `lib/a.mjs`: `ham`', '- `test/mot.test.mjs` (tạo mới): đầu vào x, kết quả y', '- `test/hai.test.mjs` (tạo mới): đầu vào z, kết quả w', ''] : []),
    '- [ ] Tiêu chí một',
    '',
  ].join('\n');

/** Repo tạm có một ticket ở `.scratch/lo-thu/issues/03-viec.md`. */
function makeRepo(t, { config, withTests = true }) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tf-lg-tep-')));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.mkdirSync(path.join(repo, '.git'));
  fs.mkdirSync(path.join(repo, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(repo, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', testCommand: 'npm test', ...config }));
  const issues = path.join(repo, '.scratch', 'lo-thu', 'issues');
  fs.mkdirSync(issues, { recursive: true });
  const file = path.join(issues, '03-viec.md');
  fs.writeFileSync(file, ticketText(withTests));
  return { repo, file, issues };
}

function cli(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  return r.stdout;
}

const give = (file, form) => {
  const extra = form === 'sua-lai' || form === 'review-lai' ? ['--ly-do-truot', 'lỗi thử'] : form === 'sua-ghi-chu' ? ['--ghi-chu', 'ghi chú thử'] : [];
  return cli(['giao-viec', file, '--dang', form, '--worktree', WORKTREE, '--nhanh-lo', 'lo/lo-thu', '--nhanh-ticket', 'ticket/lo-thu/03', ...extra]);
};

const PRINTED = 'node --test test/mot.test.mjs test/hai.test.mjs';
const NO_HEAVY = /Không chạy lint, không chạy typecheck và không chạy lệnh test đầy đủ/;
const GATHER = /gom mọi thay đổi, kể cả các tài liệu ghép/i;

// ---------- Tiêu chí 1: dòng lệnh in sẵn ----------

test('cấu hình có lệnh test theo tệp và ticket kê hai tệp test: lời giao thực hiện có đúng một dòng lệnh kèm hai tệp đó', (t) => {
  const { file } = makeRepo(t, { config: { submitTestCommand: 'node --test' } });
  for (const form of ['thuc-hien', 'sua-lai', 'sua-ghi-chu']) {
    const out = give(file, form);
    const lines = out.split('\n').filter((l) => l.includes(PRINTED));
    assert.equal(lines.length, 1, `${form}: cần đúng một dòng lệnh in sẵn`);
    assert.match(lines[0], /chỉ chạy lệnh này/i);
    assert.match(lines[0], /không chạy lệnh test đầy đủ/);
    assert.ok(!out.includes('Không có phần trích bản đồ với lệnh test'), `${form}: lời dặn chọn test cũ phải nhường chỗ cho dòng lệnh`);
  }
});

test('cấu hình không có lệnh test theo tệp: không có dòng lệnh in sẵn, còn lời dặn chọn test cũ', (t) => {
  const { file } = makeRepo(t, { config: { submitTestCommand: '' } });
  const out = give(file, 'thuc-hien');
  assert.ok(!out.includes('node --test'));
  assert.ok(!out.includes('Lệnh test của ticket'));
  assert.match(out, /Không có phần trích bản đồ với lệnh test: chạy các tệp test bạn thêm hoặc sửa/);
});

test('ticket không kê tệp test: không có dòng lệnh in sẵn dù cấu hình có lệnh test theo tệp', (t) => {
  const { file } = makeRepo(t, { config: { submitTestCommand: 'node --test' }, withTests: false });
  const out = give(file, 'thuc-hien');
  assert.ok(!out.includes('Lệnh test của ticket'));
  assert.match(out, /Không có phần trích bản đồ với lệnh test/);
});

// ---------- Tiêu chí 2: review không chạy lệnh nặng ----------

test('lời giao review, review lại và review cả lô dặn không chạy lint, typecheck, lệnh test đầy đủ', (t) => {
  const { file, issues } = makeRepo(t, { config: {} });
  assert.match(give(file, 'review'), NO_HEAVY);
  assert.match(give(file, 'review-lai'), NO_HEAVY);
  const lot = cli(['giao-viec-lo', issues, '--worktree', '/tmp/lg-tep/lo-thu/lo', '--nhanh-lo', 'lo/lo-thu', '--nhanh-dich', 'main']);
  assert.match(lot, NO_HEAVY);
  assert.match(give(file, 'review'), /chỉ được chạy riêng tệp test khi cần chứng minh một phát hiện/i);
  assert.match(give(file, 'review-lai'), /chỉ được chạy riêng tệp test khi cần chứng minh một phát hiện/i);
});

test('lời giao thực hiện không mang lời dặn của review', (t) => {
  const { file } = makeRepo(t, { config: {} });
  assert.doesNotMatch(give(file, 'thuc-hien'), NO_HEAVY);
});

// ---------- Tiêu chí 3: lời dặn gom thay đổi khi hook nặng ----------

test('hook nặng, cờ cổng nhẹ tắt: lời giao thực hiện, sửa lại và sửa ghi chú có lời dặn gom thay đổi; cờ bật thì không có', (t) => {
  const heavy = makeRepo(t, { config: { repo: HOOK } });
  for (const form of ['thuc-hien', 'sua-lai', 'sua-ghi-chu']) {
    const out = give(heavy.file, form);
    assert.match(out, GATHER, form);
    assert.match(out, /đọc hết các lỗi hook nêu, sửa hết rồi mới commit lại, không commit thử từng lỗi một/, form);
  }
  const light = makeRepo(t, { config: { repo: { ...HOOK, lightCommitGate: true } } });
  for (const form of ['thuc-hien', 'sua-lai', 'sua-ghi-chu']) assert.doesNotMatch(give(light.file, form), GATHER, form);
});

test('không có hook, hook không có lệnh nặng: không có lời dặn gom thay đổi', (t) => {
  const none = makeRepo(t, { config: {} });
  assert.doesNotMatch(give(none.file, 'thuc-hien'), GATHER);
  const noChecks = makeRepo(t, { config: { repo: { commitHook: true, hookChecks: [] } } });
  assert.doesNotMatch(give(noChecks.file, 'thuc-hien'), GATHER);
  const noHook = makeRepo(t, { config: { repo: { commitHook: false, hookChecks: ['npm test'] } } });
  assert.doesNotMatch(give(noHook.file, 'thuc-hien'), GATHER);
});

test('lời giao review không mang lời dặn gom thay đổi dù hook nặng', (t) => {
  const heavy = makeRepo(t, { config: { repo: HOOK } });
  assert.doesNotMatch(give(heavy.file, 'review'), GATHER);
});
