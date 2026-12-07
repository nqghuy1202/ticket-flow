// Skill chia ticket (to-tickets): ngân sách 10 phút, dạng dòng sự kiện, câu mặc định khớp cấu hình.
// Phần dò văn bản chỉ dùng cho tiêu chí nói về chính văn bản của skill; tên lệnh-con được chạy thật.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext } from '../lib/check/index.mjs';
import { checkFixture } from '../lib/check/fixture.mjs';
import { DEFAULTS } from '../lib/config/index.mjs';
import { parseFactLines } from '../lib/tickets/facts.mjs';

const ctx = createContext(PACKAGE_ROOT);
const text = ctx.read('skills/to-tickets/SKILL.md');
const section = text.slice(text.search(/^## ticket-flow\s*$/m));
const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

/** Khối ngân sách: từ tiêu đề khối tới hết khối đó (dòng trống kép tiếp theo). */
const budgetStart = section.indexOf('Ngân sách 10 phút');
const budget = budgetStart === -1 ? '' : section.slice(budgetStart).split('\n\n')[0] + '\n' + section.slice(budgetStart).split('\n\n').slice(1, 2).join('\n');
const budgetAll = budgetStart === -1 ? '' : section.slice(budgetStart, section.indexOf('Ràng buộc về cỡ ticket và giao diện'));

test('skill có đoạn ngân sách 10 phút với hướng dẫn ước lượng tiêu chí và tệp chạm, không phải trần cứng', () => {
  assert.ok(budgetStart !== -1, 'thiếu khối "Ngân sách 10 phút"');
  assert.match(budgetAll, /10 phút/);
  assert.match(budgetAll, /≤ 3 tiêu chí/);
  assert.match(budgetAll, /≤ khoảng 6 tệp code/);
  assert.match(budgetAll, /hướng dẫn, không phải trần cứng/);
  assert.match(budgetAll, /chuyển đổi/);
  assert.match(budgetAll, /theo khối/);
  assert.match(budgetAll, /tách tiếp/);
  assert.match(budgetAll, /lý do không chia được/);
  assert.ok(budget.length > 0);
});

test('skill quy định dòng sự kiện theo tệp và tên ký hiệu, cấm số dòng, và gọi lệnh kiểm sự kiện', () => {
  const m = /Dạng dòng sự kiện[^\n]*/.exec(section);
  assert.ok(m, 'thiếu quy định dạng dòng sự kiện');
  const rule = section.slice(m.index, m.index + 1500).split('\n\n')[0];
  assert.match(rule, /tên ký hiệu/);
  assert.match(rule, /không ghi số dòng/);
  assert.match(rule, /trước khi trình ticket/);
  const cmd = /`tf-lo ([a-z-]+)[^`]*`/.exec(rule);
  assert.ok(cmd, 'thiếu tên lệnh-con trong quy định');
  assert.equal(cmd[1], 'kiem-su-kien');
  // Lệnh-con có thật: --help thoát 0.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, cmd[1], '--help'], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, new RegExp(`^  ${cmd[1]} <`, 'm'), 'lệnh-con không có trong phần trợ giúp');
  // Ví dụ dòng trong skill đúng dạng lệnh kiểm đọc được.
  const example = /^- `[^`\n]+\.mjs`: `[A-Za-z_$][\w$]*`.*$/m.exec(rule);
  assert.ok(example, 'thiếu dòng ví dụ');
  const parsed = parseFactLines([example[0]]);
  assert.equal(parsed.length, 1);
  assert.ok(parsed[0].symbols.length >= 1);
});

test('câu mặc định của giới hạn số tiêu chí khớp mặc định trong cấu hình của gói', () => {
  const m = /tối đa `maxCriteria` tiêu chí `- \[ \]` \(mặc định (\d+) khi cấu hình không khai\)/.exec(section);
  assert.ok(m, 'thiếu câu mặc định của maxCriteria');
  assert.equal(Number(m[1]), DEFAULTS.maxCriteria);
});

test('mục ghi thay đổi có dòng mô tả ngân sách và dạng dòng sự kiện; bộ kiểm skill chép ngoài vẫn xanh', async () => {
  const changes = section.slice(section.indexOf('Thay đổi so với bản gốc')).split('\n\n')[0];
  assert.match(changes, /ngân sách 10 phút/);
  assert.match(changes, /dạng dòng của mục "Sự kiện đã kiểm"/);
  assert.match(changes, /mặc định của giới hạn số tiêu chí/);
  const files = Object.fromEntries(ctx.files.filter((f) => f.startsWith('skills/to-tickets/')).map((f) => [f, ctx.read(f)]));
  assert.deepEqual(await checkFixture(files), []);
});
