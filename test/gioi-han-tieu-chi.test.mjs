// Giới hạn số tiêu chí của ticket sẵn sàng cho agent: logic thuần (readBatch/validateBatch)
// và lệnh dòng lệnh `bin/tf-lo.mjs` (kiem, frontier). Không mạng, không git, không thời gian thực.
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
const limitErrors = (batch) => batch.errors.filter((e) => e.code === 'qua-nhieu-tieu-chi');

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

// Tiêu chí 1 (logic): báo đúng tệp, số tiêu chí và giới hạn.
test('ticket sẵn sàng cho agent vượt giới hạn mặc định bị báo đúng tệp kèm số tiêu chí và giới hạn', () => {
  const batch = readBatch(files({ '01-lon.md': ticket('01', { count: 6 }), '02-vua.md': ticket('02', { count: 3 }) }));
  assert.equal(batch.ok, false);
  const errs = limitErrors(batch);
  assert.equal(errs.length, 1);
  assert.equal(errs[0].file, '01-lon.md');
  assert.match(errs[0].message, /6 tiêu chí/);
  assert.match(errs[0].message, /giới hạn 3/);
});

test('đúng bằng giới hạn thì không bị báo; mặc định của module khớp mặc định của cấu hình', () => {
  assert.equal(DEFAULT_MAX_CRITERIA, DEFAULTS.maxCriteria);
  const batch = readBatch(files({ '01-a.md': ticket('01', { count: DEFAULTS.maxCriteria }) }));
  assert.deepEqual(batch.errors, []);
  assert.equal(batch.ok, true);
});

// Tiêu chí 2: trạng thái khác không bị xét; giới hạn theo cấu hình.
test('ticket vượt giới hạn nhưng ở trạng thái khác không bị báo', () => {
  const spec = {};
  const statuses = ['dat', 'can-nguoi', 'dang-chay', 'hong', 'bi-chan'];
  statuses.forEach((status, i) => {
    const n = String(i + 1).padStart(2, '0');
    spec[`${n}-x.md`] = ticket(n, { status, count: 9 });
  });
  const batch = readBatch(files(spec));
  assert.deepEqual(limitErrors(batch), []);
  assert.equal(batch.ok, true, JSON.stringify(batch.errors));
});

test('giới hạn lấy theo tuỳ chọn của người gọi: nâng lên thì hết báo, hạ xuống thì báo', () => {
  const spec = files({ '01-a.md': ticket('01', { count: 7 }), '02-b.md': ticket('02', { count: 3 }) });
  assert.equal(limitErrors(readBatch(spec)).length, 1);
  assert.deepEqual(limitErrors(readBatch(spec, { maxCriteria: 7 })), []);
  const lower = limitErrors(readBatch(spec, { maxCriteria: 2 }));
  assert.deepEqual(lower.map((e) => e.file), ['01-a.md', '02-b.md']);
  assert.match(lower[0].message, /7 tiêu chí.*giới hạn 2/);
  assert.match(lower[1].message, /3 tiêu chí.*giới hạn 2/);
});

// Tiêu chí 1 (dòng lệnh) và 2 (cấu hình đổi).
test('kiem: thoát 1 và nêu tệp, số tiêu chí, giới hạn khi có ticket sẵn sàng vượt giới hạn (cả hai dạng)', (t) => {
  const dir = makeDir(t, { '01-ok.md': ticket('01'), '02-lon.md': ticket('02', { count: 6 }) });
  const human = run(['kiem', dir]);
  assert.equal(human.code, 1, human.stdout + human.stderr);
  assert.match(human.stdout, /02-lon\.md/);
  assert.match(human.stdout, /6 tiêu chí.*giới hạn 3/);
  assert.doesNotMatch(human.stdout.split('Cảnh báo')[0], /01-ok\.md\n\s+-/, 'ticket đúng giới hạn không nằm trong phần lỗi');

  const machine = run(['kiem', dir, '--json']);
  assert.equal(machine.code, 1);
  const out = JSON.parse(machine.stdout);
  assert.equal(out.ok, false);
  const e = out.errors.find((x) => x.code === 'qua-nhieu-tieu-chi');
  assert.equal(e.file, '02-lon.md');
  assert.match(e.message, /6 tiêu chí.*giới hạn 3/);
});

test('kiem: ticket vượt giới hạn ở trạng thái đạt hoặc cần người thì thoát 0', (t) => {
  const dir = makeDir(t, { '01-a.md': ticket('01', { status: 'dat', count: 8 }), '02-b.md': ticket('02', { status: 'can-nguoi', count: 8 }) });
  const r = run(['kiem', dir]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Lô hợp lệ\./);
});

test('kiem: giới hạn lấy từ cấu hình của repo chứa lô, --repo, hoặc --tieu-chi-toi-da; đổi cấu hình thì đổi kết quả', (t) => {
  const batchFiles = { '01-a.md': ticket('01', { count: 7 }) };
  const repoOf = (max) => ({ '.git': 'gitdir: ../x\n', '.claude/ticket-flow.json': JSON.stringify({ maxCriteria: max }), ...Object.fromEntries(Object.entries(batchFiles).map(([k, v]) => [`lo/${k}`, v])) });

  const loose = makeDir(t, repoOf(8));
  assert.equal(run(['kiem', path.join(loose, 'lo')]).code, 0);
  const strict = makeDir(t, repoOf(3));
  const r = run(['kiem', path.join(strict, 'lo')]);
  assert.equal(r.code, 1);
  assert.match(r.stdout, /7 tiêu chí.*giới hạn 3/);

  // --repo trỏ sang repo khác với thư mục lô
  const dir = makeDir(t, batchFiles);
  assert.equal(run(['kiem', dir, '--repo', loose]).code, 0);
  const viaRepo = run(['kiem', dir, '--repo', strict]);
  assert.equal(viaRepo.code, 1);
  assert.match(viaRepo.stdout, /giới hạn 3/);

  // Tuỳ chọn thắng cấu hình
  assert.equal(run(['kiem', dir, '--repo', strict, '--tieu-chi-toi-da', '7']).code, 0);
  assert.equal(run(['kiem', dir, '--tieu-chi-toi-da', '6']).code, 1);
});

test('kiem: không có cấu hình thì giới hạn mặc định 3', (t) => {
  const dir = makeDir(t, { '01-a.md': ticket('01', { count: 3 }), '02-b.md': ticket('02', { count: 4 }) });
  const r = run(['kiem', dir]);
  assert.equal(r.code, 1);
  assert.match(r.stdout, /02-b\.md/);
  assert.match(r.stdout, /giới hạn 3/);
});

test('kiem: giới hạn sai (tuỳ chọn không phải số nguyên dương, cấu hình sai maxCriteria) thì thoát 2', (t) => {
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

test('frontier: lô có ticket sẵn sàng vượt giới hạn thì thoát 1 và không tính frontier; nâng giới hạn thì chạy được', (t) => {
  const dir = makeDir(t, { '01-a.md': ticket('01', { count: 6 }) });
  const blocked = run(['frontier', dir]);
  assert.equal(blocked.code, 1, blocked.stdout + blocked.stderr);
  assert.match(blocked.stdout, /01-a\.md/);
  assert.match(blocked.stdout, /6 tiêu chí.*giới hạn 3/);
  const ok = run(['frontier', dir, '--tieu-chi-toi-da', '6']);
  assert.equal(ok.code, 0, ok.stdout + ok.stderr);
});

test('lô cũ có ticket đã đạt nhiều tiêu chí vẫn được frontier và tong-hop chấp nhận', (t) => {
  const dir = makeDir(t, { '01-a.md': ticket('01', { status: 'dat', count: 12 }), '02-b.md': ticket('02', { blocked: '01' }) });
  assert.equal(run(['frontier', dir]).code, 0);
  assert.equal(run(['tong-hop', dir]).code, 0);
});
