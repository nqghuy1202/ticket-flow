// Ba trường cấu hình của làn: laneSmallTargetSeconds, laneMediumTargetSeconds, laneParallelChecks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, KNOWN_KEYS, resolveConfig } from '../lib/config/index.mjs';

const base = { targetBranch: 'main' };

test('ba trường làn có mặc định 480, 1200 và false', () => {
  assert.equal(DEFAULTS.laneSmallTargetSeconds, 480);
  assert.equal(DEFAULTS.laneMediumTargetSeconds, 1200);
  assert.equal(DEFAULTS.laneParallelChecks, false);
  for (const k of ['laneSmallTargetSeconds', 'laneMediumTargetSeconds', 'laneParallelChecks']) assert.ok(KNOWN_KEYS.includes(k), k);
});

test('cấu hình cũ thiếu ba trường vẫn hợp lệ và được điền mặc định', () => {
  const r = resolveConfig(JSON.stringify(base));
  assert.equal(r.ok, true);
  assert.equal(r.config.laneSmallTargetSeconds, 480);
  assert.equal(r.config.laneMediumTargetSeconds, 1200);
  assert.equal(r.config.laneParallelChecks, false);
});

for (const field of ['laneSmallTargetSeconds', 'laneMediumTargetSeconds']) {
  for (const bad of [0, -1, 1.5, '480', null]) {
    test(`${field} = ${JSON.stringify(bad)} bị từ chối`, () => {
      const r = resolveConfig({ ...base, [field]: bad });
      assert.equal(r.ok, false);
      assert.equal(r.errors.some((e) => e.field === field), true);
    });
  }
  test(`${field} giá trị đúng được nhận`, () => {
    const r = resolveConfig({ ...base, [field]: 900 });
    assert.equal(r.ok, true);
    assert.equal(r.config[field], 900);
  });
}

test('laneParallelChecks chỉ nhận true hoặc false', () => {
  assert.equal(resolveConfig({ ...base, laneParallelChecks: true }).config.laneParallelChecks, true);
  for (const bad of ['true', 1, null]) {
    const r = resolveConfig({ ...base, laneParallelChecks: bad });
    assert.equal(r.ok, false, JSON.stringify(bad));
    assert.equal(r.errors.some((e) => e.field === 'laneParallelChecks'), true);
  }
});
