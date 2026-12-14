// Lời hai lệnh cho lô 10 phút: lệnh thiết lập hỏi năm trường mới và ghi đúng tên trường công cụ cấu hình nhận;
// lệnh xem kết quả nêu số đo cả lô từ công cụ, không còn ngưỡng 300 và 420 giây.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { DEFAULTS, KNOWN_KEYS } from '../lib/config/index.mjs';

const ctx = createContext(PACKAGE_ROOT);
const setup = parseFrontmatter(ctx.read('commands/setup.md')).body;
const review = parseFrontmatter(ctx.read('commands/review.md')).body;
const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-config.mjs');

const stepOf = (body, n) => {
  const start = body.indexOf(`## Bước ${n}:`);
  const next = body.indexOf('## Bước ', start + 1);
  return body.slice(start, next === -1 ? undefined : next);
};
const setupStep3 = stepOf(setup, 3);
const setupStep4 = stepOf(setup, 4);
const reviewStep7 = stepOf(review, 7);
const batchPart = reviewStep7.slice(reviewStep7.indexOf('**Số đo cả lô**'), reviewStep7.indexOf('**Số đo lượt của lô**'));

const FIELDS = ['batchTargetSeconds', 'batchReviewThreshold', 'parallel', 'heavySlots', 'repo.lightCommitGate'];

function tempRepo(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-lenh-lo-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.claude'));
  fs.writeFileSync(path.join(root, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main' }));
  return root;
}
const run = (root, args) => spawnSync(process.execPath, [CLI, ...args, '--repo', root], { encoding: 'utf8' });

// ---------- Tiêu chí 1: hỏi năm trường, ghi bằng đúng tên trường công cụ nhận ----------

test('lệnh thiết lập hỏi các trường của lô và mặc định nêu trong lời khớp mặc định thật của công cụ', () => {
  for (const f of FIELDS) {
    assert.ok(KNOWN_KEYS.includes(f), `công cụ cấu hình không biết ${f}`);
    assert.ok(setupStep3.includes(`\`${f}\``), `bước 3 không hỏi ${f}`);
    assert.ok(setupStep4.includes(`\`${f}\``), `bước 4 không trình ${f}`);
  }
  assert.match(setupStep3, new RegExp(`\`batchTargetSeconds\`, mặc định ${DEFAULTS.batchTargetSeconds} giây`));
  assert.match(setupStep3, new RegExp(`\`batchReviewThreshold\`, mặc định ${DEFAULTS.batchReviewThreshold},`));
  assert.match(setupStep3, new RegExp(`\`parallel\`, mặc định ${DEFAULTS.parallel},`));
  assert.match(setupStep3, /`repo\.lightCommitGate`, mặc định `false`/);
  assert.equal(DEFAULTS.repo.lightCommitGate, false);
});

test('lệnh thiết lập hỏi số chỗ song song kèm gợi ý theo số nhân và hỏi số lệnh nặng cùng lúc bằng trường riêng heavySlots', () => {
  assert.match(setupStep3, /availableParallelism\(\)/);
  assert.match(setupStep3, /số nhân/);
  assert.match(setupStep3, new RegExp(`Số lệnh nặng chạy cùng lúc \\(\`heavySlots\`, mặc định ${DEFAULTS.heavySlots},[^\\n]*Trường này tách khỏi \`parallel\``));
  assert.doesNotMatch(setup, /lấy số chỗ từ chính trường `parallel`/);
});

test('mọi lệnh --set mẫu của năm trường trong lời lệnh thiết lập ghi được thật qua công cụ cấu hình', (t) => {
  const mau = [...setup.matchAll(/--set (['"]?)((?:batchTargetSeconds|batchReviewThreshold|parallel|heavySlots|repo\.lightCommitGate)=[^\s'",`]+)\1/g)].map((m) => m[2]);
  const names = new Set(mau.map((a) => a.split('=')[0]));
  for (const f of FIELDS) assert.ok(names.has(f), `thiếu lệnh mẫu --set ${f}=...`);
  for (const assignment of new Set(mau)) {
    const root = tempRepo(t);
    const w = run(root, ['write', '--set', assignment]);
    assert.equal(w.status, 0, `${assignment}: ${w.stderr}`);
    const [key, raw] = assignment.split('=');
    const shown = JSON.parse(run(root, ['show', '--json']).stdout);
    const value = key === 'repo.lightCommitGate' ? shown.repo.lightCommitGate : shown[key];
    if (key === 'heavySlots') assert.equal(shown.parallel, DEFAULTS.parallel, 'đổi heavySlots không đổi parallel');
    assert.equal(value, raw === 'true' ? true : Number.isNaN(Number(raw)) ? raw : Number(raw), assignment);
  }
});

// ---------- Tiêu chí 2: hướng dẫn cổng nhẹ, gói không sửa hook, không còn hỏi thời điểm kiểm đầy đủ ----------

test('lệnh thiết lập có hướng dẫn cổng commit nhẹ theo tên nhánh ticket và nói gói không sửa hook', () => {
  const at = setupStep3.indexOf('`repo.lightCommitGate`');
  const guide = setupStep3.slice(at, setupStep3.indexOf('Cả năm trường luôn được trình'));
  assert.match(guide, /git rev-parse --abbrev-ref HEAD/);
  assert.match(guide, /ticket\/<tính-năng>\/<NN>/);
  assert.match(guide, /bỏ qua test và typecheck/);
  assert.match(guide, /nhánh khác[^\n]*giữ cổng đầy đủ/);
  assert.match(guide, /Gói chỉ sửa hook khi chủ dự án duyệt bản sửa ở lệnh thiết lập; lệnh chạy lô không bao giờ sửa hay bỏ qua hook/);
  assert.doesNotMatch(guide, /Gói không sửa hook của repo đích/);
});

test('lệnh thiết lập hỏi thời điểm kiểm đầy đủ theo nghĩa mới, không còn câu nói không hỏi nó', () => {
  assert.match(setupStep3, /Thời điểm lượt kiểm đầy đủ \(`fullCheckTiming`, mặc định `moi-dot`\)/);
  assert.doesNotMatch(setup, /Không hỏi thời điểm lượt kiểm đầy đủ/);
});

// ---------- Tiêu chí 3: lệnh xem kết quả nêu số đo cả lô đọc từ công cụ ----------

test('lệnh xem kết quả nêu thời gian lô so với đích, review cả lô, giây hook, số lần commit, chờ hàng đợi, đọc từ tong-hop', () => {
  assert.ok(batchPart.length > 0, 'thiếu đoạn Số đo cả lô');
  assert.match(batchPart, /từ `batch` của `tong-hop`, không tự cộng, không tự tính/);
  assert.match(batchPart, /\*\*so với đích\*\* \(`targetSeconds`\)[^\n]*`withinTarget`/);
  assert.match(batchPart, /`overTargetSeconds`/);
  assert.match(batchPart, /`reviewCount`[^\n]*`reviewSeconds`/);
  assert.match(batchPart, /`hookSeconds`[^\n]*`commitCount`/);
  assert.match(batchPart, /thời gian chờ hàng đợi lệnh nặng/);
  assert.match(batchPart, /không đoán/);
});

test('lệnh xem kết quả nêu cách review lô đã dùng bằng lệnh cach-review có thật của công cụ', () => {
  assert.match(batchPart, /cách review lô đã dùng/);
  assert.ok(batchPart.includes('node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" cach-review "<thư-mục-lô>" --json'));
  const help = spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs'), 'cach-review', '--help'], { encoding: 'utf8' });
  assert.notEqual(help.status, 2, help.stderr);
  assert.match(batchPart, /`ca-lo`[^\n]*`tung-ticket`/);
});

// ---------- Tiêu chí 4: không còn 300 và 420, vượt đích chỉ để soi ----------

test('lệnh xem kết quả không còn ngưỡng 300 và 420 giây', () => {
  assert.doesNotMatch(review, /\b300\b/);
  assert.doesNotMatch(review, /\b420\b/);
  assert.doesNotMatch(review, /5 đến 7 phút/);
});

test('lệnh xem kết quả nói rõ vượt đích chỉ để soi', () => {
  assert.match(batchPart, /Vượt đích chỉ để soi: không chặn lô, không đổi trạng thái ticket nào, không coi là lỗi/);
});
