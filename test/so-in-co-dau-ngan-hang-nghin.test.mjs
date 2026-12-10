// Số in dễ đọc: đầu ra chữ của `tong-hop` có dấu chấm ngăn hàng nghìn cho giây, token, lượt gọi công cụ;
// JSON và dòng số đo trong tệp ticket giữ số thô (công cụ đọc lại bằng máy). Gọi code thật, lô tạm, không mạng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { formatCount, formatMetricLines, readMetrics, readTurnMetrics } from '../lib/tickets/metrics.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const ok = (args) => {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  assert.equal(r.status, 0, `${args.join(' ')}: ${r.stdout}${r.stderr}`);
  return r.stdout;
};

function lot(t, result) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-so-in-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(
    path.join(dir, '01-t.md'),
    `# 01: Ticket 1\n\n**What to build:** việc\n\n**Blocked by:** None\n\n**Status:** dat\n\n- [ ] một\n\n## Kết quả\n\n- Trạng thái: dat\n${result}\n`,
  );
  return dir;
}

test('formatCount: ba ví dụ đã chốt, số dưới 1.000, số lẻ, số âm và giá trị không phải số', () => {
  assert.equal(formatCount(3832), '3.832');
  assert.equal(formatCount(26414), '26.414');
  assert.equal(formatCount(999), '999');
  assert.equal(formatCount(1000), '1.000');
  assert.equal(formatCount(1250000), '1.250.000');
  assert.equal(formatCount(595.23), '595.23');
  assert.equal(formatCount(1595.23), '1.595.23');
  assert.equal(formatCount(-3832), '-3.832');
  assert.equal(formatCount(0), '0');
  assert.equal(formatCount(null), 'null');
});

test('tong-hop dạng chữ in giây làm lại có dấu ngăn; JSON giữ số 3832', (t) => {
  const dir = lot(t, '- Thời gian (giây): thực hiện 100, sửa lại 3832, tổng 3932');
  const text = ok(['tong-hop', dir]);
  assert.match(text, /Giây làm lại: 3\.832 giây \(/);
  assert.ok(!/3832/.test(text), text);
  const json = JSON.parse(ok(['tong-hop', dir, '--json']));
  assert.equal(json.rework.reworkSeconds, 3832);
  assert.equal(json.batch.workSeconds, 3932);
});

test('tong-hop dạng chữ in token và lượt gọi công cụ có dấu ngăn, commit và số dưới 1.000 giữ nguyên; JSON giữ số thô', (t) => {
  const dir = lot(t, '- Số đo lượt agent: lượt gọi công cụ 1170, token 1250000, commit 2, giây hook 14');
  const text = ok(['tong-hop', dir]);
  assert.match(text, /lượt gọi công cụ: trung vị 1\.170, tổng 1\.170 \(1 ticket có số\)\./);
  assert.match(text, /token: trung vị 1\.250\.000, tổng 1\.250\.000/);
  assert.match(text, /commit: trung vị 2, tổng 2/);
  assert.match(text, /giây hook: trung vị 14, tổng 14/);
  const json = JSON.parse(ok(['tong-hop', dir, '--json']));
  assert.equal(json.turns.tokens.total, 1250000);
  assert.equal(json.turns.toolCalls.median, 1170);
});

test('dòng số đo trong tệp ticket giữ số thô và đọc lại được', () => {
  const lines = formatMetricLines({
    durations: { implement: 1500, test: 30, review: 45, merge: 10, fix: 2000 },
    turns: { toolCalls: 1170, tokens: 1250000, commits: 2, hookSeconds: 14 },
  }).join('\n');
  assert.match(lines, /1500/);
  assert.match(lines, /token 1250000/);
  assert.ok(!/\d\.\d{3}/.test(lines), lines);
  assert.equal(readMetrics(`## Kết quả\n\n${lines}\n`).timing.fix, 2000);
  assert.equal(readTurnMetrics(`## Kết quả\n\n${lines}\n`).tokens, 1250000);
});
