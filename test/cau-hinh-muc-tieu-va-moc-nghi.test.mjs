// Ba trường cấu hình mới: maxTickets, cleanBreakEvery, cleanBreakMode.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { DEFAULTS, validateConfig, withDefaults, CLEAN_BREAK_MODES } from '../lib/config/index.mjs';

const base = () => ({ ...withDefaults({}), targetBranch: 'main' });
const text = (cfg) => JSON.stringify(validateConfig(cfg));

test('cấu hình rỗng nhận 8, 5, nhac', () => {
  const c = withDefaults({});
  assert.equal(c.maxTickets, 8);
  assert.equal(c.cleanBreakEvery, 5);
  assert.equal(c.cleanBreakMode, 'nhac');
  assert.equal(DEFAULTS.maxTickets, 8);
  assert.equal(validateConfig(base()).length, 0);
});

for (const field of ['maxTickets', 'cleanBreakEvery']) {
  for (const bad of [0, -1, 2.5, '3']) {
    test(`${field}=${JSON.stringify(bad)} báo lỗi nêu tên trường`, () => {
      const t = text({ ...base(), [field]: bad });
      assert.ok(t.includes(field), t);
    });
  }
  test(`${field}=3 hợp lệ`, () => assert.equal(validateConfig({ ...base(), [field]: 3 }).length, 0));
}

test('cleanBreakMode lạ báo lỗi nêu tên trường và hai giá trị', () => {
  const t = text({ ...base(), cleanBreakMode: 'khac' });
  assert.ok(t.includes('cleanBreakMode') && t.includes('nhac') && t.includes('dung'), t);
  assert.deepEqual([...CLEAN_BREAK_MODES], ['nhac', 'dung']);
});

test('cleanBreakMode=dung hợp lệ', () => {
  assert.equal(validateConfig({ ...base(), cleanBreakMode: 'dung' }).length, 0);
});

test('tf-config show --json in ba trường mặc định', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-moc-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.claude'));
  fs.writeFileSync(path.join(root, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main' }));
  const r = spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-config.mjs'), 'show', '--json', '--repo', root], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const o = JSON.parse(r.stdout);
  assert.equal(o.maxTickets, 8);
  assert.equal(o.cleanBreakEvery, 5);
  assert.equal(o.cleanBreakMode, 'nhac');
});
