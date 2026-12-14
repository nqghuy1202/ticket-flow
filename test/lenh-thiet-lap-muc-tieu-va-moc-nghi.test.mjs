// Lời lệnh thiết lập hỏi ba trường mới kèm giá trị mặc định.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGE_ROOT, createContext } from '../lib/check/index.mjs';

const setup = createContext(PACKAGE_ROOT).read('commands/setup.md');
const line = (f) => setup.split('\n').find((l) => l.includes(`\`${f}\``) && l.includes('mặc định'));

test('lời lệnh thiết lập hỏi ba trường kèm mặc định', () => {
  assert.match(line('maxTickets') ?? '', /mặc định 8/);
  assert.match(line('cleanBreakEvery') ?? '', /mặc định 5/);
  assert.match(line('cleanBreakMode') ?? '', /mặc định `nhac`/);
});

test('README và hướng dẫn có hàng cho ba trường', () => {
  const ctx = createContext(PACKAGE_ROOT);
  for (const f of ['README.md', 'docs/huong-dan.md']) {
    const txt = ctx.read(f);
    for (const [k, d] of [['maxTickets', '8'], ['cleanBreakEvery', '5'], ['cleanBreakMode', '`nhac`']]) {
      const rows = txt.split('\n').filter((l) => l.startsWith(`| \`${k}\``));
      assert.ok(rows.length >= (f === 'README.md' ? 2 : 1), `${f} ${k}`);
      for (const r of rows) assert.ok(r.endsWith(`| ${d} |`), r);
    }
  }
});
