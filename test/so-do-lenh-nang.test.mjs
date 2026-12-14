// Số đo lệnh nặng của lô: tỉ lệ hook (tổng giây hook / tổng giây thực hiện) quyết định gợi ý cổng commit nhẹ từ 20% trở lên,
// khối "lệnh nặng" (khoá `heavy`) của tong-hop, hai số đo lượt mới (--lan-test, --lan-typecheck) và lời lệnh nêu các số đó.
// Gọi code thật: hàm tổng hợp trực tiếp và công cụ dòng lệnh trên lô tạm; không mạng, không git, không đồng hồ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { MARKS_FILE } from '../lib/tickets/marks.mjs';
import { aggregateHeavy, aggregateRework, formatHeavySummary, formatReworkSummary, readTurnMetrics } from '../lib/tickets/metrics.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const read = (...parts) => fs.readFileSync(path.join(PACKAGE_ROOT, ...parts), 'utf8');

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}
const ok = (args) => {
  const r = run(args);
  assert.equal(r.code, 0, `${args.join(' ')}: ${r.stdout}${r.stderr}`);
  return r;
};

/** Mục `batchMetrics` tối thiểu của một ticket đã xong. */
const entry = (number, implement, hookSeconds, commits, extra = {}) => ({
  number,
  status: 'dat',
  metrics: { timing: implement === null ? null : { implement, total: implement } },
  turns: { hookSeconds, commits, ...extra },
});
const rework = (entries, lightCommitGate = false) => aggregateRework(entries, { targetSeconds: 180, lightCommitGate });
const HOOK_REPO = { commitHook: true, hookChecks: ['npm run lint', 'npm test'] };

// ---------- Gợi ý theo tỉ lệ hook: ba ví dụ đã chốt ----------

test('ví dụ đã chốt: 5.582 giây thực hiện, 1.151 giây hook (20,6%) thì gợi ý bật', () => {
  const r = rework([entry(1, 5582, 1151, 4)]);
  assert.equal(r.hook.suggestLightGate, true);
  const printed = formatReworkSummary(r);
  assert.match(printed, /Hook của lô: tổng 1\.151 giây, 20,6% thời gian thực hiện\./);
  assert.match(printed, /Gợi ý: bật cổng commit nhẹ \(repo\.lightCommitGate\)/);
});

test('ví dụ đã chốt: đúng 20% (1.000 trên 5.000 giây) vẫn gợi ý bật', () => {
  const r = rework([entry(1, 5000, 1000, 5)]);
  assert.equal(r.hook.hookRate, 0.2);
  assert.equal(r.hook.suggestLightGate, true);
  assert.match(formatReworkSummary(r), /20,0% thời gian thực hiện/);
});

test('ví dụ đã chốt: 18% (900 trên 5.000 giây) không gợi ý dù trung vị hook mỗi commit vượt đích ticket', () => {
  const r = rework([entry(1, 5000, 900, 2)]);
  assert.equal(r.hook.medianPerCommit, 450);
  assert.equal(r.hook.overTarget, true, 'số trung vị vẫn được tính và in');
  assert.equal(r.hook.suggestLightGate, false);
  const printed = formatReworkSummary(r);
  assert.match(printed, /Hook mỗi commit: trung vị 450 giây, mục tiêu ticket 180 giây/);
  assert.match(printed, /18,0% thời gian thực hiện/);
  assert.doesNotMatch(printed, /Gợi ý: bật cổng commit nhẹ/);
});

// ---------- Ca hỏng của gợi ý ----------

test('ca hỏng: không ticket nào ghi giây hook thì tỉ lệ chưa có, không gợi ý, khối lệnh nặng ghi chưa có cho giây hook', () => {
  const entries = [entry(1, 1000, undefined, undefined), entry(2, 1000, null, null)];
  const r = rework(entries);
  assert.equal(r.hook.hookRate, null);
  assert.equal(r.hook.suggestLightGate, false);
  assert.match(formatReworkSummary(r), /Hook của lô: tổng chưa có, chưa có thời gian thực hiện\./);
  const heavy = aggregateHeavy(entries, HOOK_REPO);
  assert.equal(heavy.hookSeconds, null);
  assert.equal(heavy.hookRate, null);
  assert.match(formatHeavySummary(heavy), /tổng giây hook chưa có; tỉ lệ hook chưa có/);
});

test('ca hỏng: tổng giây thực hiện bằng 0 hay không ticket nào có thời gian thì tỉ lệ chưa có (không chia cho 0), không gợi ý', () => {
  for (const entries of [[entry(1, 0, 50, 1)], [entry(1, null, 50, 1)]]) {
    const r = rework(entries);
    assert.equal(r.hook.hookRate, null);
    assert.equal(r.hook.suggestLightGate, false);
    assert.equal(aggregateHeavy(entries, HOOK_REPO).hookRate, null);
  }
});

test('ca hỏng: cờ cổng nhẹ đã bật, hook 30% thì không gợi ý và số commit qua hook nặng là 0', () => {
  const entries = [entry(1, 1000, 300, 6)];
  const r = rework(entries, true);
  assert.equal(r.hook.hookRate, 0.3);
  assert.equal(r.hook.suggestLightGate, false);
  assert.doesNotMatch(formatReworkSummary(r), /Gợi ý: bật cổng commit nhẹ/);
  assert.equal(aggregateHeavy(entries, { ...HOOK_REPO, lightCommitGate: true }).hookCommits, 0);
});

test('ca hỏng: repo không có hook hay hookChecks trống thì commit qua hook nặng là 0 nhưng tỉ lệ vẫn tính', () => {
  const entries = [entry(1, 1000, 300, 6)];
  for (const cfg of [{}, { commitHook: false, hookChecks: ['npm test'] }, { commitHook: true, hookChecks: [] }]) {
    const h = aggregateHeavy(entries, cfg);
    assert.equal(h.hookCommits, 0, JSON.stringify(cfg));
    assert.equal(h.hookRate, 0.3, JSON.stringify(cfg));
    assert.equal(h.hookSeconds, 300);
  }
});

// ---------- Ví dụ đã chốt: lô 4 ticket, 20 commit ----------

test('ví dụ đã chốt: 4 ticket, 20 commit, hook nặng, cờ tắt, 1 lượt kiểm đầy đủ thì 20 commit qua hook nặng; cờ bật thì 0, lượt kiểm vẫn 1', () => {
  const entries = [1, 2, 3, 4].map((n) => entry(n, 1000, 100, 5));
  const marks = { fullChecks: [{ seconds: 30, result: 'xanh' }] };
  const off = aggregateHeavy(entries, { ...HOOK_REPO, lightCommitGate: false, marks });
  assert.equal(off.hookCommits, 20);
  assert.equal(off.fullChecks, 1);
  const on = aggregateHeavy(entries, { ...HOOK_REPO, lightCommitGate: true, marks });
  assert.equal(on.hookCommits, 0);
  assert.equal(on.fullChecks, 1);
});

test('khối lệnh nặng: số chưa có là null (không phải 0) và in "chưa có"; không có tệp mốc thì số lượt kiểm là null', () => {
  const h = aggregateHeavy([entry(1, 1000, null, null)], HOOK_REPO);
  assert.deepEqual(h, { hookCommits: null, agentTestRuns: null, agentTypecheckRuns: null, fullChecks: null, hookSeconds: null, hookRate: null });
  assert.equal(formatHeavySummary(h), 'Lệnh nặng của lô: commit qua hook nặng chưa có; agent chạy test chưa có lần, typecheck chưa có lần; lượt kiểm đầy đủ chưa có; tổng giây hook chưa có; tỉ lệ hook chưa có.');
  const withRuns = aggregateHeavy([entry(1, 1000, 10, 1, { testRuns: 3, typecheckRuns: 1 }), entry(2, 1000, 10, 1, { testRuns: 2 })], { marks: { fullChecks: [] } });
  assert.equal(withRuns.agentTestRuns, 5);
  assert.equal(withRuns.agentTypecheckRuns, 1);
  assert.equal(withRuns.fullChecks, 0, 'có tệp mốc nhưng chưa lượt kiểm nào là 0');
});

// ---------- tong-hop trên lô tạm ----------

function makeRepo(t, config) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-lenh-nang-repo-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.claude'));
  fs.writeFileSync(path.join(root, '.claude/ticket-flow.json'), JSON.stringify({ targetBranch: 'main', ...config }));
  return root;
}

function makeLot(t, specs, { marks = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-lenh-nang-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  specs.forEach(({ implement, turns }, i) => {
    const n = String(i + 1).padStart(2, '0');
    const lines = [`- Thời gian (giây): thực hiện ${implement}, tổng ${implement}`, ...(turns ? [`- Số đo lượt agent: ${turns}`] : [])];
    fs.writeFileSync(path.join(dir, `${n}-t.md`), `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** dat\n\n- [x] một\n\n## Kết quả\n\n- Trạng thái: dat\n${lines.join('\n')}\n`);
  });
  if (marks) {
    fs.writeFileSync(path.join(dir, MARKS_FILE), JSON.stringify({ startedAt: 100, merges: [{ ticket: 1, commit: 'c1' }], fullChecks: [{ seconds: 9, result: 'xanh', tickets: [1], merged: 1, commit: 'c1' }] }));
  }
  return dir;
}

const FOUR = [1395, 1395, 1396, 1396].map((implement, i) => ({ implement, turns: `commit 5, giây hook ${i === 3 ? 287 : 288}` }));

test('tong-hop: lô 4 ticket 5.582 giây thực hiện, 1.151 giây hook, 20 commit, 1 lượt kiểm, cờ nhẹ tắt thì bản chữ và JSON nêu đủ sáu số và gợi ý; cờ bật thì hết gợi ý, commit qua hook nặng là 0', (t) => {
  const dir = makeLot(t, FOUR);
  const hookRepo = makeRepo(t, { repo: HOOK_REPO });
  const text = ok(['tong-hop', dir, '--repo', hookRepo]).stdout;
  assert.match(text, /Hook của lô: tổng 1\.151 giây, 20,6% thời gian thực hiện\./);
  assert.match(text, /Gợi ý: bật cổng commit nhẹ \(repo\.lightCommitGate\)/);
  assert.match(text, /Lệnh nặng của lô: commit qua hook nặng 20; agent chạy test chưa có lần, typecheck chưa có lần; lượt kiểm đầy đủ 1; tổng giây hook 1\.151; tỉ lệ hook 20,6%\./);
  const out = JSON.parse(ok(['tong-hop', dir, '--repo', hookRepo, '--json']).stdout);
  assert.deepEqual(Object.keys(out.heavy), ['hookCommits', 'agentTestRuns', 'agentTypecheckRuns', 'fullChecks', 'hookSeconds', 'hookRate']);
  assert.equal(out.heavy.hookCommits, 20);
  assert.equal(out.heavy.agentTestRuns, null);
  assert.equal(out.heavy.agentTypecheckRuns, null);
  assert.equal(out.heavy.fullChecks, 1);
  assert.equal(out.heavy.hookSeconds, 1151);
  assert.ok(Math.abs(out.heavy.hookRate - 1151 / 5582) < 1e-9);
  assert.equal(out.rework.hook.suggestLightGate, true);

  const lightRepo = makeRepo(t, { repo: { ...HOOK_REPO, lightCommitGate: true } });
  const lightText = ok(['tong-hop', dir, '--repo', lightRepo]).stdout;
  assert.doesNotMatch(lightText, /Gợi ý: bật cổng commit nhẹ/);
  assert.match(lightText, /commit qua hook nặng 0;/);
  const light = JSON.parse(ok(['tong-hop', dir, '--repo', lightRepo, '--json']).stdout);
  assert.equal(light.heavy.hookCommits, 0);
  assert.equal(light.heavy.fullChecks, 1);
  assert.equal(light.rework.hook.suggestLightGate, false);
});

test('tong-hop: lô chưa ghi giây hook, số đo lượt cũ chỉ bốn số, không tệp mốc thì khoá heavy có null và bản chữ ghi chưa có', (t) => {
  const dir = makeLot(t, [{ implement: 100, turns: 'lượt gọi công cụ 10, token 20, commit 1' }], { marks: false });
  const out = JSON.parse(ok(['tong-hop', dir, '--repo', makeRepo(t, { repo: HOOK_REPO }), '--json']).stdout);
  assert.deepEqual(out.heavy, { hookCommits: 1, agentTestRuns: null, agentTypecheckRuns: null, fullChecks: null, hookSeconds: null, hookRate: null });
  assert.equal(out.rework.hook.suggestLightGate, false);
  assert.match(ok(['tong-hop', dir]).stdout, /tổng giây hook chưa có; tỉ lệ hook chưa có\./);
});

// ---------- ghi-luot: hai tuỳ chọn mới ----------

function makeBatch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-lenh-nang-luot-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, '01-t.md'), '# 01: Ticket\n\n**What to build:** việc\n\n**Blocked by:** None\n\n**Status:** dang-chay\n\n- [ ] một\n');
  return dir;
}
const luot = (dir, ...args) => run(['ghi-luot', dir, '--ticket', '1', ...args]);
const turnsOf = (dir) => JSON.parse(ok(['giay-chang', dir, '--ticket', '1', '--json']).stdout).turns;

test('ghi-luot --lan-test và --lan-typecheck cộng dồn qua các lượt, gọi hai lần cộng hai lần, số không ghi vẫn là null', (t) => {
  const dir = makeBatch(t);
  ok(['ghi-luot', dir, '--ticket', '1', '--lan-test', '3', '--lan-typecheck', '1']);
  const second = JSON.parse(ok(['ghi-luot', dir, '--ticket', '1', '--lan-test', '2', '--json']).stdout);
  assert.deepEqual(second.turns, { toolCalls: null, tokens: null, commits: null, hookSeconds: null, testRuns: 5, typecheckRuns: 1 });
  ok(['ghi-luot', dir, '--ticket', '1', '--lan-test', '2']);
  ok(['ghi-luot', dir, '--ticket', '1', '--lan-test', '2']);
  assert.equal(turnsOf(dir).testRuns, 9);
  assert.equal(turnsOf(dir).typecheckRuns, 1);
});

for (const [label, option, value] of [['số âm', '--lan-test', '-1'], ['số thập phân', '--lan-test', '1.5'], ['chữ', '--lan-typecheck', 'abc']]) {
  test(`ghi-luot ${option} nhận ${label} thì thoát 2, nêu tên tham số, không ghi`, (t) => {
    const dir = makeBatch(t);
    const r = luot(dir, `${option}=${value}`);
    assert.equal(r.code, 2, r.stdout + r.stderr);
    assert.match(r.stderr, new RegExp(option));
    assert.ok(!fs.existsSync(path.join(dir, 'so-do-lo.json')), 'không được ghi tệp số đo');
  });
}

test('tệp ticket cũ có dòng số đo lượt chỉ bốn số đọc được, hai số mới là null; dòng sáu số đọc đủ', () => {
  const old = '## Kết quả\n\n- Trạng thái: dat\n- Số đo lượt agent: lượt gọi công cụ 170, token 1250000, commit 2, giây hook 14\n';
  assert.deepEqual(readTurnMetrics(old), { toolCalls: 170, tokens: 1250000, commits: 2, hookSeconds: 14, testRuns: null, typecheckRuns: null });
  const six = `${old.trimEnd()}, lần chạy test 4, lần chạy typecheck 1\n`;
  assert.deepEqual(readTurnMetrics(six), { toolCalls: 170, tokens: 1250000, commits: 2, hookSeconds: 14, testRuns: 4, typecheckRuns: 1 });
});

test('ghi ghi hai số mới vào mục kết quả và tong-hop cộng chúng vào khối lệnh nặng', (t) => {
  const dir = makeBatch(t);
  ok(['ghi-luot', dir, '--ticket', '1', '--commit', '1', '--lan-test', '3', '--lan-typecheck', '1']);
  ok(['ghi', path.join(dir, '01-t.md'), '--trang-thai', 'dat']);
  const content = fs.readFileSync(path.join(dir, '01-t.md'), 'utf8');
  assert.match(content, /lần chạy test 3, lần chạy typecheck 1/);
  const out = JSON.parse(ok(['tong-hop', dir, '--json']).stdout);
  assert.equal(out.heavy.agentTestRuns, 3);
  assert.equal(out.heavy.agentTypecheckRuns, 1);
});

// ---------- Lời lệnh và tệp agent nêu các số mới (kiểm văn bản vì tiêu chí nói về chính văn bản) ----------

test('lời lệnh xem kết quả, thiết lập, chạy lô và tệp agent nêu các số mới lấy từ công cụ', () => {
  const review = read('commands', 'review.md');
  const heavyDoc = review.split('\n').find((l) => l.startsWith('- `heavy`'));
  assert.ok(heavyDoc, 'review.md thiếu mô tả khoá heavy');
  for (const key of ['hookCommits', 'agentTestRuns', 'agentTypecheckRuns', 'fullChecks', 'hookSeconds', 'hookRate']) assert.ok(heavyDoc.includes(`\`${key}\``), `thiếu ${key}`);
  assert.match(review, /\*\*Lệnh nặng của lô\*\* \(khoá `heavy` của `tong-hop`, không tự tính\)/);
  assert.match(review, /`testRuns` và `typecheckRuns`/);
  assert.match(read('commands', 'setup.md'), /dòng "Hook của lô": tổng giây hook và phần trăm của nó/);
  const begin = read('commands', 'begin.md');
  assert.match(begin, /--lan-test <số> --lan-typecheck <số>/);
  assert.match(begin, /`testRuns` và `typecheckRuns` của `nhan-bao-cao --json`/);
  assert.match(begin, /khối `heavy`/);
  assert.match(read('agents', 'implementer.md'), /`Lệnh nặng đã chạy: test <N> lần, typecheck <M> lần`/);
  assert.match(read('docs', 'begin', 'su-kien-so-do-luot-va-so-su-kien.md'), /--lan-test <số> --lan-typecheck <số>/);
  assert.match(read('docs', 'begin', 'sua-lai-va-tong-ket.md'), /khối lệnh nặng của lô \(khoá `heavy`/);
});

test('lời giao việc dạng thực hiện dặn báo cáo thêm dòng "Lệnh nặng đã chạy", dạng review thì không', (t) => {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-lenh-nang-giao-')));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.mkdirSync(path.join(repo, '.git'));
  fs.mkdirSync(path.join(repo, '.claude'));
  fs.writeFileSync(path.join(repo, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main' }));
  const issues = path.join(repo, '.scratch', 'lo-thu', 'issues');
  fs.mkdirSync(issues, { recursive: true });
  const ticketFile = path.join(issues, '03-viec.md');
  fs.writeFileSync(ticketFile, '# 03: Việc thử\n\n**What to build:** Làm việc thử.\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n- [ ] Tiêu chí một\n');
  fs.writeFileSync(path.join(repo, '.scratch', 'lo-thu', 'spec.md'), '# spec\n');
  const give = (form) => run(['giao-viec', ticketFile, '--dang', form, '--worktree', '/tmp/gv/lo-thu', '--nhanh-lo', 'lo/lo-thu', '--nhanh-ticket', 'ticket/lo-thu/03']).stdout;
  assert.match(give('thuc-hien'), /một dòng cố định `Lệnh nặng đã chạy: test <N> lần, typecheck <M> lần`/);
  assert.doesNotMatch(give('review'), /Lệnh nặng đã chạy/);
});
