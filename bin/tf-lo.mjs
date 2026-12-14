#!/usr/bin/env node
// Lệnh dòng lệnh mỏng trên module logic ticket (`lib/tickets/`).
//
//   node bin/tf-lo.mjs <lệnh-con> <thư-mục-lô | tệp-ticket | tệp-bản-đồ> [tuỳ chọn] [--json]
//
// Mã thoát: 0 = được (lô hợp lệ / đã ghi); 1 = lô hay bản đồ có lỗi; 2 = gọi sai (lệnh-con lạ, thiếu/không đọc được
// thư mục hay tệp, tuỳ chọn sai, trạng thái sai); 3 = riêng của `nhan-ticket`: sự kiện của ticket lệch code (đã ghi cần người);
// 4, 5, 6, 7, 8 = riêng của `nop-ticket`: thiếu commit, còn thay đổi chưa commit, xung đột, hook chặn gộp, kiểm khi nộp đỏ (mỗi kết quả tự ghi một lần trượt, trừ khi --chi-kiem).
// `nop-ticket` ghi nhánh lô (gộp) và tệp số đo.
// Các lệnh-con ghi đĩa: `ghi` (đúng tệp ticket được chỉ), `bat-dau-lo`, `gop-cuoi`, `lo-xanh`, `bat-dau-review-lo` và `ket-thuc-review-lo` (đúng tệp mốc trong thư mục lô),
// `mo-chang`, `dong-chang`, `mo-cho`, `dong-cho`, `tam-dung`, `chay-tiep`, `ghi-treo`, `ghi-luot`, `ghi-truot`, `phat-hien-ket` và `ghi-tai-lieu` (đúng tệp số đo trong thư mục lô),
// `nhan-ticket` (worktree và nhánh của ticket, tệp ticket, tệp số đo), `bat-dau-kiem` (tệp số đo) và `ket-thuc-kiem` (tệp mốc rồi tệp số đo), `bat-dau-phien` (tệp mốc và tệp số đo), `ghi-thu` và `thu-xong` (đúng tệp báo cáo thử trong thư mục lô);
// các lệnh-con khác chỉ đọc.
// Thêm lệnh-con: thêm một mục vào COMMANDS (khai `options` riêng nếu cần), không phải sửa phần khác.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { CONFIG_FILE, DEFAULTS, resolveConfig } from '../lib/config/index.mjs';
import { defaultLockDir, runQueued } from '../lib/queue/hang-doi.mjs';
import { DEP_STATUS, linkDependencies } from '../lib/deps/dep-links.mjs';
import { branchExists, checkTicketNames, ensureTicketWorktree, ticketLocation } from '../lib/deps/ticket-worktree.mjs';
import { filesOutsidePlan } from '../lib/tickets/plan.mjs';
import { hasHeavyHook } from '../lib/tickets/assignment.mjs';
import { hookShare } from '../lib/tickets/metrics.mjs';
import { heavyHookWarning } from '../lib/tickets/canh-bao-hook.mjs';
import { changedFiles, currentBranch, dirtyEntries, dirtyLines, isAncestor, mergeTicketBranch, newCommitCount, restoreEntry } from '../lib/deps/ticket-submit.mjs';
import { matchesAny, runSubmitChecks } from '../lib/deps/submit-check.mjs';
import { formatNextCheck, greenCoverage, nextCheck } from '../lib/tickets/kiem-sau-gop.mjs';
import { cleanBreakSignal } from '../lib/tickets/moc-nghi.mjs';
import { CHARS_LOG_FILE, formatCharSessions, parseCharLog, passLine, printLine, sessionLine, summarizeSessions } from '../lib/tickets/ky-tu-in.mjs';
import { formatConstraints, writingConstraints } from '../lib/tickets/rang-buoc.mjs';
import {
  ASSIGNMENT_FORMS,
  FAILURE_KIND_NAMES,
  MARKS_FILE,
  MAX_FAILURE_REASON,
  REPORT_FILE,
  TIMELINE_FILE,
  TURN_FIELDS,
  TIMELINE_PHASE_NAMES,
  TIMELINE_PHASES,
  addFailure,
  addHang,
  addNote,
  addStuck,
  addTurnMetrics,
  batchNotes,
  formatBatchNotes,
  STUCK_FORM_NAMES,
  MAX_SIGNATURE_LENGTH,
  closePhase,
  closeWait,
  endPause,
  failureCountError,
  finishFullCheck,
  formatPhaseSeconds,
  formatSession,
  formatTicketMeasures,
  formatTimeline,
  openPhase,
  openWait,
  parseTimeline,
  phaseSeconds,
  setDocs,
  startFullCheck,
  startPause,
  startSession,
  ticketMeasures,
  ticketTurns,
  timelineResultMetrics,
  aggregateBatch,
  addRun,
  aggregateMetrics,
  aggregateTurns,
  aggregateRework,
  aggregateHeavy,
  formatHeavySummary,
  formatReworkSummary,
  formatTurnsSummary,
  buildAssignment,
  agentTickets,
  batchReviewMode,
  buildBatchReviewAssignment,
  fixTicketLimit,
  formatFixLimit,
  formatReport,
  formatReportSummary,
  foldLabel,
  markRoundDone,
  parseReport,
  selfTestDone,
  summarizeReport,
  collectScenarios,
  formatScenarios,
  batchMetrics,
  batchState,
  formatBatch,
  formatBatchState,
  formatBatchSummary,
  formatMarks,
  formatMetricsSummary,
  extractAreas,
  formatExtract,
  formatMapErrors,
  formatMapList,
  checkFacts,
  formatFactsCheck,
  formatStaleAreas,
  formatSilence,
  formatTicketNumber,
  isTicketFileName,
  overTarget,
  parseMap,
  parseMarks,
  parseTicket,
  silentAgents,
  staleAreas,
  readBatch,
  GOAL_APPROVAL_FILE,
  GOAL_CARD_FILE,
  formatApproval,
  goalApprovalState,
  parseGoalCard,
  finishBatchReview,
  startBatchReview,
  updateMarks,
  recordGreenGap,
  TEST_ENV_ANSWERS,
  STALE_LOT_ANSWERS,
  needsTestEnvQuestion,
  staleLotFlag,
  tickCriteria,
  validateResult,
  writeResult,
  normalizeTimelinePhase,
  OUT_OF_GOAL_FILE,
  OUT_OF_GOAL_SOURCES,
  REPORT_LEDGER_FILE,
  appendOutOfGoal,
  formatOutOfGoalLine,
  formatReportLedger,
  isReportReceived,
  parseOutOfGoal,
  parseReportLedger,
  reportFingerprint,
  reportKey,
  summarizeAgentReport,
} from '../lib/tickets/index.mjs';
import {
  FACT_STATES,
  LEDGER_FILE,
  MAX_FACT_LENGTH,
  addFact,
  formatFactList,
  formatLedger,
  parseLedger,
  removeFact,
  selectFacts,
} from '../lib/tickets/ledger.mjs';

/** Lỗi gọi sai phát hiện trong lúc chạy lệnh-con: thoát 2 kèm cách dùng. */
class UsageError extends Error {}

/** Tuỳ chọn dùng chung cho mọi lệnh-con. */
const COMMON_OPTIONS = {
  json: { type: 'boolean', default: false },
  help: { type: 'boolean', short: 'h', default: false },
};

/** Đọc các tệp ticket của thư mục lô thành { name, content } (chỉ tệp `NN-….md`, sắp theo tên). */
function loadBatchFiles(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && isTicketFileName(e.name))
    .map((e) => e.name)
    .sort()
    .map((name) => ({ name, content: fs.readFileSync(path.join(dir, name), 'utf8') }));
}

/** Ticket cho agent của lô (bỏ ticket cần người), sắp theo số: { number, file, text }. */
function readAgentTickets(dir) {
  const parsed = loadBatchFiles(dir).map(({ name, content }) => ({ ...parseTicket(name, content).ticket, file: name, text: content }));
  return agentTickets(parsed).sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity) || a.file.localeCompare(b.file));
}

const isInside = (root, target) => target === root || target.startsWith(root.endsWith(path.sep) ? root : root + path.sep);

/**
 * Đọc một tệp của repo cho lệnh kiem-su-kien: { text }, hoặc { code, reason } khi lệch.
 * Đường dẫn tuyệt đối, thoát ra ngoài `root` bằng ".." hay qua liên kết thì không đọc.
 */
function readInRepo(root, file) {
  if (path.isAbsolute(file) || /^[A-Za-z]:[\\/]/.test(file)) return { code: 'ngoai-repo', reason: 'đường dẫn ngoài repo (đường dẫn tuyệt đối)' };
  const full = path.resolve(root, file);
  if (!isInside(root, full)) return { code: 'ngoai-repo', reason: 'đường dẫn ngoài repo' };
  let real;
  try {
    real = fs.realpathSync(full);
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return { code: 'khong-co-tep', reason: 'không có tệp' };
    return { code: 'khong-doc-duoc', reason: `không đọc được: ${err.code ?? err.message}` };
  }
  if (!isInside(fs.realpathSync(root), real)) return { code: 'ngoai-repo', reason: 'đường dẫn ngoài repo (liên kết trỏ ra ngoài)' };
  try {
    return { text: fs.readFileSync(real, 'utf8') };
  } catch (err) {
    return { code: 'khong-doc-duoc', reason: `không đọc được: ${err.code ?? err.message}` };
  }
}

/**
 * Thư mục gốc repo chứa `start`: đi lên tới thư mục có `.git` (thư mục hoặc tệp, worktree có `.git` là tệp).
 * Không gặp thì null.
 */
function findRepoRoot(start) {
  let cur = path.resolve(start);
  for (;;) {
    if (fs.existsSync(path.join(cur, '.git'))) return cur;
    const parent = path.dirname(cur);
    if (parent === cur) return null;
    cur = parent;
  }
}

/**
 * Cấu hình của repo cho thư mục lô: `--repo`, hoặc repo chứa thư mục lô. Không có tệp cấu hình thì null.
 * Cấu hình sai ở `field` thì ném UsageError; không truyền `field` thì mọi lỗi của cấu hình đều ném.
 */
function readRepoConfig(dir, values, field) {
  const repo = values.repo !== undefined ? values.repo : findRepoRoot(dir);
  if (values.repo !== undefined && !(fs.existsSync(repo) && fs.statSync(repo).isDirectory())) {
    throw new UsageError(`--repo không phải thư mục: ${repo}`);
  }
  const file = repo === null ? null : path.join(repo, CONFIG_FILE);
  if (file === null || !fs.existsSync(file)) return null;
  const resolved = resolveConfig(fs.readFileSync(file, 'utf8'));
  const problem = resolved.config && field !== undefined ? resolved.errors?.find((e) => e.field === field) : resolved.errors?.[0];
  if (problem) throw new UsageError(`cấu hình ${file} sai: ${problem.field}: ${problem.message}`);
  return resolved.config;
}

/** Số nguyên dương từ tuỳ chọn dòng lệnh. */
function parsePositiveInt(option, raw) {
  const n = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isInteger(n) || n < 1) throw new UsageError(`--${option} phải là số nguyên từ 1 trở lên: ${raw}`);
  return n;
}

/**
 * Giới hạn số tiêu chí của ticket sẵn sàng cho agent: `--tieu-chi-toi-da` thắng; không có thì `maxCriteria`
 * trong cấu hình của repo (`--repo`, hoặc repo chứa thư mục lô); không có cấu hình thì mặc định.
 * @returns {{ maxCriteria: number, source: string }}
 */
function resolveMaxCriteria(dir, values) {
  if (values['tieu-chi-toi-da'] !== undefined) {
    return { maxCriteria: parsePositiveInt('tieu-chi-toi-da', values['tieu-chi-toi-da']), source: '--tieu-chi-toi-da' };
  }
  const config = readRepoConfig(dir, values, 'maxCriteria');
  if (config === null) return { maxCriteria: DEFAULTS.maxCriteria, source: 'mặc định' };
  return { maxCriteria: config.maxCriteria, source: `cấu hình ${CONFIG_FILE}` };
}

/** Số ticket tối đa của một lô (`maxTickets`): cấu hình của repo (`--repo` hoặc repo chứa thư mục lô), không có thì mặc định. */
function resolveMaxTickets(dir, values) {
  const config = readRepoConfig(dir, values, 'maxTickets');
  return config === null ? DEFAULTS.maxTickets : config.maxTickets;
}

/**
 * Thẻ mục tiêu của lô (`muc-tieu.md` ở thư mục cha của thư mục ticket, cùng chỗ với spec) và tệp duyệt cạnh nó.
 * @returns {{ text: string, approvalText: string | null } | null} null khi lô không có thẻ.
 */
function loadGoalCard(dir) {
  const card = path.resolve(dir, '..', GOAL_CARD_FILE);
  if (!fs.existsSync(card) || !fs.statSync(card).isFile()) return null;
  const approval = path.join(path.dirname(card), GOAL_APPROVAL_FILE);
  const approvalText = fs.existsSync(approval) && fs.statSync(approval).isFile() ? fs.readFileSync(approval, 'utf8') : null;
  return { text: fs.readFileSync(card, 'utf8'), approvalText };
}

/**
 * Mục tiêu thời gian ticket và cổng commit nhẹ của repo cho phần số đo làm lại của `tong-hop` (cùng cách tìm repo như đích của lô).
 * Thêm `commitHook` và `hookChecks` cho khối lệnh nặng (hook có chạy lệnh nặng ở mỗi commit hay không).
 * @returns {{ ticketTargetSeconds: number, lightCommitGate: boolean, commitHook: boolean, hookChecks: string[] }}
 */
function resolveReworkConfig(dir, values) {
  const config = readRepoConfig(dir, values, 'ticketTargetSeconds');
  if (config === null) return { ticketTargetSeconds: DEFAULTS.ticketTargetSeconds, lightCommitGate: DEFAULTS.repo.lightCommitGate, commitHook: false, hookChecks: [] };
  return {
    ticketTargetSeconds: config.ticketTargetSeconds,
    lightCommitGate: config.repo?.lightCommitGate === true,
    commitHook: config.repo?.commitHook === true,
    hookChecks: Array.isArray(config.repo?.hookChecks) ? config.repo.hookChecks : [],
  };
}

/** Tuỳ chọn cho lệnh-con đọc lô: nguồn của giới hạn số tiêu chí. */
const LIMIT_OPTIONS = { 'tieu-chi-toi-da': { type: 'string' }, repo: { type: 'string' } };

/**
 * Đích thời gian của lô (giây): `--dich` thắng; không có thì `batchTargetSeconds` trong cấu hình của repo
 * (`--repo`, hoặc repo chứa thư mục lô); không có cấu hình thì mặc định.
 * @returns {{ targetSeconds: number, source: string }}
 */
function resolveBatchTarget(dir, values) {
  if (values.dich !== undefined) return { targetSeconds: parsePositiveInt('dich', values.dich), source: '--dich' };
  const config = readRepoConfig(dir, values, 'batchTargetSeconds');
  if (config === null) return { targetSeconds: DEFAULTS.batchTargetSeconds, source: 'mặc định' };
  return { targetSeconds: config.batchTargetSeconds, source: `cấu hình ${CONFIG_FILE}` };
}

/** Ticket ở dạng gọn cho đầu ra JSON. */
const brief = (t) => ({ number: t.number, file: t.file, title: t.title, status: t.status });

/** Lời chỉ sang lệnh ghi mốc của một chặng ticket. */
const phaseMarks = (name) => `ghi mốc chặng bằng lệnh-con mo-chang và dong-chang (--chang ${name})`;

/**
 * Tham số đã bỏ: lệnh-con → tên tham số (không có "--") → lời chỉ sang lệnh ghi mốc thay thế.
 * Truyền một tham số này thì lệnh thoát 2, nêu tên tham số và lời chỉ đó, không ghi gì (xem `main`).
 * Các tham số này không có trong cách dùng.
 */
const PARALLEL_REMOVED = 'lô chạy trong một thư mục, không còn thư mục riêng cho từng ticket chạy song song';
const REMOVED_OPTIONS = {
  frontier: { 'song-song': 'số chỗ song song lấy từ trường parallel của cấu hình, không truyền ở dòng lệnh' },
  'giao-viec': { 'chay-song-song': PARALLEL_REMOVED },
  ghi: {
    'tg-thuc-hien': phaseMarks('thuc-hien'),
    'tg-test': 'chặng test luôn là 0 trong mục kết quả, không còn tham số hay lệnh ghi mốc cho chặng test',
    'tg-review': phaseMarks('review'),
    'tg-gop': phaseMarks('gop'),
    'tg-sua-lai': phaseMarks('sua-lai'),
    'tg-cho': 'ghi khoảng chờ bằng lệnh-con mo-cho và dong-cho',
    'tg-tam-dung': 'ghi tạm dừng bằng lệnh-con tam-dung và chay-tiep',
    treo: 'ghi sự cố treo bằng lệnh-con ghi-treo',
    truot: 'ghi từng lần trượt bằng lệnh-con ghi-truot (loại kèm lý do)',
  },
  'moc-lo': {
    'bat-dau': 'ghi mốc bắt đầu lô bằng lệnh-con bat-dau-lo',
    'ket-thuc': 'ghi mốc ticket cuối gộp xong bằng lệnh-con gop-cuoi',
    'kiem-day-du': 'ghi lượt kiểm đầy đủ bằng lệnh-con bat-dau-kiem rồi ket-thuc-kiem',
  },
};

/** Lời báo gọi sai khi truyền tham số đã bỏ; `name` không có "--". */
function removedOptionMessage(commandName, name) {
  const note = commandName === 'ghi' ? ` Số đo lấy từ tệp số đo ${TIMELINE_FILE} của lô.` : '';
  return `--${name} đã bỏ khỏi lệnh-con ${commandName}: ${REMOVED_OPTIONS[commandName][name]}.${note} Không ghi gì.`;
}

/** Đọc số giây không âm ("120", "3.5"). */
function parseSeconds(option, raw) {
  if (!/^\d+(\.\d+)?$/.test(raw)) throw new UsageError(`--${option} phải là số giây từ 0 trở lên: ${raw}`);
  return Number(raw);
}

/**
 * Mục tiêu thời gian làm của ticket (giây): `--muc-tieu` thắng; không có thì `ticketTargetSeconds` trong cấu hình
 * của repo (`--repo`, hoặc repo chứa tệp ticket); không có cấu hình thì mặc định.
 * @returns {{ targetSeconds: number, source: string }}
 */
function resolveTargetSeconds(file, values) {
  if (values['muc-tieu'] !== undefined) {
    const n = parseSeconds('muc-tieu', values['muc-tieu']);
    if (n === 0) throw new UsageError(`--muc-tieu phải là số giây lớn hơn 0: ${values['muc-tieu']}`);
    return { targetSeconds: n, source: '--muc-tieu' };
  }
  const config = readRepoConfig(path.dirname(path.resolve(file)), values, 'ticketTargetSeconds');
  if (config === null) return { targetSeconds: DEFAULTS.ticketTargetSeconds, source: 'mặc định' };
  return { targetSeconds: config.ticketTargetSeconds, source: `cấu hình ${CONFIG_FILE}` };
}

/** Tín hiệu nghỉ sạch của lô: số ticket cho agent đã đạt, khoảng và chế độ của cấu hình, mốc đã ghi nhận trong tệp mốc. */
function cleanBreakState(dir, values, marks) {
  const config = readRepoConfig(dir, values, 'cleanBreakEvery') ?? DEFAULTS;
  const passed = readAgentTickets(dir).filter((t) => t.status === 'dat').length;
  return cleanBreakSignal({ passed, every: config.cleanBreakEvery, mode: config.cleanBreakMode, recorded: marks?.cleanBreakAt ?? null });
}

/** Đọc nhật ký ký tự của lô (chỉ đọc): chưa có hay không đọc được thì danh sách rỗng; dòng hỏng bị bỏ qua. */
function readCharLog(dir) {
  try {
    return parseCharLog(fs.readFileSync(path.join(dir, CHARS_LOG_FILE), 'utf8'));
  } catch {
    return [];
  }
}

/**
 * Thêm vào nhật ký ký tự của lô (mỗi dòng một lần thêm trọn dòng, không đọc rồi ghi lại cả tệp).
 * Chỉ khi lô đã có tệp mốc; lỗi ghi chỉ báo ở đầu ra lỗi, không đổi mã thoát.
 */
function appendCharLog(dir, lines) {
  try {
    if (!fs.existsSync(path.join(dir, MARKS_FILE))) return;
    fs.appendFileSync(path.join(dir, CHARS_LOG_FILE), lines.join(''));
  } catch (err) {
    process.stderr.write(`Cảnh báo: không ghi được nhật ký ký tự: ${err.code ?? err.message}\n`);
  }
}

/** Đọc tệp mốc của thư mục lô: null nếu chưa có tệp; tệp hỏng thì { error }. */
function readMarksFile(dir) {
  const file = path.join(dir, MARKS_FILE);
  if (!fs.existsSync(file)) return { marks: null };
  const parsed = parseMarks(fs.readFileSync(file, 'utf8'));
  return parsed.ok ? { marks: parsed.marks } : { marks: null, error: `${file}: ${parsed.errors.join('; ')}` };
}

/** Đọc tệp số đo của thư mục lô: null nếu chưa có tệp; tệp hỏng thì ném UsageError nêu trường sai (không bao giờ ghi đè). */
function readTimelineFile(dir) {
  const file = path.join(dir, TIMELINE_FILE);
  if (!fs.existsSync(file)) return null;
  const parsed = parseTimeline(fs.readFileSync(file, 'utf8'));
  if (!parsed.ok) throw new UsageError(`tệp số đo ${file} không đọc được, không ghi đè: ${parsed.errors.join('; ')}`);
  return parsed.timeline;
}

/** Đọc tệp số đo để tổng hợp (chỉ đọc): null nếu chưa có tệp; tệp hỏng thì { error } nêu trường sai, không ném. */
function readTimelineForSummary(dir) {
  const file = path.join(dir, TIMELINE_FILE);
  if (!fs.existsSync(file)) return { timeline: null };
  const parsed = parseTimeline(fs.readFileSync(file, 'utf8'));
  return parsed.ok ? { timeline: parsed.timeline } : { timeline: null, error: `${file}: ${parsed.errors.join('; ')}` };
}

/** Ghi tệp số đo vào thư mục lô, qua tệp tạm rồi đổi tên: ngắt giữa chừng không để lại tệp ghi dở. */
function writeTimelineFile(dir, timeline) {
  const file = path.join(dir, TIMELINE_FILE);
  const tmp = `${file}.tf-tmp`;
  fs.writeFileSync(tmp, formatTimeline(timeline));
  fs.renameSync(tmp, file);
  return file;
}

/** Đọc tệp mốc của thư mục lô để ghi: tệp hỏng thì ném UsageError (không bao giờ ghi đè); chưa có tệp thì null. */
function readMarksForWrite(dir) {
  const existing = readMarksFile(dir);
  if (existing.error) throw new UsageError(`tệp mốc hiện có không đọc được, không ghi đè: ${existing.error}`);
  return existing.marks;
}

/** Ghi tệp mốc vào thư mục lô, qua tệp tạm rồi đổi tên: ngắt giữa chừng không để lại tệp mốc ghi dở. */
function writeMarksFile(dir, marks) {
  const file = path.join(dir, MARKS_FILE);
  const tmp = `${file}.tf-tmp`;
  fs.writeFileSync(tmp, formatMarks(marks));
  fs.renameSync(tmp, file);
  return file;
}

/** Giờ của lệnh ghi mốc: `--gio` (epoch giây, không xem đồng hồ) hoặc giờ hệ thống lúc gọi (làm tròn xuống giây). */
function resolveAt(values) {
  return values.gio === undefined ? Math.floor(Date.now() / 1000) : parseEpoch('--gio', values.gio);
}

/**
 * Nhánh lô `lo/<tính-năng>` đang sau nhánh đích (targetBranch của cấu hình ở `--repo`) bao nhiêu commit. Chỉ git cục bộ, tham số dạng danh sách.
 * Không có cấu hình, nhánh nào không tồn tại hay git lỗi thì { computed: false, reason }, không coi là 0.
 */
function staleLotStatus(dir, values, answer = null) {
  const repo = path.resolve(values.repo);
  const lotBranch = `lo/${path.basename(path.dirname(path.resolve(dir)))}`;
  let targetBranch;
  try {
    targetBranch = readRepoConfig(dir, values, 'targetBranch')?.targetBranch;
  } catch (err) {
    return { computed: false, lotBranch, reason: err.message };
  }
  if (!targetBranch) return { computed: false, lotBranch, reason: 'cấu hình không có nhánh đích' };
  for (const name of [lotBranch, targetBranch]) {
    const has = branchExists(repo, name);
    if (!has.ok) return { computed: false, lotBranch, targetBranch, reason: has.error };
    if (!has.exists) return { computed: false, lotBranch, targetBranch, reason: `nhánh không tồn tại: ${name}` };
  }
  const counted = newCommitCount(repo, `refs/heads/${lotBranch}`, `refs/heads/${targetBranch}`);
  if (!counted.ok) return { computed: false, lotBranch, targetBranch, reason: counted.error };
  return { computed: true, lotBranch, targetBranch, ...staleLotFlag(counted.count, answer) };
}

/** Dòng báo nhánh lô lỗi thời cho người đọc. */
function formatStaleLot(stale) {
  if (!stale.computed) return `Không tính được số commit nhánh lô ${stale.lotBranch} đang sau nhánh đích: ${stale.reason}.`;
  const line = `Nhánh lô ${stale.lotBranch} đang sau nhánh đích ${stale.targetBranch} ${stale.behind} commit.`;
  if (stale.answer === 'khong-gop') return `${line} Chủ dự án đã trả lời không gộp, không hỏi lại.`;
  return stale.ask ? `${line} Cần hỏi gộp nhánh đích (${stale.behind} commit).` : line;
}

/** Tên thư mục con của lô chứa tệp ticket (cạnh `spec.md`). */
const LOT_ISSUES_DIR = 'issues';

/** Tổng giây hook và tỉ lệ hook (`hookShare`) của một thư mục lô; null khi lô chưa có đủ số (không ticket xong nào ghi giây hook và giây thực hiện). */
function lotHookShare(dir) {
  const files = loadBatchFiles(dir);
  const tickets = files.map(({ name, content }) => ({ ...parseTicket(name, content).ticket, file: name }));
  const share = hookShare(batchMetrics(tickets, files));
  return share.hookSeconds !== null && share.rate !== null ? { hookSeconds: share.hookSeconds, hookRate: share.rate } : null;
}

/**
 * Lô khác (thư mục `issues` của mỗi lô con trong `<repo>/<workDir>`, bỏ lô đang chạy) có tệp số đo sửa gần nhất và đã có số đo hook.
 * Lô không đọc được hoặc chưa có số đo hook bị bỏ qua, không làm lệnh lỗi.
 * @returns {{ hookSeconds: number, hookRate: number } | null}
 */
function latestLotHook(repoRoot, workDir, currentDir) {
  const base = path.join(repoRoot, workDir);
  const current = path.resolve(currentDir);
  let names;
  try {
    names = fs.readdirSync(base, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
  } catch {
    return null;
  }
  let best = null;
  for (const name of names) {
    const dir = path.join(base, name, LOT_ISSUES_DIR);
    if (path.resolve(dir) === current) continue;
    try {
      const mtime = fs.statSync(path.join(dir, TIMELINE_FILE)).mtimeMs;
      if (best !== null && mtime <= best.mtime) continue;
      const share = lotHookShare(dir);
      if (share !== null) best = { mtime, ...share };
    } catch {
      // Lô không có tệp số đo hay không đọc được: không phải lô để lấy số đo.
    }
  }
  return best === null ? null : { hookSeconds: best.hookSeconds, hookRate: best.hookRate };
}

/** Số các ticket có trong thư mục lô (từ tên tệp và tiêu đề ticket). */
function batchTicketNumbers(dir) {
  return loadBatchFiles(dir)
    .map(({ name, content }) => parseTicket(name, content).ticket.number)
    .filter((n) => n !== null);
}

/** Đọc `--ticket` và `--chang` của lệnh mở/đóng chặng. */
function readPhaseTarget(values) {
  if (values.ticket === undefined || values.chang === undefined) throw new UsageError('Cần --ticket N và --chang <tên chặng>.');
  return { ticket: parseCount('ticket', values.ticket, 1), phase: values.chang };
}

/** Lệnh-con mở hoặc đóng một chặng: kiểm, ghi tệp số đo, in kết quả. */
function changePhase(change, verb, { target: dir, values }) {
  const { ticket, phase } = readPhaseTarget(values);
  const at = resolveAt(values);
  const updated = change(readTimelineFile(dir), { ticket, phase, at }, batchTicketNumbers(dir));
  if (!updated.ok) throw new UsageError(updated.errors.join('; '));
  // Mở chặng sau một mốc lô xanh: kiểm cả tệp mốc trước khi ghi gì, rồi ghi khoảng nghỉ sau xanh.
  const gap = change === openPhase ? recordGreenGap(readMarksForWrite(dir), at) : { ok: true, added: false };
  if (!gap.ok) throw new UsageError(gap.errors.join('; '));
  const file = writeTimelineFile(dir, updated.timeline);
  if (gap.added) writeMarksFile(dir, gap.marks);
  const closed = updated.closed ?? [];
  const closedNames = closed.map((key) => TIMELINE_PHASES.find(([k]) => k === key)[1]);
  return {
    exitCode: 0,
    json: { ok: true, dir, file, ticket, phase, at, closed },
    text:
      `Đã ${verb} chặng ${phase} của ticket ${ticket} tại giờ ${at} (${file}).` +
      (closed.length ? ` Đã tự đóng chặng ${closedNames.join(', ')} đang mở của ticket ${ticket} tại giờ ${at}.` : ''),
  };
}

/**
 * Đọc số đo, áp `change(số đo hiện có)` (trả { ok, timeline, errors } như các hàm của timeline.mjs) rồi ghi lại.
 * Từ chối hay tệp hỏng thì ném UsageError và không ghi gì.
 */
function applyTimeline(dir, change) {
  const updated = change(readTimelineFile(dir));
  if (!updated.ok) throw new UsageError(updated.errors.join('; '));
  return { file: writeTimelineFile(dir, updated.timeline), timeline: updated.timeline, added: updated.added };
}

/** Đọc `--diem-kiem` (mã commit, chỉ lưu) và `--phu` (danh sách số ticket cách nhau dấu phẩy); không truyền thì không có. */
function readCoverageOptions(values) {
  const out = {};
  if (values['diem-kiem'] !== undefined) out.commit = values['diem-kiem'];
  if (values.phu !== undefined) {
    const parts = values.phu.split(',').map((s) => s.trim());
    if (!parts.every((s) => /^[1-9]\d*$/.test(s))) throw new UsageError(`--phu phải là các số ticket nguyên từ 1 cách nhau dấu phẩy: ${values.phu}`);
    out.tickets = parts.map(Number);
  }
  return out;
}

/** Đọc `--ticket` (bắt buộc, số nguyên từ 1). */
function readTicketOption(values) {
  if (values.ticket === undefined) throw new UsageError('Cần --ticket N.');
  return parseCount('ticket', values.ticket, 1);
}

/** Đường dẫn sổ sự kiện của repo: nằm trong thư mục làm việc chứa thư mục lô (ngoài thư mục lô), dùng chung mọi lô. */
const ledgerPath = (dir) => path.join(path.dirname(path.resolve(dir)), LEDGER_FILE);

/** Đọc sổ; tệp chưa có là sổ trống, tệp hỏng thì ném UsageError nêu số dòng hỏng (không bao giờ ghi đè). */
function readLedger(dir) {
  const file = ledgerPath(dir);
  const parsed = parseLedger(fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null);
  if (parsed.errors) throw new UsageError(`Tệp sổ sự kiện hỏng ${file}: ${parsed.errors.join('; ')}`);
  return { file, facts: parsed.facts };
}

/** Văn bản các sự kiện đã xác nhận của sổ (sổ chưa có thì rỗng); sổ hỏng thì ném UsageError. */
function confirmedFacts(dir) {
  return selectFacts(readLedger(dir).facts, { state: 'da-xac-nhan' }).map((f) => f.text);
}

/** Ghi sổ qua tệp tạm rồi đổi tên. */
function writeLedger(file, facts) {
  const tmp = `${file}.tf-tmp`;
  fs.writeFileSync(tmp, formatLedger(facts));
  fs.renameSync(tmp, file);
}

/** Đọc tuỳ chọn chuỗi bắt buộc của lệnh sổ sự kiện. */
function requireOption(values, name, hint) {
  if (values[name] === undefined) throw new UsageError(`Cần --${name} ${hint}.`);
  return values[name];
}

/** Lệnh-con mở hoặc đóng khoảng chờ của một ticket. */
function changeWait(change, verb, { target: dir, values }) {
  const ticket = readTicketOption(values);
  const at = resolveAt(values);
  const { file } = applyTimeline(dir, (timeline) => change(timeline, { ticket, at }, batchTicketNumbers(dir)));
  return { exitCode: 0, json: { ok: true, dir, file, ticket, at }, text: `Đã ${verb} khoảng chờ của ticket ${ticket} tại giờ ${at} (${file}).` };
}

/** Lệnh-con ghi tạm dừng hoặc chạy tiếp của cả lô. */
function changePause(change, verb, { target: dir, values }) {
  const at = resolveAt(values);
  const { file, timeline } = applyTimeline(dir, (existing) => change(existing, { at }));
  const pause = timeline.pauses[timeline.pauses.length - 1];
  return {
    exitCode: 0,
    json: { ok: true, dir, file, at, tickets: pause.tickets },
    text: `Đã ghi ${verb} của lô tại giờ ${at}, tính cho ticket có chặng mở: ${pause.tickets.length ? pause.tickets.join(', ') : 'không có'} (${file}).`,
  };
}

/** Đọc báo cáo thử của thư mục lô: null nếu chưa có tệp; tệp hỏng thì { error }. */
function readReportFile(dir) {
  const file = path.join(dir, REPORT_FILE);
  if (!fs.existsSync(file)) return { report: null };
  const parsed = parseReport(fs.readFileSync(file, 'utf8'));
  return parsed.ok ? { report: parsed.report } : { report: null, error: `${file}: ${parsed.errors.join('; ')}` };
}

/** Ghi báo cáo thử vào thư mục lô, qua tệp tạm rồi đổi tên: ngắt giữa chừng không để lại tệp ghi dở. */
function writeReportFile(dir, report) {
  const file = path.join(dir, REPORT_FILE);
  const tmp = `${file}.tf-tmp`;
  fs.writeFileSync(tmp, formatReport(report));
  fs.renameSync(tmp, file);
  return file;
}

/** Số nguyên không âm từ tuỳ chọn dòng lệnh (số ticket, lượt thử). */
function parseCount(option, raw, min) {
  const n = /^\d+$/.test(String(raw).trim()) ? Number(String(raw).trim()) : NaN;
  if (!Number.isSafeInteger(n) || n < min) throw new UsageError(`--${option} phải là số nguyên từ ${min} trở lên: ${raw}`);
  return n;
}

/**
 * Giới hạn số ticket sửa cho một mã lỗi: `--sua-toi-da` thắng; không có thì `maxFixTickets` trong cấu hình của repo
 * (`--repo`, hoặc repo chứa thư mục lô); không có cấu hình thì mặc định.
 * @returns {{ maxFixTickets: number, source: string }}
 */
function resolveMaxFixTickets(dir, values) {
  if (values['sua-toi-da'] !== undefined) {
    return { maxFixTickets: parsePositiveInt('sua-toi-da', values['sua-toi-da']), source: '--sua-toi-da' };
  }
  const config = readRepoConfig(dir, values, 'maxFixTickets');
  if (config === null) return { maxFixTickets: DEFAULTS.maxFixTickets, source: 'mặc định' };
  return { maxFixTickets: config.maxFixTickets, source: `cấu hình ${CONFIG_FILE}` };
}

/** Đọc một thời điểm epoch giây từ tuỳ chọn: chuỗi chữ số; giá trị quá lớn để là số nguyên an toàn sẽ bị phần kiểm đầu vào từ chối. */
function parseEpoch(what, raw) {
  if (!/^\d+$/.test(String(raw).trim())) throw new UsageError(`${what} phải là số giây epoch nguyên từ 0 trở lên: ${raw}`);
  return Number(String(raw).trim());
}

/** Đọc "<tên>=<hoạt-động-gần-nhất>[,<đã-hỏi-lúc>]" của một agent, vd "agent-03=1700000100,1700000700". */
function parseAgentSpec(raw) {
  const eq = raw.lastIndexOf('=');
  const name = eq < 0 ? '' : raw.slice(0, eq).trim();
  if (eq < 0 || name === '') throw new UsageError(`--agent phải có dạng "<tên>=<hoạt-động-gần-nhất>[,<đã-hỏi-lúc>]" và tên không trống: ${raw}`);
  const parts = raw.slice(eq + 1).split(',');
  if (parts.length > 2) throw new UsageError(`--agent chỉ nhận tối đa hai thời điểm sau dấu "=": ${raw}`);
  const lastActivityAt = parseEpoch(`hoạt động gần nhất của ${name}`, parts[0]);
  const askedAt = parts.length === 2 ? parseEpoch(`thời điểm đã hỏi lại của ${name}`, parts[1]) : undefined;
  return { name, lastActivityAt, askedAt };
}

/**
 * Ngưỡng im lặng (giây): `--nguong` thắng; không có thì `silenceThresholdSeconds` trong cấu hình của repo
 * (`--repo`, hoặc repo chứa thư mục lô); không có cấu hình thì mặc định.
 * @returns {{ thresholdSeconds: number, source: string }}
 */
function resolveSilenceThreshold(dir, values) {
  if (values.nguong !== undefined) return { thresholdSeconds: parsePositiveInt('nguong', values.nguong), source: '--nguong' };
  const config = readRepoConfig(dir, values, 'silenceThresholdSeconds');
  if (config === null) return { thresholdSeconds: DEFAULTS.silenceThresholdSeconds, source: 'mặc định' };
  return { thresholdSeconds: config.silenceThresholdSeconds, source: `cấu hình ${CONFIG_FILE}` };
}

/** Đọc danh sách chỉ số tiêu chí 1-based "1,3" thành chỉ số 0-based. */
function parseIndexes(raw) {
  const parts = String(raw).split(',').map((p) => p.trim());
  if (parts.some((p) => !/^\d+$/.test(p) || Number(p) < 1)) {
    throw new UsageError(`--tich phải là danh sách số thứ tự tiêu chí từ 1, vd "1,3": ${raw}`);
  }
  return parts.map((p) => Number(p) - 1);
}

/**
 * Đọc tệp bản đồ: { map } khi hợp lệ; bản đồ có lỗi thì { failure } là kết quả lệnh-con (thoát 1).
 * Tệp không đọc được thì ném lỗi của hệ thống (thoát 2).
 */
function loadMap(file) {
  const parsed = parseMap(fs.readFileSync(file, 'utf8'));
  if (parsed.ok) return { map: parsed.map };
  return {
    failure: {
      exitCode: 1,
      json: { ok: false, file, errors: parsed.errors },
      text: `${file}\n${formatMapErrors(parsed.errors)}`,
    },
  };
}

/** Giá trị của tuỳ chọn lặp được → danh sách, mỗi giá trị còn tách theo dấu phẩy hoặc xuống dòng; bỏ mục trống. */
const splitOption = (values) =>
  values
    .flatMap((v) => v.split(/[\n,]/))
    .map((s) => s.trim())
    .filter((s) => s !== '');

/** Tên tệp bản đồ đã cập nhật của lô (cạnh thư mục `issues`), do người điều phối ghi, xem commands/begin.md. */
const UPDATED_MAP_FILE = 'ban-do-cap-nhat.md';

/** Đường dẫn tuyệt đối của bộ quy tắc giao diện đi kèm gói. */
const UI_RULES_PATH = path.join(import.meta.dirname, '..', 'docs', 'quy-tac-giao-dien.md');

const isAbsolutePath = (p) => path.isAbsolute(p) && !/(^|[\\/])\.\.([\\/]|$)/.test(p);

/** Đường dẫn tuyệt đối của tệp lệnh này: ghi vào mọi lời giao để agent gọi đúng công cụ của gói đang chạy. */
const TOOL_PATH = path.resolve(import.meta.filename);

/** Thư mục con của thư mục lô: lời giao ra tệp, báo cáo của agent, danh sách tệp đổi ngoài kế hoạch (tệp lô chỉ đọc tên dạng ticket nên không bị lẫn). */
const ASSIGNMENT_DIR = 'loi-giao';
const REPORT_DIR = 'bao-cao';
const OUTSIDE_PLAN_DIR = 'ngoai-ke-hoach';

/** Tên tệp theo ticket: số hai chữ số, hoặc tên tệp ticket bỏ đuôi khi ticket không có số. */
const ticketKey = (ticket, file) => (ticket.number === null || ticket.number === undefined ? path.basename(file, '.md') : formatTicketNumber(ticket.number));

/** Tệp danh sách tệp đổi ngoài kế hoạch của một ticket (nop-ticket ghi, lời giao review đọc). */
const outsidePlanFile = (dir, key) => path.join(path.resolve(dir), OUTSIDE_PLAN_DIR, `${key}.json`);

function writeOutsidePlan(dir, key, result) {
  const file = outsidePlanFile(dir, key);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(result, null, 2)}\n`);
}

/** Danh sách đã ghi cho ticket; chưa có hay hỏng thì null (lời giao review không in khối). */
function readOutsidePlan(dir, key) {
  try {
    const data = JSON.parse(fs.readFileSync(outsidePlanFile(dir, key), 'utf8'));
    return data && typeof data.counted === 'boolean' && Array.isArray(data.files) ? data : null;
  } catch {
    return null;
  }
}

/** Đường dẫn tệp báo cáo và tệp lời giao cho khoá `name` (vd `01-thuc-hien`, `lo-review`). */
const reportFile = (dir, name) => path.join(path.resolve(dir), REPORT_DIR, `${name}.md`);
const assignmentFile = (dir, name) => path.join(path.resolve(dir), ASSIGNMENT_DIR, `${name}.md`);

/**
 * Ghi lời giao vào tệp (lượt sau ghi đè lượt trước) và dựng kết quả của lệnh: đường dẫn cộng bốn dòng tóm tắt.
 * @returns {{ file: string, summary: string }}
 */
function writeAssignmentFile(dir, name, text, summaryLines) {
  const file = assignmentFile(dir, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${text}\n`);
  return { file, summary: [`Lời giao đã ghi vào tệp: ${file}`, ...summaryLines].join('\n') };
}

/**
 * Cấu hình đầy đủ cho lời giao việc: `--repo`, hoặc repo chứa tệp ticket. Có tệp cấu hình thì phải hợp lệ trọn vẹn
 * (sai ở trường nào cũng ném UsageError); không có thì dùng mặc định và nói rõ trong nguồn.
 * @returns {{ config: object, source: string, repo: string | null }}
 */
function loadAssignmentConfig(ticketDir, values) {
  const repo = values.repo !== undefined ? path.resolve(values.repo) : findRepoRoot(ticketDir);
  if (values.repo !== undefined && !(fs.existsSync(repo) && fs.statSync(repo).isDirectory())) {
    throw new UsageError(`--repo không phải thư mục: ${values.repo}`);
  }
  const file = repo === null ? null : path.join(repo, CONFIG_FILE);
  if (file === null || !fs.existsSync(file)) {
    return { config: DEFAULTS, source: `repo chưa có ${CONFIG_FILE}: dùng giá trị mặc định`, repo };
  }
  const resolved = resolveConfig(fs.readFileSync(file, 'utf8'));
  if (!resolved.ok) throw new UsageError(`cấu hình ${file} sai: ${resolved.errors.map((e) => `${e.field}: ${e.message}`).join('; ')}`);
  return { config: resolved.config, source: `cấu hình ${file}`, repo };
}

/**
 * Bản đồ hệ thống của lời giao việc: `--ban-do`; không có thì bản đã cập nhật cạnh lô (`ban-do-cap-nhat.md`);
 * không có thì `repo.systemMap` trong repo. Không có tệp nào thì { state: 'none' }; tệp không do gói lập thì { state: 'own' }.
 */
function loadAssignmentMap(ticketDir, values, config, repo) {
  let file = null;
  if (values['ban-do'] !== undefined) {
    file = path.resolve(values['ban-do']);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new UsageError(`--ban-do không phải tệp: ${values['ban-do']}`);
  } else {
    const updated = path.resolve(ticketDir, '..', UPDATED_MAP_FILE);
    const inRepo = repo !== null && config.repo?.systemMap ? path.resolve(repo, config.repo.systemMap) : null;
    file = [updated, inRepo].find((f) => f !== null && fs.existsSync(f) && fs.statSync(f).isFile()) ?? null;
    if (file === null) {
      const reason = inRepo === null ? 'repo không có bản đồ hệ thống' : `repo.systemMap trỏ tới tệp không tồn tại (${inRepo}) và lô chưa có ${UPDATED_MAP_FILE}`;
      return { state: 'none', reason };
    }
  }
  const parsed = parseMap(fs.readFileSync(file, 'utf8'));
  return parsed.ok ? { state: 'ok', file, map: parsed.map } : { state: 'own', file };
}

/**
 * Lệnh-con: `run({ target, values })` trả { exitCode, json, text }.
 * `target` là thư mục lô (`target: 'dir'`, mặc định), tệp ticket (`target: 'file'`) hoặc tệp bản đồ (`target: 'map'`, chỉ đọc).
 * `json` in khi có --json, `text` in khi không. Ném UsageError khi gọi sai.
 */
const COMMANDS = {
  kiem: {
    usage: 'kiem <thư-mục-lô> [--tieu-chi-toi-da N] [--repo <thư-mục-repo>] [--json]',
    description:
      'Đọc lô ticket và báo lỗi lô (thiếu tiêu chí, quá nhiều tiêu chí, chặn tới số không có, vòng phụ thuộc, trùng số, trạng thái sai). ' +
      'Ticket sẵn sàng cho agent có nhiều tiêu chí hơn mức gợi ý thì chỉ cảnh báo kèm số tiêu chí và mức gợi ý (không đổi mã thoát). ' +
      'Ticket loại logic ở trạng thái sẵn sàng hoặc cần người mà thiếu hay rỗng mục "Ví dụ đã chốt" là lỗi lô (mã thieu-vi-du; dòng "không có quy tắc có đơn vị" là hợp lệ). ' +
      'Ticket khai "**Loại việc:**" (thêm mới, chuyển đổi, logic, rà toàn bộ, tài liệu) mà thiếu mục bắt buộc của loại đó, hoặc khai loại lạ, cũng là lỗi lô ' +
      '(mỗi trường hợp một mã riêng, xem BATCH_ERROR_CODES); ticket không khai loại việc là ticket cũ, không kiểm thêm; JSON có "kind" của từng ticket. ' +
      'Ticket sửa sinh từ vòng thử khai "**Sinh từ vòng thử:** có" và "**Mã lỗi gốc:** <mã>" (JSON có "fromTestRound", "originError"); ' +
      'thiếu mã lỗi gốc, có mã mà không khai sinh từ vòng thử, hay giá trị có/không sai (kể cả dòng "**Chờ vòng tự thử:**" của ticket kiểm mắt, JSON "awaitsSelfTest") là lỗi lô. ' +
      'Ticket sẵn sàng cho agent mà không khai "**Vùng chạm:**" thì chỉ cảnh báo (mục "warnings" trong JSON), không đổi mã thoát. ' +
      `Thẻ mục tiêu "${GOAL_CARD_FILE}" cạnh thư mục ticket: khi lô có thẻ, thẻ sai dạng, chưa duyệt (xem duyet-muc-tieu), đã đổi sau khi duyệt, ` +
      'ticket thiếu dòng "**Phục vụ:** M1, …" hay trỏ tới mã không có trong thẻ là lỗi lô; lô không có thẻ thì một cảnh báo. ' +
      'Số tệp ticket vượt maxTickets của cấu hình thì cảnh báo. JSON có "goalCodes" (mã của thẻ) và "serves" của từng ticket. ' +
      `Giới hạn lấy từ --tieu-chi-toi-da, không có thì từ maxCriteria trong ${CONFIG_FILE} của repo (--repo hoặc repo chứa thư mục lô), ` +
      `không có thì ${DEFAULTS.maxCriteria}.`,
    options: LIMIT_OPTIONS,
    run({ target: dir, values }) {
      const { maxCriteria } = resolveMaxCriteria(dir, values);
      const maxTickets = resolveMaxTickets(dir, values);
      // Luật lệnh bù: chỉ đọc ba trường của cổng nhẹ (cấu hình hỏng ở ba trường này hay không đọc được thì UsageError như lệnh-con khác).
      const gateField = (field) => readRepoConfig(dir, values, field);
      const gateConfig = ['repo.lightCommitGate', 'repo.hookChecks', 'fullCheckCommands'].map(gateField).find((c) => c !== null) ?? null;
      const lightGate = gateConfig === null ? undefined
        : { lightCommitGate: gateConfig.repo?.lightCommitGate === true, hookChecks: gateConfig.repo?.hookChecks ?? [], fullCheckCommands: gateConfig.fullCheckCommands ?? [] };
      const batch = readBatch(loadBatchFiles(dir), { maxCriteria, maxTickets, goalCard: loadGoalCard(dir), lightGate });
      return {
        exitCode: batch.ok ? 0 : 1,
        json: { ok: batch.ok, dir, goalCodes: batch.goalCodes, tickets: batch.tickets, errors: batch.errors, warnings: batch.warnings },
        text: formatBatch(batch),
      };
    },
  },
  'duyet-muc-tieu': {
    usage: 'duyet-muc-tieu <tệp-thẻ> [--json]',
    description:
      `Ghi nhận người dùng đã duyệt thẻ mục tiêu: lưu dấu vân tay (băm nội dung thẻ) vào ${GOAL_APPROVAL_FILE} cạnh thẻ. ` +
      'Thẻ sai dạng (thiếu mục, mục "Làm gì" không có dòng mã, mã trùng, rỗng) thì không ghi gì, in lỗi và thoát 1. ' +
      'Duyệt lại thẻ không đổi thì không ghi lại, thoát 0.',
    target: 'file',
    options: {},
    run({ target: file }) {
      const text = fs.readFileSync(file, 'utf8');
      const card = parseGoalCard(text);
      if (!card.ok) {
        const lines = card.errors.map((e) => `  - ${e.message}`);
        return { exitCode: 1, json: { ok: false, file, errors: card.errors }, text: `Thẻ mục tiêu sai dạng, không ghi dấu duyệt:\n${lines.join('\n')}` };
      }
      const approval = path.join(path.dirname(file), GOAL_APPROVAL_FILE);
      const body = formatApproval(text);
      const unchanged = fs.existsSync(approval) && goalApprovalState(text, fs.readFileSync(approval, 'utf8')) === 'da-duyet';
      if (!unchanged) fs.writeFileSync(approval, body);
      return {
        exitCode: 0,
        json: { ok: true, file, approval, codes: card.codes, written: !unchanged },
        text: `${unchanged ? 'Thẻ đã duyệt từ trước, giữ nguyên' : 'Đã ghi dấu duyệt'}: ${approval} (mục tiêu ${card.codes.join(', ')})`,
      };
    },
  },
  'rang-buoc-viet-ticket': {
    usage: 'rang-buoc-viet-ticket <thư-mục-repo> [--json]',
    description:
      'Chỉ đọc. In các ràng buộc viết spec và ticket theo cấu hình của repo (thư mục repo là tham số): danh sách đánh số, có lệnh test, thư mục làm việc, ' +
      'mức gợi ý số tiêu chí (`maxCriteria`), ngưỡng số ticket của một lô (`maxTickets`) và dòng phục vụ; ràng buộc về tài liệu ghép chỉ có khi `repo.docCoupling` bật, ' +
      'ràng buộc về hook commit chỉ có khi `repo.commitHook` bật. Repo chưa có cấu hình thì thoát 1 kèm lời bảo chạy /ticket-flow:setup. JSON: "constraints" (n, text).',
    options: {},
    run({ target: dir }) {
      const config = readRepoConfig(dir, { repo: dir });
      if (config === null) {
        return { exitCode: 1, json: { ok: false, dir, error: 'repo chưa có cấu hình' }, text: `Repo chưa có cấu hình ticket-flow (không thấy ${CONFIG_FILE} trong ${dir}).\nChạy lệnh /ticket-flow:setup để tạo.` };
      }
      const constraints = writingConstraints(config);
      return { exitCode: 0, json: { ok: true, dir, constraints }, text: formatConstraints(constraints) };
    },
  },
  'kiem-su-kien': {
    usage: 'kiem-su-kien <tệp-ticket> [--repo <gốc-repo>] [--json]',
    description:
      'Chỉ đọc. Kiểm mục "Sự kiện đã kiểm" của một ticket với code thật. Mỗi dòng sự kiện có dạng "- `tệp`: `ký hiệu`, `ký hiệu`…"; tệp phải có trong gốc repo ' +
      'và chứa mỗi ký hiệu như một từ trọn (định danh, phần "(…)" sau tên bị bỏ; dòng "Commit lúc kiểm" và dòng mô tả không có tệp bị bỏ qua). ' +
      'Đường dẫn tuyệt đối hay thoát ra ngoài gốc repo (kể cả qua liên kết) không được đọc và báo lệch. Gốc repo lấy từ --repo, không có thì repo chứa tệp ticket. ' +
      'Mọi ký hiệu có thì thoát 0; có lệch thì in từng dòng lệch và thoát 1; ticket thiếu mục sự kiện hay không có dòng đọc được thì thoát 1 kèm lời báo; ' +
      'ticket loại tài liệu thì thoát 0 kèm "không cần kiểm". JSON: "ok", "skipped", "reason", "checked" (tệp và ký hiệu từng dòng đã kiểm), "mismatches".',
    target: 'file',
    options: { repo: { type: 'string' } },
    run({ target: file, values }) {
      const repo = values.repo !== undefined ? values.repo : findRepoRoot(path.dirname(path.resolve(file)));
      if (repo === null) throw new UsageError('Không tìm thấy gốc repo của tệp ticket: truyền --repo <gốc-repo>.');
      if (!fs.existsSync(repo) || !fs.statSync(repo).isDirectory()) throw new UsageError(`--repo không phải thư mục: ${repo}`);
      const { ticket } = parseTicket(path.basename(file), fs.readFileSync(file, 'utf8'));
      const result = checkFacts(ticket, (name) => readInRepo(path.resolve(repo), name));
      return { exitCode: result.ok ? 0 : 1, json: { file, repo, ...result }, text: formatFactsCheck(result) };
    },
  },
  'kich-ban': {
    usage: 'kich-ban <thư-mục-lô> [--tieu-chi-toi-da N] [--repo <thư-mục-repo>] [--json]',
    description:
      'Chỉ đọc. In danh sách kịch bản thử của cả lô (mục "Kịch bản thử" của ticket: mỗi kịch bản một đề mục "###" với "**Vai trò:**", các bước đánh số, ' +
      '"**Kết quả mong đợi:**"; bước có đuôi "(ghi dữ liệu)" là bước ghi dữ liệu) để vòng tự thử dùng. Khoá "groups" trong JSON gom theo vai trò: nhóm ' +
      'không cần đăng nhập ("role" null, "loginRequired" false) đứng đầu, rồi từng vai trò; mỗi kịch bản có "ticket", "name", "steps" ' +
      '(mỗi bước có "text" và "writes"), "expected", "writes". Ticket ghi "Không có kịch bản thử" kèm lý do nằm ở "noScenarios" (không sinh kịch bản); ' +
      'ticket chưa có mục này (ticket cũ) liệt kê ở "withoutSection". Kịch bản thiếu bước hoặc thiếu kết quả mong đợi là lỗi lô (kèm tên tệp và tên kịch bản): ' +
      'lô có lỗi thì thoát 1, như lệnh-con kiem.',
    options: LIMIT_OPTIONS,
    run({ target: dir, values }) {
      const { maxCriteria } = resolveMaxCriteria(dir, values);
      const batch = readBatch(loadBatchFiles(dir), { maxCriteria });
      if (!batch.ok) {
        return {
          exitCode: 1,
          json: { ok: false, dir, errors: batch.errors },
          text: `${formatBatch(batch)}\nSửa lỗi lô trước khi in kịch bản.`,
        };
      }
      const collected = collectScenarios(batch.tickets);
      return { exitCode: 0, json: { ok: true, dir, ...collected }, text: formatScenarios(collected) };
    },
  },
  'giao-viec': {
    target: 'file',
    assignment: true,
    usage:
      'giao-viec <tệp-ticket> --dang <thuc-hien|review|sua-lai|sua-ghi-chu|review-lai> --worktree <đường-dẫn-tuyệt-đối> --nhanh-lo "…" --nhanh-ticket "…" ' +
      '[--ly-do-truot "…"] [--ghi-chu "…"]... [--trich-them "…"] [--ban-do <tệp-bản-đồ>] [--ra-tep] [--repo <thư-mục-repo>] [--json]',
    description:
      'Không gọi git, không xem đồng hồ, không gọi mạng; chỉ đọc, trừ khi có --ra-tep. In sẵn lời giao việc ở các dạng: "thuc-hien" (cho agent thực hiện), ' +
      '"review" (cho agent review), "sua-lai" (cho lượt sửa lại), "review-lai" (review sau lượt sửa lại: --ly-do-truot BẮT BUỘC, chỉ soát lỗi cũ đã hết chưa và lần sửa có làm hỏng thêm không). ' +
      `--ra-tep: ghi lời giao vào ${ASSIGNMENT_DIR}/<NN>-<dạng>.md trong thư mục lô (lượt sau ghi đè), đầu ra chuẩn chỉ còn đường dẫn tệp và bốn dòng tóm tắt; lời giao nêu tệp báo cáo ${REPORT_DIR}/<NN>-<dạng>.md ` +
      'và dặn ghi báo cáo đầy đủ vào đó, trả lời tối đa 10 dòng. Mọi lời giao ghi đường dẫn tuyệt đối của công cụ này; lô có thẻ mục tiêu thì thêm khối "Mục tiêu của lô"; ' +
      'dạng review và review-lai thêm khối "Tệp đổi ngoài kế hoạch" khi nop-ticket đã ghi danh sách. Đầu ra gồm nguyên văn tệp ticket (dạng review bỏ mục "## Kết quả"), đường dẫn tuyệt đối ' +
      'của tệp ticket, worktree, nhánh lô, nhánh ticket, các trường cấu hình liên quan (lệnh test, hook commit, quy tắc tài liệu ghép, chế độ sửa tài liệu ghép, ' +
      'cờ Astryx và giao diện web; cấu hình lấy từ --repo hoặc repo chứa tệp ticket, không có thì mặc định) và chỉ dẫn cố định của dạng đó. ' +
      '--worktree là đường dẫn tuyệt đối của thư mục lô nơi agent làm việc. Dạng thực hiện và sửa lại có thêm mục sự kiện đã xác nhận lấy từ sổ sự kiện của repo (bỏ mục khi không có) ' +
      'và lệnh typecheck của cấu hình khi có khai. --chay-song-song đã bỏ (thoát 2). --ly-do-truot là lý do trượt, BẮT BUỘC và chỉ dùng ở dạng "sua-lai": hiện nguyên văn trong khối riêng; thiếu hoặc trống thì thoát 2. ' +
      '"sua-ghi-chu" (cho lượt sửa các ghi chú không chặn của review): --ghi-chu (BẮT BUỘC ở dạng này, lặp được, mỗi ghi chú một tham số; ghi chú bắt đầu bằng "-" thì viết --ghi-chu=<ghi chú>) ' +
      'hiện nguyên văn trong khối riêng cùng lời dặn sửa đúng các ghi chú, tạo một commit mới và chạy lại test liên quan; dạng khác truyền --ghi-chu thì thoát 2. ' +
      'Lý do trượt bắt đầu bằng "-" được nhận ở cả hai cách viết: tách ("--ly-do-truot -x") và liền bằng dấu bằng ("--ly-do-truot=-x"). ' +
      'Mọi ca thoát khác 0 ở dạng chữ để đầu ra chuẩn rỗng và nói ở đầu ra lỗi rằng không có lời giao việc nào được in. ' +
      'Dạng review chỉ nhận worktree và hai nhánh: không có tham số nào để đưa báo cáo của agent thực hiện vào. ' +
      'Phần trích bản đồ theo vùng chạm của ticket tự có khi bản đồ do gói lập (--ban-do, hoặc "ban-do-cap-nhat.md" cạnh thư mục lô, hoặc repo.systemMap) và ticket khai vùng; ' +
      '--trich-them đưa phần trích bản đồ riêng của repo vào, hiện trong khối đánh dấu "Phần người điều phối thêm". ' +
      'Tệp ticket không tồn tại hoặc tuỳ chọn sai thì thoát 2, không in lời giao việc.',
    options: {
      dang: { type: 'string' },
      worktree: { type: 'string' },
      'nhanh-lo': { type: 'string' },
      'nhanh-ticket': { type: 'string' },
      'ly-do-truot': { type: 'string' },
      'ghi-chu': { type: 'string', multiple: true },
      'trich-them': { type: 'string' },
      'ban-do': { type: 'string' },
      'ra-tep': { type: 'boolean', default: false },
      repo: { type: 'string' },
    },
    removed: REMOVED_OPTIONS['giao-viec'],
    run({ target: file, values }) {
      const form = values.dang;
      if (form === undefined) throw new UsageError(`Thiếu --dang (một trong: ${ASSIGNMENT_FORMS.join(', ')}).`);
      if (!ASSIGNMENT_FORMS.includes(form)) throw new UsageError(`--dang lạ: ${form} (chỉ nhận: ${ASSIGNMENT_FORMS.join(', ')})`);
      for (const [option, label] of [['worktree', 'worktree'], ['nhanh-lo', 'nhánh lô'], ['nhanh-ticket', 'nhánh ticket']]) {
        if (values[option] === undefined || values[option].trim() === '') throw new UsageError(`Thiếu --${option} (${label}).`);
      }
      if (!isAbsolutePath(values.worktree)) throw new UsageError(`--worktree phải là đường dẫn tuyệt đối, không có "..": ${values.worktree}`);
      const isReview = form === 'review' || form === 'review-lai';
      if (isReview) {
        for (const option of ['trich-them', 'ban-do']) {
          if (values[option] !== undefined) throw new UsageError(`--${option} không dùng cho dạng ${form}.`);
        }
      }
      const needsFailure = form === 'sua-lai' || form === 'review-lai';
      if (needsFailure && (values['ly-do-truot'] === undefined || values['ly-do-truot'].trim() === '')) {
        throw new UsageError(`Dạng ${form} cần --ly-do-truot (lý do trượt, không được trống).`);
      }
      if (!needsFailure && values['ly-do-truot'] !== undefined) throw new UsageError('--ly-do-truot chỉ dùng cho dạng sua-lai và review-lai.');
      const notes = values['ghi-chu'] ?? [];
      if (form === 'sua-ghi-chu' && notes.every((n) => n.trim() === '')) throw new UsageError('Dạng sua-ghi-chu cần ít nhất một --ghi-chu (không được trống).');
      if (form !== 'sua-ghi-chu' && notes.length > 0) throw new UsageError('--ghi-chu chỉ dùng cho dạng sua-ghi-chu.');

      const ticketPath = path.resolve(file);
      const ticketDir = path.dirname(ticketPath);
      const ticketText = fs.readFileSync(ticketPath, 'utf8');
      const { ticket } = parseTicket(path.basename(ticketPath), ticketText);
      const { config, source, repo } = loadAssignmentConfig(ticketDir, values);
      const map = isReview ? { state: 'none', reason: 'dạng review không dùng phần trích bản đồ' } : loadAssignmentMap(ticketDir, values, config, repo);
      const specPath = path.resolve(ticketDir, '..', 'spec.md');
      const key = ticketKey(ticket, ticketPath);
      const reportPath = values['ra-tep'] ? reportFile(ticketDir, `${key}-${form}`) : null;

      let text;
      try {
        text = buildAssignment({
          form,
          ticketPath,
          ticketText,
          areas: ticket.areas,
          couplingDocs: ticket.couplingDocs,
          planText: ticket.planText,
          impactText: ticket.impactText,
          samplesText: ticket.realSamplesText,
          testFiles: [...new Set([...(ticket.plan?.testFiles ?? []), ...(ticket.impact?.testFiles ?? [])])],
          specPath: fs.existsSync(specPath) ? specPath : null,
          worktree: values.worktree,
          lotBranch: values['nhanh-lo'],
          ticketBranch: values['nhanh-ticket'],
          facts: isReview ? [] : confirmedFacts(ticketDir),
          failureReason: values['ly-do-truot'],
          notes,
          config,
          configSource: source,
          map,
          extra: values['trich-them'],
          uiRulesPath: UI_RULES_PATH,
          goalText: loadGoalCard(ticketDir)?.text ?? null,
          toolPath: TOOL_PATH,
          reportPath,
          outsidePlan: isReview ? readOutsidePlan(ticketDir, key) : null,
        });
      } catch (err) {
        if (err instanceof RangeError) throw new UsageError(err.message);
        throw err;
      }
      if (values['ra-tep']) {
        const written = writeAssignmentFile(ticketDir, `${key}-${form}`, text, [`Ticket: ${key}`, `Dạng giao: ${form}`, `Số tiêu chí: ${ticket.criteria.length}`, `Tệp báo cáo: ${reportPath}`]);
        return { exitCode: 0, json: { ok: true, form, ticket: ticketPath, file: written.file, report: reportPath, text: written.summary }, text: written.summary };
      }
      return { exitCode: 0, json: { ok: true, form, ticket: ticketPath, text }, text };
    },
  },
  'giao-viec-lo': {
    assignment: true,
    usage:
      'giao-viec-lo <thư-mục-lô> --worktree <đường-dẫn-tuyệt-đối> --nhanh-lo "…" --nhanh-dich "…" [--ra-tep] [--repo <thư-mục-repo>] [--json]',
    description:
      'Chỉ đọc, không gọi git. In lời giao review CẢ LÔ: nguyên văn mọi ticket cho agent của lô (bỏ mục "## Kết quả"; ticket cần người không có trong lời giao), ' +
      'chỉ dẫn xem thay đổi bằng diff ba chấm giữa nhánh đích và nhánh lô, yêu cầu ghi số ticket ở mỗi dòng tiêu chí và mỗi dòng lỗi phải sửa, ' +
      'và lời dặn không chạy test trong thư mục lô (lượt kiểm đầy đủ đang chạy ở đó). --worktree là đường dẫn tuyệt đối của thư mục lô (worktree của nhánh lô). ' +
      'Dạng này không nhận lý do trượt hay phần trích thêm: --ly-do-truot, --trich-them thoát 2. Lô không có ticket cho agent thì báo lỗi và thoát 1, không in lời giao. ' +
      `--ra-tep: ghi lời giao vào ${ASSIGNMENT_DIR}/lo-review.md trong thư mục lô, đầu ra chuẩn chỉ còn đường dẫn tệp và bốn dòng tóm tắt; lời giao nêu tệp báo cáo ${REPORT_DIR}/lo-review.md và dặn trả lời tối đa 10 dòng. ` +
      'Lời giao ghi đường dẫn tuyệt đối của công cụ, khối "Mục tiêu của lô" khi lô có thẻ, và khối "Tệp đổi ngoài kế hoạch" theo danh sách nop-ticket đã ghi.',
    options: {
      worktree: { type: 'string' },
      'nhanh-lo': { type: 'string' },
      'nhanh-dich': { type: 'string' },
      'ly-do-truot': { type: 'string' },
      'trich-them': { type: 'string' },
      'ra-tep': { type: 'boolean', default: false },
      repo: { type: 'string' },
    },
    run({ target: dir, values }) {
      for (const option of ['ly-do-truot', 'trich-them']) {
        if (values[option] !== undefined) throw new UsageError(`--${option} không dùng cho review cả lô.`);
      }
      for (const [option, label] of [['worktree', 'worktree'], ['nhanh-lo', 'nhánh lô'], ['nhanh-dich', 'nhánh đích']]) {
        if (values[option] === undefined || values[option].trim() === '') throw new UsageError(`Thiếu --${option} (${label}).`);
      }
      if (!isAbsolutePath(values.worktree)) throw new UsageError(`--worktree phải là đường dẫn tuyệt đối, không có "..": ${values.worktree}`);
      const tickets = readAgentTickets(dir);
      if (tickets.length === 0) {
        return { exitCode: 1, json: { ok: false, dir, error: 'lô không có ticket cho agent' }, text: 'Lô không có ticket cho agent: không có gì để review, không in lời giao.' };
      }
      const { config, source } = loadAssignmentConfig(dir, values);
      const specPath = path.resolve(dir, '..', 'spec.md');
      const reportPath = values['ra-tep'] ? reportFile(dir, 'lo-review') : null;
      const text = buildBatchReviewAssignment({
        tickets: tickets.map((t) => ({ ...t, outsidePlan: readOutsidePlan(dir, ticketKey(t, t.file)) })),
        batchDir: path.resolve(dir),
        specPath: fs.existsSync(specPath) ? specPath : null,
        worktree: values.worktree,
        lotBranch: values['nhanh-lo'],
        targetBranch: values['nhanh-dich'],
        config,
        configSource: source,
        goalText: loadGoalCard(dir)?.text ?? null,
        toolPath: TOOL_PATH,
        reportPath,
      });
      if (values['ra-tep']) {
        const criteria = tickets.reduce((n, t) => n + t.criteria.length, 0);
        const written = writeAssignmentFile(dir, 'lo-review', text, [`Số ticket: ${tickets.length}`, 'Dạng giao: review-lo', `Số tiêu chí: ${criteria}`, `Tệp báo cáo: ${reportPath}`]);
        return { exitCode: 0, json: { ok: true, form: 'review-lo', tickets: tickets.map((t) => t.number), file: written.file, report: reportPath, text: written.summary }, text: written.summary };
      }
      return { exitCode: 0, json: { ok: true, form: 'review-lo', tickets: tickets.map((t) => t.number), text }, text };
    },
  },
  'cach-review': {
    usage: 'cach-review <thư-mục-lô> [--repo <thư-mục-repo>] [--json]',
    description:
      'Chỉ đọc. Trả lời lô dùng cách review nào: số ticket cho agent (không tính ticket cần người) không quá ngưỡng `batchReviewThreshold` của cấu hình ' +
      '(--repo, hoặc repo chứa thư mục lô; không có cấu hình thì mặc định) là "ca-lo" (review cả lô), lớn hơn là "tung-ticket" (review từng ticket). ' +
      'JSON: "mode", "agentTickets" (số), "humanTickets" (số), "threshold". Lô không có ticket cho agent thì báo lỗi và thoát 1.',
    options: { repo: { type: 'string' } },
    run({ target: dir, values }) {
      const agents = readAgentTickets(dir);
      if (agents.length === 0) {
        return { exitCode: 1, json: { ok: false, dir, error: 'lô không có ticket cho agent' }, text: 'Lô không có ticket cho agent: không có gì để review.' };
      }
      const total = loadBatchFiles(dir).length;
      const threshold = readRepoConfig(dir, values, 'batchReviewThreshold')?.batchReviewThreshold ?? DEFAULTS.batchReviewThreshold;
      const mode = batchReviewMode(agents.length, threshold);
      const label = mode === 'ca-lo' ? 'cả lô' : 'từng ticket';
      return {
        exitCode: 0,
        json: { ok: true, dir, mode, agentTickets: agents.length, humanTickets: total - agents.length, threshold },
        text: `Cách review: ${label} (${agents.length} ticket cho agent, ngưỡng ${threshold}).`,
      };
    },
  },
  frontier: {
    usage: 'frontier <thư-mục-lô> [--tieu-chi-toi-da N] [--repo <thư-mục-repo>] [--json]',
    description:
      'Chỉ đọc. In ticket chạy được ngay (theo phụ thuộc, trạng thái, vùng chạm: tối đa số chỗ song song `parallel` của cấu hình trừ số ticket đang chạy; không nhận ticket đụng ' +
      'ticket đang chạy hay ticket đã nhận trước trong lượt), ticket bị giữ vì đụng vùng (khoá "held" trong JSON: ticket, ticket nó đụng, ' +
      'vùng chung), ticket nên ghi bi-chan kèm lý do, ticket đang chờ, lô đã xong chưa và tổng kết theo trạng thái. --song-song đã bỏ (thoát 2): số chỗ lấy từ trường parallel của cấu hình. ' +
      'Ticket kiểm mắt (trạng thái can-nguoi) khai "**Chờ vòng tự thử:** có" chưa tới lượt người khi báo cáo thử ' +
      `(${REPORT_FILE}, xem lệnh-con ghi-thu và thu-xong) chưa ghi vòng thử xong: nó nằm ở khoá "awaitingSelfTest", "humanTurn" là false. ` +
      'Sau khi ghi xong nó nằm ở khoá "human" (ticket cần người) và "humanTurn" là true khi lô hết việc của agent; "selfTestDone" cho biết đã ghi xong chưa ' +
      '(khoá "done" vẫn chỉ nói về việc của agent). Báo cáo hỏng thì tính là chưa xong và có khoá "reportError". ' +
      'Lô có lỗi (kể cả ticket sẵn sàng vượt giới hạn tiêu chí, xem lệnh-con kiem) thì thoát 1.',
    options: { ...LIMIT_OPTIONS },
    removed: REMOVED_OPTIONS.frontier,
    run({ target: dir, values }) {
      const { maxCriteria } = resolveMaxCriteria(dir, values);
      const batch = readBatch(loadBatchFiles(dir), { maxCriteria });
      if (!batch.ok) {
        return {
          exitCode: 1,
          json: { ok: false, dir, errors: batch.errors },
          text: `${formatBatch(batch)}\nSửa lỗi lô trước khi tính frontier.`,
        };
      }
      // Báo cáo thử hỏng không làm hỏng frontier: coi như vòng thử chưa xong và nói rõ.
      const { report, error: reportError } = readReportFile(dir);
      const parallel = readRepoConfig(dir, values, 'parallel')?.parallel ?? DEFAULTS.parallel;
      const state = batchState(batch.tickets, { parallel, selfTestDone: selfTestDone(report) });
      return {
        exitCode: 0,
        json: {
          ok: true,
          dir,
          slots: state.slots,
          frontier: state.frontier.map(brief),
          runnable: state.runnable.map(brief),
          running: state.running.map(brief),
          held: state.held.map((h) => ({ ...brief(h.ticket), conflicts: h.conflicts })),
          markBlocked: state.markBlocked.map((b) => ({ ...brief(b.ticket), roots: b.roots, reason: b.reason })),
          waiting: state.waiting.map((w) => ({ ...brief(w.ticket), waitingOn: w.waitingOn })),
          done: state.done,
          selfTestDone: state.selfTestDone,
          awaitingSelfTest: state.awaitingSelfTest.map(brief),
          human: state.human.map(brief),
          humanTurn: state.humanTurn,
          ...(reportError ? { reportError } : {}),
          summary: state.summary,
        },
        text: [formatBatchState(state), ...(reportError ? [`Báo cáo thử không đọc được, coi như vòng thử chưa xong: ${reportError}`] : [])].join('\n'),
      };
    },
  },
  'tong-hop': {
    usage: 'tong-hop <thư-mục-lô> [--tieu-chi-toi-da N] [--dich <giây>] [--repo <thư-mục-repo>] [--json]',
    description:
      'Chỉ đọc. Tổng hợp số đo của lô từ mục kết quả các ticket đã xong (đạt hoặc hỏng): thời gian trung bình và trung vị ' +
      'mỗi ticket (giây; chỉ tính năm chặng, không gồm chờ, tạm dừng, gián đoạn), tỉ lệ đạt ngay lượt đầu, số lần trượt theo loại, ' +
      'các lý do trượt nhóm theo loại kèm số ticket (khoá "summary.failureReasons"; lần trượt của lô cũ không lý do hiện "không có lý do"); ' +
      'ticket thiếu số đo liệt kê riêng, không tính. ' +
      `Phần cả lô có thêm tổng gián đoạn và số lần lô bị ngắt (đọc từ các khoảng gián đoạn trong tệp số đo ${TIMELINE_FILE}; lô không có tệp đó hiện "không có", không phải 0; tệp hỏng thì nêu lỗi ở khoá "timelineError" và bỏ qua gián đoạn). ` +
      `Thêm phần tổng hợp cả lô (khoá "batch" trong JSON): tổng thời gian lô theo đồng hồ (từ mốc trong ${MARKS_FILE}, xem lệnh-con moc-lo), ` +
      'tổng thời gian làm, chờ và tạm dừng (cộng trên ticket đã xong có giá trị; ticket thiếu liệt kê riêng), tổng thời gian các lượt kiểm đầy đủ ' +
      '(không cộng vào ticket nào), số lần và tổng giây chờ hàng đợi lệnh nặng toàn máy (khoá "queueWaitCount", "queueWaitSeconds"; ghi bởi xep-hang --lo), ' +
      'số ticket vượt mục tiêu và danh sách kèm chặng dài nhất. Số nào không có dữ liệu hiện là "không có" (null), không phải 0; ' +
      'lô cũ không mốc và không số đo mới vẫn cho phần tổng hợp cũ. ' +
      'Thêm khoá "turns" (cùng cấp "summary" và "batch") và sáu dòng của bản chữ: trung vị, tổng và số ticket có số của từng số đo lượt agent ' +
      '(lượt gọi công cụ, token, commit, giây hook, lần chạy test, lần chạy typecheck; đọc từ dòng "Số đo lượt agent" của mục kết quả, ghi bằng ghi-luot rồi ghi); số nào chưa ticket nào có thì "chưa có" (count 0, median và total null). ' +
      'Thêm khoá "rework" (cùng cấp "summary") và phần cuối của bản chữ: số ticket sửa trên tổng ticket cho agent và theo từng nguồn (dòng "Nguồn sửa" của ticket), ' +
      'giây làm lại (chặng sửa lại của ticket thường cộng tổng thời gian của ticket sửa) kèm tỉ lệ trên phần làm, trung vị giây hook mỗi commit so với mục tiêu thời gian ticket ' +
      '(ticketTargetSeconds của repo, mặc định 180; chỉ in số, không còn quyết định gợi ý), tổng giây hook và tỉ lệ hook của lô (tổng giây hook chia tổng giây chặng thực hiện của ticket đã xong có thời gian, in phần trăm một chữ số thập phân; ' +
      'khoá "rework.hook": hookSeconds, implementSeconds, hookRate), gợi ý bật repo.lightCommitGate khi tỉ lệ hook từ 0,20 trở lên (tính cả đúng 0,20) mà repo chưa khai (suggestLightGate), và phần review cả lô chia đều cho ticket; số nào chưa có thì "chưa có" (null). ' +
      'Thêm khoá "heavy" (cùng cấp "summary") và một dòng "Lệnh nặng của lô" ở bản chữ: hookCommits (số commit đi qua hook nặng: tổng số commit đã ghi khi repo có hook, repo.hookChecks không trống và cờ cổng nhẹ tắt; 0 khi cờ bật hoặc hook không có lệnh nặng), ' +
      'agentTestRuns và agentTypecheckRuns (số lần agent chạy lệnh test và typecheck), fullChecks (số lượt kiểm đầy đủ), hookSeconds và hookRate; số chưa có là null ("chưa có"), không phải 0. ' +
      'Thêm khoá "notes" (danh sách { ticket, note }) và dòng "Ghi chú đáng thành ticket" cuối bản chữ: các ghi chú "để sau" ghi bằng ghi-chu-sau, theo số ticket; lô không có ghi chú thì ghi "không có" (danh sách rỗng). ' +
      'Lô có lỗi thì thoát 1 (giới hạn tiêu chí lấy như lệnh-con kiem).',
    options: { ...LIMIT_OPTIONS, dich: { type: 'string' } },
    run({ target: dir, values }) {
      const files = loadBatchFiles(dir);
      const { maxCriteria } = resolveMaxCriteria(dir, values);
      const { targetSeconds } = resolveBatchTarget(dir, values);
      const batch = readBatch(files, { maxCriteria });
      if (!batch.ok) {
        return {
          exitCode: 1,
          json: { ok: false, dir, errors: batch.errors },
          text: `${formatBatch(batch)}\nSửa lỗi lô trước khi tổng hợp.`,
        };
      }
      const entries = batchMetrics(batch.tickets, files);
      const summary = aggregateMetrics(entries);
      const { marks, error: marksError } = readMarksFile(dir);
      const { timeline, error: timelineError } = readTimelineForSummary(dir);
      const batchSummary = aggregateBatch(entries, marks, timeline, targetSeconds);
      const turns = aggregateTurns(entries);
      const notes = batchNotes(timeline);
      const reworkConfig = resolveReworkConfig(dir, values);
      const rework = aggregateRework(entries, {
        targetSeconds: reworkConfig.ticketTargetSeconds,
        lightCommitGate: reworkConfig.lightCommitGate,
        reviews: marks?.reviews ?? [],
      });
      const heavy = aggregateHeavy(entries, {
        commitHook: reworkConfig.commitHook,
        hookChecks: reworkConfig.hookChecks,
        lightCommitGate: reworkConfig.lightCommitGate,
        marks,
      });
      const charSessions = summarizeSessions(readCharLog(dir));
      return {
        exitCode: 0,
        json: {
          ok: true,
          dir,
          charSessions,
          tickets: entries.map((e) => ({
            number: e.number,
            file: e.file,
            status: e.status,
            timing: e.metrics.timing,
            failures: e.metrics.failures,
            extra: e.extra,
          })),
          summary,
          batch: batchSummary,
          turns,
          rework,
          heavy,
          notes,
          marks,
          ...(marksError ? { marksError } : {}),
          ...(timelineError ? { timelineError } : {}),
        },
        text: [
          formatMetricsSummary(summary),
          formatBatchSummary(batchSummary),
          formatTurnsSummary(turns),
          formatReworkSummary(rework),
          formatHeavySummary(heavy),
          formatBatchNotes(notes),
          ...formatCharSessions(charSessions),
          ...(marksError ? [`Tệp mốc lô không đọc được, bỏ qua mốc: ${marksError}`] : []),
          ...(timelineError ? [`Tệp số đo không đọc được, bỏ qua gián đoạn: ${timelineError}`] : []),
        ].join('\n'),
      };
    },
  },
  'moc-lo': {
    usage: 'moc-lo <thư-mục-lô> [--json]',
    description:
      `Không còn ghi gì: mốc của lô (tệp ${MARKS_FILE}) do công cụ tự lấy giờ qua các lệnh-con bat-dau-lo, gop-cuoi, bat-dau-kiem, ket-thuc-kiem. ` +
      'Dạng người gọi tự đo giờ đã bỏ: truyền một tuỳ chọn của dạng đó thì thoát 2 kèm lệnh-con thay thế, gọi không tuỳ chọn cũng thoát 2, không ghi. ' +
      'Xem kết quả bằng lệnh-con tong-hop.',
    options: {},
    removed: REMOVED_OPTIONS['moc-lo'],
    run() {
      throw new UsageError('moc-lo không còn ghi mốc: dùng bat-dau-lo, gop-cuoi, bat-dau-kiem và ket-thuc-kiem (công cụ tự lấy giờ). Không ghi gì.');
    },
  },
  'mo-chang': {
    usage: `mo-chang <thư-mục-lô> --ticket N --chang <${TIMELINE_PHASE_NAMES.join('|')}> [--gio <epoch giây>] [--json]`,
    description:
      `Mở một chặng của một ticket: ghi mốc mở vào tệp số đo ${TIMELINE_FILE} trong thư mục lô (tạo nếu chưa có; không phải tệp ticket). ` +
      'Không có --gio thì lấy giờ hệ thống lúc gọi; có --gio (epoch giây nguyên từ 0 trở lên) thì dùng giờ đó và không xem đồng hồ. ' +
      'Một chặng mở rồi đóng nhiều lần được. Chặng đang mở, ticket không có trong lô, chặng ngoài danh sách, giờ sai ' +
      'hay tệp số đo hỏng thì thoát 2, không ghi.',
    options: { ticket: { type: 'string' }, chang: { type: 'string' }, gio: { type: 'string' } },
    run: (ctx) => changePhase(openPhase, 'mở', ctx),
  },
  'dong-chang': {
    usage: `dong-chang <thư-mục-lô> --ticket N --chang <${TIMELINE_PHASE_NAMES.join('|')}> [--gio <epoch giây>] [--json]`,
    description:
      `Đóng một chặng đang mở của một ticket: ghi mốc đóng vào tệp số đo ${TIMELINE_FILE}. Giờ như lệnh-con mo-chang. ` +
      'Chặng chưa mở, giờ đóng sớm hơn giờ mở của chính khoảng đó, ticket không có trong lô, chặng ngoài danh sách ' +
      'hay tệp số đo hỏng thì thoát 2, không ghi.',
    options: { ticket: { type: 'string' }, chang: { type: 'string' }, gio: { type: 'string' } },
    run: (ctx) => changePhase(closePhase, 'đóng', ctx),
  },
  'mo-cho': {
    usage: 'mo-cho <thư-mục-lô> --ticket N [--gio <epoch giây>] [--json]',
    description:
      `Mở một khoảng chờ của một ticket: ghi mốc mở vào tệp số đo ${TIMELINE_FILE} (tạo nếu chưa có). Giờ như lệnh-con mo-chang ` +
      '(không có --gio thì lấy giờ hệ thống, có thì dùng giờ đó và không xem đồng hồ). Chờ mở rồi đóng nhiều lần được; số giây chờ là tổng các khoảng đã đóng. ' +
      'Đang chờ (khoảng chờ đang mở), ticket không có trong lô, giờ sai hay tệp số đo hỏng thì thoát 2, không ghi.',
    options: { ticket: { type: 'string' }, gio: { type: 'string' } },
    run: (ctx) => changeWait(openWait, 'mở', ctx),
  },
  'dong-cho': {
    usage: 'dong-cho <thư-mục-lô> --ticket N [--gio <epoch giây>] [--json]',
    description:
      `Đóng khoảng chờ đang mở của một ticket: ghi mốc đóng vào tệp số đo ${TIMELINE_FILE}. Giờ như lệnh-con mo-cho. ` +
      'Chưa mở khoảng chờ, giờ đóng sớm hơn giờ mở, ticket không có trong lô hay tệp số đo hỏng thì thoát 2, không ghi.',
    options: { ticket: { type: 'string' }, gio: { type: 'string' } },
    run: (ctx) => changeWait(closeWait, 'đóng', ctx),
  },
  'tam-dung': {
    usage: 'tam-dung <thư-mục-lô> [--gio <epoch giây>] [--json]',
    description:
      `Ghi tạm dừng của cả lô vào tệp số đo ${TIMELINE_FILE}. Giờ như lệnh-con mo-chang. Khoảng tạm dừng (từ đây tới lệnh-con chay-tiep) ` +
      'tính cho mọi ticket đang có chặng mở lúc tạm dừng (danh sách đó được ghi lại và in ra); ticket mở chặng sau đó không được tính. ' +
      'Lô đang tạm dừng (gửi lặp), giờ sai hay tệp số đo hỏng thì thoát 2, không ghi.',
    options: { gio: { type: 'string' } },
    run: (ctx) => changePause(startPause, 'tạm dừng', ctx),
  },
  'chay-tiep': {
    usage: 'chay-tiep <thư-mục-lô> [--gio <epoch giây>] [--json]',
    description:
      `Ghi chạy tiếp của cả lô, đóng khoảng tạm dừng đang mở trong tệp số đo ${TIMELINE_FILE}. Giờ như lệnh-con mo-chang. ` +
      'Lô không đang tạm dừng, giờ chạy tiếp sớm hơn giờ tạm dừng hay tệp số đo hỏng thì thoát 2, không ghi.',
    options: { gio: { type: 'string' } },
    run: (ctx) => changePause(endPause, 'chạy tiếp', ctx),
  },
  'ghi-treo': {
    usage: 'ghi-treo <thư-mục-lô> --ticket N --giay S [--json]',
    description:
      `Ghi một sự cố treo của một ticket kèm số giây (số không âm, có thể lẻ) vào tệp số đo ${TIMELINE_FILE}; mỗi lần gọi thêm một sự cố ` +
      '(không phải lần trượt). Không xem đồng hồ. Số giây âm hay không phải số, ticket không có trong lô hay tệp số đo hỏng thì thoát 2, không ghi.',
    options: { ticket: { type: 'string' }, giay: { type: 'string' } },
    run({ target: dir, values }) {
      const ticket = readTicketOption(values);
      if (values.giay === undefined) throw new UsageError('Cần --giay S (số giây treo).');
      const seconds = parseSeconds('giay', values.giay);
      const { file, timeline } = applyTimeline(dir, (existing) => addHang(existing, { ticket, seconds }, batchTicketNumbers(dir)));
      const { count } = ticketMeasures(timeline, ticket).hangs;
      return {
        exitCode: 0,
        json: { ok: true, dir, file, ticket, seconds, hangs: count },
        text: `Đã ghi sự cố treo ${seconds} giây của ticket ${ticket} (đã ghi ${count} sự cố, ${file}).`,
      };
    },
  },
  'ghi-luot': {
    usage: `ghi-luot <thư-mục-lô> --ticket N ${TURN_FIELDS.map(([, option]) => `[--${option} N]`).join(' ')} [--json]`,
    description:
      `Ghi số đo của MỘT lượt agent (thực hiện, sửa lại hay review) của một ticket vào tệp số đo ${TIMELINE_FILE}: --goi-cong-cu (số lượt gọi công cụ), ` +
      '--token (số token, lấy từ phần thống kê công cụ gọi agent con trả về), --commit (số lần commit), --giay-hook (thời gian hook, giây, lấy từ báo cáo của agent), ' +
      '--lan-test và --lan-typecheck (số lần agent chạy lệnh test và typecheck, lấy từ khoá "testRuns" và "typecheckRuns" của lệnh-con nhan-bao-cao; tệp ticket cũ chỉ có bốn số đầu vẫn đọc được, hai số mới là "chưa có"). ' +
      'Mỗi số tuỳ chọn, là số nguyên không âm (in và cộng không làm tròn, token hàng triệu được); phải truyền ít nhất một số. Các lượt cộng dồn trong tệp số đo; ' +
      'số nào không có lần ghi nào vẫn là "chưa có", không phải 0. Không xem đồng hồ. Lệnh ghi kết quả (ghi) tự lấy tổng sáu số vào mục kết quả và ' +
      'tong-hop in trung vị và tổng của từng số trên các ticket có số. LƯU Ý: gọi hai lần là cộng hai lần như hai lượt, nên người chạy lô phải gọi ĐÚNG MỘT LẦN cho mỗi lượt ' +
      '(không gọi lại khi gửi lặp). Số âm, số thập phân hay không phải số (nêu tên tham số), không truyền số nào, ticket không có trong lô hay tệp số đo hỏng thì thoát 2, không ghi. ' +
      'Đọc lại bằng lệnh-con giay-chang.',
    options: { ticket: { type: 'string' }, ...Object.fromEntries(TURN_FIELDS.map(([, option]) => [option, { type: 'string' }])) },
    run({ target: dir, values }) {
      const ticket = readTicketOption(values);
      const input = { ticket };
      for (const [key, option] of TURN_FIELDS) if (values[option] !== undefined) input[key] = parseCount(option, values[option], 0);
      const { file, timeline } = applyTimeline(dir, (existing) => addTurnMetrics(existing, input, batchTicketNumbers(dir)));
      const turns = ticketTurns(timeline, ticket);
      const shown = TURN_FIELDS.map(([key, , name]) => `${name} ${turns[key] ?? 'chưa có'}`).join(', ');
      return {
        exitCode: 0,
        json: { ok: true, dir, file, ticket, turns },
        text: `Đã ghi số đo lượt của ticket ${ticket}; tổng cộng dồn: ${shown} (${file}).`,
      };
    },
  },
  'ghi-chu-sau': {
    usage: `ghi-chu-sau <thư-mục-lô> --ticket N --ghi-chu "<một dòng, tối đa ${MAX_FAILURE_REASON} ký tự>" [--json]`,
    description:
      `Ghi MỘT ghi chú "để sau" (ghi chú không chặn của review chưa sửa trong ticket) của một ticket vào tệp số đo ${TIMELINE_FILE}; mỗi lần gọi thêm một ghi chú một dòng. ` +
      `Ghi chú không rỗng, không xuống dòng hay ký tự điều khiển, tối đa ${MAX_FAILURE_REASON} ký tự (như lý do trượt), chỉ được lưu và in, không đem chạy. ` +
      'Ghi lặp đúng ghi chú đã có của ticket đó thì không thêm dòng (vẫn thoát 0). Ghi chú bắt đầu bằng dấu "-" thì viết --ghi-chu=<ghi chú> (dính liền dấu =). ' +
      'tong-hop in danh sách "Ghi chú đáng thành ticket" của lô. Ghi chú sai (nêu độ dài nếu quá dài), ticket không có trong lô hay tệp số đo hỏng thì thoát 2, không ghi.',
    options: { ticket: { type: 'string' }, 'ghi-chu': { type: 'string' } },
    run({ target: dir, values }) {
      const ticket = readTicketOption(values);
      if (values['ghi-chu'] === undefined) throw new UsageError('Cần --ghi-chu "<một dòng ghi chú>".');
      const note = values['ghi-chu'];
      const { file, timeline, added } = applyTimeline(dir, (existing) => addNote(existing, { ticket, note }, batchTicketNumbers(dir)));
      const count = ticketMeasures(timeline, ticket).notes.length;
      return {
        exitCode: 0,
        json: { ok: true, dir, file, ticket, note, added, notes: count },
        text: added
          ? `Đã ghi ghi chú để sau của ticket ${ticket}: ${note} (đã ghi ${count} ghi chú, ${file}).`
          : `Ghi chú để sau của ticket ${ticket} đã có, không thêm dòng trùng (${count} ghi chú, ${file}).`,
      };
    },
  },
  'nhan-bao-cao': {
    usage: 'nhan-bao-cao <thư-mục-lô> (--ticket N --dang <dạng giao> | --review-lo) [--json]',
    description:
      `Nhận báo cáo của agent từ tệp ${REPORT_DIR}/<NN>-<dạng>.md (review cả lô: ${REPORT_DIR}/lo-review.md) trong thư mục lô: in tóm tắt tối đa 10 dòng (dòng kết luận, đường dẫn tệp, các dòng lỗi hay điểm cần hành động) ` +
      `và ghi dấu vân tay của báo cáo vào ${REPORT_LEDGER_FILE}. Gọi lại khi tệp không đổi: in đúng một dòng "đã nhận từ trước, bỏ qua", JSON có "duplicate": true, thoát 0. ` +
      'Báo cáo có dòng "Lệnh nặng đã chạy: test <N> lần, typecheck <M> lần" thì dòng đó vào tóm tắt và hai số nằm ở khoá "testRuns" và "typecheckRuns" của JSON (người điều phối chuyển cho ghi-luot --lan-test và --lan-typecheck); thiếu dòng hay sai dạng thì hai số là null ("chưa có"). ' +
      'Tệp đã đổi (lượt sửa lại ghi đè) là báo cáo mới. Không có dòng kết luận đọc được thì in 10 dòng đầu của tệp kèm một dòng cảnh báo. ' +
      'Chưa có tệp báo cáo hay tệp rỗng thì thoát 1, không ghi nhận. Số ticket hay dạng giao sai (ký tự lạ) hay tệp ghi nhận hỏng thì thoát 2, không ghi đè.',
    options: { ticket: { type: 'string' }, dang: { type: 'string' }, 'review-lo': { type: 'boolean', default: false } },
    run({ target: dir, values }) {
      let name;
      try {
        if (values['review-lo']) name = reportKey({ wholeBatch: true });
        else {
          const ticket = readTicketOption(values);
          if (values.dang === undefined) throw new UsageError(`Thiếu --dang (một trong: ${ASSIGNMENT_FORMS.join(', ')}) hoặc --review-lo.`);
          name = reportKey({ ticket, form: values.dang });
        }
      } catch (err) {
        if (err instanceof RangeError) throw new UsageError(err.message);
        throw err;
      }
      const file = reportFile(dir, name.key);
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
        return { exitCode: 1, json: { ok: false, dir, file, reason: 'chua-co-bao-cao' }, text: `Chưa có tệp báo cáo, đang chờ: ${file}` };
      }
      const content = fs.readFileSync(file, 'utf8');
      if (content.trim() === '') return { exitCode: 1, json: { ok: false, dir, file, reason: 'bao-cao-rong' }, text: `Báo cáo rỗng: ${file}` };
      const ledgerFile = path.join(path.resolve(dir), REPORT_LEDGER_FILE);
      const ledger = parseReportLedger(fs.existsSync(ledgerFile) ? fs.readFileSync(ledgerFile, 'utf8') : null);
      if (!ledger.ok) throw new UsageError(`Tệp ghi nhận báo cáo hỏng ${ledgerFile}: ${ledger.error}`);
      const fingerprint = reportFingerprint(content);
      if (isReportReceived(ledger.reports, name.key, fingerprint)) {
        return { exitCode: 0, json: { ok: true, dir, file, key: name.key, duplicate: true, fingerprint }, text: `Báo cáo ${name.key} đã nhận từ trước, bỏ qua (${file}).` };
      }
      const summary = summarizeAgentReport(content, file);
      const tmp = `${ledgerFile}.tf-tmp`;
      fs.writeFileSync(tmp, formatReportLedger(ledger.reports, name.key, fingerprint));
      fs.renameSync(tmp, ledgerFile);
      return {
        exitCode: 0,
        json: { ok: true, dir, file, key: name.key, duplicate: false, fingerprint, conclusion: summary.conclusion, summary: summary.lines, testRuns: summary.heavy.test, typecheckRuns: summary.heavy.typecheck },
        text: summary.lines.join('\n'),
      };
    },
  },
  'ghi-ngoai-muc-tieu': {
    usage: `ghi-ngoai-muc-tieu <thư-mục-lô> --nguon <${OUT_OF_GOAL_SOURCES.map(([k]) => k).join('|')}> [--ticket N] --mo-ta "<một dòng, tối đa ${MAX_FAILURE_REASON} ký tự>" [--json]`,
    description:
      `Thêm MỘT dòng việc đáng làm nhưng không phục vụ dòng mục tiêu nào vào tệp ${OUT_OF_GOAL_FILE} trong thư mục lô, kèm nguồn và số ticket liên quan (tuỳ chọn), rồi in danh sách hiện có. ` +
      `Mô tả không rỗng, một dòng, tối đa ${MAX_FAILURE_REASON} ký tự. Mô tả bắt đầu bằng dấu "-" thì viết --mo-ta=<mô tả> (dính liền dấu =). ` +
      'Nguồn lạ, ticket sai, mô tả rỗng hay nhiều dòng thì thoát 2, không ghi.',
    options: { nguon: { type: 'string' }, ticket: { type: 'string' }, 'mo-ta': { type: 'string' } },
    run({ target: dir, values }) {
      if (values.nguon === undefined) throw new UsageError(`Cần --nguon <${OUT_OF_GOAL_SOURCES.map(([k]) => k).join('|')}>.`);
      if (values['mo-ta'] === undefined) throw new UsageError('Cần --mo-ta "<một dòng mô tả>".');
      const ticket = values.ticket === undefined ? null : parseCount('ticket', values.ticket, 1);
      let line;
      try {
        line = formatOutOfGoalLine({ source: values.nguon, ticket, text: values['mo-ta'] });
      } catch (err) {
        if (err instanceof RangeError) throw new UsageError(err.message);
        throw err;
      }
      const file = path.join(path.resolve(dir), OUT_OF_GOAL_FILE);
      fs.writeFileSync(file, appendOutOfGoal(fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null, line));
      const entries = parseOutOfGoal(fs.readFileSync(file, 'utf8'));
      return {
        exitCode: 0,
        json: { ok: true, dir, file, added: line, entries },
        text: [`Đã ghi việc ngoài mục tiêu (${file}): ${line}`, `Danh sách hiện có (${entries.length}):`, ...entries.map((e) => `- [${e.source}] ${e.ticket === null ? '' : `ticket ${formatTicketNumber(e.ticket)}: `}${e.text}`)].join('\n'),
      };
    },
  },
  'doc-ngoai-muc-tieu': {
    usage: 'doc-ngoai-muc-tieu <thư-mục-lô> [--json]',
    description: `In danh sách việc ngoài mục tiêu đã ghi trong ${OUT_OF_GOAL_FILE} của lô (chưa có tệp thì danh sách rỗng, thoát 0). Không ghi gì.`,
    options: {},
    run({ target: dir }) {
      const file = path.join(path.resolve(dir), OUT_OF_GOAL_FILE);
      const entries = fs.existsSync(file) ? parseOutOfGoal(fs.readFileSync(file, 'utf8')) : [];
      return {
        exitCode: 0,
        json: { ok: true, dir, file, entries },
        text: entries.length === 0 ? `Chưa có việc ngoài mục tiêu (${file}).` : [`Việc ngoài mục tiêu (${entries.length}):`, ...entries.map((e) => `- [${e.source}] ${e.ticket === null ? '' : `ticket ${formatTicketNumber(e.ticket)}: `}${e.text}`)].join('\n'),
      };
    },
  },
  'ghi-truot': {
    usage: `ghi-truot <thư-mục-lô> --ticket N --loai <${FAILURE_KIND_NAMES.join('|')}> --ly-do "<một dòng, tối đa ${MAX_FAILURE_REASON} ký tự>" [--json]`,
    description:
      `Ghi MỘT lần trượt của một ticket ngay lúc trượt vào tệp số đo ${TIMELINE_FILE}: loại trượt (${FAILURE_KIND_NAMES.join(', ')}; nhận cả khoá tiếng Anh và tên có dấu) ` +
      `và một dòng lý do. Lý do không rỗng, không xuống dòng hay ký tự điều khiển, tối đa ${MAX_FAILURE_REASON} ký tự (đếm theo ký tự, không theo byte), giữ nguyên văn ` +
      '(dấu phẩy, chấm phẩy, ngoặc được nhận); "không rõ (phiên trước bị ngắt)" được nhận như mọi lý do khác, dùng khi phiên này không biết lý do của lần trượt ở phiên trước. ' +
      'Mỗi lần gọi thêm một lần trượt, giữ đúng thứ tự ghi, kể cả khi trùng loại và lý do với lần trước. Không xem đồng hồ. ' +
      'Lý do bắt đầu bằng dấu "-" thì viết --ly-do=<lý do> (dính liền dấu =). Đọc lại bằng lệnh-con giay-chang. ' +
      'Loại lạ (nêu danh sách loại hợp lệ), lý do sai (nêu độ dài nếu quá dài), ticket không có trong lô hay tệp số đo hỏng thì thoát 2, không ghi.',
    options: { ticket: { type: 'string' }, loai: { type: 'string' }, 'ly-do': { type: 'string' } },
    run({ target: dir, values }) {
      const ticket = readTicketOption(values);
      if (values.loai === undefined) throw new UsageError(`Cần --loai <${FAILURE_KIND_NAMES.join('|')}>.`);
      if (values['ly-do'] === undefined) throw new UsageError('Cần --ly-do "<một dòng lý do>".');
      const { file, timeline } = applyTimeline(dir, (existing) =>
        addFailure(existing, { ticket, kind: values.loai, reason: values['ly-do'] }, batchTicketNumbers(dir)),
      );
      const failures = ticketMeasures(timeline, ticket).failures;
      const last = failures[failures.length - 1];
      return {
        exitCode: 0,
        json: { ok: true, dir, file, ticket, kind: last.kind, name: last.name, reason: last.reason, failures: failures.length },
        text: `Đã ghi lần trượt ${last.name} của ticket ${ticket}: ${last.reason} (đã ghi ${failures.length} lần trượt, ${file}).`,
      };
    },
  },
  'phat-hien-ket': {
    usage: `phat-hien-ket <thư-mục-lô> --ticket N --dau "<đoạn đầu ra lỗi hay nội dung báo cáo>" [--dang <${STUCK_FORM_NAMES.join('|')}>] [--json]`,
    description:
      `Ghi một lần gặp dấu lỗi lặp của một ticket vào tệp số đo ${TIMELINE_FILE} rồi trả lời MỘT trong ba: tiep-tuc, nhac (kèm câu nhắc mẫu cố định, gửi nguyên văn cho agent) ` +
      'hay danh-dau (đánh dấu cho người xem). Công cụ không bao giờ trả lời dừng agent. Dấu được chuẩn hoá (bỏ số, đường dẫn tuyệt đối và đường dẫn tạm, ' +
      `dấu thời gian, khoảng trắng thừa; chỉ giữ ${MAX_SIGNATURE_LENGTH} ký tự đầu) nên cùng lỗi in khác số dòng hay đường dẫn tạm đếm chung một dấu. ` +
      '--dang loi (mặc định, đầu ra lỗi hook hay test): lần 1-2 tiếp tục, lần 3 nhắc, dấu còn gặp lại sau khi đã nhắc thì đánh dấu cho người (mọi lần sau đó cũng vậy). ' +
      '--dang bao-cao (agent gửi lại cùng một báo cáo): lần 1 tiếp tục, lần 2 nhắc dừng gửi, gặp lại sau đó thì đánh dấu cho người. ' +
      'Đếm lưu trong tệp số đo nên chạy lại sau khi bị ngắt đếm tiếp. Số lần nhắc và đánh dấu hiện trong giay-chang và trong mục kết quả do lệnh ghi viết (khi lớn hơn 0). ' +
      'Dấu rỗng sau chuẩn hoá, dạng lạ, ticket không có trong lô hay tệp số đo hỏng thì thoát 2, không ghi. Dấu bắt đầu bằng "-" thì viết --dau=<…> (dính liền dấu =).',
    options: { ticket: { type: 'string' }, dau: { type: 'string' }, dang: { type: 'string' } },
    run({ target: dir, values }) {
      const ticket = readTicketOption(values);
      if (values.dau === undefined) throw new UsageError('Cần --dau "<đoạn đầu ra lỗi hay nội dung báo cáo>".');
      let outcome;
      const { file } = applyTimeline(dir, (existing) => (outcome = addStuck(existing, { ticket, form: values.dang, signature: values.dau }, batchTicketNumbers(dir))));
      const { answer, count, signature, form, message } = outcome;
      const stuck = outcome.timeline.tickets[ticket].stuck;
      const lines = [`Trả lời: ${answer} (dấu gặp lần thứ ${count}; đã nhắc ${stuck.nudges} lần, đã đánh dấu ${stuck.flags} lần; ${file}).`];
      if (message) lines.push(`Câu nhắc gửi nguyên văn cho agent: ${message}`);
      if (answer === 'danh-dau') lines.push('Đánh dấu cho người xem: dấu này còn gặp lại sau khi đã nhắc. Không dừng agent.');
      return {
        exitCode: 0,
        json: { ok: true, dir, file, ticket, form, answer, count, signature, message, nudges: stuck.nudges, flags: stuck.flags },
        text: lines.join('\n'),
      };
    },
  },
  'su-kien-them': {
    usage: `su-kien-them <thư-mục-lô> --ticket <lô>/<NN> --su-kien "<một dòng, tối đa ${MAX_FACT_LENGTH} ký tự>" [--json]`,
    description:
      `Thêm một sự kiện của repo vào sổ ${LEDGER_FILE} (nằm trong thư mục làm việc chứa thư mục lô, dùng chung mọi lô; chưa có thì tạo) kèm ticket đã gặp nó. ` +
      'Sự kiện mới ở trạng thái chờ xác nhận; thêm lại cùng nội dung (không phân biệt hoa thường và khoảng trắng thừa) từ ticket khác là một lần xác nhận, ' +
      'đủ hai ticket khác nhau thì thành đã xác nhận; cùng ticket thêm lại không đổi gì (thoát 0, báo đã có). ' +
      `Sự kiện rỗng, nhiều dòng, quá ${MAX_FACT_LENGTH} ký tự, ticket sai dạng, sự kiện đã gỡ hay tệp sổ hỏng thì thoát 2, không ghi. ` +
      'Giá trị bắt đầu bằng dấu "-" thì viết --su-kien=<…> (dính liền dấu =).',
    options: { ticket: { type: 'string' }, 'su-kien': { type: 'string' } },
    run({ target: dir, values }) {
      const ticket = requireOption(values, 'ticket', '<lô>/<NN>');
      const text = requireOption(values, 'su-kien', '"<một dòng sự kiện>"');
      const { file, facts } = readLedger(dir);
      const result = addFact(facts, { text, ticket });
      if (result.errors) throw new UsageError(result.errors.join('; '));
      if (result.outcome !== 'da-co') writeLedger(file, result.facts);
      const f = result.fact;
      const verb = { them: 'Đã thêm sự kiện', 'xac-nhan': 'Đã ghi thêm một lần xác nhận cho sự kiện', 'da-co': `Ticket ${ticket} đã gặp sự kiện này, không đổi` }[result.outcome];
      return {
        exitCode: 0,
        json: { ok: true, file, outcome: result.outcome, state: f.state, text: f.text, tickets: f.tickets },
        text: `${verb}: ${f.text} (${f.state}, ${f.tickets.length} ticket: ${f.tickets.join(', ')}; ${file}).`,
      };
    },
  },
  'su-kien-go': {
    usage: `su-kien-go <thư-mục-lô> --ticket <lô>/<NN> --su-kien "<sự kiện>" --ly-do "<một dòng, tối đa ${MAX_FACT_LENGTH} ký tự>" [--json]`,
    description:
      `Gỡ một sự kiện khỏi sổ ${LEDGER_FILE}: đổi trạng thái thành đã gỡ kèm ticket gỡ và lý do, dòng vẫn còn. ` +
      'Sự kiện không có trong sổ, lý do rỗng hay nhiều dòng, ticket sai dạng hay tệp sổ hỏng thì thoát 2, không ghi; sự kiện đã gỡ rồi thì thoát 0, không đổi. ' +
      'Giá trị bắt đầu bằng dấu "-" thì viết --ly-do=<…> (dính liền dấu =).',
    options: { ticket: { type: 'string' }, 'su-kien': { type: 'string' }, 'ly-do': { type: 'string' } },
    run({ target: dir, values }) {
      const ticket = requireOption(values, 'ticket', '<lô>/<NN>');
      const text = requireOption(values, 'su-kien', '"<sự kiện>"');
      const reason = requireOption(values, 'ly-do', '"<một dòng lý do>"');
      const { file, facts } = readLedger(dir);
      const result = removeFact(facts, { text, ticket, reason });
      if (result.errors) throw new UsageError(result.errors.join('; '));
      if (result.outcome === 'go') writeLedger(file, result.facts);
      const f = result.fact;
      return {
        exitCode: 0,
        json: { ok: true, file, outcome: result.outcome, state: f.state, text: f.text, removedBy: f.removedBy, reason: f.reason },
        text:
          result.outcome === 'go'
            ? `Đã gỡ sự kiện: ${f.text} (bởi ${f.removedBy}: ${f.reason}; ${file}).`
            : `Sự kiện đã gỡ từ trước bởi ${f.removedBy}, không đổi: ${f.text}.`,
      };
    },
  },
  'su-kien-xem': {
    usage: `su-kien-xem <thư-mục-lô> [--trang-thai <${FACT_STATES.join('|')}>] [--lo <tên-lô> [--vai-tro <them|du-xac-nhan|xac-nhan|go>]] [--json]`,
    description:
      `Chỉ đọc: in các sự kiện của sổ ${LEDGER_FILE} theo trạng thái. Sổ chưa có thì báo sổ trống (thoát 0). ` +
      '--trang-thai da-xac-nhan cho các sự kiện đã xác nhận (đầu vào cho lời giao việc). ' +
      '--lo chỉ giữ sự kiện mà lô đó có ticket thêm (them), làm đủ xác nhận (du-xac-nhan), xác nhận thêm (xac-nhan) hay gỡ (go); --vai-tro thu hẹp theo một vai trò. ' +
      'Có --json thì in { facts: [{ state, text, tickets, removedBy, reason, roles }] }. Trạng thái hay vai trò lạ, hay tệp sổ hỏng thì thoát 2.',
    options: { 'trang-thai': { type: 'string' }, lo: { type: 'string' }, 'vai-tro': { type: 'string' } },
    run({ target: dir, values }) {
      const state = values['trang-thai'];
      if (state !== undefined && !FACT_STATES.includes(state)) throw new UsageError(`Trạng thái lạ "${state}" (hợp lệ: ${FACT_STATES.join(', ')}).`);
      const role = values['vai-tro'];
      if (role !== undefined && !['them', 'du-xac-nhan', 'xac-nhan', 'go'].includes(role)) throw new UsageError(`Vai trò lạ "${role}" (hợp lệ: them, du-xac-nhan, xac-nhan, go).`);
      if (role !== undefined && values.lo === undefined) throw new UsageError('--vai-tro cần đi kèm --lo.');
      const { file, facts } = readLedger(dir);
      const selected = selectFacts(facts, { state, batch: values.lo, role });
      return { exitCode: 0, json: { file, facts: selected }, text: formatFactList(selected) };
    },
  },
  'ghi-tai-lieu': {
    usage: 'ghi-tai-lieu <thư-mục-lô> --ticket N [--tai-lieu "<tên tài liệu>"]... [--json]',
    description:
      `Ghi danh sách tài liệu cần cập nhật của một ticket vào tệp số đo ${TIMELINE_FILE}; ghi lại thì thay danh sách cũ. ` +
      'Mỗi tên một tham số --tai-lieu (lặp được), nên dấu phẩy trong tên được giữ nguyên. Không truyền --tai-lieu nào là danh sách rỗng: ' +
      'ticket không có tài liệu cần cập nhật (khác với chưa ghi). Tên rỗng, tên có xuống dòng hay ký tự điều khiển, ' +
      'ticket không có trong lô hay tệp số đo hỏng thì thoát 2, không ghi. Đọc lại bằng lệnh-con giay-chang.',
    options: { ticket: { type: 'string' }, 'tai-lieu': { type: 'string', multiple: true } },
    run({ target: dir, values }) {
      const ticket = readTicketOption(values);
      const docs = values['tai-lieu'] ?? [];
      const { file } = applyTimeline(dir, (existing) => setDocs(existing, { ticket, docs }, batchTicketNumbers(dir)));
      return {
        exitCode: 0,
        json: { ok: true, dir, file, ticket, docs },
        text: `Đã ghi ${docs.length} tài liệu cần cập nhật của ticket ${ticket} (${file}).`,
      };
    },
  },
  'bat-dau-lo': {
    usage: 'bat-dau-lo <thư-mục-lô> [--gio <epoch giây>] [--json]',
    description:
      `Ghi mốc bắt đầu lô vào tệp mốc ${MARKS_FILE} (tạo nếu chưa có). ` +
      'Không có --gio thì công cụ tự lấy giờ hệ thống; có --gio (epoch giây nguyên từ 0 trở lên) thì dùng giờ đó và không xem đồng hồ. ' +
      'Gọi lại thì thay mốc cũ. Giờ sai, mốc bắt đầu sau mốc kết thúc đã ghi hay tệp mốc hỏng thì thoát 2, không ghi.',
    options: { gio: { type: 'string' } },
    run({ target: dir, values }) {
      const at = resolveAt(values);
      const updated = updateMarks(readMarksForWrite(dir), { startedAt: at });
      if (!updated.ok) throw new UsageError(updated.errors.join('; '));
      const file = writeMarksFile(dir, updated.marks);
      return { exitCode: 0, json: { ok: true, dir, file, marks: updated.marks }, text: `Đã ghi mốc bắt đầu lô ${at} (${file}).` };
    },
  },
  'gop-cuoi': {
    usage: 'gop-cuoi <thư-mục-lô> [--gio <epoch giây>] [--json]',
    description:
      `Ghi mốc ticket cuối gộp xong vào tệp mốc ${MARKS_FILE} (giữ định dạng của tệp mốc). Giờ như lệnh-con bat-dau-lo. ` +
      'Gọi lại thì thay mốc cũ. Giờ sai, mốc kết thúc sớm hơn mốc bắt đầu đã ghi hay tệp mốc hỏng thì thoát 2, không ghi.',
    options: { gio: { type: 'string' } },
    run({ target: dir, values }) {
      const at = resolveAt(values);
      const updated = updateMarks(readMarksForWrite(dir), { finishedAt: at });
      if (!updated.ok) throw new UsageError(updated.errors.join('; '));
      const file = writeMarksFile(dir, updated.marks);
      return { exitCode: 0, json: { ok: true, dir, file, marks: updated.marks }, text: `Đã ghi mốc gộp ticket cuối ${at} (${file}).` };
    },
  },
  'lo-xanh': {
    usage: 'lo-xanh <thư-mục-lô> [--gio <epoch giây>] [--json]',
    description:
      `Ghi mốc lô xanh (lượt kiểm đầy đủ cuối xanh và review đã đạt) vào tệp mốc ${MARKS_FILE}. Giờ như lệnh-con bat-dau-lo. ` +
      'Gọi lại thì mốc sau thay mốc trước. Còn ticket đã gộp chưa nằm trong lượt kiểm xanh nào, hay lượt gần nhất có thông tin phủ bị đỏ thì từ chối (nêu các ticket chưa được phủ); ' +
      'lô không có mục gộp nào và không lượt nào ghi thông tin phủ thì không kiểm phần này. Giờ sai, mốc sớm hơn mốc bắt đầu lô, bị từ chối hay tệp mốc hỏng thì thoát 2, không ghi.',
    options: { gio: { type: 'string' } },
    run({ target: dir, values }) {
      const at = resolveAt(values);
      const marks = readMarksForWrite(dir);
      const coverage = greenCoverage({ merges: marks?.merges ?? [], checks: marks?.fullChecks ?? [] });
      if (coverage.uncovered.length > 0) {
        throw new UsageError(`Chưa ghi lô xanh: ticket đã gộp chưa nằm trong lượt kiểm xanh nào: ${coverage.uncovered.join(', ')}.`);
      }
      if (coverage.latestRed) throw new UsageError('Chưa ghi lô xanh: lượt kiểm gần nhất bị đỏ.');
      const updated = updateMarks(marks, { greenAt: at });
      if (!updated.ok) throw new UsageError(updated.errors.join('; '));
      const file = writeMarksFile(dir, updated.marks);
      return { exitCode: 0, json: { ok: true, dir, file, marks: updated.marks }, text: `Đã ghi mốc lô xanh ${at} (${file}).` };
    },
  },
  'bat-dau-review-lo': {
    usage: 'bat-dau-review-lo <thư-mục-lô> [--gio <epoch giây>] [--json]',
    description:
      `Ghi mốc bắt đầu một lượt review cả lô vào tệp mốc ${MARKS_FILE} (ở mức lô, không thuộc ticket nào). Giờ như lệnh-con bat-dau-lo. ` +
      'Lượt trước chưa kết thúc, giờ sai hay tệp mốc hỏng thì thoát 2, không ghi.',
    options: { gio: { type: 'string' } },
    run({ target: dir, values }) {
      const at = resolveAt(values);
      const started = startBatchReview(readMarksForWrite(dir), at);
      if (!started.ok) throw new UsageError(started.errors.join('; '));
      const file = writeMarksFile(dir, started.marks);
      return { exitCode: 0, json: { ok: true, dir, file, at }, text: `Đã ghi mốc bắt đầu lượt review cả lô ${at} (${file}).` };
    },
  },
  'ket-thuc-review-lo': {
    usage: 'ket-thuc-review-lo <thư-mục-lô> [--gio <epoch giây>] [--json]',
    description:
      `Ghi mốc kết thúc lượt review cả lô đang mở: công cụ tự tính độ dài lượt và nối vào danh sách lượt review trong ${MARKS_FILE}. Giờ như lệnh-con bat-dau-lo. ` +
      'Chưa bắt đầu lượt nào, giờ sớm hơn mốc bắt đầu lượt hay tệp mốc hỏng thì thoát 2, không ghi.',
    options: { gio: { type: 'string' } },
    run({ target: dir, values }) {
      const at = resolveAt(values);
      const finished = finishBatchReview(readMarksForWrite(dir), at);
      if (!finished.ok) throw new UsageError(finished.errors.join('; '));
      const file = writeMarksFile(dir, finished.marks);
      return {
        exitCode: 0,
        json: { ok: true, dir, file, seconds: finished.seconds, marks: finished.marks },
        text: `Đã ghi lượt review cả lô ${finished.seconds} giây (${file}).`,
      };
    },
  },
  'bat-dau-kiem': {
    usage: 'bat-dau-kiem <thư-mục-lô> [--diem-kiem <mã-commit>] [--phu <số,số,...>] [--gio <epoch giây>] [--json]',
    description:
      `Ghi mốc bắt đầu một lượt kiểm đầy đủ (giữ trong tệp số đo ${TIMELINE_FILE} tới khi lượt kết thúc bằng lệnh-con ket-thuc-kiem). ` +
      'Giờ như lệnh-con bat-dau-lo. --diem-kiem là mã commit được kiểm (chỉ lưu, không đem chạy), --phu là các ticket được lượt này phủ (số cách nhau dấu phẩy); ' +
      'cả hai lưu cùng lượt, không truyền thì chạy như cũ. Một lượt đang mở (gửi lặp), giờ sai, số ticket không có trong lô, tệp số đo hay tệp mốc hỏng thì thoát 2, không ghi gì.',
    options: { gio: { type: 'string' }, 'diem-kiem': { type: 'string' }, phu: { type: 'string' } },
    run({ target: dir, values }) {
      const at = resolveAt(values);
      const marks = readMarksForWrite(dir); // tệp mốc hỏng thì không bắt đầu lượt mà không kết thúc được
      const coverage = readCoverageOptions(values);
      const input = { at, commit: coverage.commit, tickets: coverage.tickets, merged: coverage.tickets ? (marks?.merges?.length ?? 0) : undefined };
      const { file } = applyTimeline(dir, (existing) => startFullCheck(existing, input, batchTicketNumbers(dir)));
      return { exitCode: 0, json: { ok: true, dir, file, at, commit: coverage.commit ?? null, tickets: coverage.tickets ?? null }, text: `Đã ghi mốc bắt đầu lượt kiểm đầy đủ ${at} (${file}).` };
    },
  },
  'ket-thuc-kiem': {
    usage: 'ket-thuc-kiem <thư-mục-lô> --ket-qua <xanh|do> [--diem-kiem <mã-commit>] [--phu <số,số,...>] [--gio <epoch giây>] [--json]',
    description:
      `Ghi mốc kết thúc lượt kiểm đầy đủ đang mở kèm kết quả (xanh hoặc do): công cụ tự tính độ dài lượt (giờ kết thúc trừ giờ bắt đầu) ` +
      `và nối lượt vào danh sách lượt kiểm trong ${MARKS_FILE}; lượt đỏ cũng ghi. Giờ như lệnh-con bat-dau-lo. ` +
      '--diem-kiem và --phu như lệnh-con bat-dau-kiem (truyền ở đây thì thắng giá trị đã ghi lúc bắt đầu; không truyền thì giữ giá trị lúc bắt đầu). ' +
      'Chưa có lượt đang mở, kết quả khác xanh/do, giờ sớm hơn mốc bắt đầu lượt, số ticket không có trong lô, tệp số đo hay tệp mốc hỏng thì thoát 2, không ghi gì ' +
      '(kiểm xong cả hai tệp rồi mới ghi: tệp mốc trước, rồi xoá mốc mở khỏi tệp số đo).',
    options: { 'ket-qua': { type: 'string' }, gio: { type: 'string' }, 'diem-kiem': { type: 'string' }, phu: { type: 'string' } },
    run({ target: dir, values }) {
      if (values['ket-qua'] === undefined) throw new UsageError('Thiếu --ket-qua (xanh hoặc do).');
      const at = resolveAt(values);
      const marks = readMarksForWrite(dir);
      const coverage = readCoverageOptions(values);
      const finished = finishFullCheck(readTimelineFile(dir), marks, { at, result: values['ket-qua'], commit: coverage.commit, tickets: coverage.tickets }, batchTicketNumbers(dir));
      if (!finished.ok) throw new UsageError(finished.errors.join('; '));
      const marksFile = writeMarksFile(dir, finished.marks);
      writeTimelineFile(dir, finished.timeline);
      return {
        exitCode: 0,
        json: { ok: true, dir, file: marksFile, seconds: finished.seconds, result: finished.result, marks: finished.marks },
        text: `Đã ghi lượt kiểm đầy đủ ${finished.result}, ${finished.seconds} giây (${marksFile}).`,
      };
    },
  },
  'kiem-ke-tiep': {
    usage: 'kiem-ke-tiep <thư-mục-lô> [--repo <thư-mục-repo>] [--json]',
    description:
      `Chỉ đọc: trả lời việc kiểm đầy đủ kế tiếp của lô từ thứ tự gộp và các lượt kiểm đã ghi trong ${MARKS_FILE}, lượt đang mở trong ${TIMELINE_FILE} ` +
      'và trường fullCheckTiming của cấu hình (--repo, hoặc repo chứa thư mục lô). Một trong: khong-co-gi (kể cả đang có lượt chạy, hay "cuoi-lo" mà còn ticket cho agent chưa gộp), ' +
      'kiem-nhom (kiểm trạng thái mới nhất của nhánh lô cho các ticket chưa được phủ), tim-thu-pham (kiểm điểm gộp nêu trong "point"), da-co-thu-pham ("culprit" là số ticket; ' +
      'null là không tìm ra thủ phạm trong nhóm, kiểm nhánh đích). JSON: "kind", "point", "tickets", "culprit", "reason", "timing". Tệp mốc hay tệp số đo hỏng thì thoát 2.',
    options: { repo: { type: 'string' } },
    run({ target: dir, values }) {
      const marks = readMarksForWrite(dir) ?? { fullChecks: [] };
      const timeline = readTimelineFile(dir);
      const timing = readRepoConfig(dir, values, 'fullCheckTiming')?.fullCheckTiming ?? DEFAULTS.fullCheckTiming;
      const running = timeline?.fullCheckStartedAt !== undefined ? { tickets: timeline.fullCheckOpen?.tickets } : null;
      const next = nextCheck({ merges: marks.merges ?? [], checks: marks.fullChecks, running, timing, agentTickets: readAgentTickets(dir).map((t) => t.number).filter((n) => n !== null) });
      const cleanBreak = cleanBreakState(dir, values, marks);
      const restText = cleanBreak.signal ? `\nĐến mốc nghỉ sạch ${cleanBreak.point} ticket đạt (chế độ ${cleanBreak.mode}); ghi nhận bằng ghi-moc-nghi.` : '';
      return { exitCode: 0, json: { ok: true, ...next, timing, cleanBreak }, text: formatNextCheck(next) + restText };
    },
  },
  'ghi-moc-nghi': {
    usage: 'ghi-moc-nghi <thư-mục-lô> [--repo <thư-mục-repo>] [--json]',
    description:
      `Ghi nhận mốc nghỉ sạch đến hạn hiện tại vào ${MARKS_FILE} (trường cleanBreakAt) để kiem-ke-tiep không nhắc lại. ` +
      'Chưa có mốc mới đến hạn thì thoát 0 và tệp mốc không đổi. Tệp mốc hỏng thì thoát 2, không ghi đè.',
    options: { repo: { type: 'string' } },
    run({ target: dir, values }) {
      const marks = readMarksForWrite(dir);
      const state = cleanBreakState(dir, values, marks);
      if (!state.signal) return { exitCode: 0, json: { ok: true, dir, changed: false, cleanBreak: state }, text: `Chưa có mốc nghỉ sạch mới (đã ghi nhận ${state.recorded}, đến hạn ${state.due}), tệp mốc giữ nguyên.` };
      const updated = updateMarks(marks, { cleanBreakAt: state.point });
      if (!updated.ok) throw new UsageError(updated.errors.join('; '));
      const file = writeMarksFile(dir, updated.marks);
      return { exitCode: 0, json: { ok: true, dir, file, changed: true, point: state.point }, text: `Đã ghi nhận mốc nghỉ sạch ${state.point} (${file}).` };
    },
  },
  'bat-dau-phien': {
    usage: 'bat-dau-phien <thư-mục-lô> [--gio <epoch giây>] [--repo <thư-mục-repo>] [--json]',
    description:
      'Gọi ở đầu mỗi lần chạy lệnh chạy lô. Giờ như lệnh-con bat-dau-lo (không có --gio thì lấy giờ hệ thống, có thì dùng giờ đó và không xem đồng hồ). ' +
      `Lần đầu chạy lô: ghi mốc bắt đầu lô vào ${MARKS_FILE} nếu chưa có (đã có thì giữ, không ghi lại). ` +
      `Nếu tệp số đo ${TIMELINE_FILE} còn chặng, khoảng chờ, khoảng tạm dừng hay lượt kiểm đầy đủ đang mở từ phiên trước: đóng chúng tại mốc cuối cùng ` +
      'có trong tệp số đo và tệp mốc lô (lượt kiểm đang mở bị bỏ, không ghi thành một lượt), rồi ghi khoảng từ mốc đó tới giờ hiện tại là gián đoạn ' +
      'cho từng ticket có chặng hay khoảng bị đóng và một lần cho cả lô; gián đoạn không tính vào chặng nào. In những gì đã đóng và số giây gián đoạn. ' +
      'Không có gì đang mở thì không ghi gián đoạn (gọi lặp không ghi thêm). Giờ sớm hơn mốc cuối cùng trên đĩa (nêu cả hai mốc), giờ sai, ' +
      'tệp số đo hay tệp mốc hỏng thì thoát 2, không ghi gì. Mở lại cùng chặng sau đó thành một khoảng mới của chặng đó. ' +
      'Có --repo mà repo có hook commit, repo.hookChecks không trống và cờ cổng nhẹ (repo.lightCommitGate) tắt thì in thêm đúng MỘT dòng cảnh báo hook nặng ' +
      '(mỗi commit của agent chạy cả bộ lệnh nặng của hook, cách bật cổng nhẹ bằng lệnh thiết lập), kèm tổng giây hook và tỉ lệ hook của lô khác có tệp số đo sửa gần nhất ' +
      'trong thư mục làm việc của repo khi có; JSON có khoá "heavyHook" ({ warn, hookSeconds, hookRate, checks, line }, "line" là dòng cảnh báo, hai số là null khi không có lô nào khác có số đo) hoặc null khi không cảnh báo.',
    options: { gio: { type: 'string' }, repo: { type: 'string' } },
    run({ target: dir, values }) {
      const at = resolveAt(values);
      const marks = readMarksForWrite(dir);
      const started = startSession(readTimelineFile(dir), marks, { at });
      if (!started.ok) throw new UsageError(started.errors.join('; '));
      const files = {};
      if (started.startedBatch) files.marks = writeMarksFile(dir, started.marks);
      if (started.changedTimeline) files.timeline = writeTimelineFile(dir, started.timeline);
      const { startedBatch, closed, interruption } = started;
      // Nhánh lô lỗi thời: chỉ từ lần chạy thứ hai của lô và khi có --repo; chỉ git cục bộ, lỗi thì báo không tính được.
      const stale = startedBatch || values.repo === undefined ? null : staleLotStatus(dir, values, marks?.staleLotAnswer ?? null);
      const staleText = stale === null ? '' : `\n${formatStaleLot(stale)}`;
      // Hook nặng mà cổng nhẹ tắt: chỉ khi có --repo và repo có cấu hình; kèm số đo hook của lô khác gần nhất nếu có.
      // --repo không phải thư mục hay cấu hình hỏng ở các trường này thì coi như không có cấu hình: không cảnh báo, không làm hỏng lệnh bắt đầu phiên.
      let repoConfig = null;
      if (values.repo !== undefined) {
        try {
          repoConfig = readRepoConfig(dir, values, 'repo.hookChecks');
        } catch (err) {
          if (!(err instanceof UsageError)) throw err;
        }
      }
      const heavyHook = repoConfig === null ? null : heavyHookWarning(repoConfig, hasHeavyHook(repoConfig.repo) ? latestLotHook(path.resolve(values.repo), repoConfig.workDir, dir) : null);
      const heavyText = heavyHook === null ? '' : `\n${heavyHook.line}`;
      return {
        exitCode: 0,
        json: { ok: true, dir, at, startedBatch, closed, interruption, files, ...(stale === null ? {} : { staleLot: stale }), heavyHook },
        text: formatSession(started, at) + staleText + heavyText,
      };
    },
  },
  'hoi-moi-truong-thu': {
    usage: 'hoi-moi-truong-thu <thư-mục-lô> [--tieu-chi-toi-da N] [--repo <thư-mục-repo>] [--json]',
    description:
      'Chỉ đọc. Trả lời lô có cần hỏi chủ dự án về môi trường thử trống không. Cần hỏi ("ask" true) khi cả ba điều đúng: lô có ít nhất một kịch bản thử ' +
      '(như kich-ban), địa chỉ môi trường thử (testEnv.target) của cấu hình trống (không có tệp cấu hình thì coi là trống), và tệp mốc chưa có câu trả lời "chay-tiep" ' +
      `(câu trả lời "dung-khai" mà địa chỉ vẫn trống thì vẫn hỏi). Các ca còn lại "ask" false kèm "reason". Tệp mốc cũ không có câu trả lời coi là chưa trả lời. Ghi câu trả lời bằng ghi-tra-loi-moi-truong-thu. ` +
      'Lô có lỗi thì thoát 1, như kich-ban; tệp mốc hỏng thì thoát 2.',
    options: LIMIT_OPTIONS,
    run({ target: dir, values }) {
      const { maxCriteria } = resolveMaxCriteria(dir, values);
      const batch = readBatch(loadBatchFiles(dir), { maxCriteria });
      if (!batch.ok) return { exitCode: 1, json: { ok: false, dir, errors: batch.errors }, text: `${formatBatch(batch)}\nSửa lỗi lô trước khi hỏi về môi trường thử.` };
      const scenarioCount = collectScenarios(batch.tickets).groups.reduce((n, g) => n + g.scenarios.length, 0);
      const target = readRepoConfig(dir, values, 'testEnv')?.testEnv?.target ?? DEFAULTS.testEnv.target;
      const existing = readMarksFile(dir);
      if (existing.error) throw new UsageError(`tệp mốc hiện có không đọc được: ${existing.error}`);
      const answer = existing.marks?.testEnvAnswer ?? null;
      const decision = needsTestEnvQuestion({ scenarioCount, target, answer });
      return {
        exitCode: 0,
        json: { ok: true, dir, ...decision, scenarioCount, target, answer },
        text: decision.ask ? `Cần hỏi về môi trường thử: ${decision.reason}.` : `Không cần hỏi về môi trường thử: ${decision.reason}.`,
      };
    },
  },
  'ghi-tra-loi-moi-truong-thu': {
    usage: `ghi-tra-loi-moi-truong-thu <thư-mục-lô> --tra-loi <${TEST_ENV_ANSWERS.join('|')}> [--json]`,
    description:
      `Ghi câu trả lời của chủ dự án về môi trường thử trống vào tệp mốc ${MARKS_FILE} (tạo nếu chưa có), đúng một trong hai giá trị: ` +
      '"chay-tiep" (chạy tiếp và nhận kịch bản chưa thử) hay "dung-khai" (dừng để khai môi trường thử). Ghi lại thì thay câu trả lời cũ; ghi lặp cùng giá trị thì tệp không đổi. ' +
      'Giá trị khác hay thiếu thì thoát 2, không ghi gì; tệp mốc hỏng thì thoát 2, không ghi đè.',
    options: { 'tra-loi': { type: 'string' } },
    run({ target: dir, values }) {
      const answer = values['tra-loi'];
      if (!TEST_ENV_ANSWERS.includes(answer)) throw new UsageError(`--tra-loi phải là ${TEST_ENV_ANSWERS.join(' hoặc ')}: ${answer ?? '(thiếu)'}`);
      const existing = readMarksForWrite(dir);
      const file = path.join(dir, MARKS_FILE);
      if (existing?.testEnvAnswer === answer) return { exitCode: 0, json: { ok: true, dir, file, answer, changed: false }, text: `Câu trả lời về môi trường thử đã là ${answer}, giữ nguyên.` };
      const updated = updateMarks(existing, { testEnvAnswer: answer });
      if (!updated.ok) throw new UsageError(updated.errors.join('; '));
      writeMarksFile(dir, updated.marks);
      return { exitCode: 0, json: { ok: true, dir, file, answer, changed: true }, text: `Đã ghi câu trả lời về môi trường thử: ${answer} (${file}).` };
    },
  },
  'ghi-tra-loi-nhanh-lo-cu': {
    usage: `ghi-tra-loi-nhanh-lo-cu <thư-mục-lô> --tra-loi <${STALE_LOT_ANSWERS.join('|')}> [--json]`,
    description:
      `Ghi câu trả lời của chủ dự án về nhánh lô đang sau nhánh đích vào tệp mốc ${MARKS_FILE} (tạo nếu chưa có), đúng một trong hai giá trị: ` +
      '"gop" (đồng ý gộp nhánh đích) hay "khong-gop" (chạy tiếp như cũ). Ghi lại thì thay câu trả lời cũ; ghi lặp cùng giá trị thì tệp không đổi. ' +
      'Đã trả lời "khong-gop" thì bat-dau-phien --repo tắt cờ cần hỏi (vẫn nêu số commit). ' +
      'Giá trị khác hay thiếu thì thoát 2, không ghi gì; tệp mốc hỏng thì thoát 2, không ghi đè.',
    options: { 'tra-loi': { type: 'string' } },
    run({ target: dir, values }) {
      const answer = values['tra-loi'];
      if (!STALE_LOT_ANSWERS.includes(answer)) throw new UsageError(`--tra-loi phải là ${STALE_LOT_ANSWERS.join(' hoặc ')}: ${answer ?? '(thiếu)'}`);
      const existing = readMarksForWrite(dir);
      const file = path.join(dir, MARKS_FILE);
      if (existing?.staleLotAnswer === answer) return { exitCode: 0, json: { ok: true, dir, file, answer, changed: false }, text: `Câu trả lời về nhánh lô lỗi thời đã là ${answer}, giữ nguyên.` };
      const updated = updateMarks(existing, { staleLotAnswer: answer });
      if (!updated.ok) throw new UsageError(updated.errors.join('; '));
      writeMarksFile(dir, updated.marks);
      return { exitCode: 0, json: { ok: true, dir, file, answer, changed: true }, text: `Đã ghi câu trả lời về nhánh lô lỗi thời: ${answer} (${file}).` };
    },
  },
  'giay-chang': {
    usage: 'giay-chang <thư-mục-lô> --ticket N [--json]',
    description:
      `Chỉ đọc: in số giây từng chặng của một ticket từ tệp số đo ${TIMELINE_FILE} (tổng các khoảng đã đóng), rồi thời gian chờ, thời gian tạm dừng ` +
      '(khoảng tạm dừng tính cho ticket có chặng mở lúc tạm dừng), sự cố treo (số lần và tổng giây), gián đoạn của ticket (chỉ in khi có; xem bat-dau-phien), ' +
      'các lần trượt (loại và lý do nguyên văn, đúng thứ tự ghi; xem ghi-truot) và danh sách tài liệu cần cập nhật. ' +
      'Chặng chưa có khoảng đã đóng nào in "chưa có", không in 0; chờ, tạm dừng, sự cố treo, lần trượt và tài liệu chưa ghi gì in "chưa ghi" ' +
      '(tài liệu đã ghi danh sách rỗng in "không có"). JSON có "phases" cùng "waitSeconds", "waitOpen", "pausedSeconds", "pausedOpen", ' +
      '"hangs" ({ count, seconds } hay null), "interruptions" ({ count, seconds } hay null), "failures" (danh sách { kind, name, reason } hay null) và "docs" (danh sách hay null). Ticket không có trong lô hay tệp số đo hỏng thì thoát 2.',
    options: { ticket: { type: 'string' } },
    run({ target: dir, values }) {
      if (values.ticket === undefined) throw new UsageError('Cần --ticket N.');
      const ticket = parseCount('ticket', values.ticket, 1);
      if (!batchTicketNumbers(dir).includes(ticket)) throw new UsageError(`ticket không có trong lô: ${values.ticket}`);
      const timeline = readTimelineFile(dir);
      const phases = phaseSeconds(timeline, ticket);
      const measures = ticketMeasures(timeline, ticket);
      return {
        exitCode: 0,
        json: { ok: true, dir, ticket, phases, ...measures },
        text: `${formatPhaseSeconds(ticket, phases)}\n${formatTicketMeasures(measures)}`,
      };
    },
  },
  'ghi-thu': {
    usage:
      'ghi-thu <thư-mục-lô> --ticket N --kich-ban "<tên kịch bản>" --ket-qua <dat|hong|chua-thu> --luot N ' +
      '[--bang-chung "…"] [--ly-do "…"] [--ma-loi "…"] [--nguon <lo|co-san|khong-ro>] [--json]',
    description:
      `Ghi kết quả MỘT kịch bản vào báo cáo thử ${REPORT_FILE} trong thư mục lô (tạo nếu chưa có; không phải tệp ticket; mỗi lần gọi nối thêm một dòng, ` +
      'không xóa dòng cũ). Kịch bản tham chiếu theo --ticket (số ticket) và --kich-ban (tên kịch bản trong mục "Kịch bản thử" của ticket đó, ' +
      'so không phân biệt hoa thường và dấu); ticket hay kịch bản không có trong lô thì thoát 2. --ket-qua là dat (đạt), hong (hỏng) hoặc chua-thu (chưa thử). ' +
      '--luot là lượt thử thứ mấy (số nguyên từ 1, do người gọi đếm; công cụ không xem đồng hồ); không được thấp hơn lượt đã ghi của cùng kịch bản. ' +
      'Kết quả đạt phải có --bang-chung; chưa thử phải có --ly-do; hỏng phải có --ma-loi (mã lỗi, thiếu thì thoát 2, không ghi), kèm --bang-chung hoặc --ly-do nếu có. ' +
      '--nguon chỉ dùng khi hỏng: lo (lỗi do lô gây ra, mặc định), co-san (lỗi có sẵn) hoặc khong-ro (không rõ nguồn); ' +
      'lỗi co-san và khong-ro nằm ở mục riêng của lệnh-con bao-cao-thu và không tính vào lỗi còn mở của lô. ' +
      'Tệp báo cáo cũ hỏng thì thoát 2, không ghi đè. Xem kết quả bằng lệnh-con bao-cao-thu.',
    options: {
      ticket: { type: 'string' },
      'kich-ban': { type: 'string' },
      'ket-qua': { type: 'string' },
      luot: { type: 'string' },
      'bang-chung': { type: 'string' },
      'ly-do': { type: 'string' },
      'ma-loi': { type: 'string' },
      nguon: { type: 'string' },
    },
    run({ target: dir, values }) {
      for (const [option, label] of [['ticket', 'số ticket'], ['kich-ban', 'tên kịch bản'], ['ket-qua', 'kết quả'], ['luot', 'lượt thử']]) {
        if (values[option] === undefined) throw new UsageError(`Thiếu --${option} (${label}).`);
      }
      const ticketNumber = parseCount('ticket', values.ticket, 0);
      const attempt = parseCount('luot', values.luot, 1);
      const { tickets } = readBatch(loadBatchFiles(dir));
      const ticket = tickets.find((t) => t.number === ticketNumber);
      if (!ticket) throw new UsageError(`lô không có ticket số ${formatTicketNumber(ticketNumber)}.`);
      const wanted = foldLabel(values['kich-ban'].replace(/`/g, ''));
      const scenarios = ticket.scenarios?.list ?? [];
      const scenario = scenarios.find((s) => foldLabel(s.name) === wanted);
      if (!scenario) {
        const known = scenarios.length ? scenarios.map((s) => `"${s.name}"`).join(', ') : 'ticket không có kịch bản nào';
        throw new UsageError(`ticket ${formatTicketNumber(ticketNumber)} không có kịch bản "${values['kich-ban']}" (có: ${known}).`);
      }
      const existing = readReportFile(dir);
      if (existing.error) throw new UsageError(`báo cáo thử hiện có không đọc được, không ghi đè: ${existing.error}`);
      const added = addRun(existing.report, {
        ticket: ticketNumber,
        scenario: scenario.name,
        result: values['ket-qua'],
        attempt,
        evidence: values['bang-chung'],
        reason: values['ly-do'],
        errorCode: values['ma-loi'],
        origin: values.nguon,
      });
      if (!added.ok) throw new UsageError(added.errors.join('; '));
      const file = writeReportFile(dir, added.report);
      const run = added.report.runs[added.report.runs.length - 1];
      return {
        exitCode: 0,
        json: { ok: true, dir, file, run, runs: added.report.runs.length },
        text: `Đã ghi kết quả ${run.result} của kịch bản "${run.scenario}" (ticket ${formatTicketNumber(run.ticket)}, lượt ${run.attempt}) vào ${file}.`,
      };
    },
  },
  'thu-xong': {
    usage: 'thu-xong <thư-mục-lô> --luot N [--json]',
    description:
      `Ghi "vòng thử xong" vào báo cáo thử ${REPORT_FILE} (tạo nếu chưa có). --luot là lượt thử cuối của vòng (số nguyên từ 1, do người gọi truyền); ` +
      'ghi lại lượt đã có thì không đổi gì. Người điều phối gọi lệnh này khi vòng tự thử kết thúc (hết kịch bản hỏng, hoặc dừng vì chạm giới hạn hay cần quyết định nghiệp vụ). ' +
      'Từ đó ticket kiểm mắt khai "**Chờ vòng tự thử:** có" hiện là cần người trong lệnh-con frontier (xem khoá "humanTurn"). ' +
      'Thiếu --luot, lượt sai hay báo cáo cũ hỏng thì thoát 2, không ghi.',
    options: { luot: { type: 'string' } },
    run({ target: dir, values }) {
      if (values.luot === undefined) throw new UsageError('Thiếu --luot (lượt thử cuối của vòng).');
      const attempt = parseCount('luot', values.luot, 1);
      const existing = readReportFile(dir);
      if (existing.error) throw new UsageError(`báo cáo thử hiện có không đọc được, không ghi đè: ${existing.error}`);
      const marked = markRoundDone(existing.report, attempt);
      if (!marked.ok) throw new UsageError(marked.errors.join('; '));
      const file = writeReportFile(dir, marked.report);
      return {
        exitCode: 0,
        json: { ok: true, dir, file, doneRounds: marked.report.doneRounds },
        text: `Đã ghi vòng thử xong (lượt ${attempt}) vào ${file}.`,
      };
    },
  },
  'bao-cao-thu': {
    usage: 'bao-cao-thu <thư-mục-lô> [--sua-toi-da N] [--tieu-chi-toi-da N] [--repo <thư-mục-repo>] [--json]',
    description:
      `Chỉ đọc. Tổng hợp báo cáo thử ${REPORT_FILE} của lô (xem lệnh-con ghi-thu): số kịch bản đạt, hỏng, chưa thử theo lượt thử mới nhất của từng kịch bản ` +
      '(khoá "counts": dat, hong, chuaThu, total; kịch bản của lô chưa có dòng nào tính là chưa thử), danh sách lỗi còn mở của lô (khoá "openErrors": ' +
      'mã lỗi, các kịch bản đang hỏng vì mã đó, ticket sửa đã có "fixTickets", "fixCount", "limitReached") và mục riêng cho lỗi có sẵn hoặc không rõ nguồn ' +
      '(khoá "preExisting": không tính vào lỗi còn mở, không sinh ticket sửa; kịch bản đó vẫn tính vào "counts.hong"). ' +
      'Khoá "roundDone" cho biết vòng thử đã ghi xong chưa (lệnh-con thu-xong); khoá "scenarios" liệt kê từng kịch bản với kết quả mới nhất. ' +
      `Chưa có báo cáo thì "hasReport" false và mọi kịch bản là chưa thử. Giới hạn ticket sửa lấy từ --sua-toi-da, không có thì từ maxFixTickets trong ${CONFIG_FILE} ` +
      `của repo (--repo hoặc repo chứa thư mục lô), không có thì ${DEFAULTS.maxFixTickets}. ` +
      'Lô có lỗi (xem lệnh-con kiem) thì thoát 1; báo cáo hỏng thì thoát 2.',
    options: { ...LIMIT_OPTIONS, 'sua-toi-da': { type: 'string' } },
    run({ target: dir, values }) {
      const { maxCriteria } = resolveMaxCriteria(dir, values);
      const { maxFixTickets, source } = resolveMaxFixTickets(dir, values);
      const batch = readBatch(loadBatchFiles(dir), { maxCriteria });
      if (!batch.ok) {
        return {
          exitCode: 1,
          json: { ok: false, dir, errors: batch.errors },
          text: `${formatBatch(batch)}\nSửa lỗi lô trước khi tổng hợp báo cáo thử.`,
        };
      }
      const existing = readReportFile(dir);
      if (existing.error) throw new UsageError(`báo cáo thử không đọc được: ${existing.error}`);
      const summary = summarizeReport(batch.tickets, existing.report, { maxFixTickets });
      return {
        exitCode: 0,
        json: { ok: true, dir, hasReport: existing.report !== null, maxFixTicketsSource: source, ...summary },
        text: formatReportSummary(summary, { hasReport: existing.report !== null }),
      };
    },
  },
  'gioi-han-sua': {
    usage: 'gioi-han-sua <thư-mục-lô> --ma-loi "<mã lỗi>" [--sua-toi-da N] [--tieu-chi-toi-da N] [--repo <thư-mục-repo>] [--json]',
    description:
      'Chỉ đọc. Trả lời một mã lỗi đã có mấy ticket sửa và có được viết thêm không. Ticket sửa là ticket khai "**Sinh từ vòng thử:** có" kèm ' +
      '"**Mã lỗi gốc:** <mã>"; mã so không phân biệt hoa thường, dấu và khoảng trắng thừa; ticket ở mọi trạng thái đều tính. Khoá "count", "limit", "fixTickets" ' +
      'và "allowed" trong JSON: allowed true khi số ticket sửa đã có NHỎ HƠN giới hạn, false khi đã chạm giới hạn (khi đó dừng vòng lặp, ghi vào báo cáo, không viết thêm). ' +
      `Cả hai trả lời đều thoát 0. Giới hạn lấy từ --sua-toi-da, không có thì từ maxFixTickets trong ${CONFIG_FILE} của repo (--repo hoặc repo chứa thư mục lô), ` +
      `không có thì ${DEFAULTS.maxFixTickets}. Ticket sửa thiếu mã lỗi gốc là lỗi lô (xem lệnh-con kiem): lô có lỗi thì thoát 1, không trả lời. Thiếu --ma-loi hay mã trống thì thoát 2.`,
    options: { ...LIMIT_OPTIONS, 'sua-toi-da': { type: 'string' }, 'ma-loi': { type: 'string' } },
    run({ target: dir, values }) {
      if (values['ma-loi'] === undefined || values['ma-loi'].replace(/`/g, '').trim() === '') {
        throw new UsageError('Thiếu --ma-loi (mã lỗi cần hỏi, không được trống).');
      }
      const { maxCriteria } = resolveMaxCriteria(dir, values);
      const { maxFixTickets, source } = resolveMaxFixTickets(dir, values);
      const batch = readBatch(loadBatchFiles(dir), { maxCriteria });
      if (!batch.ok) {
        return {
          exitCode: 1,
          json: { ok: false, dir, errors: batch.errors },
          text: `${formatBatch(batch)}\nSửa lỗi lô trước khi hỏi giới hạn ticket sửa.`,
        };
      }
      const answer = fixTicketLimit(batch.tickets, values['ma-loi'], maxFixTickets);
      return { exitCode: 0, json: { ok: true, dir, limitSource: source, ...answer }, text: formatFixLimit(answer) };
    },
  },
  'dung-thu-muc-lo': {
    usage: 'dung-thu-muc-lo <thư-mục-lô> --checkout-chinh <thư-mục-checkout-chính> [--json]',
    description:
      'Ghi liên kết (chỉ tạo liên kết mới). Dựng phần phụ thuộc cho thư mục lô (worktree của nhánh lô, có .git): với mỗi đường dẫn trong depDirs ' +
      `của ${CONFIG_FILE} (đọc ở thư mục lô, không có thì mặc định ${DEFAULTS.depDirs.join(', ')}) tạo liên kết tuyệt đối tới bản ở checkout chính, tạo thư mục cha nếu thiếu. ` +
      'Liên kết đã đúng đích thì giữ nguyên và báo đã sẵn sàng (chạy lại không đổi gì, thoát 0). Không xoá, không ghi đè, không cài gói, không gọi mạng: ' +
      'liên kết sai đích, liên kết vòng, thư mục hay tệp thật ở chỗ cần liên kết, hay checkout chính thiếu thư mục phụ thuộc thì báo lỗi nêu đường dẫn, không sửa gì chỗ đó ' +
      'và thoát 1 (thư mục khác vẫn xử lý riêng); thư mục lô không có .git thì thoát 1. Đường dẫn khai thoát ra ngoài repo thì thoát 2. ' +
      'JSON: "ok", "results" (mỗi thư mục có "dir", "status" là da-tao, da-san-sang hay loi, và "message"), hoặc "error" khi thư mục lô không dùng được.',
    options: { 'checkout-chinh': { type: 'string' } },
    run({ target: dir, values }) {
      const main = values['checkout-chinh'];
      if (main === undefined || main.trim() === '') throw new UsageError('Thiếu --checkout-chinh <thư-mục-checkout-chính>.');
      if (!fs.existsSync(main) || !fs.statSync(main).isDirectory()) throw new UsageError(`--checkout-chinh không phải thư mục: ${main}`);
      let depDirs = DEFAULTS.depDirs;
      if (fs.existsSync(path.join(dir, '.git'))) depDirs = readRepoConfig(dir, values, 'depDirs')?.depDirs ?? DEFAULTS.depDirs;
      const outcome = linkDependencies({ mainRoot: main, worktree: dir, depDirs });
      if (outcome.fatal) return { exitCode: 1, json: { ok: false, dir, error: outcome.fatal }, text: `Lỗi: ${outcome.fatal}` };
      const lines = outcome.results.map((r) => `${r.status === DEP_STATUS.error ? 'LỖI' : r.status === DEP_STATUS.created ? 'Đã tạo' : 'Đã sẵn sàng'}: ${r.message}`);
      lines.push(outcome.ok ? (outcome.results.some((r) => r.status === DEP_STATUS.created) ? 'Đã dựng phần phụ thuộc cho thư mục lô.' : 'Thư mục lô đã sẵn sàng, không đổi gì.') : 'Có lỗi: không sửa chỗ lỗi.');
      return { exitCode: outcome.ok ? 0 : 1, json: { ok: outcome.ok, dir, results: outcome.results }, text: lines.join('\n') };
    },
  },
  'nhan-ticket': {
    usage: 'nhan-ticket <thư-mục-lô> --ticket N --checkout-chinh <gốc-repo> --thu-muc-lo <worktree-của-nhánh-lô> [--ra-tep] [--gio <epoch giây>] [--json]',
    description:
      'Ghi tệp ticket, tệp số đo và tạo worktree, nhánh git. Nhận một ticket thay chuỗi lệnh rời của người điều phối, làm lần lượt: kiểm tên tính năng (thư mục cha của <thư-mục-lô>) và số ticket ' +
      'theo mẫu ký tự cho phép (ngoài mẫu thì thoát 2, không chạy lệnh git nào); kiểm ticket có trong lô và ở trạng thái sẵn sàng hay đang chạy; kiểm nhánh lô lo/<tính-năng> có thật; ' +
      'kiểm sự kiện của ticket với code ở thư mục lô (lệch thì ghi cần người kèm dòng lệch, không tạo gì, không mở chặng, không in lời giao việc, thoát 3); ' +
      'tạo worktree riêng ở <thư-mục-cha-của-thư-mục-lô>/<NN> trên nhánh ticket/<tính-năng>/<NN> cắt từ đầu nhánh lô (đã có thì nhận lại; có nhánh mà chưa có worktree thì tạo worktree trên nhánh sẵn có), ' +
      'đường dẫn phải nằm trong <thư-mục-cha-repo>/<tên-repo>-worktrees (không thì thoát 2); dựng phụ thuộc cho worktree đó (như dung-thu-muc-lo; lỗi thì in lỗi, giữ worktree, thoát 1); ' +
      'ghi trạng thái đang chạy; mở chặng thực hiện (không mở lại khi đang mở); in lời giao việc dạng thực hiện trỏ vào worktree của ticket (như giao-viec). ' +
      'Chạy lại cho ticket đã nhận không tạo gì thêm và thoát 0. Mọi lệnh git truyền tham số dạng danh sách, không qua shell. ' +
      '--ra-tep: như giao-viec --ra-tep, lời giao ghi vào tệp và đầu ra chuẩn chỉ còn đường dẫn tệp cùng bốn dòng tóm tắt (JSON thêm "file"). ' +
      'Giờ như lệnh-con mo-chang. JSON: "ok", "action" (tao-moi, gan-nhanh-co hay da-co), "worktree", "branch", "text" (lời giao việc).',
    options: { ticket: { type: 'string' }, 'checkout-chinh': { type: 'string' }, 'thu-muc-lo': { type: 'string' }, 'ra-tep': { type: 'boolean', default: false }, gio: { type: 'string' } },
    run({ target: dir, values }) {
      const stop = (exitCode, message, extra = {}) => ({ exitCode, json: { ok: false, error: message, ...extra }, text: message });
      for (const [option, hint] of [['ticket', 'N'], ['checkout-chinh', '<gốc-repo>'], ['thu-muc-lo', '<worktree-của-nhánh-lô>']]) requireOption(values, option, hint);
      const feature = path.basename(path.dirname(path.resolve(dir)));
      const nameProblem = checkTicketNames(feature, values.ticket);
      if (nameProblem) throw new UsageError(nameProblem);
      const number = Number(values.ticket);
      for (const [option, label] of [['checkout-chinh', 'checkout chính'], ['thu-muc-lo', 'thư mục lô']]) {
        if (!fs.existsSync(values[option]) || !fs.statSync(values[option]).isDirectory()) throw new UsageError(`--${option} không phải thư mục (${label}): ${values[option]}`);
      }
      const main = path.resolve(values['checkout-chinh']);
      const lotDir = path.resolve(values['thu-muc-lo']);
      const at = resolveAt(values);
      const location = ticketLocation({ mainRoot: main, lotDir, feature, number: formatTicketNumber(number) });
      if (location.error) throw new UsageError(location.error);
      // Cấu hình repo đọc và kiểm toàn bộ trước mọi thao tác ghi: sai thì thoát mã dùng sai, chưa tạo gì.
      readRepoConfig(lotDir, {});
      readRepoConfig(lotDir, { repo: main });

      const entry = loadBatchFiles(dir)
        .map(({ name, content }) => ({ name, content, ticket: parseTicket(name, content).ticket }))
        .find((e) => e.ticket.number === number);
      if (!entry) return stop(1, `ticket không có trong lô: ${formatTicketNumber(number)}`);
      if (entry.ticket.status !== 'ready-for-agent' && entry.ticket.status !== 'dang-chay') {
        return stop(1, `ticket ${formatTicketNumber(number)} ở trạng thái ${entry.ticket.status ?? entry.ticket.statusRaw}, chỉ nhận được ticket sẵn sàng (ready-for-agent) hay đang chạy (dang-chay). Không tạo gì.`);
      }
      const lotBranch = branchExists(lotDir, location.lotBranch);
      if (!lotBranch.ok) return stop(1, lotBranch.error);
      if (!lotBranch.exists) return stop(1, `nhánh lô không tồn tại: ${location.lotBranch}. Không tạo gì.`);

      const ticketFile = path.join(path.resolve(dir), entry.name);
      // Sự kiện kiểm với code ở đầu nhánh lô (chỗ ticket được cắt ra), trước khi tạo gì.
      const facts = checkFacts(entry.ticket, (name) => readInRepo(lotDir, name));
      if (!facts.ok) {
        const lines = formatFactsCheck(facts);
        fs.writeFileSync(ticketFile, writeResult(entry.content, { status: 'can-nguoi', reason: `Sự kiện của ticket lệch code: ${lines.split('\n').join('; ')}` }));
        const text = `Ticket ${formatTicketNumber(number)} lệch code, đã ghi cần người (không tạo worktree, không mở chặng, không giao):\n${lines}`;
        return { exitCode: 3, json: { ok: false, needsHuman: true, mismatches: facts.mismatches, reason: facts.reason ?? null, text }, text };
      }

      const ensured = ensureTicketWorktree({ lotDir, location });
      if (!ensured.ok) return stop(1, ensured.error);
      const depDirs = readRepoConfig(lotDir, {}, 'depDirs')?.depDirs ?? DEFAULTS.depDirs;
      const linked = linkDependencies({ mainRoot: main, worktree: location.worktree, depDirs });
      if (linked.fatal || !linked.ok) {
        const lines = linked.fatal ? [`Lỗi: ${linked.fatal}`] : linked.results.filter((r) => r.status === DEP_STATUS.error).map((r) => `LỖI: ${r.message}`);
        return stop(1, `Dựng phụ thuộc cho worktree ${location.worktree} lỗi (giữ worktree):\n${lines.join('\n')}`, { worktree: location.worktree });
      }

      if (entry.ticket.status !== 'dang-chay') fs.writeFileSync(ticketFile, writeResult(entry.content, { status: 'dang-chay', branch: location.branch }));
      const timeline = readTimelineFile(dir);
      const spans = timeline?.tickets?.[number]?.phases?.[normalizeTimelinePhase('thuc-hien')] ?? [];
      if (spans.length === 0 || spans[spans.length - 1].end !== undefined) {
        const opened = openPhase(timeline, { ticket: number, phase: 'thuc-hien', at }, batchTicketNumbers(dir));
        if (!opened.ok) throw new UsageError(opened.errors.join('; '));
        const gap = recordGreenGap(readMarksForWrite(dir), at);
        if (!gap.ok) throw new UsageError(gap.errors.join('; '));
        writeTimelineFile(dir, opened.timeline);
        if (gap.added) writeMarksFile(dir, gap.marks);
      }

      const assignment = COMMANDS['giao-viec'].run({
        target: ticketFile,
        values: { dang: 'thuc-hien', worktree: location.worktree, 'nhanh-lo': location.lotBranch, 'nhanh-ticket': location.branch, repo: main, 'ra-tep': values['ra-tep'] === true },
      });
      return {
        exitCode: 0,
        json: { ok: true, action: ensured.action, worktree: location.worktree, branch: location.branch, ...(assignment.json.file ? { file: assignment.json.file } : {}), text: assignment.text },
        text: assignment.text,
      };
    },
  },
  'nop-ticket': {
    usage: 'nop-ticket <thư-mục-lô> --ticket N --checkout-chinh <gốc-repo> --thu-muc-lo <worktree-của-nhánh-lô> [--chi-kiem] [--gio <epoch giây>] [--json]',
    description:
      'Nộp một ticket khi agent báo xong, thay chuỗi lệnh rời: đóng chặng thực hiện hay sửa lại đang mở, kiểm nhánh ticket có commit mới so với nhánh lô và worktree của ticket sạch ' +
      '(không còn thay đổi chưa commit hay tệp chưa theo dõi), rồi gộp nhánh ticket vào nhánh lô ở <worktree-của-nhánh-lô> (tua nhanh khi được, nhánh lô đã đi tiếp thì gộp thường). ' +
      'Kết quả là đúng một trong: da-gop (thoát 0, in điểm gộp, ghi mốc gộp: một khoảng chặng gộp của ticket), thieu-commit (thoát 4), con-thay-doi (thoát 5), xung-dot (thoát 6), hook (thoát 7: gộp bị hook của repo chặn). ' +
      'Bốn kết quả không phải da-gop tự ghi MỘT lần trượt đúng loại (thieu-commit cho hai ca đầu, xung-dot kèm danh sách tệp xung đột, hook kèm đầu ra của hook); xung đột và hook thì huỷ gộp, thư mục lô sạch và nhánh lô ở đầu cũ. ' +
      'Nộp lặp ticket đã gộp (nhánh ticket nằm trong nhánh lô và đã có mốc gộp) báo đã gộp từ trước, không gộp lại, không ghi gì, thoát 0. Không có chặng đang mở thì vẫn kiểm và gộp. ' +
      'Thư mục lô không sạch hay không đứng ở nhánh lô, tên tính năng hay số ticket ngoài mẫu, ticket không có trong lô hay chưa có worktree thì thoát 2, không gộp, không ghi lần trượt. ' +
      '--chi-kiem: chỉ kiểm commit và cây sạch (cho lô review từng ticket), trả thieu-commit hay con-thay-doi như trên (cùng mã thoát) hoặc du-dieu-kien (thoát 0), không gộp, không đổi nhánh lô, không ghi gì vào tệp số đo. ' +
      'Sau khi thấy commit mới: worktree chỉ bẩn vì tệp khớp generatedFilePatterns của cấu hình (ở --checkout-chinh) thì trả chúng về như cũ rồi kiểm tiếp; còn tệp khác thì con-thay-doi như trên. ' +
      'Rồi kiểm khi nộp: submitTestCommand với các tệp test kê trong kế hoạch và vùng ảnh hưởng của ticket, submitLintCommand với các tệp ticket đã đổi so với nhánh lô (bỏ tệp đã xoá), chạy ở worktree của ticket, dạng danh sách tham số. ' +
      'Bộ test tích luỹ: sau tệp test của ticket đang nộp, thêm tệp test (cùng hai nguồn) của mọi ticket khác đã có điểm gộp trong tệp mốc lô, theo thứ tự gộp, bỏ trùng; ' +
      'tệp của ticket trước không có trong worktree thì bỏ qua, tệp thoát ngoài worktree bị từ chối; kết quả nêu tổng số tệp và số tệp của ticket trước (JSON "submitCheck.test": "earlierFiles", "earlierTickets"), ' +
      'và khi đỏ ở tệp của ticket trước thì lý do nêu số ticket đó. ' +
      'Phần nào thoát khác 0, không chạy được, hay tệp test thiếu hoặc thoát ngoài worktree thì kiem-khi-nop-do (thoát 8, in phần cuối đầu ra, ghi MỘT lần trượt loại test, không gộp). Trường lệnh trống hay ticket không kê tệp test thì bỏ phần đó, kết quả ghi rõ ("submitCheck", "notChecked"). Thời gian kiểm nằm trong chặng đang mở. ' +
      'Giờ như lệnh-con mo-chang. JSON: "ok", "result", "ticket", "commit" (điểm gộp), "fastForward", "files" (xung đột), "output" (hook), "submitCheck".',
    options: { ticket: { type: 'string' }, 'checkout-chinh': { type: 'string' }, 'thu-muc-lo': { type: 'string' }, 'chi-kiem': { type: 'boolean', default: false }, gio: { type: 'string' } },
    run({ target: dir, values }) {
      for (const [option, hint] of [['ticket', 'N'], ['checkout-chinh', '<gốc-repo>'], ['thu-muc-lo', '<worktree-của-nhánh-lô>']]) requireOption(values, option, hint);
      const feature = path.basename(path.dirname(path.resolve(dir)));
      const nameProblem = checkTicketNames(feature, values.ticket);
      if (nameProblem) throw new UsageError(nameProblem);
      const number = Number(values.ticket);
      const name = formatTicketNumber(number);
      for (const [option, label] of [['checkout-chinh', 'checkout chính'], ['thu-muc-lo', 'thư mục lô']]) {
        if (!fs.existsSync(values[option]) || !fs.statSync(values[option]).isDirectory()) throw new UsageError(`--${option} không phải thư mục (${label}): ${values[option]}`);
      }
      const lotDir = path.resolve(values['thu-muc-lo']);
      const location = ticketLocation({ mainRoot: path.resolve(values['checkout-chinh']), lotDir, feature, number: name });
      if (location.error) throw new UsageError(location.error);
      const known = batchTicketNumbers(dir);
      if (!known.includes(number)) throw new UsageError(`ticket không có trong lô: ${name}`);
      const onlyCheck = values['chi-kiem'] === true;
      const marksBeforeMerge = onlyCheck ? null : readMarksForWrite(dir); // tệp mốc hỏng thì không gộp (không ghi đè được mục gộp)
      const orFail = (r) => {
        if (!r.ok) throw new UsageError(r.error);
        return r;
      };
      if (!orFail(branchExists(lotDir, location.lotBranch)).exists) throw new UsageError(`nhánh lô không tồn tại: ${location.lotBranch}`);
      if (!fs.existsSync(location.worktree)) throw new UsageError(`ticket ${name} chưa có worktree ${location.worktree} (nhận ticket trước)`);
      const ticketBranch = orFail(currentBranch(location.worktree)).branch;
      if (ticketBranch !== location.branch) throw new UsageError(`worktree ${location.worktree} đang ở ${ticketBranch ?? 'HEAD tách rời'}, không phải nhánh ${location.branch}`);
      if (!onlyCheck) {
        const lotAt = orFail(currentBranch(lotDir)).branch;
        if (lotAt !== location.lotBranch) throw new UsageError(`thư mục lô ${lotDir} đang ở ${lotAt ?? 'HEAD tách rời'}, không phải nhánh lô ${location.lotBranch}; không gộp`);
        const lotDirty = orFail(dirtyLines(lotDir)).lines;
        if (lotDirty.length > 0) throw new UsageError(`thư mục lô ${lotDir} không sạch (${lotDirty.length} thay đổi), không gộp: ${lotDirty.slice(0, 5).join('; ')}`);
      }

      const answer = (exitCode, result, text, extra = {}) => ({ exitCode, json: { ok: exitCode === 0, result, ticket: number, ...extra, text }, text });
      const oneLine = (s) => {
        const flat = s.replace(/[\p{Cc}\s]+/gu, ' ').trim();
        return [...flat].length > MAX_FAILURE_REASON ? `${[...flat].slice(0, MAX_FAILURE_REASON - 1).join('')}…` : flat;
      };
      resolveAt(values); // kiểm --gio ngay; giờ thật của lệnh lấy sau khi kiểm khi nộp xong (closeOpen)
      let at;
      let timeline = readTimelineFile(dir);
      const mergeSpans = timeline?.tickets?.[number]?.phases?.merge ?? [];
      const inLot = orFail(isAncestor(lotDir, location.branch, location.lotBranch)).yes;
      if (inLot && mergeSpans.some((s) => s.end !== undefined)) {
        return answer(0, 'da-gop-truoc', `Ticket ${name} đã gộp từ trước (nhánh ${location.branch} nằm trong ${location.lotBranch}); không gộp lại, không ghi thêm gì.`, { alreadyMerged: true });
      }

      const apply = (change) => {
        const updated = change(timeline);
        if (!updated.ok) throw new UsageError(updated.errors.join('; '));
        timeline = updated.timeline;
      };
      // Đóng chặng đang mở (thực hiện hay sửa lại) vào giờ này; không có chặng mở thì bỏ qua, không phải lỗi. Gọi sau khi kiểm khi nộp
      // xong để thời gian kiểm nằm trong chặng; gọi lại không đổi gì.
      const closeOpen = () => {
        if (onlyCheck) return;
        at ??= resolveAt(values);
        for (const phase of ['implement', 'fix']) {
          const spans = timeline?.tickets?.[number]?.phases?.[phase] ?? [];
          if (spans.length > 0 && spans[spans.length - 1].end === undefined) apply((existing) => closePhase(existing, { ticket: number, phase, at }, known));
        }
      };
      const rejected = (exitCode, result, kind, reason, text, extra = {}) => {
        if (!onlyCheck) {
          closeOpen();
          apply((existing) => addFailure(existing, { ticket: number, kind, reason: oneLine(reason) }, known));
          writeTimelineFile(dir, timeline);
        }
        return answer(exitCode, result, text, { onlyCheck, ...extra });
      };

      if (orFail(newCommitCount(lotDir, location.lotBranch, location.branch)).count === 0) {
        return rejected(4, 'thieu-commit', 'no-commit', `nhánh ${location.branch} chưa có commit mới so với ${location.lotBranch}`,
          `Ticket ${name} thiếu commit: nhánh ${location.branch} chưa có commit mới so với ${location.lotBranch}. Không gộp.`);
      }
      const mainRoot = path.resolve(values['checkout-chinh']);
      const configured = (field) => readRepoConfig(dir, { repo: mainRoot }, field)?.[field] ?? DEFAULTS[field];
      const generated = configured('generatedFilePatterns');
      let dirty = orFail(dirtyLines(location.worktree)).lines;
      if (dirty.length > 0 && generated.length > 0) {
        // Worktree chỉ bẩn vì tệp máy sinh thì trả về như cũ; có một tệp khác thì không trả lại gì.
        const entries = orFail(dirtyEntries(location.worktree)).entries;
        if (entries.every((e) => e.restorable && matchesAny(generated, e.path))) {
          for (const e of entries) orFail(restoreEntry(location.worktree, e));
          dirty = orFail(dirtyLines(location.worktree)).lines;
        }
      }
      if (dirty.length > 0) {
        const list = dirty.map((l) => l.slice(3)).join(', ');
        return rejected(5, 'con-thay-doi', 'no-commit', `worktree còn thay đổi chưa commit: ${list}`,
          `Ticket ${name} còn thay đổi chưa commit hay tệp chưa theo dõi trong ${location.worktree}: ${list}. Không gộp.`);
      }

      const parsedTickets = loadBatchFiles(dir).map(({ name: n, content }) => parseTicket(n, content).ticket);
      const planned = parsedTickets.find((t) => t.number === number);
      const testFilesOf = (t) => [...new Set([...(t?.plan?.testFiles ?? []), ...(t?.impact?.testFiles ?? [])])];
      const testFiles = testFilesOf(planned);
      // Bộ test tích luỹ: tệp test của mọi ticket khác đã có điểm gộp trong tệp mốc, theo thứ tự gộp (tệp mốc chưa có hay hỏng thì chỉ tệp của ticket đang nộp).
      const mergedBefore = [...new Set((readMarksFile(dir).marks?.merges ?? []).map((m) => m.ticket))].filter((n) => n !== number);
      const earlierTests = mergedBefore.map((n) => ({ ticket: n, files: testFilesOf(parsedTickets.find((t) => t.number === n)) }));
      // Tệp đổi ngoài kế hoạch: ghi vào thư mục lô cho lời giao review đọc, không chặn nộp (kể cả --chi-kiem).
      let outside = null;
      const changedNow = changedFiles(location.worktree, location.lotBranch, location.branch);
      if (changedNow.ok && planned) {
        outside = filesOutsidePlan(changedNow.files, planned);
        writeOutsidePlan(dir, name, outside);
      }
      const outsideNote = outside === null ? '' : outside.counted ? ` Tệp đổi ngoài kế hoạch: ${outside.files.length}${outside.files.length > 0 ? ` (${outside.files.join(', ')})` : ''}.` : ` Tệp đổi ngoài kế hoạch: không tính (${outside.note}).`;
      const submit = runSubmitChecks({
        worktree: location.worktree,
        testCommand: configured('submitTestCommand'),
        lintCommand: configured('submitLintCommand'),
        testFiles,
        earlierTests,
        changed: () => changedFiles(location.worktree, location.lotBranch, location.branch),
      });
      const notChecked = ['test', 'lint'].map((p) => submit.parts[p]).filter((p) => p.status === 'khong-kiem').map((p) => p.note);
      const submitText = ['test', 'lint'].map((p) => submit.parts[p].note).filter(Boolean).join('; ');
      const submitJson = { submitCheck: { test: submit.parts.test, lint: submit.parts.lint } };
      if (!submit.ok) {
        const part = submit.failed;
        const failed = submit.parts[part];
        return rejected(8, 'kiem-khi-nop-do', 'test', `kiểm khi nộp đỏ (phần ${part}): ${failed.reason}${failed.output ? ` — ${failed.output}` : ''}`,
          `Ticket ${name}: kiểm khi nộp đỏ ở phần ${part} (${failed.reason}). Không gộp.\n${failed.output ?? ''}`.trimEnd(), { ...submitJson, part });
      }
      const checkNote = `${submitText ? ` Kiểm khi nộp: ${submitText}.` : ''}${outsideNote}`;
      submitJson.outsidePlan = outside;
      if (onlyCheck) return answer(0, 'du-dieu-kien', `Ticket ${name} đủ điều kiện nộp: có commit mới, worktree sạch (chưa gộp, chỉ kiểm).${checkNote}`, { onlyCheck: true, ...submitJson, notChecked });
      closeOpen();

      const merged = mergeTicketBranch(lotDir, location.branch);
      if (!merged.ok && merged.kind === 'error') throw new UsageError(merged.error);
      if (!merged.ok && merged.kind === 'conflict') {
        const list = merged.files.join(', ');
        return rejected(6, 'xung-dot', 'conflict', `xung đột ở: ${list}`,
          `Ticket ${name} xung đột khi gộp vào ${location.lotBranch}, đã huỷ gộp (nhánh lô giữ đầu cũ, thư mục lô sạch). Tệp xung đột: ${list}`, { files: merged.files });
      }
      if (!merged.ok) {
        return rejected(7, 'hook', 'hook', `gộp bị hook của repo chặn: ${merged.output}`,
          `Ticket ${name}: gộp vào ${location.lotBranch} bị hook của repo chặn, đã huỷ gộp. Đầu ra của hook:\n${merged.output}`, { output: merged.output });
      }
      apply((existing) => openPhase(existing, { ticket: number, phase: 'merge', at }, known));
      apply((existing) => closePhase(existing, { ticket: number, phase: 'merge', at }, known));
      writeTimelineFile(dir, timeline);
      const marked = updateMarks(marksBeforeMerge, { addMerges: [{ ticket: number, commit: merged.commit }] });
      if (!marked.ok) throw new UsageError(marked.errors.join('; '));
      writeMarksFile(dir, marked.marks);
      const how = merged.fastForward ? 'tua nhanh' : 'gộp thường (có commit gộp)';
      return answer(0, 'da-gop', `Đã gộp ticket ${name} vào ${location.lotBranch} (${how}). Điểm gộp: ${merged.commit}${checkNote}`, { commit: merged.commit, fastForward: merged.fastForward, ...submitJson, notChecked });
    },
  },
  treo: {
    usage:
      'treo <thư-mục-lô> --bay-gio <epoch giây> --agent "<tên>=<hoạt-động-gần-nhất>[,<đã-hỏi-lúc>]"... [--nguong S] [--repo <thư-mục-repo>] [--json]',
    description:
      'Chỉ đọc, không xem đồng hồ, không gọi git. Tìm agent đang im lặng quá ngưỡng và cần hỏi lại. --bay-gio là thời điểm hiện tại, ' +
      '--agent là một agent đang chạy kèm thời điểm hoạt động gần nhất và (nếu có) thời điểm đã hỏi lại gần nhất, lặp được cho từng agent ' +
      '(mọi thời điểm là epoch giây nguyên không âm do người gọi truyền). Im lặng = bây giờ − hoạt động gần nhất; agent cần hỏi lại khi im lặng ' +
      'LỚN HƠN ngưỡng (đúng bằng ngưỡng không tính) và chưa được hỏi trong lần im lặng này (không có thời điểm đã hỏi, hoặc đã hỏi trước hoạt động gần nhất: ' +
      'agent có hoạt động mới sau lần hỏi thì tính lại từ đầu). Kết quả (khoá "ask" trong JSON: tên và "silentSeconds") dùng để ghi sự cố treo của ticket; ' +
      'khoá "agents" liệt kê mọi agent đã xét kèm "needsAsk". ' +
      `Ngưỡng lấy từ --nguong (số nguyên giây từ 1), không có thì từ silenceThresholdSeconds trong ${CONFIG_FILE} của repo ` +
      `(--repo hoặc repo chứa thư mục lô), không có thì ${DEFAULTS.silenceThresholdSeconds}. ` +
      'Thiếu --bay-gio hay --agent, thời điểm không đọc được, hoạt động gần nhất hay đã-hỏi-lúc nằm sau thời điểm hiện tại, ngưỡng sai, ' +
      'tên agent trống hoặc trùng thì thoát 2 kèm lý do, không in kết quả.',
    options: { 'bay-gio': { type: 'string' }, agent: { type: 'string', multiple: true }, nguong: { type: 'string' }, repo: { type: 'string' } },
    run({ target: dir, values }) {
      if (values['bay-gio'] === undefined) throw new UsageError('Thiếu --bay-gio (thời điểm hiện tại, epoch giây).');
      if (values.agent === undefined) throw new UsageError('Thiếu --agent (ít nhất một agent đang chạy).');
      const now = parseEpoch('thời điểm hiện tại (--bay-gio)', values['bay-gio']);
      const agents = values.agent.map(parseAgentSpec);
      const { thresholdSeconds, source } = resolveSilenceThreshold(dir, values);
      const result = silentAgents({ now, agents, thresholdSeconds });
      if (!result.ok) throw new UsageError(result.errors.join('; '));
      return {
        exitCode: 0,
        json: { ok: true, now: result.now, thresholdSeconds, thresholdSource: source, agents: result.agents, ask: result.ask },
        text: formatSilence(result, { thresholdSource: source }),
      };
    },
  },
  'ban-do': {
    target: 'map',
    usage: 'ban-do <tệp-bản-đồ> [--json]',
    description:
      'Chỉ đọc, không gọi git. Đọc tệp bản đồ hệ thống (định dạng ở đầu lib/tickets/map.mjs: dòng "**Commit:** <mã>", rồi mỗi vùng một mục ' +
      '"## <tên vùng>" với "**Mô tả:**", "**Đường dẫn:**", "**Tệp chính:**", "**Quy ước:**", "**Lệnh test:**") và in mã commit cùng các vùng ' +
      '(khoá "commit" và "areas" trong JSON, mỗi vùng đủ các phần). Bản đồ thiếu dòng commit, trùng tên vùng (sau khi bỏ dấu, hoa thường) ' +
      'hay vùng thiếu mẫu đường dẫn thì báo lỗi nêu rõ chỗ sai và thoát 1.',
    run({ target: file }) {
      const { map, failure } = loadMap(file);
      if (failure) return failure;
      return { exitCode: 0, json: { ok: true, file, commit: map.commit, areas: map.areas }, text: formatMapList(map) };
    },
  },
  'ban-do-vung-cu': {
    target: 'map',
    usage: 'ban-do-vung-cu <tệp-bản-đồ> --tep "<tệp>,<tệp>…" [--tep …]... [--json]',
    description:
      'Chỉ đọc, không gọi git. Nhận danh sách tệp đã đổi do người gọi truyền (tính từ commit ghi trong bản đồ, ví dụ bằng git diff --name-only ngoài công cụ) ' +
      'và in vùng nào cần dò lại (vùng có ít nhất một mẫu đường dẫn khớp, theo thứ tự trong bản đồ, kèm các tệp khớp; một tệp có thể thuộc nhiều vùng) ' +
      'cùng các tệp không thuộc vùng nào (khoá "areas", "unmapped", "none" trong JSON). --tep lặp được, mỗi giá trị là một hay nhiều tệp cách nhau dấu phẩy ' +
      'hoặc xuống dòng (tên tệp không được chứa dấu phẩy); "" là danh sách rỗng: không vùng nào cần dò lại. Đường dẫn tuyệt đối hay có ".." thì thoát 2. ' +
      'Bản đồ có lỗi thì thoát 1 (xem lệnh-con ban-do).',
    options: { tep: { type: 'string', multiple: true } },
    run({ target: file, values }) {
      if (values.tep === undefined) throw new UsageError('Thiếu --tep (danh sách tệp đã đổi; "" là rỗng).');
      const { map, failure } = loadMap(file);
      if (failure) return failure;
      const result = staleAreas(map, splitOption(values.tep));
      if (result.rejected.length > 0) {
        throw new UsageError(`--tep có tên tệp không hợp lệ (phải là đường dẫn tương đối, không có ".."): ${result.rejected.join(', ')}`);
      }
      return {
        exitCode: 0,
        json: {
          ok: true,
          file,
          commit: map.commit,
          none: result.areas.length === 0,
          changed: result.changed,
          areas: result.areas,
          unmapped: result.unmapped,
        },
        text: formatStaleAreas(map, result),
      };
    },
  },
  'ban-do-trich': {
    target: 'map',
    usage: 'ban-do-trich <tệp-bản-đồ> --vung "<vùng>,<vùng>…" [--vung …]... [--json]',
    description:
      'Chỉ đọc, không gọi git. In phần bản đồ của đúng các vùng được hỏi (đủ mô tả, đường dẫn, tệp chính, quy ước, lệnh test), theo thứ tự trong bản đồ; ' +
      'tên so không phân biệt hoa thường và dấu, như vùng chạm của ticket. --vung lặp được, mỗi giá trị là một hay nhiều tên cách nhau dấu phẩy. ' +
      'Tên không có trong bản đồ được liệt kê riêng (khoá "missing" trong JSON), không làm lệnh thất bại. ' +
      'Bản đồ có lỗi thì thoát 1 (xem lệnh-con ban-do).',
    options: { vung: { type: 'string', multiple: true } },
    run({ target: file, values }) {
      if (values.vung === undefined) throw new UsageError('Thiếu --vung (danh sách tên vùng).');
      const { map, failure } = loadMap(file);
      if (failure) return failure;
      const result = extractAreas(map, splitOption(values.vung));
      return {
        exitCode: 0,
        json: { ok: true, file, commit: map.commit, areas: result.areas, missing: result.missing },
        text: formatExtract(map, result),
      };
    },
  },
  ghi: {
    target: 'file',
    usage:
      'ghi <tệp-ticket> --trang-thai <s> [--sua N] [--test "…"] [--review "…"] [--model "…"] [--nhanh "…"] [--ly-do "…"] ' +
      '[--kiem-bang "…"] [--muc-tieu S] [--repo <thư-mục-repo>] [--tich-het | --tich 1,3] [--json]',
    description:
      'Ghi vào tệp ticket: đổi dòng trạng thái, thêm hoặc thay mục "## Kết quả" cuối tệp (luôn đúng một mục); ' +
      '--tich-het / --tich tích tiêu chí (số thứ tự từ 1). Trạng thái hỏng và bi-chan phải có --ly-do. ' +
      '--kiem-bang là một dòng nói ticket được kiểm bằng gì (test liên quan, hook, lượt kiểm của đợt gộp). ' +
      'Khi tổng thời gian các chặng lớn hơn mục tiêu thì ghi thêm dòng "Vượt mục tiêu" kèm chặng dài nhất và số giây; ' +
      `mục tiêu lấy từ --muc-tieu (giây), không có thì từ ticketTargetSeconds trong ${CONFIG_FILE} của repo ` +
      `(--repo hoặc repo chứa tệp ticket), không có thì ${DEFAULTS.ticketTargetSeconds}. ` +
      'Mục kết quả được thay trọn mỗi lần ghi. ' +
      `Số đo luôn lấy từ tệp số đo ${TIMELINE_FILE} trong thư mục chứa tệp ticket (ghi bằng các lệnh-con mo-chang, dong-chang, mo-cho, dong-cho, ` +
      'tam-dung, chay-tiep, ghi-treo, ghi-truot): số giây năm chặng (chặng không có mốc là 0), chờ, tạm dừng, sự cố treo, gián đoạn (dòng riêng, chỉ khi lớn hơn 0) ' +
      'và các lần trượt kèm lý do; ticket còn chặng hay khoảng đang mở thì từ chối (nêu tên chặng); ghi trạng thái dat thì --sua phải bằng số lần trượt ' +
      'đã ghi, trạng thái hong thì số lần trượt phải bằng --sua cộng một, lệch thì từ chối và nêu hai con số (ticket không có sự kiện nào trong tệp số đo ' +
      'vẫn ghi được, phần số đo để trống, không áp luật khớp). ' +
      'Số đo không truyền được qua lệnh này: truyền tham số thời gian của bản cũ thì thoát 2 kèm lệnh-con ghi mốc thay thế, không ghi. ' +
      'Trạng thái sai hay tuỳ chọn sai thì thoát 2, không ghi.',
    options: {
      'trang-thai': { type: 'string' },
      sua: { type: 'string' },
      test: { type: 'string' },
      review: { type: 'string' },
      model: { type: 'string' },
      nhanh: { type: 'string' },
      'ly-do': { type: 'string' },
      'kiem-bang': { type: 'string' },
      'muc-tieu': { type: 'string' },
      repo: { type: 'string' },
      'tich-het': { type: 'boolean', default: false },
      tich: { type: 'string' },
    },
    removed: REMOVED_OPTIONS.ghi,
    run({ target: file, values }) {
      if (values['trang-thai'] === undefined) throw new UsageError('Thiếu --trang-thai.');
      if (values['tich-het'] && values.tich !== undefined) throw new UsageError('Chọn một trong --tich-het và --tich.');
      let fixAttempts;
      if (values.sua !== undefined) {
        if (!/^\d+$/.test(values.sua)) throw new UsageError(`--sua phải là số nguyên từ 0 trở lên: ${values.sua}`);
        fixAttempts = Number(values.sua);
      }
      // Số đo lấy từ tệp số đo của lô; ticket không có sự kiện nào trong đó thì không có số đo (không ghi 0 thay cho không biết).
      const durations = {};
      let failures;
      let waitSeconds;
      let pausedSeconds;
      let hangs;
      let interruptions;
      let stuck;
      let turns;
      const before = fs.readFileSync(file, 'utf8');
      let fromTimeline = null;
      const measured = timelineResultMetrics(
        readTimelineFile(path.dirname(path.resolve(file))),
        parseTicket(path.basename(file), before).ticket.number,
      );
      if (!measured.ok) throw new UsageError(measured.errors.join('; '));
      turns = measured.turns ?? undefined;
      if (measured.hasEvents) {
        fromTimeline = measured;
        Object.assign(durations, measured.durations);
        failures = measured.failures;
        ({ waitSeconds, pausedSeconds, hangs, interruptions, stuck } = measured);
      }
      // Mục tiêu chỉ cần khi có thời gian các chặng để so (dòng "vượt mục tiêu"); --muc-tieu sai vẫn báo lỗi.
      const target = Object.keys(durations).length || values['muc-tieu'] !== undefined ? resolveTargetSeconds(file, values) : null;
      const input = {
        status: values['trang-thai'],
        durations: Object.keys(durations).length ? durations : undefined,
        failures,
        waitSeconds,
        pausedSeconds,
        hangs,
        interruptions: interruptions ?? undefined,
        stuck: stuck ?? undefined,
        turns,
        verifiedBy: values['kiem-bang'],
        targetSeconds: target?.targetSeconds,
        fixAttempts,
        test: values.test,
        review: values.review,
        model: values.model,
        branch: values.nhanh,
        reason: values['ly-do'],
      };
      const checked = validateResult(input);
      if (!checked.ok) throw new UsageError(checked.errors.join('; '));
      if (fromTimeline) {
        const mismatch = failureCountError(checked.result.status, checked.result.fixAttempts ?? 0, fromTimeline.failures.length);
        if (mismatch) throw new UsageError(mismatch);
      }
      let after = writeResult(before, input);
      if (values['tich-het']) after = tickCriteria(after, 'all');
      else if (values.tich !== undefined) {
        try {
          after = tickCriteria(after, parseIndexes(values.tich));
        } catch (err) {
          if (err instanceof RangeError) throw new UsageError(err.message);
          throw err;
        }
      }
      // Ghi qua tệp tạm rồi đổi tên: ngắt giữa chừng không để lại tệp ticket ghi dở.
      const tmp = `${file}.tf-tmp`;
      fs.writeFileSync(tmp, after);
      fs.renameSync(tmp, file);
      const { ticket } = parseTicket(path.basename(file), after);
      const label = ticket.number === null ? path.basename(file) : formatTicketNumber(ticket.number);
      const ticked = ticket.criteria.filter((c) => c.done).length;
      const over = overTarget(checked.result.durations, checked.result.targetSeconds);
      return {
        exitCode: 0,
        json: {
          ok: true,
          file,
          status: checked.result.status,
          // Chỉ có khóa số đo khi người gọi truyền số đo: đầu ra khi không truyền giữ nguyên như trước.
          ...(checked.result.durations ? { durations: checked.result.durations } : {}),
          ...(checked.result.failures ? { failures: checked.result.failures } : {}),
          ...(checked.result.failureReasons ? { failureReasons: checked.result.failureReasons } : {}),
          ...(checked.result.interruptions ? { interruptions: checked.result.interruptions } : {}),
          ...(checked.result.waitSeconds !== undefined ? { waitSeconds: checked.result.waitSeconds } : {}),
          ...(checked.result.pausedSeconds !== undefined ? { pausedSeconds: checked.result.pausedSeconds } : {}),
          ...(checked.result.hangs ? { hangs: checked.result.hangs } : {}),
          ...(checked.result.stuck ? { stuck: checked.result.stuck } : {}),
          ...(checked.result.turns ? { turns: checked.result.turns } : {}),
          ...(checked.result.verifiedBy ? { verifiedBy: checked.result.verifiedBy } : {}),
          ...(over ? { overTarget: over } : {}),
          changed: after !== before,
          criteria: { done: ticked, total: ticket.criteria.length },
        },
        text: `Đã ghi ${label}: trạng thái ${checked.result.status}, tiêu chí đã tích ${ticked}/${ticket.criteria.length}.`,
      };
    },
  },
  'xep-hang': {
    queue: true,
    usage: 'xep-hang [--so-cho N] [--thu-muc-khoa <thư-mục>] [--cho-toi-da <giây>] [--lo <thư-mục-lô>] [--repo <thư-mục-repo>] [--nhat-ky <tệp>] -- <lệnh> [tham số…]',
    description:
      'Ghi thư mục khoá toàn máy. Chạy một lệnh nặng qua hàng đợi chung của cả máy: mọi session dùng chung một thư mục khoá ' +
      '(mặc định ~/.ticket-flow/hang-doi, tự tạo; đổi bằng --thu-muc-khoa). Tại một thời điểm chỉ có --so-cho lệnh chạy (không có thì heavySlots trong cấu hình, mặc định 1; trường này tách khỏi parallel là số ticket chạy cùng lúc); ' +
      'lệnh khác chờ tới lượt. Chạy đúng lệnh sau "--", không qua shell, tham số nguyên văn; chuyển nguyên đầu ra và mã thoát (bị ngắt bằng tín hiệu thì 128 + số tín hiệu); ' +
      `in ra stderr số giây đã chờ; có --lo thì nối số giây đó vào danh sách chờ hàng đợi trong ${MARKS_FILE} của thư mục lô (tong-hop cộng ở khoá "batch.queueWaitSeconds"; không ghi được thì chỉ báo lỗi, lệnh vẫn chạy); ` +
      'luôn trả chỗ khi xong, kể cả khi lệnh lỗi hay bị ngắt; chỗ của tiến trình đã chết được nhận lại. ' +
      'Không truyền lệnh hay --so-cho sai thì thoát 2; thư mục khoá không dùng được thì báo lỗi nêu đường dẫn, thoát 1, không chạy lệnh; ' +
      'lệnh không chạy được thì báo lỗi nêu tên lệnh và thoát 127; --cho-toi-da quá hạn thì thoát 75, không chạy lệnh. ' +
      '--nhat-ky <tệp>: toàn bộ đầu ra chuẩn và đầu ra lỗi của lệnh ghi vào tệp đó (đường dẫn nguyên văn, không qua shell); lệnh thoát 0 thì in đúng một dòng (xanh, số giây, đường dẫn tệp), ' +
      'thoát khác 0 thì in tối đa 20 dòng cuối của tệp kèm mã thoát và đường dẫn; mã thoát của xep-hang vẫn là mã thoát của lệnh. Thư mục của tệp không tồn tại thì thoát 2, không chạy lệnh.',
    options: { 'so-cho': { type: 'string' }, 'thu-muc-khoa': { type: 'string' }, 'cho-toi-da': { type: 'string' }, lo: { type: 'string' }, repo: { type: 'string' }, 'nhat-ky': { type: 'string' } },
  },
};

function usage() {
  const lines = ['Cách dùng: node bin/tf-lo.mjs <lệnh-con> <thư-mục-lô | tệp-ticket | tệp-bản-đồ> [tuỳ chọn] [--json]', '', 'Lệnh-con:'];
  for (const c of Object.values(COMMANDS)) lines.push(`  ${c.usage}`, `      ${c.description}`);
  lines.push('', 'Mã thoát: 0 được (lô hợp lệ / đã ghi), 1 lô có lỗi, 2 gọi sai.');
  return lines.join('\n');
}

const NO_ASSIGNMENT_PRINTED = 'Không có lời giao việc nào được in (đầu ra chuẩn rỗng).';
const FAILURE_REASON_HINT = 'Lý do trượt bắt đầu bằng "-" thì viết liền bằng dấu bằng, vd --ly-do-truot="-x hỏng" hoặc --ly-do-truot=-x.';

function fail(message, command = null) {
  const extra = command?.assignment ? `\n${NO_ASSIGNMENT_PRINTED}${command.options?.['ly-do-truot'] ? `\n${FAILURE_REASON_HINT}` : ''}` : '';
  process.stderr.write(`${message}${extra}\n\n${usage()}\n`);
  process.exitCode = 2;
}

/**
 * Lý do trượt bắt đầu bằng "-" viết tách thì bộ đọc tham số hiểu nhầm là tuỳ chọn: đổi thành dạng liền bằng dấu bằng.
 * Giá trị sau nó là tên tuỳ chọn có thật của lệnh (vd --json) thì giữ nguyên để báo thiếu giá trị.
 */
function joinFailureReason(command, args) {
  if (!command.options?.['ly-do-truot']) return args;
  const known = new Set(Object.keys({ ...COMMON_OPTIONS, ...command.options, ...(command.removed ?? {}) }));
  const out = [];
  for (let i = 0; i < args.length; i += 1) {
    const next = args[i + 1];
    if (args[i] === '--ly-do-truot' && next !== undefined && next.startsWith('-') && !(next.startsWith('--') && known.has(next.slice(2).split('=')[0]))) {
      out.push(`--ly-do-truot=${next}`);
      i += 1;
    } else {
      out.push(args[i]);
    }
  }
  return out;
}

/** Lệnh-con `xep-hang`: không có thư mục lô; chạy lâu và chuyển đầu ra của lệnh được truyền sau `--`. */
async function runQueue(rest) {
  const sep = rest.indexOf('--');
  if (sep < 0 || sep === rest.length - 1) return fail('Cần truyền lệnh cần chạy sau dấu phân cách "--".');
  let values;
  let slots;
  let timeoutSeconds;
  let lotDir = null;
  let logFile = null;
  try {
    const parsed = parseArgs({ args: rest.slice(0, sep), options: { ...COMMON_OPTIONS, ...COMMANDS['xep-hang'].options }, allowPositionals: true, strict: true });
    if (parsed.positionals.length > 0) throw new UsageError(`Tham số thừa trước "--": ${parsed.positionals.join(' ')}`);
    values = parsed.values;
    if (values.help) {
      process.stdout.write(`${usage()}\n`);
      return;
    }
    slots = values['so-cho'] !== undefined ? parsePositiveInt('so-cho', values['so-cho']) : (readRepoConfig(process.cwd(), values, 'heavySlots')?.heavySlots ?? DEFAULTS.heavySlots);
    timeoutSeconds = values['cho-toi-da'] !== undefined ? parseSeconds('cho-toi-da', values['cho-toi-da']) : null;
    if (values.lo !== undefined) {
      lotDir = path.resolve(values.lo);
      if (!(fs.existsSync(lotDir) && fs.statSync(lotDir).isDirectory())) throw new UsageError(`--lo không phải thư mục: ${values.lo}`);
    }
    if (values['nhat-ky'] !== undefined) {
      logFile = path.resolve(values['nhat-ky']);
      const parent = path.dirname(logFile);
      if (!(fs.existsSync(parent) && fs.statSync(parent).isDirectory())) throw new UsageError(`--nhat-ky: thư mục của tệp không tồn tại: ${parent}`);
      if (fs.existsSync(logFile) && fs.statSync(logFile).isDirectory()) throw new UsageError(`--nhat-ky phải là tệp, không phải thư mục: ${logFile}`);
    }
  } catch (err) {
    return fail(err.message);
  }
  const onWaited = lotDir === null ? null : (seconds) => {
    const updated = updateMarks(readMarksForWrite(lotDir), { addQueueWaits: [seconds] });
    if (!updated.ok) throw new Error(updated.errors.join('; '));
    writeMarksFile(lotDir, updated.marks);
  };
  const dir = values['thu-muc-khoa'] !== undefined ? path.resolve(values['thu-muc-khoa']) : defaultLockDir();
  process.exitCode = await runQueued({ dir, slots, command: rest.slice(sep + 1), timeoutSeconds, onWaited, logFile });
}

function main(argv) {
  const [name, ...rest] = argv;
  if (!name) return fail('Thiếu lệnh-con.');
  if (name === '--help' || name === '-h') {
    process.stdout.write(`${usage()}\n`);
    return;
  }
  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : null;
  if (!command) return fail(`Lệnh-con không có: ${name}`);
  if (command.queue) return runQueue(rest);

  // Tham số đã bỏ vẫn được nhận ở bước đọc tham số để báo đúng tên và lệnh thay thế (không có trong cách dùng); đọc xong thì thoát 2.
  const removedNames = Object.keys(command.removed ?? {});
  const removedOptions = Object.fromEntries(removedNames.map((n) => [n, { type: 'string', multiple: true }]));
  let parsed;
  try {
    parsed = parseArgs({ args: joinFailureReason(command, rest), options: { ...COMMON_OPTIONS, ...command.options, ...removedOptions }, allowPositionals: true, strict: true });
  } catch (err) {
    // Tham số đã bỏ truyền thiếu giá trị làm bước đọc báo lỗi chung: vẫn báo đúng tên.
    const named = removedNames.find((n) => err.message.includes(`--${n}`));
    return fail(named ? removedOptionMessage(name, named) : err.message, command);
  }
  const { values, positionals } = parsed;
  const usedRemoved = removedNames.find((n) => values[n] !== undefined);
  if (usedRemoved) return fail(removedOptionMessage(name, usedRemoved), command);
  if (values.help) {
    process.stdout.write(`${usage()}\n`);
    return;
  }
  const isMap = command.target === 'map';
  const wantsFile = command.target === 'file' || isMap;
  if (positionals.length !== 1) return fail(isMap ? 'Cần đúng một tệp bản đồ.' : wantsFile ? 'Cần đúng một tệp ticket.' : 'Cần đúng một thư mục lô.', command);
  const target = positionals[0];
  if (wantsFile) {
    if (!fs.existsSync(target) || !fs.statSync(target).isFile()) return fail(`Không phải tệp: ${target}`, command);
  } else if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
    return fail(`Không phải thư mục: ${target}`, command);
  }

  let result;
  try {
    result = command.run({ target, values });
  } catch (err) {
    if (err instanceof UsageError) return fail(err.message, command);
    return fail(`${isMap ? 'Không đọc được tệp bản đồ' : wantsFile ? 'Không ghi được tệp' : 'Không đọc được lô'}: ${err.message}`, command);
  }
  if (command.assignment && result.exitCode !== 0 && !values.json) {
    process.stderr.write(`${result.text}\n${NO_ASSIGNMENT_PRINTED}\n`);
    process.exitCode = result.exitCode;
    return;
  }
  const printed = values.json ? `${JSON.stringify(result.json, null, 2)}\n` : `${result.text}\n`;
  process.stdout.write(printed);
  process.exitCode = result.exitCode;
  if (!isMap) {
    const lotDir = wantsFile ? path.dirname(path.resolve(target)) : target;
    const at = Math.floor(Date.now() / 1000);
    const lines = [];
    if (name === 'bat-dau-phien' && result.exitCode === 0) lines.push(sessionLine(at));
    if (name === 'ghi' && result.exitCode === 0 && values['trang-thai'] === 'dat') lines.push(passLine(at));
    lines.push(printLine({ at, command: name, chars: printed.length }));
    appendCharLog(lotDir, lines);
  }
}

main(process.argv.slice(2));
