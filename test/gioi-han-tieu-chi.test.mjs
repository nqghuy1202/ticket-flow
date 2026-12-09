// Mức gợi ý số tiêu chí của ticket sẵn sàng cho agent: vượt mức chỉ là cảnh báo, không phải lỗi lô.
// Logic thuần (readBatch) và lệnh dòng lệnh `bin/tf-lo.mjs` (kiem, frontier). Không mạng, không git, không thời gian thực.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { DEFAULTS } from '../lib/config/index.mjs';
import { DEFAULT_MAX_CRITERIA, readBatch } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

/** Ticket với `count` tiêu chí. */
const ticket = (n, { status = 'ready-for-agent', count = 2, blocked = 'None' } = {}) =>
  `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** ${blocked}\n\n**Status:** ${status}\n\n` +
  Array.from({ length: count }, (_, i) => `- [ ] tiêu chí ${i + 1}`).join('\n') +
  '\n';

const files = (spec) => Object.entries(spec).map(([name, content]) => ({ name, content }));
const limitWarnings = (batch) => batch.warnings.filter((e) => e.code === 'qua-nhieu-tieu-chi');

function makeDir(t, spec) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-gioi-han-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(spec)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  return dir;
}

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

test('ticket sẵn sàng vượt mức gợi ý mặc định cho cảnh báo đúng tệp kèm số tiêu chí và mức gợi ý, lô vẫn hợp lệ', () => {
  const batch = readBatch(files({ '01-lon.md': ticket('01', { count: 6 }), '02-vua.md': ticket('02', { count: 3 }) }));
  assert.equal(batch.ok, true, JSON.stringify(batch.errors));
  assert.deepEqual(batch.errors, []);
  const warns = limitWarnings(batch);
  assert.equal(warns.length, 1);
  assert.equal(warns[0].file, '01-lon.md');
  assert.match(warns[0].message, /6 tiêu chí/);
  assert.match(warns[0].message, /mức gợi ý 3/);
});

test('đúng bằng mức gợi ý thì không cảnh báo; mặc định của module khớp mặc định của cấu hình', () => {
  assert.equal(DEFAULT_MAX_CRITERIA, DEFAULTS.maxCriteria);
  const batch = readBatch(files({ '01-a.md': ticket('01', { count: DEFAULTS.maxCriteria }) }));
  assert.deepEqual(batch.errors, []);
  assert.deepEqual(limitWarnings(batch), []);
});

test('ticket vượt mức gợi ý nhưng ở trạng thái khác không bị cảnh báo', () => {
  const spec = {};
  ['dat', 'can-nguoi', 'dang-chay', 'hong', 'bi-chan'].forEach((status, i) => {
    const n = String(i + 1).padStart(2, '0');
    spec[`${n}-x.md`] = ticket(n, { status, count: 9 });
  });
  const batch = readBatch(files(spec));
  assert.deepEqual(limitWarnings(batch), []);
  assert.equal(batch.ok, true, JSON.stringify(batch.errors));
});

test('mức gợi ý lấy theo tuỳ chọn của người gọi: nâng lên thì hết cảnh báo, hạ xuống thì cảnh báo, không bao giờ là lỗi', () => {
  const spec = files({ '01-a.md': ticket('01', { count: 7 }), '02-b.md': ticket('02', { count: 3 }) });
  assert.equal(limitWarnings(readBatch(spec)).length, 1);
  assert.deepEqual(limitWarnings(readBatch(spec, { maxCriteria: 7 })), []);
  const lower = readBatch(spec, { maxCriteria: 2 });
  assert.equal(lower.ok, true);
  const warns = limitWarnings(lower);
  assert.deepEqual(warns.map((e) => e.file), ['01-a.md', '02-b.md']);
  assert.match(warns[0].message, /7 tiêu chí.*mức gợi ý 2/);
  assert.match(warns[1].message, /3 tiêu chí.*mức gợi ý 2/);
});

test('kiem: ticket sẵn sàng vượt mức gợi ý thì thoát 0 và in cảnh báo nêu tệp, số tiêu chí, mức gợi ý (cả hai dạng)', (t) => {
  const dir = makeDir(t, { '01-ok.md': ticket('01'), '02-lon.md': ticket('02', { count: 6 }) });
  const human = run(['kiem', dir]);
  assert.equal(human.code, 0, human.stdout + human.stderr);
  assert.match(human.stdout, /Lô hợp lệ\./);
  const [, warnPart] = human.stdout.split('Cảnh báo');
  assert.match(warnPart, /02-lon\.md/);
  assert.match(warnPart, /6 tiêu chí.*mức gợi ý 3/);

  const machine = run(['kiem', dir, '--json']);
  assert.equal(machine.code, 0);
  const out = JSON.parse(machine.stdout);
  assert.equal(out.ok, true);
  assert.deepEqual(out.errors, []);
  const w = out.warnings.filter((x) => x.code === 'qua-nhieu-tieu-chi');
  assert.equal(w.length, 1);
  assert.equal(w[0].file, '02-lon.md');
  assert.match(w[0].message, /6 tiêu chí.*mức gợi ý 3/);
});

test('kiem: ticket vượt mức gợi ý ở trạng thái đạt hoặc cần người thì thoát 0 không cảnh báo', (t) => {
  const dir = makeDir(t, { '01-a.md': ticket('01', { status: 'dat', count: 8 }), '02-b.md': ticket('02', { status: 'can-nguoi', count: 8 }) });
  const r = run(['kiem', dir]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /mức gợi ý/);
});

test('kiem: mức gợi ý lấy từ cấu hình của repo chứa lô, --repo, hoặc --tieu-chi-toi-da; đổi cấu hình thì đổi cảnh báo, luôn thoát 0', (t) => {
  const batchFiles = { '01-a.md': ticket('01', { count: 7 }) };
  const repoOf = (max) => ({ '.git': 'gitdir: ../x\n', '.claude/ticket-flow.json': JSON.stringify({ maxCriteria: max }), ...Object.fromEntries(Object.entries(batchFiles).map(([k, v]) => [`lo/${k}`, v])) });

  const loose = makeDir(t, repoOf(8));
  const looseRun = run(['kiem', path.join(loose, 'lo')]);
  assert.equal(looseRun.code, 0);
  assert.doesNotMatch(looseRun.stdout, /mức gợi ý/);
  const strict = makeDir(t, repoOf(3));
  const r = run(['kiem', path.join(strict, 'lo')]);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /7 tiêu chí.*mức gợi ý 3/);

  // --repo trỏ sang repo khác với thư mục lô
  const dir = makeDir(t, batchFiles);
  assert.doesNotMatch(run(['kiem', dir, '--repo', loose]).stdout, /mức gợi ý/);
  const viaRepo = run(['kiem', dir, '--repo', strict]);
  assert.equal(viaRepo.code, 0);
  assert.match(viaRepo.stdout, /mức gợi ý 3/);

  // Tuỳ chọn thắng cấu hình
  assert.doesNotMatch(run(['kiem', dir, '--repo', strict, '--tieu-chi-toi-da', '7']).stdout, /mức gợi ý/);
  assert.match(run(['kiem', dir, '--tieu-chi-toi-da', '6']).stdout, /7 tiêu chí.*mức gợi ý 6/);
});

test('kiem: không có cấu hình thì mức gợi ý mặc định 3', (t) => {
  const dir = makeDir(t, { '01-a.md': ticket('01', { count: 3 }), '02-b.md': ticket('02', { count: 4 }) });
  const r = run(['kiem', dir]);
  assert.equal(r.code, 0);
  const warnPart = r.stdout.split('Cảnh báo')[1];
  assert.match(warnPart, /02-b\.md/);
  assert.doesNotMatch(warnPart, /01-a\.md\n\s+- .*tiêu chí/);
  assert.match(warnPart, /mức gợi ý 3/);
});

test('kiem: mức gợi ý sai (tuỳ chọn không phải số nguyên dương, cấu hình sai maxCriteria) thì thoát 2', (t) => {
  const dir = makeDir(t, { '01-a.md': ticket('01') });
  for (const bad of ['0', '-1', 'abc', '2.5']) {
    const r = run(['kiem', dir, '--tieu-chi-toi-da', bad]);
    assert.equal(r.code, 2, `${bad}: ${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /tieu-chi-toi-da/);
  }
  const repo = makeDir(t, { '.claude/ticket-flow.json': JSON.stringify({ maxCriteria: 0 }) });
  const r = run(['kiem', dir, '--repo', repo]);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /maxCriteria/);
});

test('frontier: lô có ticket sẵn sàng vượt mức gợi ý vẫn tính frontier và thoát 0', (t) => {
  const dir = makeDir(t, { '01-a.md': ticket('01', { count: 6 }) });
  const r = run(['frontier', dir]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Chạy được ngay \(1\)/);
  assert.match(r.stdout, /01/);
});

test('lô cũ có ticket đã đạt nhiều tiêu chí vẫn được frontier và tong-hop chấp nhận', (t) => {
  const dir = makeDir(t, { '01-a.md': ticket('01', { status: 'dat', count: 12 }), '02-b.md': ticket('02', { blocked: '01' }) });
  assert.equal(run(['frontier', dir]).code, 0);
  assert.equal(run(['tong-hop', dir]).code, 0);
});
