// Phát hiện agent treo: module thuần `lib/tickets/silence.mjs` và lệnh-con `treo` của `bin/tf-lo.mjs`.
// Dữ liệu cố định trong test; không mạng, không git, không đồng hồ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { formatSilence, silentAgents } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const NOW = 10_000;

const names = (r) => r.ask.map((a) => a.name);

function makeDir(t, files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-treo-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), content);
  }
  return dir;
}

const run = (args) => spawnSync(process.execPath, [CLI, 'treo', ...args], { encoding: 'utf8' });

// --- Tiêu chí 1: ba agent mẫu, chỉ agent thứ hai được trả về kèm đúng số giây ------------------------------------

const THREE = [
  { name: 'a-duoi-nguong', lastActivityAt: NOW - 500 },
  { name: 'b-tren-nguong-chua-hoi', lastActivityAt: NOW - 700 },
  { name: 'c-tren-nguong-da-hoi', lastActivityAt: NOW - 900, askedAt: NOW - 100 },
];

test('silentAgents: ba agent mẫu, chỉ agent trên ngưỡng chưa được hỏi được trả về, kèm đúng số giây im lặng', () => {
  const r = silentAgents({ now: NOW, agents: THREE, thresholdSeconds: 600 });
  assert.equal(r.ok, true);
  assert.deepEqual(r.ask, [{ name: 'b-tren-nguong-chua-hoi', silentSeconds: 700 }]);
  assert.deepEqual(
    r.agents.map((a) => [a.name, a.silentSeconds, a.needsAsk]),
    [['a-duoi-nguong', 500, false], ['b-tren-nguong-chua-hoi', 700, true], ['c-tren-nguong-da-hoi', 900, false]],
  );
  assert.equal(r.agents[2].askedAt, NOW - 100);
  assert.equal(r.agents[0].askedAt, null);
  assert.equal(r.now, NOW);
  assert.equal(r.thresholdSeconds, 600);
});

test('lệnh treo: ba agent mẫu, JSON và chữ cùng nói chỉ agent thứ hai cần hỏi lại', (t) => {
  const dir = makeDir(t);
  const args = [
    dir,
    '--bay-gio', String(NOW),
    '--agent', `a-duoi-nguong=${NOW - 500}`,
    '--agent', `b-tren-nguong-chua-hoi=${NOW - 700}`,
    '--agent', `c-tren-nguong-da-hoi=${NOW - 900},${NOW - 100}`,
  ];
  const json = run([...args, '--json']);
  assert.equal(json.status, 0, json.stderr);
  const out = JSON.parse(json.stdout);
  assert.equal(out.ok, true);
  assert.equal(out.now, NOW);
  assert.equal(out.thresholdSeconds, 600);
  assert.equal(out.thresholdSource, 'mặc định');
  assert.deepEqual(out.ask, [{ name: 'b-tren-nguong-chua-hoi', silentSeconds: 700 }]);
  assert.equal(out.agents.length, 3);
  assert.deepEqual(out.agents.map((a) => a.needsAsk), [false, true, false]);

  const text = run(args);
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, /b-tren-nguong-chua-hoi: im lặng 700 giây/);
  assert.doesNotMatch(text.stdout, /a-duoi-nguong:|c-tren-nguong-da-hoi:/);
});

test('lệnh treo: không agent nào quá ngưỡng thì chữ nói không agent nào cần hỏi lại và ask rỗng', (t) => {
  const dir = makeDir(t);
  const args = [dir, '--bay-gio', String(NOW), '--agent', `a=${NOW - 10}`];
  const text = run(args);
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, /Không agent nào cần hỏi lại/);
  assert.deepEqual(JSON.parse(run([...args, '--json']).stdout).ask, []);
  assert.equal(formatSilence(silentAgents({ now: NOW, agents: [{ name: 'a', lastActivityAt: NOW }], thresholdSeconds: 5 })).includes('Không agent nào cần hỏi lại'), true);
});

// --- Tiêu chí 2: hoạt động mới sau lần hỏi thì tính lại từ đầu ----------------------------------------------------

test('silentAgents: đã hỏi rồi có hoạt động mới, im lặng quá ngưỡng lần nữa thì được trả về lại', () => {
  // Hỏi lúc 1000, hoạt động mới lúc 2000, bây giờ 3000 với ngưỡng 600: lần im lặng mới, chưa được hỏi.
  const again = silentAgents({ now: 3000, agents: [{ name: 'a', lastActivityAt: 2000, askedAt: 1000 }], thresholdSeconds: 600 });
  assert.deepEqual(names(again), ['a']);
  assert.equal(again.ask[0].silentSeconds, 1000);
  // Cùng agent nhưng đã hỏi sau hoạt động gần nhất (hay đúng lúc hoạt động) thì lần im lặng này đã được hỏi.
  for (const askedAt of [2000, 2500]) {
    const asked = silentAgents({ now: 3000, agents: [{ name: 'a', lastActivityAt: 2000, askedAt }], thresholdSeconds: 600 });
    assert.deepEqual(asked.ask, [], `askedAt ${askedAt}`);
  }
});

test('lệnh treo: agent đã hỏi, có hoạt động mới rồi im lặng quá ngưỡng lần nữa được trả về lại', (t) => {
  const dir = makeDir(t);
  const r = run([dir, '--bay-gio', '3000', '--agent', 'a=2000,1000', '--json']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).ask, [{ name: 'a', silentSeconds: 1000 }]);
  const same = run([dir, '--bay-gio', '3000', '--agent', 'a=1000,2000', '--json']);
  assert.deepEqual(JSON.parse(same.stdout).ask, []);
});

// --- Tiêu chí 3: đúng bằng ngưỡng không treo; ngưỡng tuỳ chọn thắng cấu hình -------------------------------------

test('silentAgents: im lặng đúng bằng ngưỡng không bị coi là treo, hơn một giây thì có', () => {
  const at = silentAgents({ now: 1600, agents: [{ name: 'a', lastActivityAt: 1000 }], thresholdSeconds: 600 });
  assert.deepEqual(at.ask, []);
  assert.equal(at.agents[0].silentSeconds, 600);
  const over = silentAgents({ now: 1601, agents: [{ name: 'a', lastActivityAt: 1000 }], thresholdSeconds: 600 });
  assert.deepEqual(names(over), ['a']);
});

test('lệnh treo: ngưỡng lấy từ cấu hình repo, --nguong thắng cấu hình', (t) => {
  const repo = makeDir(t, { '.git': 'gitdir: ../x\n', '.claude/ticket-flow.json': JSON.stringify({ targetBranch: 'main', silenceThresholdSeconds: 100 }), 'lo/.keep': '' });
  const lo = path.join(repo, 'lo');
  const base = [lo, '--bay-gio', '1200', '--agent', 'a=1000', '--json'];
  // Cấu hình 100: im lặng 200 > 100.
  const cfg = JSON.parse(run(base).stdout);
  assert.equal(cfg.thresholdSeconds, 100);
  assert.match(cfg.thresholdSource, /cấu hình/);
  assert.deepEqual(cfg.ask, [{ name: 'a', silentSeconds: 200 }]);
  // --nguong 200 thắng cấu hình 100: im lặng đúng 200 không treo.
  const opt = JSON.parse(run([...base, '--nguong', '200']).stdout);
  assert.equal(opt.thresholdSeconds, 200);
  assert.equal(opt.thresholdSource, '--nguong');
  assert.deepEqual(opt.ask, []);
  // --nguong nhỏ hơn cấu hình cũng thắng.
  const small = JSON.parse(run([...base, '--nguong', '50']).stdout);
  assert.equal(small.thresholdSeconds, 50);
  assert.equal(small.ask.length, 1);
});

test('lệnh treo: cấu hình sai ở silenceThresholdSeconds thoát 2, nhưng --nguong vẫn dùng được', (t) => {
  const repo = makeDir(t, { '.git': 'gitdir: ../x\n', '.claude/ticket-flow.json': '{"targetBranch": "main", "silenceThresholdSeconds": 0}', 'lo/.keep': '' });
  const lo = path.join(repo, 'lo');
  const bad = run([lo, '--bay-gio', '1200', '--agent', 'a=1000']);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /silenceThresholdSeconds/);
  const ok = run([lo, '--bay-gio', '1200', '--agent', 'a=1000', '--nguong', '60']);
  assert.equal(ok.status, 0, ok.stderr);
});

test('lệnh treo: không có cấu hình thì ngưỡng mặc định 600', (t) => {
  const dir = makeDir(t);
  const r = run([dir, '--bay-gio', '1600', '--agent', 'a=1000', '--repo', dir, '--json']);
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.thresholdSeconds, 600);
  assert.deepEqual(out.ask, []);
});

// --- Tiêu chí 4: đầu vào sai ----------------------------------------------------------------------------------------

test('silentAgents: đầu vào sai trả lỗi có lý do và không trả danh sách', () => {
  const ok = { name: 'a', lastActivityAt: 100 };
  const cases = [
    [{ now: 'x', agents: [ok], thresholdSeconds: 600 }, /thời điểm hiện tại/],
    [{ now: -1, agents: [ok], thresholdSeconds: 600 }, /thời điểm hiện tại/],
    [{ now: 1.5, agents: [ok], thresholdSeconds: 600 }, /thời điểm hiện tại/],
    [{ now: undefined, agents: [ok], thresholdSeconds: 600 }, /thời điểm hiện tại/],
    [{ now: 1000, agents: [{ name: 'a', lastActivityAt: 'x' }], thresholdSeconds: 600 }, /hoạt động gần nhất của a/],
    [{ now: 1000, agents: [{ name: 'a', lastActivityAt: -5 }], thresholdSeconds: 600 }, /hoạt động gần nhất của a/],
    [{ now: 1000, agents: [{ name: 'a', lastActivityAt: 1001 }], thresholdSeconds: 600 }, /nằm sau thời điểm hiện tại/],
    [{ now: 1000, agents: [{ name: 'a', lastActivityAt: 10, askedAt: 1001 }], thresholdSeconds: 600 }, /đã hỏi lại của a.*nằm sau/],
    [{ now: 1000, agents: [{ name: 'a', lastActivityAt: 10, askedAt: 'x' }], thresholdSeconds: 600 }, /đã hỏi lại của a/],
    [{ now: 1000, agents: [ok], thresholdSeconds: 0 }, /ngưỡng/],
    [{ now: 1000, agents: [ok], thresholdSeconds: -3 }, /ngưỡng/],
    [{ now: 1000, agents: [ok], thresholdSeconds: 2.5 }, /ngưỡng/],
    [{ now: 1000, agents: [ok], thresholdSeconds: '600' }, /ngưỡng/],
    [{ now: 1000, agents: [{ name: ' ', lastActivityAt: 1 }], thresholdSeconds: 600 }, /tên agent không được trống/],
    [{ now: 1000, agents: [ok, { name: 'A', lastActivityAt: 2 }], thresholdSeconds: 600 }, /trùng/],
    [{ now: 1000, agents: [], thresholdSeconds: 600 }, /ít nhất một agent/],
  ];
  for (const [input, pattern] of cases) {
    const r = silentAgents(input);
    assert.equal(r.ok, false, JSON.stringify(input));
    assert.match(r.errors.join('; '), pattern, JSON.stringify(input));
    assert.equal(r.ask, undefined);
  }
});

test('lệnh treo: đầu vào sai thoát 2 kèm lý do trên stderr và không in kết quả (dạng chữ và JSON)', (t) => {
  const dir = makeDir(t);
  const cases = [
    [['--bay-gio', 'abc', '--agent', 'a=1'], /thời điểm hiện tại/],
    [['--bay-gio', '-5', '--agent', 'a=1'], /thời điểm hiện tại/],
    [['--bay-gio', '1000', '--agent', 'a=xyz'], /hoạt động gần nhất của a/],
    [['--bay-gio', '1000', '--agent', 'a=1.5'], /hoạt động gần nhất của a/],
    [['--bay-gio', '1000', '--agent', 'a=2000'], /nằm sau thời điểm hiện tại/],
    [['--bay-gio', '1000', '--agent', 'a=10,2000'], /đã hỏi lại của a.*nằm sau/],
    [['--bay-gio', '1000', '--agent', 'a=10,x'], /đã hỏi lại của a/],
    [['--bay-gio', '1000', '--agent', 'a=10,20,30'], /tối đa hai thời điểm/],
    [['--bay-gio', '1000', '--agent', 'a=10', '--nguong', '0'], /--nguong/],
    [['--bay-gio', '1000', '--agent', 'a=10', '--nguong', '-5'], /--nguong/],
    [['--bay-gio', '1000', '--agent', 'a=10', '--nguong', '2.5'], /--nguong/],
    [['--bay-gio', '1000', '--agent', 'a=10', '--nguong', 'x'], /--nguong/],
    [['--bay-gio', '1000', '--agent', '=10'], /tên không trống/],
    [['--bay-gio', '1000', '--agent', 'khong-co-dau-bang'], /--agent phải có dạng/],
    [['--bay-gio', '1000', '--agent', 'a=10', '--agent', 'a=20'], /trùng/],
    [['--bay-gio', '1000'], /Thiếu --agent/],
    [['--agent', 'a=10'], /Thiếu --bay-gio/],
  ];
  for (const [args, pattern] of cases) {
    for (const extra of [[], ['--json']]) {
      const r = run([dir, ...args, ...extra]);
      assert.equal(r.status, 2, `${args.join(' ')} ${extra.join('')}: ${r.stdout}${r.stderr}`);
      assert.match(r.stderr, pattern, args.join(' '));
      assert.equal(r.stdout, '', `không in kết quả: ${args.join(' ')}`);
    }
  }
});

test('lệnh treo: thư mục không có thì thoát 2; --help liệt kê lệnh và tuỳ chọn mới', (t) => {
  const missing = run([path.join(os.tmpdir(), 'tf-khong-co-thu-muc-treo'), '--bay-gio', '1', '--agent', 'a=0']);
  assert.equal(missing.status, 2);
  const help = spawnSync(process.execPath, [CLI, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  for (const word of ['treo <thư-mục-lô>', '--bay-gio', '--agent', '--nguong', 'silenceThresholdSeconds']) {
    assert.ok(help.stdout.includes(word), word);
  }
});

// --- Ràng buộc: công cụ không xem đồng hồ, không gọi git, không ghi đĩa ----------------------------------------------

test('silence.mjs không xem đồng hồ và không đụng đĩa hay git', () => {
  const src = fs.readFileSync(path.join(PACKAGE_ROOT, 'lib', 'tickets', 'silence.mjs'), 'utf8');
  assert.doesNotMatch(src, /Date\.now|new Date|performance\.now|node:fs|node:child_process|\bgit\b(?! )/);
});

test('lệnh treo không ghi gì vào thư mục lô', (t) => {
  const dir = makeDir(t, { '01-a.md': '# 01: a\n' });
  const before = fs.readdirSync(dir).sort();
  assert.equal(run([dir, '--bay-gio', '5000', '--agent', 'a=1']).status, 0);
  assert.deepEqual(fs.readdirSync(dir).sort(), before);
});
