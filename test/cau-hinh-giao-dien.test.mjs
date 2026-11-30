// Năm trường cấu hình thêm cho giao diện, tài liệu ghép, hook và giới hạn tiêu chí.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, KNOWN_KEYS, buildProposal, mergeConfig, parseAssignment, resolveConfig, withDefaults } from '../lib/config/index.mjs';

const fieldsOf = (r) => r.errors.map((e) => e.field);
const base = { targetBranch: 'main' };

// Tiêu chí 1: thiếu năm trường mới thì nhận đủ mặc định, cấu hình cũ vẫn hợp lệ.
test('cấu hình cũ thiếu năm trường mới vẫn hợp lệ và nhận mặc định', () => {
  const r = resolveConfig({ ...base, repo: { commitHook: true, docCoupling: true, glossary: null, adrDir: null } });
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.equal(r.config.repo.webUi, false);
  assert.equal(r.config.repo.astryx, false);
  assert.equal(r.config.repo.docCouplingRule, '');
  assert.deepEqual(r.config.repo.hookChecks, []);
  assert.equal(r.config.maxCriteria, 5);
  assert.equal(r.config.repo.commitHook, true, 'trường cũ giữ nguyên');
});

test('cấu hình chỉ có nhánh đích (không có đối tượng repo) cũng nhận đủ năm mặc định', () => {
  const r = resolveConfig(base);
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.deepEqual([r.config.repo.webUi, r.config.repo.astryx, r.config.repo.docCouplingRule, r.config.repo.hookChecks, r.config.maxCriteria], [false, false, '', [], 5]);
});

test('giá trị người dùng ghi cho năm trường mới được giữ nguyên', () => {
  const r = resolveConfig({
    ...base,
    maxCriteria: 3,
    repo: { webUi: true, astryx: true, docCouplingRule: 'bảng ghép trong docs/map.md', hookChecks: ['npm run lint', 'npm test'] },
  });
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.equal(r.config.maxCriteria, 3);
  assert.deepEqual([r.config.repo.webUi, r.config.repo.astryx, r.config.repo.docCouplingRule], [true, true, 'bảng ghép trong docs/map.md']);
  assert.deepEqual(r.config.repo.hookChecks, ['npm run lint', 'npm test']);
});

test('mặc định mảng hookChecks không bị sửa qua kết quả trả về', () => {
  const c = withDefaults({});
  c.repo.hookChecks.push('x');
  assert.deepEqual(DEFAULTS.repo.hookChecks, []);
  assert.ok(Object.isFrozen(DEFAULTS.repo.hookChecks));
});

// Tiêu chí 2: sai kiểu từng trường mới thì báo lỗi kèm tên trường.
test('sai kiểu ở từng trường mới: lỗi nêu đúng tên trường', () => {
  const cases = [
    ['repo.webUi', { repo: { webUi: 'có' } }],
    ['repo.astryx', { repo: { astryx: 1 } }],
    ['repo.docCouplingRule', { repo: { docCouplingRule: ['a'] } }],
    ['repo.hookChecks', { repo: { hookChecks: 'npm test' } }],
    ['repo.hookChecks', { repo: { hookChecks: ['npm test', 5] } }],
    ['repo.hookChecks', { repo: { hookChecks: ['  '] } }],
    ['maxCriteria', { maxCriteria: '5' }],
  ];
  for (const [field, patch] of cases) {
    const r = resolveConfig({ ...base, ...patch });
    assert.equal(r.ok, false, `${field} phải bị báo lỗi`);
    assert.deepEqual(fieldsOf(r), [field]);
  }
});

test('số tiêu chí tối đa phải là số nguyên dương', () => {
  for (const bad of [0, -1, 2.5, null, NaN, '3']) {
    const r = resolveConfig({ ...base, maxCriteria: bad });
    assert.equal(r.ok, false, `maxCriteria=${String(bad)}`);
    assert.deepEqual(fieldsOf(r), ['maxCriteria']);
    assert.match(r.errors[0].message, /số nguyên dương/);
  }
  for (const good of [1, 5, 12]) assert.ok(resolveConfig({ ...base, maxCriteria: good }).ok);
});

test('mô tả tài liệu ghép trống là hợp lệ', () => {
  assert.ok(resolveConfig({ ...base, repo: { docCouplingRule: '' } }).ok);
  assert.ok(resolveConfig({ ...base, repo: { hookChecks: [] } }).ok);
});

// Sửa tay qua lệnh dòng lệnh cấu hình: khoá mới là khoá hợp lệ của --set.
test('--set nhận cả năm khoá mới, đọc đúng kiểu', () => {
  for (const k of ['maxCriteria', 'repo.webUi', 'repo.astryx', 'repo.docCouplingRule', 'repo.hookChecks']) assert.ok(KNOWN_KEYS.includes(k), k);
  assert.deepEqual(parseAssignment('maxCriteria=4'), { ok: true, key: 'maxCriteria', value: 4 });
  assert.deepEqual(parseAssignment('repo.webUi=true'), { ok: true, key: 'repo.webUi', value: true });
  assert.deepEqual(parseAssignment('repo.hookChecks=["npm run lint","npm test"]'), { ok: true, key: 'repo.hookChecks', value: ['npm run lint', 'npm test'] });
  assert.deepEqual(parseAssignment('repo.hookChecks=[]'), { ok: true, key: 'repo.hookChecks', value: [] });
  assert.deepEqual(parseAssignment('repo.docCouplingRule=bảng ghép ở docs/map.md'), { ok: true, key: 'repo.docCouplingRule', value: 'bảng ghép ở docs/map.md' });
});

test('đề xuất: --set ghi đè trường mới; sai kiểu bị báo; cấu hình cũ có sẵn thì giữ', () => {
  const ok = buildProposal({ existing: base, detected: {}, overrides: { 'repo.webUi': true, maxCriteria: 4 } });
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.config.repo.webUi, true);
  assert.equal(ok.config.maxCriteria, 4);
  const bad = buildProposal({ existing: base, detected: {}, overrides: { maxCriteria: 0 } });
  assert.deepEqual(bad.errors.map((e) => e.field), ['maxCriteria']);
  const kept = mergeConfig({ maxCriteria: 3, repo: { hookChecks: ['make check'] } }, { repo: { hookChecks: ['npm test'], webUi: true } });
  assert.equal(kept.maxCriteria, 3);
  assert.deepEqual(kept.repo.hookChecks, ['make check']);
  assert.equal(kept.repo.webUi, true);
});
