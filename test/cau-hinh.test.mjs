// Logic thuần của cấu hình dự án: mặc định, kiểm giá trị, gộp, đề xuất.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONFIG_FILE,
  DEFAULTS,
  EFFORTS,
  applyOverrides,
  buildProposal,
  formatConfig,
  mergeConfig,
  parseAssignment,
  resolveConfig,
  serializeConfig,
  validateConfig,
  withDefaults,
} from '../lib/config/index.mjs';

const fieldsOf = (r) => r.errors.map((e) => e.field);

test('tệp cấu hình nằm ở .claude/ticket-flow.json', () => {
  assert.equal(CONFIG_FILE, '.claude/ticket-flow.json');
});

// Tiêu chí 1: thiếu trường thì nhận đủ mặc định.
test('cấu hình chỉ có nhánh đích nhận đủ mặc định: sửa tối đa 2, hai cặp model + mức suy luận của hai agent', () => {
  const r = resolveConfig('{ "targetBranch": "main" }');
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.equal(r.config.targetBranch, 'main');
  assert.equal(r.config.maxFixAttempts, 2);
  assert.deepEqual(r.config.stages, {
    implementer: { model: 'claude-sonnet-5-5', effort: 'medium' },
    reviewer: { model: 'claude-sonnet-5-5', effort: 'high' },
  });
  assert.equal(r.config.testCommand, '');
  assert.equal(r.config.workDir, '.scratch');
  assert.deepEqual(r.config.language, { conversation: 'vi', docs: 'vi', commit: 'en' });
  assert.deepEqual(r.config.repo, { commitHook: false, docCoupling: false, lightCommitGate: false, glossary: null, adrDir: null, webUi: false, astryx: false, docCouplingRule: '', hookChecks: [], docUpdateTiming: 'cung-commit', systemMap: null });
});

test('thiếu một phần trong đối tượng lồng nhau thì phần còn lại lấy mặc định, phần đã ghi giữ nguyên', () => {
  const r = resolveConfig({
    targetBranch: 'develop',
    stages: { implementer: { effort: 'xhigh' } },
    language: { commit: 'vi' },
    ghiChuRieng: 'giữ',
  });
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.deepEqual(r.config.stages.implementer, { model: 'claude-sonnet-5-5', effort: 'xhigh' });
  assert.equal(r.config.stages.thinking, undefined, 'chặng suy nghĩ không có mặc định');
  assert.deepEqual(r.config.language, { conversation: 'vi', docs: 'vi', commit: 'vi' });
  assert.equal(r.config.ghiChuRieng, 'giữ');
});

test('mặc định khai một chỗ, không bị sửa qua kết quả trả về', () => {
  const c = withDefaults({});
  c.stages.reviewer.model = 'khac';
  c.maxFixAttempts = 9;
  assert.equal(DEFAULTS.stages.reviewer.model, 'claude-sonnet-5-5');
  assert.equal(DEFAULTS.maxFixAttempts, 2);
  assert.ok(Object.isFrozen(DEFAULTS.stages.reviewer));
  assert.deepEqual(EFFORTS, ['low', 'medium', 'high', 'xhigh', 'max']);
});

// Tiêu chí 2: giá trị sai cho lỗi nêu tên trường.
test('số lần sửa tối đa âm báo lỗi ở trường maxFixAttempts', () => {
  const r = resolveConfig({ targetBranch: 'main', maxFixAttempts: -1 });
  assert.equal(r.ok, false);
  assert.deepEqual(fieldsOf(r), ['maxFixAttempts']);
  assert.match(r.errors[0].message, /từ 0 trở lên/);
});

test('mức suy luận lạ báo lỗi nêu đúng chặng', () => {
  const r = resolveConfig({ targetBranch: 'main', stages: { reviewer: { effort: 'ultra' } } });
  assert.equal(r.ok, false);
  assert.deepEqual(fieldsOf(r), ['stages.reviewer.effort']);
  assert.match(r.errors[0].message, /low\|medium\|high\|xhigh\|max/);
});

test('nhánh đích trống hoặc thiếu báo lỗi ở trường targetBranch', () => {
  for (const input of [{}, { targetBranch: '' }, { targetBranch: '   ' }]) {
    const r = resolveConfig(input);
    assert.equal(r.ok, false);
    assert.deepEqual(fieldsOf(r), ['targetBranch']);
    assert.match(r.errors[0].message, /nhánh đích trống/);
  }
});

test('nhiều giá trị sai cùng lúc: mỗi lỗi nêu tên trường của nó', () => {
  const errors = validateConfig(
    withDefaults({
      targetBranch: 'main',
      maxFixTickets: 1.5,
      maxFixAttempts: -1,
      testCommand: null,
      workDir: '../ngoai',
      language: { docs: '' },
      stages: { implementer: { model: '' } },
      repo: { commitHook: 'co', glossary: '' },
    }),
  );
  assert.deepEqual(errors.map((e) => e.field).sort(), [
    'language.docs',
    'maxFixAttempts',
    'maxFixTickets',
    'repo.commitHook',
    'repo.glossary',
    'stages.implementer.model',
    'testCommand',
    'workDir',
  ]);
});

test('JSON hỏng hoặc không phải đối tượng thì báo lỗi rõ', () => {
  assert.match(resolveConfig('{ targetBranch: main').errors[0].message, /JSON không hợp lệ/);
  assert.match(resolveConfig('[1, 2]').errors[0].message, /đối tượng JSON/);
});

// Tiêu chí 3: gộp mới vào cũ giữ nguyên trường người dùng đã sửa.
test('gộp giữ nguyên trường người dùng sửa tay, kể cả khoá lạ; chỉ điền trường còn thiếu', () => {
  const existing = {
    targetBranch: 'develop',
    testCommand: 'npm run test:ci',
    parallel: 1,
    stages: { implementer: { model: 'model-rieng', effort: 'max' } },
    repo: { commitHook: false },
    ghiChuNhom: { nguoiPhuTrach: 'nhóm A' },
  };
  const incoming = {
    targetBranch: 'main',
    testCommand: 'npm test',
    repo: { commitHook: true, docCoupling: true, glossary: 'CONTEXT.md', adrDir: 'docs/adr' },
  };
  const merged = mergeConfig(existing, incoming);
  assert.equal(merged.targetBranch, 'develop');
  assert.equal(merged.testCommand, 'npm run test:ci');
  assert.equal(merged.parallel, 1);
  assert.deepEqual(merged.stages.implementer, { model: 'model-rieng', effort: 'max' });
  assert.deepEqual(merged.repo, { commitHook: false, docCoupling: true, glossary: 'CONTEXT.md', adrDir: 'docs/adr' });
  assert.deepEqual(merged.ghiChuNhom, { nguoiPhuTrach: 'nhóm A' });
  assert.deepEqual(existing.repo, { commitHook: false }, 'không sửa đối tượng đầu vào');
});

test('đề xuất khi chạy lại: giá trị cũ là mặc định, báo trường dò được khác, quyết định người dùng ghi đè', () => {
  const existing = { targetBranch: 'develop', parallel: 2, testCommand: 'make check', khoaLa: true };
  const detected = { targetBranch: 'main', testCommand: 'npm test', repo: { commitHook: true, docCoupling: false, glossary: null, adrDir: null } };

  const p = buildProposal({ existing, detected });
  assert.equal(p.isNew, false);
  assert.deepEqual(p.errors, []);
  assert.equal(p.config.targetBranch, 'develop');
  assert.equal(p.config.parallel, 2);
  assert.equal(p.config.khoaLa, true);
  assert.equal(p.config.repo.commitHook, true);
  assert.deepEqual(p.conflicts.map((c) => c.field).sort(), ['targetBranch', 'testCommand']);

  const chot = buildProposal({ existing, detected, overrides: { targetBranch: 'main', parallel: 4 } });
  assert.equal(chot.config.targetBranch, 'main');
  assert.equal(chot.config.parallel, 4);
  assert.equal(chot.config.testCommand, 'make check');
  assert.deepEqual(chot.conflicts.map((c) => c.field), ['testCommand']);
});

test('đề xuất lần đầu: lấy giá trị dò được; không có lệnh test thì có lưu ý cổng kiểm chỉ còn review', () => {
  const p = buildProposal({ existing: null, detected: { targetBranch: 'main', repo: { commitHook: false, docCoupling: false, glossary: null, adrDir: null } } });
  assert.equal(p.isNew, true);
  assert.deepEqual(p.errors, []);
  assert.equal(p.config.targetBranch, 'main');
  assert.equal(p.config.testCommand, '');
  assert.match(p.notes.join('\n'), /chỉ còn bước review/);

  const khongNhanh = buildProposal({ existing: null, detected: {} });
  assert.deepEqual(khongNhanh.errors.map((e) => e.field), ['targetBranch']);
});

test('applyOverrides ghi đè trường lồng nhau mà không đụng trường khác', () => {
  const c = applyOverrides({ stages: { thinking: { model: 'a', effort: 'low' } } }, { 'stages.thinking.effort': 'max' });
  assert.deepEqual(c, { stages: { thinking: { model: 'a', effort: 'max' } } });
});

test('phép gán dòng lệnh: số, null, chuỗi; khoá lạ bị từ chối', () => {
  assert.deepEqual(parseAssignment('maxFixAttempts=4'), { ok: true, key: 'maxFixAttempts', value: 4 });
  assert.deepEqual(parseAssignment('repo.glossary=null'), { ok: true, key: 'repo.glossary', value: null });
  assert.deepEqual(parseAssignment('testCommand=npm run test:unit'), { ok: true, key: 'testCommand', value: 'npm run test:unit' });
  assert.deepEqual(parseAssignment('testCommand=""'), { ok: true, key: 'testCommand', value: '' });
  assert.equal(parseAssignment('paralel=4').ok, false);
  assert.equal(parseAssignment('khongcodau').ok, false);
});

test('ghi tệp: JSON thụt 2, thứ tự khoá theo mặc định, đọc lại ra đúng cấu hình', () => {
  const config = withDefaults({ ghiChu: 'x', targetBranch: 'main' });
  const text = serializeConfig(config);
  assert.ok(text.endsWith('}\n'));
  assert.deepEqual(Object.keys(JSON.parse(text)).slice(0, 3), ['targetBranch', 'testCommand', 'language']);
  assert.deepEqual(resolveConfig(text).config, config);
});

test('in cấu hình hiệu lực đánh dấu trường lấy từ mặc định', () => {
  const fromFile = { targetBranch: 'main', parallel: 5 };
  const text = formatConfig(withDefaults(fromFile), fromFile);
  assert.match(text, /^targetBranch: "main"$/m);
  assert.match(text, /^parallel: 5$/m);
  assert.match(text, /^maxFixAttempts: 2 {2}\(mặc định\)$/m);
  assert.match(text, /^testCommand: \(trống\) {2}\(mặc định\)$/m);
  assert.match(text, /^stages\.implementer\.model: "claude-sonnet-5-5" {2}\(mặc định\)$/m);
});
