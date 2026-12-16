// Cấu hình dự án của ticket-flow: logic thuần (không đọc đĩa).
// Mọi lệnh, skill và bộ kiểm của gói lấy giá trị mặc định từ DEFAULTS ở đây, không khai lại chỗ khác.
import { EFFORTS } from '../check/rules/phan-dau-tep.mjs';

export { EFFORTS };

/** Đường dẫn tệp cấu hình, tương đối với gốc repo đích. */
export const CONFIG_FILE = '.claude/ticket-flow.json';

const deepFreeze = (o) => {
  for (const v of Object.values(o)) if (isPlainObject(v) || Array.isArray(v)) deepFreeze(v);
  return Object.freeze(o);
};

/**
 * Giá trị mặc định (thứ tự khoá ở đây cũng là thứ tự khi ghi tệp).
 * `targetBranch` để trống: không có mặc định cứng, lệnh thiết lập dò; trống thì cấu hình không hợp lệ.
 */
export const DEFAULTS = deepFreeze({
  targetBranch: '',
  testCommand: '',
  language: { conversation: 'vi', docs: 'vi', commit: 'en' },
  workDir: '.scratch',
  maxFixAttempts: 2,
  maxFixTickets: 3,
  maxCriteria: 3,
  ticketTargetSeconds: 180,
  silenceThresholdSeconds: 600,
  batchTargetSeconds: 600,
  batchReviewThreshold: 3,
  parallel: 1,
  heavySlots: 1,
  fullCheckTiming: 'moi-dot',
  maxTickets: 8,
  cleanBreakEvery: 5,
  cleanBreakMode: 'nhac',
  laneSmallTargetSeconds: 480,
  laneMediumTargetSeconds: 1200,
  laneParallelChecks: false,
  submitTestCommand: '',
  submitLintCommand: '',
  generatedFilePatterns: [],
  typecheckCommand: '',
  fullCheckCommands: [],
  depDirs: ['node_modules'],
  stages: {
    implementer: { model: 'claude-sonnet-5-5', effort: 'medium' },
    reviewer: { model: 'claude-sonnet-5-5', effort: 'high' },
  },
  testEnv: {
    target: '',
    login: '',
    allowWrite: false,
  },
  repo: {
    commitHook: false,
    docCoupling: false,
    lightCommitGate: false,
    glossary: null,
    adrDir: null,
    webUi: false,
    astryx: false,
    docCouplingRule: '',
    hookChecks: [],
    docUpdateTiming: 'cung-commit',
    systemMap: null,
  },
});

/** Giá trị của `testEnv.login` khi người dùng tự đăng nhập vào môi trường thử (không có tệp tài khoản thử). */
export const LOGIN_BY_USER = 'người dùng tự đăng nhập';

/** Hai giá trị cho phép của `repo.docUpdateTiming`: sửa tài liệu ghép cùng commit, hoặc gom về cuối lô. */
export const DOC_UPDATE_TIMINGS = Object.freeze(['cung-commit', 'cuoi-lo']);

/** Hai giá trị cho phép của `cleanBreakMode`: chỉ nhắc rồi chạy tiếp, hoặc dừng hẳn ở điểm an toàn. */
export const CLEAN_BREAK_MODES = Object.freeze(['nhac', 'dung']);

/** Hai giá trị cho phép của `fullCheckTiming`: kiểm đầy đủ sau mỗi đợt gộp, hoặc một lần khi mọi ticket đã gộp. */
export const FULL_CHECK_TIMINGS = Object.freeze(['moi-dot', 'cuoi-lo']);

export function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

/** Mọi đường dẫn lá của DEFAULTS, dạng `a.b.c`. */
export const KNOWN_KEYS = Object.freeze(flatten(DEFAULTS).map(([k]) => k));

/**
 * Trải đối tượng thành các cặp [đường-dẫn, giá-trị] ở lá (mảng và null tính là lá).
 * @returns {[string, unknown][]}
 */
export function flatten(obj, prefix = '') {
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (isPlainObject(v) && Object.keys(v).length) out.push(...flatten(v, key));
    else out.push([key, v]);
  }
  return out;
}

export function getPath(obj, key) {
  let cur = obj;
  for (const part of key.split('.')) {
    if (!isPlainObject(cur) || !(part in cur)) return undefined;
    cur = cur[part];
  }
  return cur;
}

/** Trả bản sao có `key` = `value` (tạo đối tượng trung gian nếu thiếu). */
export function setPath(obj, key, value) {
  const out = clone(obj) ?? {};
  const parts = key.split('.');
  let cur = out;
  for (const part of parts.slice(0, -1)) {
    if (!isPlainObject(cur[part])) cur[part] = {};
    cur = cur[part];
  }
  cur[parts.at(-1)] = value;
  return out;
}

/**
 * Gộp sâu: khoá có trong `primary` thắng, `secondary` chỉ điền khoá còn thiếu.
 * Khoá lạ của cả hai được giữ. Thứ tự: khoá của `order` trước, rồi khoá còn lại.
 */
function fillMissing(primary, secondary, order = secondary) {
  if (!isPlainObject(primary) || !isPlainObject(secondary)) {
    return clone(primary === undefined ? secondary : primary);
  }
  const keys = [...new Set([...Object.keys(order ?? {}), ...Object.keys(secondary), ...Object.keys(primary)])];
  const out = {};
  for (const k of keys) {
    if (!(k in primary) && !(k in secondary)) continue;
    if (!(k in primary) || primary[k] === undefined) out[k] = clone(secondary[k]);
    else if (!(k in secondary)) out[k] = clone(primary[k]);
    else out[k] = fillMissing(primary[k], secondary[k], isPlainObject(order) ? order[k] : undefined);
  }
  return out;
}

/** Điền mặc định cho mọi trường thiếu; giữ giá trị và khoá lạ người dùng đã ghi. */
export function withDefaults(partial = {}) {
  return fillMissing(isPlainObject(partial) ? partial : {}, DEFAULTS, DEFAULTS);
}

/**
 * Gộp cấu hình mới (vd giá trị dò được) vào cấu hình cũ: mọi trường đã có trong `existing`
 * (kể cả trường sửa tay, khoá lạ) giữ nguyên; `incoming` chỉ điền trường còn thiếu.
 * Muốn đổi một trường đã có thì dùng `applyOverrides`.
 */
export function mergeConfig(existing, incoming) {
  return fillMissing(isPlainObject(existing) ? existing : {}, isPlainObject(incoming) ? incoming : {}, DEFAULTS);
}

/** Ghi đè từng trường theo `{ 'a.b': giá-trị }` (quyết định người dùng vừa chốt). */
export function applyOverrides(config, overrides = {}) {
  let out = clone(config) ?? {};
  for (const [key, value] of Object.entries(overrides)) out = setPath(out, key, value);
  return out;
}

/**
 * Đọc một phép gán `khoá=giá-trị` của dòng lệnh. Giá trị đọc như JSON nếu được
 * (số, true/false, null, chuỗi có ngoặc), không thì giữ nguyên là chuỗi.
 * @returns {{ ok: true, key: string, value: unknown } | { ok: false, error: string }}
 */
export function parseAssignment(text) {
  const i = text.indexOf('=');
  if (i <= 0) return { ok: false, error: `phép gán phải dạng khoá=giá-trị: ${text}` };
  const key = text.slice(0, i).trim();
  if (!KNOWN_KEYS.includes(key)) {
    return { ok: false, error: `khoá lạ "${key}"; khoá hợp lệ: ${KNOWN_KEYS.join(', ')}` };
  }
  const raw = text.slice(i + 1);
  let value = raw;
  try {
    value = JSON.parse(raw);
  } catch {
    // giữ chuỗi
  }
  return { ok: true, key, value };
}

const STRING_KEYS = ['language.conversation', 'language.docs', 'language.commit'];
const STAGES = Object.keys(DEFAULTS.stages);

/**
 * Kiểm mục môi trường thử. Cả mục trống (target và login đều "") nghĩa là repo chưa có môi trường thử.
 * Chỉ kiểm kiểu và quan hệ giữa các trường; không đọc tệp tài khoản thử, không kiểm tệp có tồn tại.
 */
function validateTestEnv(env, err) {
  if (!isPlainObject(env)) return err('testEnv', 'phải là đối tượng { target, login, allowWrite }');
  if (typeof env.target !== 'string') err('testEnv.target', 'phải là chuỗi: địa chỉ để mở hoặc lệnh bật ("" nếu repo chưa có môi trường thử)');
  if (typeof env.login !== 'string') {
    err('testEnv.login', `phải là chuỗi: đường dẫn tệp tài khoản thử hoặc "${LOGIN_BY_USER}" ("" nếu repo chưa có môi trường thử)`);
  } else if (typeof env.target === 'string' && env.target.trim() && !env.login.trim()) {
    err('testEnv.login', `cách đăng nhập không được trống khi đã có địa chỉ; khai đường dẫn tệp tài khoản thử hoặc "${LOGIN_BY_USER}"`);
  }
  if (typeof env.allowWrite !== 'boolean') err('testEnv.allowWrite', 'phải là true hoặc false (có cho ghi dữ liệu khi thử không)');
}

/**
 * Kiểm cấu hình (đã điền mặc định). Mỗi lỗi nêu tên trường.
 * @returns {{ field: string, message: string }[]}
 */
export function validateConfig(config) {
  const errors = [];
  const err = (field, message) => errors.push({ field, message });
  if (!isPlainObject(config)) return [{ field: '(gốc)', message: 'cấu hình phải là một đối tượng JSON' }];

  const branch = config.targetBranch;
  if (typeof branch !== 'string' || !branch.trim()) err('targetBranch', 'nhánh đích trống; khai tên nhánh, vd "main"');
  else if (/\s/.test(branch)) err('targetBranch', `tên nhánh không được có khoảng trắng: "${branch}"`);

  if (typeof config.testCommand !== 'string') err('testCommand', 'phải là chuỗi (để "" nếu repo không có lệnh test)');

  for (const key of STRING_KEYS) {
    const v = getPath(config, key);
    if (typeof v !== 'string' || !v.trim()) err(key, 'phải là mã ngôn ngữ không trống, vd "vi" hoặc "en"');
  }

  const dir = config.workDir;
  if (typeof dir !== 'string' || !dir.trim()) err('workDir', 'thư mục làm việc không được trống');
  else if (/^([A-Za-z]:)?[\\/]/.test(dir) || dir.split(/[\\/]/).includes('..')) {
    err('workDir', `phải là đường dẫn tương đối nằm trong repo: "${dir}"`);
  }

  if (typeof config.typecheckCommand !== 'string') err('typecheckCommand', 'phải là chuỗi (để "" nếu repo không có lệnh typecheck)');
  for (const key of ['submitTestCommand', 'submitLintCommand']) {
    if (typeof config[key] !== 'string') err(key, 'phải là chuỗi lệnh nhận danh sách tệp nối vào sau (để "" nếu không kiểm khi nộp)');
  }
  const generated = config.generatedFilePatterns;
  if (!Array.isArray(generated) || generated.some((p) => typeof p !== 'string' || !p.trim())) {
    err('generatedFilePatterns', 'phải là danh sách mẫu tên tệp không trống do hook hay công cụ sinh ra, vd ["*.tsbuildinfo", "dist/"] ([] nếu không có)');
  }
  const full = config.fullCheckCommands;
  if (!Array.isArray(full) || full.some((c) => typeof c !== 'string' || !c.trim())) {
    err('fullCheckCommands', 'phải là danh sách chuỗi lệnh không trống, vd ["npm run lint", "npm test"] ([] nếu dùng lệnh test cộng lệnh kiểm của hook)');
  }
  const deps = config.depDirs;
  if (
    !Array.isArray(deps) ||
    deps.length === 0 ||
    deps.some((d) => typeof d !== 'string' || !d.trim() || /^([A-Za-z]:)?[\\/]/.test(d) || d.split(/[\\/]/).includes('..'))
  ) {
    err('depDirs', 'phải là danh sách đường dẫn tương đối không trống, nằm trong repo, vd ["node_modules"]');
  }
  if (!Number.isInteger(config.maxFixAttempts) || config.maxFixAttempts < 0) {
    err('maxFixAttempts', `số lần sửa tối đa phải là số nguyên từ 0 trở lên: ${JSON.stringify(config.maxFixAttempts)}`);
  }

  if (!Number.isInteger(config.maxFixTickets) || config.maxFixTickets < 1) {
    err('maxFixTickets', `số ticket sửa tối đa cho một lỗi phải là số nguyên dương: ${JSON.stringify(config.maxFixTickets)}`);
  }

  if (!Number.isInteger(config.maxCriteria) || config.maxCriteria < 1) {
    err('maxCriteria', `số tiêu chí tối đa của một ticket phải là số nguyên dương: ${JSON.stringify(config.maxCriteria)}`);
  }

  for (const key of ['ticketTargetSeconds', 'silenceThresholdSeconds', 'batchTargetSeconds']) {
    if (!Number.isInteger(config[key]) || config[key] < 1) {
      err(key, `số giây phải là số nguyên dương: ${JSON.stringify(config[key])}`);
    }
  }
  if (!Number.isInteger(config.batchReviewThreshold) || config.batchReviewThreshold < 1) {
    err('batchReviewThreshold', `ngưỡng review cả lô (số ticket) phải là số nguyên dương: ${JSON.stringify(config.batchReviewThreshold)}`);
  }
  if (!Number.isInteger(config.maxTickets) || config.maxTickets < 1) {
    err('maxTickets', `số ticket tối đa của một lô phải là số nguyên dương: ${JSON.stringify(config.maxTickets)}`);
  }
  if (!Number.isInteger(config.cleanBreakEvery) || config.cleanBreakEvery < 1) {
    err('cleanBreakEvery', `khoảng ticket đạt giữa hai mốc nghỉ sạch phải là số nguyên dương: ${JSON.stringify(config.cleanBreakEvery)}`);
  }
  if (!CLEAN_BREAK_MODES.includes(config.cleanBreakMode)) {
    err('cleanBreakMode', `phải là một trong ${CLEAN_BREAK_MODES.join('|')}: ${JSON.stringify(config.cleanBreakMode)}`);
  }
  for (const key of ['laneSmallTargetSeconds', 'laneMediumTargetSeconds']) {
    if (!Number.isInteger(config[key]) || config[key] < 1) {
      err(key, `đích thời gian của một làn (giây) phải là số nguyên dương: ${JSON.stringify(config[key])}`);
    }
  }
  if (typeof config.laneParallelChecks !== 'boolean') {
    err('laneParallelChecks', `phải là true hoặc false: ${JSON.stringify(config.laneParallelChecks)}`);
  }
  if (!Number.isInteger(config.parallel) || config.parallel < 1) {
    err('parallel', `số chỗ song song (số ticket chạy cùng lúc) phải là số nguyên dương: ${JSON.stringify(config.parallel)}`);
  }
  if (!Number.isInteger(config.heavySlots) || config.heavySlots < 1) {
    err('heavySlots', `số lệnh nặng chạy cùng lúc của cả máy phải là số nguyên dương: ${JSON.stringify(config.heavySlots)}`);
  }

  if (!FULL_CHECK_TIMINGS.includes(config.fullCheckTiming)) {
    err('fullCheckTiming', `phải là một trong ${FULL_CHECK_TIMINGS.join('|')}: ${JSON.stringify(config.fullCheckTiming)}`);
  }

  if (!isPlainObject(config.stages)) err('stages', 'phải là đối tượng chứa các chặng');
  else {
    for (const stage of STAGES) {
      const s = config.stages[stage];
      if (!isPlainObject(s)) {
        err(`stages.${stage}`, 'phải là đối tượng { model, effort }');
        continue;
      }
      if (typeof s.model !== 'string' || !s.model.trim()) err(`stages.${stage}.model`, 'model không được trống');
      if (!EFFORTS.includes(s.effort)) {
        err(`stages.${stage}.effort`, `mức suy luận phải là một trong ${EFFORTS.join('|')}: ${JSON.stringify(s.effort)}`);
      }
    }
  }

  validateTestEnv(config.testEnv, err);

  if (!isPlainObject(config.repo)) err('repo', 'phải là đối tượng');
  else {
    for (const key of ['commitHook', 'docCoupling', 'lightCommitGate', 'webUi', 'astryx']) {
      if (typeof config.repo[key] !== 'boolean') err(`repo.${key}`, 'phải là true hoặc false');
    }
    for (const key of ['glossary', 'adrDir', 'systemMap']) {
      const v = config.repo[key];
      if (v !== null && (typeof v !== 'string' || !v.trim())) err(`repo.${key}`, 'phải là đường dẫn tương đối hoặc null');
    }
    if (typeof config.repo.docCouplingRule !== 'string') {
      err('repo.docCouplingRule', 'phải là chuỗi mô tả cách tìm tài liệu ghép với một tệp code ("" nếu không có)');
    }
    if (!DOC_UPDATE_TIMINGS.includes(config.repo.docUpdateTiming)) {
      err('repo.docUpdateTiming', `phải là một trong ${DOC_UPDATE_TIMINGS.join('|')}: ${JSON.stringify(config.repo.docUpdateTiming)}`);
    }
    const checks = config.repo.hookChecks;
    if (!Array.isArray(checks) || checks.some((c) => typeof c !== 'string' || !c.trim())) {
      err('repo.hookChecks', 'phải là danh sách chuỗi lệnh không trống, vd ["npm run lint"] ([] nếu không có)');
    }
  }
  return errors;
}

/**
 * Đọc cấu hình từ chuỗi JSON hoặc đối tượng, điền mặc định, kiểm.
 * @returns {{ ok: true, config: object } | { ok: false, config?: object, errors: { field: string, message: string }[] }}
 */
export function resolveConfig(input) {
  let raw = input;
  if (typeof input === 'string') {
    try {
      raw = JSON.parse(input.replace(/^﻿/, ''));
    } catch (e) {
      return { ok: false, errors: [{ field: '(tệp)', message: `JSON không hợp lệ: ${e.message}` }] };
    }
  }
  if (!isPlainObject(raw)) return { ok: false, errors: [{ field: '(gốc)', message: 'cấu hình phải là một đối tượng JSON' }] };
  const config = withDefaults(raw);
  const errors = validateConfig(config);
  return errors.length ? { ok: false, config, errors } : { ok: true, config };
}

export function formatErrors(errors) {
  return errors.map((e) => `- ${e.field}: ${e.message}`).join('\n');
}

/**
 * Các trường mà giá trị dò được khác giá trị đang có trong cấu hình cũ (cũ vẫn thắng khi gộp;
 * lệnh thiết lập hỏi người dùng có lấy giá trị dò được không).
 * @returns {{ field: string, current: unknown, detected: unknown }[]}
 */
export function detectedConflicts(existing, detected) {
  if (!isPlainObject(existing)) return [];
  const out = [];
  for (const [field, value] of flatten(detected ?? {})) {
    const current = getPath(existing, field);
    if (current !== undefined && JSON.stringify(current) !== JSON.stringify(value)) {
      out.push({ field, current, detected: value });
    }
  }
  return out;
}

/** Trường mức suy luận của chặng thực hiện: cấu hình cũ ghi cao hơn mặc định mới thì lệnh thiết lập hỏi có hạ không. */
export const IMPLEMENTER_EFFORT_FIELD = 'stages.implementer.effort';

/**
 * Mức suy luận của chặng thực hiện trong cấu hình cũ cao hơn mặc định mới: trả `[{ field, current, default }]`
 * (rỗng nếu cũ không ghi, bằng hoặc thấp hơn mặc định, không hợp lệ, hoặc người dùng đã chốt qua `overrides`).
 * Lệnh thiết lập nêu chênh lệch và hỏi có hạ về mặc định không; không tự đổi.
 * @returns {{ field: string, current: string, default: string }[]}
 */
export function effortDowngrades(existing, overrides = {}) {
  if (IMPLEMENTER_EFFORT_FIELD in overrides) return [];
  const current = getPath(existing ?? {}, IMPLEMENTER_EFFORT_FIELD);
  const wanted = getPath(DEFAULTS, IMPLEMENTER_EFFORT_FIELD);
  const rank = EFFORTS.indexOf(current);
  if (rank === -1 || rank <= EFFORTS.indexOf(wanted)) return [];
  return [{ field: IMPLEMENTER_EFFORT_FIELD, current, default: wanted }];
}

/**
 * Dựng bản cấu hình đề xuất: cũ thắng → dò được điền chỗ thiếu → quyết định người dùng ghi đè → điền mặc định.
 * @param {{ existing?: object|null, detected?: object, overrides?: Record<string, unknown> }} input
 */
export function buildProposal({ existing = null, detected = {}, overrides = {} } = {}) {
  const merged = applyOverrides(mergeConfig(existing ?? {}, detected), overrides);
  const config = withDefaults(merged);
  const errors = validateConfig(config);
  const conflicts = detectedConflicts(existing, detected).filter((c) => !(c.field in overrides));
  const downgrades = effortDowngrades(existing, overrides);
  const notes = [];
  if (typeof config.testCommand === 'string' && !config.testCommand.trim()) {
    notes.push('Repo không có lệnh test: cổng kiểm của mỗi ticket chỉ còn bước review.');
  }
  if (config.repo?.systemMap === null) {
    notes.push('Repo chưa khai bản đồ hệ thống (repo.systemMap là null): đề xuất để gói lập bản đồ.');
  }
  if (isPlainObject(config.testEnv) && config.testEnv.target === '' && config.testEnv.login === '') {
    notes.push('Repo chưa khai môi trường thử (testEnv trống): gói không dựng môi trường thử, vòng tự thử chỉ làm phần không cần trình duyệt.');
  }
  return { isNew: !isPlainObject(existing), config, errors, conflicts, downgrades, notes };
}

/** Đối tượng cấu hình thành nội dung tệp (JSON thụt 2, xuống dòng cuối). */
export function serializeConfig(config) {
  return `${JSON.stringify(config, null, 2)}\n`;
}

/**
 * In cấu hình hiệu lực cho người đọc: mỗi dòng `khoá: giá-trị`, đánh dấu trường lấy từ mặc định.
 * @param {object} config cấu hình đã điền mặc định
 * @param {object} fromFile nội dung tệp gốc (để biết trường nào là mặc định)
 */
export function formatConfig(config, fromFile = {}) {
  return flatten(config)
    .map(([key, value]) => {
      const shown = value === '' ? '(trống)' : JSON.stringify(value);
      const mark = getPath(fromFile, key) === undefined ? '  (mặc định)' : '';
      return `${key}: ${shown}${mark}`;
    })
    .join('\n');
}
