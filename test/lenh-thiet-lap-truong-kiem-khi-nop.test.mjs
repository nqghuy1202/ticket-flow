// Lệnh thiết lập hỏi ba trường kiểm khi nộp (tên trường phải là tên công cụ cấu hình nhận), đưa gợi ý cổng nhẹ
// từ số đo lô gần nhất, và mô tả thời điểm kiểm đầy đủ theo nghĩa mới.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { DEFAULTS, FULL_CHECK_TIMINGS } from '../lib/config/index.mjs';
import { aggregateRework, formatReworkSummary } from '../lib/tickets/metrics.mjs';

const ctx = createContext(PACKAGE_ROOT);
const setup = parseFrontmatter(ctx.read('commands/setup.md')).body;
const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-config.mjs');

const items = new Map([...setup.matchAll(/^(\d+)\. ([\s\S]*?)(?=^\d+\. |^### |^## )/gm)].map((m) => [Number(m[1]), m[2]]));

function tempRepo(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-thiet-lap-nop-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.claude'));
  fs.writeFileSync(path.join(root, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main' }));
  return root;
}
const run = (root, args) => spawnSync(process.execPath, [CLI, ...args, '--repo', root], { encoding: 'utf8' });

// ---------- Tiêu chí 4: ba trường mới, đúng tên công cụ nhận ----------

test('mục 16 của lời lệnh hỏi đúng ba trường; mỗi lệnh --set mẫu của chúng ghi được thật bằng công cụ cấu hình trên repo tạm', (t) => {
  const item = items.get(16);
  assert.ok(item, 'thiếu mục 16 trong bước 3');
  const names = [...item.matchAll(/^\s+- `(\w+)`:/gm)].map((m) => m[1]);
  assert.deepEqual(names, ['submitTestCommand', 'submitLintCommand', 'generatedFilePatterns']);

  const samples = [...item.matchAll(/--set '([^']+)'/g)].map((m) => m[1]).filter((a) => names.includes(a.split('=')[0]));
  assert.equal(samples.length, 3);
  for (const assignment of samples) {
    const root = tempRepo(t);
    const w = run(root, ['write', '--set', assignment]);
    assert.equal(w.status, 0, `${assignment}: ${w.stderr}`);
    const eq = assignment.indexOf('=');
    const key = assignment.slice(0, eq);
    const shown = JSON.parse(run(root, ['show', '--json']).stdout);
    assert.ok(names.includes(key), `tên lạ: ${key}`);
    let want = assignment.slice(eq + 1);
    try {
      want = JSON.parse(want);
    } catch {
      // giữ chuỗi
    }
    assert.deepEqual(shown[key], want, assignment);
    assert.notDeepEqual(shown[key], DEFAULTS[key], `${key}: giá trị mẫu trùng mặc định nên không chứng minh gì`);
  }
});

test('mục 16 nói dò được thì đề xuất, không chắc thì để trống; bước 4 trình ba trường để duyệt', () => {
  const item = items.get(16);
  assert.match(item, /dò được từ script và tệp khai của repo thì đề xuất, không chắc thì để trống/);
  const step4 = setup.slice(setup.indexOf('## Bước 4:'), setup.indexOf('## Bước 5:'));
  for (const f of ['submitTestCommand', 'submitLintCommand', 'generatedFilePatterns', 'fullCheckTiming']) {
    assert.ok(step4.includes(`\`${f}\``), `bước 4 không trình ${f}`);
  }
});

test('bước gợi ý cổng nhẹ: chạy tong-hop trên lô gần nhất khi repo có hook commit, câu chữ khớp đúng đầu ra thật của công cụ', () => {
  const step3 = setup.slice(setup.indexOf('## Bước 3:'), setup.indexOf('## Bước 4:'));
  const hint = step3.split('\n').find((l) => l.includes('Gợi ý cổng nhẹ từ số đo lô gần nhất'));
  assert.ok(hint, 'thiếu bước gợi ý cổng nhẹ');
  assert.match(hint, /chỉ khi `repo\.commitHook` bật/);
  assert.match(hint, /node "\$\{CLAUDE_PLUGIN_ROOT\}\/bin\/tf-lo\.mjs" tong-hop <thư mục lô gần nhất>/);
  assert.match(hint, /đúng hai con số/);
  assert.match(hint, /dòng "Hook của lô": tổng giây hook và phần trăm/);
  assert.match(hint, /từ 20% trở lên/);
  assert.match(hint, /Không có lô nào[^.]*thì hỏi như thường/);

  // Câu chữ lời lệnh trích từ đầu ra của công cụ: dòng gợi ý và dòng "Hook mỗi commit" có thật.
  const rework = aggregateRework(
    [
      { status: 'dat', number: 1, metrics: { timing: { total: 100, implement: 100 } }, turns: { hookSeconds: 600, commits: 2 } },
    ],
    { targetSeconds: 180, lightCommitGate: false },
  );
  const printed = formatReworkSummary(rework);
  assert.match(printed, /Gợi ý: bật cổng commit nhẹ \(repo\.lightCommitGate\)/);
  assert.match(printed, /Hook của lô: tổng 600 giây, 600,0% thời gian thực hiện\./);
  assert.ok(hint.includes('Gợi ý: bật cổng commit nhẹ (repo.lightCommitGate)'), 'lời lệnh trích sai dòng gợi ý');
  assert.ok(hint.includes('"Hook của lô"'), 'lời lệnh trích sai dòng hook của lô');
});

// ---------- Tiêu chí 5: thời điểm kiểm đầy đủ theo nghĩa mới, mặc định 180 giây gồm thực hiện và review ----------

test('lời lệnh mô tả hai giá trị của fullCheckTiming đúng với giá trị công cụ chấp nhận, và công cụ nhận đổi nó', (t) => {
  const item = items.get(15);
  assert.ok(item, 'thiếu mục 15');
  assert.match(item, /Thời điểm lượt kiểm đầy đủ \(`fullCheckTiming`, mặc định `moi-dot`\)/);
  assert.equal(DEFAULTS.fullCheckTiming, 'moi-dot');
  for (const v of FULL_CHECK_TIMINGS) assert.ok(item.includes(`\`${v}\``), `thiếu giá trị ${v}`);
  assert.match(item, /`moi-dot` là chạy lượt kiểm đầy đủ sau mỗi lần một ticket gộp/);
  assert.match(item, /`cuoi-lo` là chạy đúng một lần khi mọi ticket đã gộp/);
  const root = tempRepo(t);
  assert.equal(run(root, ['write', '--set', 'fullCheckTiming=cuoi-lo']).status, 0);
  assert.equal(JSON.parse(run(root, ['show', '--json']).stdout).fullCheckTiming, 'cuoi-lo');
});

test('lời lệnh không còn câu nói trường thời điểm kiểm đầy đủ không có tác dụng hay không được hỏi', () => {
  assert.doesNotMatch(setup, /không còn tác dụng|không có tác dụng|Không hỏi thời điểm lượt kiểm đầy đủ|không có lựa chọn/);
  assert.match(items.get(15), /Trường có tác dụng/);
});

test('lời lệnh ghi mặc định mục tiêu thời gian ticket 180 giây gồm thực hiện và review, khớp mặc định của công cụ', () => {
  assert.equal(DEFAULTS.ticketTargetSeconds, 180);
  assert.match(items.get(11), /`ticketTargetSeconds`, mặc định 180 giây, gồm cả thực hiện và review/);
});
