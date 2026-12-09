// Bốn trường cấu hình mới (đích thời gian lô, ngưỡng review cả lô, cổng commit nhẹ, số chỗ song song)
// và lệnh frontier lấy số chỗ từ cấu hình. Chạy công cụ thật trên repo tạm, không mạng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CONFIG_CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-config.mjs');
const LO_CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function tempRepo(t, files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-lo10-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), content);
  }
  return root;
}

const cfgFile = (obj) => ({ '.claude/ticket-flow.json': JSON.stringify({ targetBranch: 'main', ...obj }) });
const config = (args, cwd) => {
  const r = spawnSync(process.execPath, [CONFIG_CLI, ...args], { cwd, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
};
const lo = (args) => {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [LO_CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
};

// ---------- Tiêu chí 1: mặc định và lệnh xem ----------

test('tệp cấu hình không khai bốn trường mới: mặc định 600, 3, tắt, 1; lệnh xem in cả bốn', (t) => {
  const root = tempRepo(t, cfgFile({}));
  const j = config(['show', '--json'], root);
  assert.equal(j.code, 0, j.err);
  const c = JSON.parse(j.out);
  assert.equal(c.batchTargetSeconds, 600);
  assert.equal(c.batchReviewThreshold, 3);
  assert.equal(c.repo.lightCommitGate, false);
  assert.equal(c.parallel, 1);
  const text = config(['show'], root).out;
  assert.match(text, /^batchTargetSeconds: 600 {2}\(mặc định\)$/m);
  assert.match(text, /^batchReviewThreshold: 3 {2}\(mặc định\)$/m);
  assert.match(text, /^repo\.lightCommitGate: false {2}\(mặc định\)$/m);
  assert.match(text, /^parallel: 1 {2}\(mặc định\)$/m);
});

test('giá trị hợp lệ khai trong tệp được giữ', (t) => {
  const root = tempRepo(t, cfgFile({ batchTargetSeconds: 900, batchReviewThreshold: 5, parallel: 2, repo: { lightCommitGate: true } }));
  const c = JSON.parse(config(['show', '--json'], root).out);
  assert.deepEqual([c.batchTargetSeconds, c.batchReviewThreshold, c.parallel, c.repo.lightCommitGate], [900, 5, 2, true]);
});

// ---------- Tiêu chí 2: giá trị sai ----------

test('giá trị sai của từng trường mới: thoát 2, lời báo nêu tên trường', (t) => {
  const cases = [];
  for (const field of ['batchTargetSeconds', 'batchReviewThreshold', 'parallel']) {
    for (const bad of [0, -1, 1.5, 'ba']) cases.push([field, { [field]: bad }]);
  }
  for (const bad of ['true', 1, null]) cases.push(['repo.lightCommitGate', { repo: { lightCommitGate: bad } }]);
  for (const [field, patch] of cases) {
    const root = tempRepo(t, cfgFile(patch));
    const r = config(['show'], root);
    assert.equal(r.code, 2, `${field} = ${JSON.stringify(patch)}: ${r.out}${r.err}`);
    assert.match(r.err, new RegExp(`- ${field.replace('.', '\\.')}:`));
  }
});

// ---------- Tiêu chí 3: giá trị cũ của fullCheckTiming ----------

test('fullCheckTiming có tác dụng trở lại: hai giá trị đọc được, lệnh xem chữ không còn dòng chú "không còn tác dụng"', (t) => {
  for (const value of ['moi-dot', 'cuoi-lo']) {
    const root = tempRepo(t, cfgFile({ fullCheckTiming: value }));
    const r = config(['show'], root);
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, new RegExp(`^fullCheckTiming: "${value}"`, 'm'));
    assert.doesNotMatch(r.out, /không còn tác dụng/);
    assert.equal(config(['show', '--json'], root).code, 0);
  }
});

// ---------- Tiêu chí 4 và 5: frontier theo số chỗ ----------

const ticket = (n, { status = 'ready-for-agent', areas = '' } = {}) =>
  `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** ${status}\n\n` +
  (areas ? `**Vùng chạm:** ${areas}\n\n` : '') + '- [ ] tiêu chí một\n';

function lot(t, parallel, tickets) {
  const files = { ...(parallel === undefined ? {} : cfgFile({ parallel })), '.git/HEAD': 'ref: refs/heads/main\n' };
  for (const [n, opts] of Object.entries(tickets)) files[`.scratch/lo/${n}-t.md`] = ticket(n, opts);
  const repo = tempRepo(t, files);
  const r = lo(['frontier', path.join(repo, '.scratch', 'lo'), '--json']);
  assert.equal(r.code, 0, r.out + r.err);
  return JSON.parse(r.out);
}
const nums = (l) => l.map((x) => x.number);

test('frontier: số chỗ 2, ba ticket sẵn sàng, ticket 03 trùng vùng với 01: frontier [1, 2], 03 bị giữ kèm vùng chung', (t) => {
  const out = lot(t, 2, { '01': { areas: 'A' }, '02': { areas: 'B' }, '03': { areas: 'A' } });
  assert.deepEqual(nums(out.frontier), [1, 2]);
  assert.deepEqual(out.held.map((h) => [h.number, h.conflicts.map((c) => [c.number, c.areas])]), [[3, [[1, ['A']]]]]);
});

test('frontier: số chỗ lớn hơn số ticket chạy được thì trả mọi ticket không trùng vùng', (t) => {
  const out = lot(t, 10, { '01': { areas: 'A' }, '02': { areas: 'B' }, '03': {} });
  assert.deepEqual(nums(out.frontier), [1, 2, 3]);
  assert.deepEqual(out.held, []);
});

test('frontier: số chỗ trừ số ticket đang chạy; ticket trùng vùng với ticket đang chạy bị giữ', (t) => {
  const out = lot(t, 3, { '01': { status: 'dang-chay', areas: 'A' }, '02': { areas: 'A' }, '03': { areas: 'B' }, '04': { areas: 'C' }, '05': { areas: 'D' } });
  assert.deepEqual(nums(out.frontier), [3, 4]);
  assert.deepEqual(nums(out.held), [2]);
  assert.equal(out.slots, 2);
});

test('frontier: repo không có tệp cấu hình thì dùng số chỗ mặc định (1)', (t) => {
  const out = lot(t, undefined, { '01': { areas: 'A' }, '02': { areas: 'B' } });
  assert.deepEqual(nums(out.frontier), [1]);
  assert.equal(out.slots, 1);
});

test('frontier: cấu hình có parallel sai thì thoát 2 nêu tên trường', (t) => {
  const repo = tempRepo(t, { ...cfgFile({ parallel: 0 }), '.git/HEAD': 'ref: refs/heads/main\n', '.scratch/lo/01-t.md': ticket('01') });
  const r = lo(['frontier', path.join(repo, '.scratch', 'lo')]);
  assert.equal(r.code, 2);
  assert.match(r.err, /parallel/);
});

// ---------- Số lệnh nặng chạy cùng lúc là trường riêng, tách khỏi số ticket chạy cùng lúc ----------

test('heavySlots: mặc định 1, giá trị hợp lệ được giữ, không đổi theo parallel', (t) => {
  const c = JSON.parse(config(['show', '--json'], tempRepo(t, cfgFile({ parallel: 3 }))).out);
  assert.deepEqual([c.parallel, c.heavySlots], [3, 1]);
  const d = JSON.parse(config(['show', '--json'], tempRepo(t, cfgFile({ parallel: 3, heavySlots: 2 }))).out);
  assert.deepEqual([d.parallel, d.heavySlots], [3, 2]);
});

test('heavySlots sai: thoát 2, lời báo nêu tên trường', (t) => {
  for (const bad of [0, -1, 1.5, 'hai']) {
    const r = config(['show'], tempRepo(t, cfgFile({ heavySlots: bad })));
    assert.equal(r.code, 2, `${JSON.stringify(bad)}: ${r.out}${r.err}`);
    assert.match(r.err, /- heavySlots:/);
  }
});
