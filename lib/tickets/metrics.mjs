// Số đo của ticket: thời gian từng chặng, loại lý do trượt, và phép tổng hợp của lô.
// Logic thuần: mọi giá trị thời gian do người gọi truyền vào (giây), module không xem đồng hồ.
//
// Trong mục `## Kết quả` số đo ghi thành hai dòng danh sách:
//   - Thời gian (giây): thực hiện 120, test 30, review 45, gộp 10, sửa lại 200, tổng 405
//   - Các lần trượt: hook, test            (không trượt lần nào thì ghi "không có")
// Ticket cũ không có hai dòng này vẫn đọc được: `readMetrics` trả giá trị rỗng (null).
//
// Số đo thêm, mỗi thứ một dòng, chỉ ghi khi có (đọc bằng `readExtraMetrics`, cũng null khi không có dòng):
//   - Chờ và tạm dừng (giây): chờ 30, tạm dừng 56     (ghi riêng, KHÔNG cộng vào "tổng" của dòng thời gian)
//   - Sự cố treo: 2 lần, tổng 1020 giây               (không tính là lần trượt)
//   - Vượt mục tiêu (giây): chặng dài nhất sửa lại 200, tổng 405, mục tiêu 300   (chỉ khi tổng làm > mục tiêu)
//   - Được kiểm bằng: test liên quan, hook, lượt kiểm đợt gộp 2
//   - Gián đoạn (giây): 3000, 1 lần                  (chỉ khi lớn hơn 0; không cộng vào "tổng"; đọc bằng `readInterruptions`)
// Dạng mới của dòng các lần trượt (lệnh ghi lấy từ tệp số đo) ghi loại kèm lý do của từng lần:
//   - Các lần trượt: review (thiếu test cho ca rỗng), hook (lý do hai)
// `readMetrics` vẫn trả danh sách loại của cả hai dạng; lý do đọc bằng `readFailureReasons` (dạng cũ không có lý do: null).
import { FIX_SOURCES, findResultSection, foldLabel, splitLines } from './ticket.mjs';

/** Các chặng đo: [khoá, nhãn ghi trong tệp]. Thứ tự là thứ tự ghi. */
export const PHASES = Object.freeze([
  ['implement', 'thực hiện'],
  ['test', 'test'],
  ['review', 'review'],
  ['merge', 'gộp'],
  ['fix', 'sửa lại'],
  ['notes', 'sửa ghi chú'],
]);

/** Tập cố định các loại lý do trượt: [khoá, nhãn]. */
export const FAILURE_KINDS = Object.freeze([
  ['hook', 'hook'],
  ['test', 'test'],
  ['review', 'review'],
  ['conflict', 'xung đột'],
  ['no-commit', 'thiếu commit'],
  ['merge-check', 'kiểm đợt gộp'],
]);

/** Nhãn dòng trong mục kết quả. */
export const TIMING_LABEL = 'Thời gian (giây)';
export const FAILURES_LABEL = 'Các lần trượt';
const NO_FAILURES = 'không có';

/** Nhãn các dòng số đo thêm (ghi riêng, không vào tổng thời gian làm). */
export const IDLE_LABEL = 'Chờ và tạm dừng (giây)';
export const HANGS_LABEL = 'Sự cố treo';
export const OVER_TARGET_LABEL = 'Vượt mục tiêu (giây)';
export const VERIFIED_LABEL = 'Được kiểm bằng';
export const INTERRUPTIONS_LABEL = 'Gián đoạn (giây)';
export const STUCK_LABEL = 'Phát hiện kẹt';

/** Nhãn dòng số đo lượt agent trong mục kết quả (tổng cộng dồn các lượt thực hiện, sửa lại và review của ticket). */
export const TURNS_LABEL = 'Số đo lượt agent';

/** Sáu số đo của một lượt agent: [khoá trong tệp số đo, tên tham số dòng lệnh, nhãn ghi trong tệp]. */
export const TURN_FIELDS = Object.freeze([
  ['toolCalls', 'goi-cong-cu', 'lượt gọi công cụ'],
  ['tokens', 'token', 'token'],
  ['commits', 'commit', 'commit'],
  ['hookSeconds', 'giay-hook', 'giây hook'],
  ['testRuns', 'lan-test', 'lần chạy test'],
  ['typecheckRuns', 'lan-typecheck', 'lần chạy typecheck'],
]);
const NO_TURN_VALUE = 'chưa có';

const fold = (s) => foldLabel(s).replace(/[\s_]+/g, '-');
const PHASE_BY_LABEL = new Map(PHASES.map(([key, label]) => [fold(label), key]));
const KIND_BY_LABEL = new Map(FAILURE_KINDS.map(([key, label]) => [fold(label), key]));
for (const [key] of FAILURE_KINDS) KIND_BY_LABEL.set(key, key);
for (const [key] of PHASES) PHASE_BY_LABEL.set(key, key);

/** Tên các loại lý do trượt dạng người dùng gõ (ghi trong thông báo và cách dùng). */
export const FAILURE_KIND_NAMES = Object.freeze(['hook', 'test', 'review', 'xung-dot', 'thieu-commit', 'kiem-dot-gop']);

/** Tên chặng dạng người dùng gõ (khớp thứ tự PHASES). */
export const PHASE_NAMES = Object.freeze(['thuc-hien', 'test', 'review', 'gop', 'sua-lai', 'sua-ghi-chu']);

/** Loại lý do trượt (nhận khoá tiếng Anh, tên không dấu hay có dấu) → khoá chuẩn; không có → null. */
export function normalizeFailureKind(raw) {
  return KIND_BY_LABEL.get(fold(String(raw ?? ''))) ?? null;
}

const isSeconds = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const kindLabel = (key) => FAILURE_KINDS.find(([k]) => k === key)[1];

/**
 * Kiểm và chuẩn hoá số đo đầu vào.
 * @param {{ durations?: Record<string, number>, failures?: string[], waitSeconds?: number, pausedSeconds?: number,
 *   hangs?: { count: number, seconds: number }, verifiedBy?: string, targetSeconds?: number }} input
 *   `waitSeconds` và `pausedSeconds` là thời gian chờ và tạm dừng theo yêu cầu (ghi riêng, không vào tổng thời gian làm);
 *   `hangs` là số lần và tổng số giây treo; `verifiedBy` là một dòng nói ticket được kiểm bằng gì;
 *   `targetSeconds` là mục tiêu thời gian làm mỗi ticket, chỉ dùng để quyết định có dòng "vượt mục tiêu" hay không.
 * @returns {{ ok: true, durations?: Record<string, number>, failures?: string[], waitSeconds?: number, pausedSeconds?: number,
 *   hangs?: { count: number, seconds: number }, verifiedBy?: string, targetSeconds?: number } | { ok: false, errors: string[] }}
 */
export function validateMetrics({ durations, failures, waitSeconds, pausedSeconds, hangs, verifiedBy, targetSeconds, interruptions, stuck, turns } = {}) {
  const errors = [];
  const out = {};
  if (stuck !== undefined && stuck !== null) {
    const { nudges, flags } = stuck;
    if (!Number.isInteger(nudges) || nudges < 0) errors.push(`số lần nhắc phải là số nguyên từ 0 trở lên: ${JSON.stringify(nudges)}`);
    else if (!Number.isInteger(flags) || flags < 0) errors.push(`số lần đánh dấu phải là số nguyên từ 0 trở lên: ${JSON.stringify(flags)}`);
    else if (nudges > 0 || flags > 0) out.stuck = { nudges, flags };
  }
  if (interruptions !== undefined && interruptions !== null) {
    const { seconds, count } = interruptions;
    if (!isSeconds(seconds)) errors.push(`tổng giây gián đoạn phải là số giây từ 0 trở lên: ${JSON.stringify(seconds)}`);
    else if (!Number.isInteger(count) || count < 1) errors.push(`số lần gián đoạn phải là số nguyên từ 1 trở lên: ${JSON.stringify(count)}`);
    else out.interruptions = { seconds, count };
  }
  if (turns !== undefined && turns !== null) {
    const clean = {};
    for (const [key, option] of TURN_FIELDS) {
      if (turns[key] === undefined || turns[key] === null) continue;
      if (!Number.isSafeInteger(turns[key]) || turns[key] < 0) errors.push(`số đo lượt ${option} phải là số nguyên không âm: ${JSON.stringify(turns[key])}`);
      else clean[key] = turns[key];
    }
    if (Object.keys(clean).length) out.turns = clean;
  }
  for (const [key, label, value] of [['waitSeconds', 'thời gian chờ', waitSeconds], ['pausedSeconds', 'thời gian tạm dừng', pausedSeconds]]) {
    if (value === undefined || value === null) continue;
    if (!isSeconds(value)) errors.push(`${label} phải là số giây từ 0 trở lên: ${JSON.stringify(value)}`);
    else out[key] = value;
  }
  if (hangs !== undefined && hangs !== null) {
    const { count, seconds } = hangs;
    if (!Number.isInteger(count) || count < 0) errors.push(`số lần treo phải là số nguyên từ 0 trở lên: ${JSON.stringify(count)}`);
    else if (!isSeconds(seconds)) errors.push(`tổng giây treo phải là số giây từ 0 trở lên: ${JSON.stringify(seconds)}`);
    else if (count === 0 && seconds > 0) errors.push(`không có lần treo nào thì tổng giây treo phải là 0: ${seconds}`);
    else out.hangs = { count, seconds };
  }
  if (verifiedBy !== undefined && verifiedBy !== null) {
    const line = String(verifiedBy).replace(/\s+/g, ' ').trim();
    if (line) out.verifiedBy = line;
  }
  if (targetSeconds !== undefined && targetSeconds !== null) {
    if (!isSeconds(targetSeconds) || targetSeconds === 0) errors.push(`mục tiêu phải là số giây lớn hơn 0: ${JSON.stringify(targetSeconds)}`);
    else out.targetSeconds = targetSeconds;
  }
  if (durations !== undefined && durations !== null) {
    const clean = {};
    for (const [name, value] of Object.entries(durations)) {
      if (value === undefined) continue;
      const key = PHASE_BY_LABEL.get(fold(name));
      if (!key) {
        errors.push(`chặng không có: "${name}" (hợp lệ: ${PHASE_NAMES.join(', ')})`);
      } else if (!isSeconds(value)) {
        errors.push(`thời gian chặng ${name} phải là số giây từ 0 trở lên: ${JSON.stringify(value)}`);
      } else {
        clean[key] = value;
      }
    }
    if (Object.keys(clean).length) out.durations = clean;
  }
  if (failures !== undefined && failures !== null) {
    if (!Array.isArray(failures)) {
      errors.push(`các lần trượt phải là danh sách loại lý do: ${JSON.stringify(failures)}`);
    } else {
      // Mỗi phần tử là loại (chuỗi, dạng cũ) hoặc { kind, reason } (dạng mới: loại kèm lý do một dòng).
      const kinds = [];
      const reasons = [];
      for (const raw of failures) {
        const detailed = raw !== null && typeof raw === 'object';
        const kind = normalizeFailureKind(detailed ? raw.kind : raw);
        if (!kind) {
          errors.push(`loại lý do trượt không có: "${detailed ? raw.kind : raw}" (hợp lệ: ${FAILURE_KIND_NAMES.join(', ')})`);
          continue;
        }
        if (detailed && (typeof raw.reason !== 'string' || raw.reason.trim() === '' || /[\r\n]/.test(raw.reason))) {
          errors.push(`lý do trượt phải là một dòng không rỗng: ${JSON.stringify(raw.reason)}`);
          continue;
        }
        kinds.push(kind);
        reasons.push(detailed ? raw.reason : null);
      }
      out.failures = kinds;
      if (reasons.some((r) => r !== null)) out.failureReasons = reasons;
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true, ...out };
}

/** Tổng thời gian các chặng đã có. */
export const totalSeconds = (durations) => Object.values(durations).reduce((a, b) => a + b, 0);

/**
 * Chặng dài nhất khi tổng thời gian làm lớn hơn mục tiêu; bằng hoặc dưới mục tiêu (hay không có mục tiêu,
 * không có thời gian) thì null. Chặng dài bằng nhau thì lấy chặng đứng trước theo thứ tự PHASES.
 * @returns {{ phase: string, seconds: number, total: number, target: number } | null}
 */
export function overTarget(durations, targetSeconds, sharedReviewSeconds = 0) {
  if (!durations || !Object.keys(durations).length || !(targetSeconds > 0)) return null;
  // Phần review cả lô chia đều cho ticket cộng vào tổng khi so với mục tiêu (không phải một chặng của ticket).
  const total = totalSeconds(durations) + sharedReviewSeconds;
  if (!(total > targetSeconds)) return null;
  let longest = null;
  for (const [key] of PHASES) {
    const seconds = durations[key];
    if (seconds !== undefined && (longest === null || seconds > longest.seconds)) longest = { phase: key, seconds };
  }
  return { ...longest, total, target: targetSeconds };
}

const phaseLabel = (key) => PHASES.find(([k]) => k === key)[1];

/**
 * Các dòng của mục kết quả cho số đo đã chuẩn hoá (rỗng nếu không có gì để ghi).
 * Mỗi dòng là một dòng; không có ký tự xuống dòng. Thứ tự: thời gian, các lần trượt, chờ và tạm dừng,
 * sự cố treo, vượt mục tiêu (chỉ khi tổng thời gian làm lớn hơn `targetSeconds`), được kiểm bằng.
 */
export function formatMetricLines({ durations, failures, failureReasons, waitSeconds, pausedSeconds, hangs, verifiedBy, targetSeconds, interruptions, stuck, turns } = {}) {
  const out = [];
  if (durations && Object.keys(durations).length) {
    const parts = PHASES.filter(([key]) => durations[key] !== undefined).map(([key, label]) => `${label} ${durations[key]}`);
    parts.push(`tổng ${totalSeconds(durations)}`);
    out.push(`- ${TIMING_LABEL}: ${parts.join(', ')}`);
  }
  if (failures) {
    const item = (kind, i) => (failureReasons?.[i] ? `${kindLabel(kind)} (${failureReasons[i]})` : kindLabel(kind));
    out.push(`- ${FAILURES_LABEL}: ${failures.length ? failures.map(item).join(', ') : NO_FAILURES}`);
  }
  const idle = [];
  if (waitSeconds !== undefined) idle.push(`chờ ${waitSeconds}`);
  if (pausedSeconds !== undefined) idle.push(`tạm dừng ${pausedSeconds}`);
  if (idle.length) out.push(`- ${IDLE_LABEL}: ${idle.join(', ')}`);
  if (interruptions && interruptions.seconds > 0) out.push(`- ${INTERRUPTIONS_LABEL}: ${interruptions.seconds}, ${interruptions.count} lần`);
  if (hangs) out.push(`- ${HANGS_LABEL}: ${hangs.count} lần, tổng ${hangs.seconds} giây`);
  if (stuck && (stuck.nudges > 0 || stuck.flags > 0)) out.push(`- ${STUCK_LABEL}: ${stuck.nudges} lần nhắc, ${stuck.flags} lần đánh dấu`);
  const over = overTarget(durations, targetSeconds);
  if (over) out.push(`- ${OVER_TARGET_LABEL}: chặng dài nhất ${phaseLabel(over.phase)} ${over.seconds}, tổng ${over.total}, mục tiêu ${over.target}`);
  if (verifiedBy) out.push(`- ${VERIFIED_LABEL}: ${verifiedBy}`);
  // Có ít nhất một số thì ghi đủ sáu; số không có lần ghi nào hiện "chưa có".
  if (turns && TURN_FIELDS.some(([key]) => turns[key] !== undefined && turns[key] !== null)) {
    out.push(`- ${TURNS_LABEL}: ${TURN_FIELDS.map(([key, , name]) => `${name} ${turns[key] ?? NO_TURN_VALUE}`).join(', ')}`);
  }
  return out;
}

const ITEM = /^ {0,3}[-*+]\s+(.*?)\s*:\s*(.*?)\s*$/;
const NUMBER = /^\d+(?:\.\d+)?$/;

/**
 * Đọc số đo từ nội dung một tệp ticket.
 * @param {string} text
 * @returns {{ timing: ({ implement?: number, test?: number, review?: number, merge?: number, fix?: number, total: number }) | null,
 *             failures: string[] | null }}
 *   `timing` null khi không có dòng thời gian đọc được; `failures` null khi không có dòng trượt.
 *   Phần không đọc được (chặng lạ, số sai, loại lạ) bị bỏ qua, không báo lỗi.
 */
export function readMetrics(text) {
  const empty = { timing: null, failures: null };
  const section = findResultSection(text);
  if (!section) return empty;
  const lines = splitLines(text).slice(section.start + 1, section.end);
  let timing = null;
  let failures = null;
  for (const line of lines) {
    const m = ITEM.exec(line);
    if (!m) continue;
    const label = foldLabel(m[1]);
    if (label === foldLabel(TIMING_LABEL) && timing === null) {
      const found = {};
      let total;
      for (const part of m[2].split(',')) {
        const p = /^(.*?)\s+(\S+)$/.exec(part.trim());
        if (!p || !NUMBER.test(p[2])) continue;
        const name = fold(p[1]);
        if (name === 'tong' || name === 'total') total = Number(p[2]);
        else if (PHASE_BY_LABEL.has(name)) found[PHASE_BY_LABEL.get(name)] = Number(p[2]);
      }
      if (Object.keys(found).length) timing = { ...found, total: total ?? totalSeconds(found) };
    } else if (label === foldLabel(FAILURES_LABEL) && failures === null) {
      const detailed = parseDetailedFailures(m[2]);
      if (detailed) failures = detailed.map((f) => f.kind);
      else {
        failures = [];
        for (const part of m[2].split(',')) {
          const kind = normalizeFailureKind(part.trim());
          if (kind) failures.push(kind);
        }
      }
    }
  }
  return { timing, failures };
}

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Nhãn và khoá loại trượt, dài trước để "kiểm đợt gộp" không bị khớp thiếu.
const KIND_ALTERNATION = FAILURE_KINDS.flatMap(([key, label]) => [label, key])
  .sort((a, b) => b.length - a.length)
  .map(escapeRegex)
  .join('|');

/**
 * Đọc dạng mới của giá trị dòng các lần trượt: "loại (lý do), loại (lý do)". Lý do chạy tới dấu ")" đầu tiên mà sau nó là hết dòng
 * hoặc ", <loại> (" (lý do có dấu ngoặc và dấu phẩy vẫn đọc đúng, trừ khi chứa nguyên chuỗi "), <loại> (").
 * Không đúng dạng (kể cả dạng cũ "hook, test" và "không có") thì null.
 * @returns {{ kind: string, reason: string }[] | null}
 */
function parseDetailedFailures(value) {
  const text = value.trim();
  const item = new RegExp(`(${KIND_ALTERNATION}) \\((.*?)\\)(?=$|, (?:${KIND_ALTERNATION}) \\()`, 'iuy');
  const out = [];
  let at = 0;
  while (at < text.length) {
    item.lastIndex = at;
    const m = item.exec(text);
    if (!m) return null;
    out.push({ kind: normalizeFailureKind(m[1]), reason: m[2] });
    at = item.lastIndex;
    if (at < text.length) at += 2; // bỏ ", " giữa hai lần trượt
  }
  return out.length ? out : null;
}

/**
 * Đọc loại kèm lý do của từng lần trượt từ nội dung một tệp ticket: danh sách { kind, reason }, `reason` là null khi mục kết quả
 * dạng cũ chỉ có loại (hiển thị "không có lý do"). Không có dòng các lần trượt thì null; "không có" thì danh sách rỗng.
 * @param {string} text
 * @returns {{ kind: string, reason: string | null }[] | null}
 */
export function readFailureReasons(text) {
  const section = findResultSection(text);
  if (!section) return null;
  for (const line of splitLines(text).slice(section.start + 1, section.end)) {
    const m = ITEM.exec(line);
    if (!m || foldLabel(m[1]) !== foldLabel(FAILURES_LABEL)) continue;
    const detailed = parseDetailedFailures(m[2]);
    if (detailed) return detailed;
    const out = [];
    for (const part of m[2].split(',')) {
      const kind = normalizeFailureKind(part.trim());
      if (kind) out.push({ kind, reason: null });
    }
    return out;
  }
  return null;
}

/**
 * Đọc dòng gián đoạn của mục kết quả: { seconds, count } (count là null khi dòng chỉ có số giây); không có dòng hay không đọc được thì null.
 * @param {string} text
 */
export function readInterruptions(text) {
  const section = findResultSection(text);
  if (!section) return null;
  for (const line of splitLines(text).slice(section.start + 1, section.end)) {
    const m = ITEM.exec(line);
    if (!m || foldLabel(m[1]) !== foldLabel(INTERRUPTIONS_LABEL)) continue;
    const p = /^(\d+(?:\.\d+)?)(?:, (\d+) lan)?$/.exec(foldLabel(m[2]));
    return p ? { seconds: Number(p[1]), count: p[2] === undefined ? null : Number(p[2]) } : null;
  }
  return null;
}

/**
 * Đọc các số đo thêm từ nội dung một tệp ticket (tách khỏi `readMetrics` để dạng trả về của hàm đó giữ nguyên).
 * Mỗi giá trị là null khi tệp không có dòng tương ứng (ticket của lô cũ): rỗng, không phải 0 và không phải lỗi.
 * Phần không đọc được (số sai, tên lạ) bị bỏ qua.
 * @param {string} text
 * @returns {{ waitSeconds: number | null, pausedSeconds: number | null, hangs: { count: number, seconds: number } | null,
 *   overTarget: { phase: string, seconds: number, total: number, target: number } | null, verifiedBy: string | null }}
 */
export function readExtraMetrics(text) {
  const out = { waitSeconds: null, pausedSeconds: null, hangs: null, overTarget: null, verifiedBy: null };
  const section = findResultSection(text);
  if (!section) return out;
  const seen = new Set();
  for (const line of splitLines(text).slice(section.start + 1, section.end)) {
    const m = ITEM.exec(line);
    if (!m) continue;
    const label = foldLabel(m[1]);
    if (seen.has(label)) continue;
    if (label === foldLabel(VERIFIED_LABEL)) {
      seen.add(label);
      if (m[2]) out.verifiedBy = m[2];
    } else if (label === foldLabel(IDLE_LABEL)) {
      seen.add(label);
      for (const [name, n] of namedNumbers(m[2])) {
        if (name === 'cho') out.waitSeconds = n;
        else if (name === 'tam-dung') out.pausedSeconds = n;
      }
    } else if (label === foldLabel(HANGS_LABEL)) {
      seen.add(label);
      const h = /^(\d+) lan, tong (\d+(?:\.\d+)?) giay$/.exec(foldLabel(m[2]));
      if (h) out.hangs = { count: Number(h[1]), seconds: Number(h[2]) };
    } else if (label === foldLabel(OVER_TARGET_LABEL)) {
      seen.add(label);
      const found = {};
      for (const [name, n] of namedNumbers(m[2])) {
        const p = /^chang-dai-nhat-(.+)$/.exec(name);
        if (p && PHASE_BY_LABEL.has(p[1])) {
          found.phase = PHASE_BY_LABEL.get(p[1]);
          found.seconds = n;
        } else if (name === 'tong') found.total = n;
        else if (name === 'muc-tieu') found.target = n;
      }
      if (['phase', 'seconds', 'total', 'target'].every((k) => found[k] !== undefined)) out.overTarget = found;
    }
  }
  return out;
}

/**
 * Đọc dòng số đo lượt agent của mục kết quả: { toolCalls, tokens, commits, hookSeconds, testRuns, typecheckRuns }, mỗi số là null khi mục không có dòng đó
 * hay số đó "chưa có" (mục kết quả của lô cũ: cả bốn là null, không lỗi). Phần không đọc được bị bỏ qua.
 * @param {string} text
 */
export function readTurnMetrics(text) {
  const out = Object.fromEntries(TURN_FIELDS.map(([key]) => [key, null]));
  const section = findResultSection(text);
  if (!section) return out;
  for (const line of splitLines(text).slice(section.start + 1, section.end)) {
    const m = ITEM.exec(line);
    if (!m || foldLabel(m[1]) !== foldLabel(TURNS_LABEL)) continue;
    for (const [name, n] of namedNumbers(m[2])) {
      const field = TURN_FIELDS.find(([, , label]) => fold(label) === name);
      if (field && Number.isSafeInteger(n)) out[field[0]] = n;
    }
    break;
  }
  return out;
}

/** Các phần "tên số" cách nhau dấu phẩy thành [tên đã so khớp, số]; phần không đúng dạng bị bỏ. */
function namedNumbers(value) {
  const out = [];
  for (const part of value.split(',')) {
    const p = /^(.*?)\s+(\S+)$/.exec(part.trim());
    if (p && NUMBER.test(p[2])) out.push([fold(p[1]), Number(p[2])]);
  }
  return out;
}

const round2 = (x) => Math.round(x * 100) / 100;

function median(values) {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * Tổng hợp số đo của lô. Chỉ tính ticket đã xong (đạt hoặc hỏng); ticket đã xong mà không có số đo nào
 * bị bỏ ra khỏi mọi phép tính và nằm trong `unmeasured`.
 * - Thời gian trung bình / trung vị: theo tổng thời gian mỗi ticket, trên ticket có thời gian.
 * - Đạt ngay lượt đầu: ticket đạt không có lần trượt nào (không ghi lần trượt thì tính là không trượt),
 *   trên ticket có số đo; tỉ lệ là phân số 0..1.
 * @param {{ number: number | null, file?: string, status: string | null, metrics: ReturnType<typeof readMetrics> }[]} entries
 */
export function aggregateMetrics(entries) {
  const finished = entries.filter((e) => e.status === 'dat' || e.status === 'hong');
  const measured = finished.filter((e) => e.metrics.timing || e.metrics.failures);
  const unmeasured = finished.filter((e) => !(e.metrics.timing || e.metrics.failures)).map((e) => e.number);
  const totals = measured.filter((e) => e.metrics.timing).map((e) => e.metrics.timing.total);
  const failuresByKind = Object.fromEntries(FAILURE_KINDS.map(([key]) => [key, 0]));
  // Mỗi cặp (loại, lý do) một mục, kèm các ticket có lần trượt đó; lý do null là lần trượt của lô cũ không ghi lý do.
  const reasonGroups = new Map();
  let firstPass = 0;
  for (const e of measured) {
    const fails = e.metrics.failures ?? [];
    for (const kind of fails) failuresByKind[kind]++;
    if (e.status === 'dat' && fails.length === 0) firstPass++;
    const detailed = e.reasons ?? fails.map((kind) => ({ kind, reason: null }));
    for (const { kind, reason } of detailed) {
      const key = JSON.stringify([kind, reason]);
      const group = reasonGroups.get(key) ?? { kind, reason, tickets: [] };
      if (!group.tickets.includes(e.number)) group.tickets.push(e.number);
      reasonGroups.set(key, group);
    }
  }
  const kindOrder = new Map(FAILURE_KINDS.map(([key], i) => [key, i]));
  // sort ổn định: cùng loại giữ thứ tự gặp đầu tiên.
  const failureReasons = [...reasonGroups.values()].sort((a, b) => kindOrder.get(a.kind) - kindOrder.get(b.kind));
  return {
    finished: finished.length,
    measured: measured.length,
    unmeasured,
    timed: totals.length,
    meanSeconds: totals.length ? round2(totals.reduce((a, b) => a + b, 0) / totals.length) : null,
    medianSeconds: totals.length ? round2(median(totals)) : null,
    firstPass,
    firstPassRate: measured.length ? round2(firstPass / measured.length) : null,
    failuresByKind,
    failureTotal: Object.values(failuresByKind).reduce((a, b) => a + b, 0),
    failureReasons,
  };
}

/**
 * Số đo của từng ticket trong lô đã đọc (`readBatch`) cộng tên tệp nội dung.
 * `metrics` là số đo cũ (`readMetrics`); `extra` là số đo thêm (`readExtraMetrics`, null khi không có dòng);
 * `reasons` là loại kèm lý do từng lần trượt (`readFailureReasons`, lý do null ở lô cũ; null khi không có dòng các lần trượt).
 */
export function batchMetrics(tickets, files) {
  const contentByName = new Map(files.map((f) => [f.name, f.content]));
  return tickets.map((t) => {
    const content = contentByName.get(t.file) ?? '';
    return {
      number: t.number,
      file: t.file,
      status: t.status,
      fixSource: t.fixSource ?? null,
      metrics: readMetrics(content),
      extra: readExtraMetrics(content),
      turns: readTurnMetrics(content),
      reasons: readFailureReasons(content),
    };
  });
}

/**
 * Tổng hợp ở mức cả lô, ngoài phần của `aggregateMetrics` (phần đó giữ nguyên). Chỉ tính ticket đã xong (đạt hoặc hỏng).
 * - `batchSeconds`: mốc kết thúc trừ mốc bắt đầu theo đồng hồ; null nếu thiếu một mốc.
 * - `workSeconds`, `waitSeconds`, `pausedSeconds`: cộng trên ticket đã xong có giá trị tương ứng (làm là tổng các chặng,
 *   không gồm chờ và tạm dừng); null (không phải 0) khi không ticket nào có. Ticket thiếu giá trị bỏ qua và liệt kê ở
 *   `workMissing`, `waitMissing`, `pausedMissing`.
 * - `fullChecks`, `fullCheckSeconds`: các lượt kiểm đầy đủ ghi ở mốc lô và tổng thời gian của chúng (null khi chưa ghi lượt nào);
 *   không bao giờ cộng vào ticket nào.
 * - `overTarget`, `overTargetCount`: ticket đã xong có dòng "Vượt mục tiêu" kèm chặng dài nhất của nó. Số ticket là null
 *   (không có) khi lô không có bất kỳ số đo mới nào (không mốc lô, không ticket nào có dòng số đo thêm): lô cũ không
 *   cho biết ticket nào vượt, nên không được báo 0.
 * - `interruptionSeconds`, `interruptionCount`: tổng giây và số lần cả lô bị ngắt, đọc từ các khoảng gián đoạn của tệp số đo
 *   (mỗi khoảng là một lần ngắt của cả lô, không đếm lại theo từng ticket). Không có tệp số đo hay lô không bị ngắt lần nào thì cả
 *   hai là null (không có, không phải 0). Gián đoạn không nằm trong phần làm, chờ hay tạm dừng.
 * @param {{ number: number | null, status: string | null, metrics: ReturnType<typeof readMetrics>, extra?: ReturnType<typeof readExtraMetrics> }[]} entries
 * @param {{ startedAt?: number, finishedAt?: number, fullChecks?: { seconds: number, result: string }[] } | null} [marks] mốc của lô, null nếu không có
 * @param {{ interruptions?: { start: number, end: number }[] } | null} [timeline] tệp số đo đã chuẩn hoá, null nếu không có
 */
export function aggregateBatch(entries, marks = null, timeline = null, targetSeconds = null) {
  const finished = entries.filter((e) => e.status === 'dat' || e.status === 'hong');
  const extraOf = (e) => e.extra ?? readExtraMetrics('');
  const sum = (values) => (values.length ? round2(values.reduce((a, b) => a + b, 0)) : null);
  const missing = (pick) => finished.filter((e) => pick(e) === null || pick(e) === undefined).map((e) => e.number);
  const work = (e) => e.metrics.timing?.total ?? null;
  const wait = (e) => extraOf(e).waitSeconds;
  const paused = (e) => extraOf(e).pausedSeconds;
  const has = (pick) => finished.map(pick).filter((v) => v !== null && v !== undefined);
  const fullChecks = marks?.fullChecks ?? [];
  const over = finished.filter((e) => extraOf(e).overTarget).map((e) => ({ number: e.number, ...extraOf(e).overTarget }));
  const anyNew =
    marks !== null ||
    finished.some((e) => {
      const x = extraOf(e);
      return x.waitSeconds !== null || x.pausedSeconds !== null || x.hangs !== null || x.overTarget !== null || x.verifiedBy !== null;
    });
  const started = marks?.startedAt;
  // Mốc lô xanh thắng; lô cũ chỉ có mốc gộp ticket cuối thì tính tới mốc đó (ghi rõ) và không so với đích.
  const green = marks?.greenAt;
  const ended = green !== undefined ? green : marks?.finishedAt;
  const batchBasis = started === undefined || ended === undefined ? null : green !== undefined ? 'lo-xanh' : 'gop-cuoi';
  // Chỉ trừ khoảng nghỉ đã khép (kết thúc không muộn hơn mốc xanh hiện tại); khoảng đang treo (lô mở lại, chưa xanh lần nữa) bỏ qua.
  const greenGaps = batchBasis === 'lo-xanh' ? (marks?.greenGaps ?? []).filter((g) => g.end <= green) : [];
  const greenGapSeconds = greenGaps.reduce((total, g) => total + (g.end - g.start), 0);
  const batchSeconds = batchBasis === null ? null : round2(ended - started - greenGapSeconds);
  const target = Number.isFinite(targetSeconds) ? targetSeconds : null;
  const judged = batchBasis === 'lo-xanh' && target !== null;
  const reviews = marks?.reviews ?? [];
  const queueWaits = marks?.queueWaits ?? [];
  const turnTotals = aggregateTurns(entries);
  const totalWork = sum(has(work));
  const gaps = timeline?.interruptions?.length ? timeline.interruptions : null;
  return {
    batchBasis,
    targetSeconds: target,
    withinTarget: judged ? batchSeconds <= target : null,
    overTargetSeconds: judged ? round2(Math.max(0, batchSeconds - target)) : null,
    reviewCount: reviews.length,
    reviewSeconds: sum(reviews.map((r) => r.seconds)),
    // Chờ hàng đợi lệnh nặng toàn máy: ghi ở mốc lô, không thuộc ticket nào; chưa ghi lần nào thì null (không có), không phải 0.
    queueWaitCount: queueWaits.length,
    queueWaitSeconds: sum(queueWaits),
    hookSeconds: turnTotals.hookSeconds.total,
    commitCount: turnTotals.commits.total,
    // Ticket chạy cùng lúc: tổng thời gian làm lớn hơn thời gian lô, hai số là hai thứ khác nhau.
    parallel: totalWork !== null && batchSeconds !== null && totalWork > batchSeconds,
    interruptionSeconds: gaps ? round2(gaps.reduce((total, g) => total + (g.end - g.start), 0)) : null,
    interruptionCount: gaps ? gaps.length : null,
    batchSeconds,
    // Chỉ có hai khoá này khi lô đã được mở lại sau một lần xanh; lô không có khoảng nghỉ giữ nguyên dạng cũ.
    ...(greenGaps.length ? { greenGapSeconds: round2(greenGapSeconds), greenGapCount: greenGaps.length } : {}),
    workSeconds: sum(has(work)),
    waitSeconds: sum(has(wait)),
    pausedSeconds: sum(has(paused)),
    workMissing: missing(work),
    waitMissing: missing(wait),
    pausedMissing: missing(paused),
    fullChecks: fullChecks.map((c) => ({ seconds: c.seconds, result: c.result })),
    fullCheckSeconds: sum(fullChecks.map((c) => c.seconds)),
    overTargetCount: anyNew ? over.length : null,
    overTarget: over,
  };
}

/**
 * Tổng hợp số đo lượt agent của lô, tách khỏi `aggregateBatch` (dạng trả về của hàm đó giữ nguyên). Chỉ tính ticket đã xong (đạt hoặc hỏng)
 * có số đó (`entries[i].turns` của `batchMetrics`; thiếu thì coi như chưa có): mỗi số là { count, median, total }; không ticket nào có số
 * thì count 0 và median, total null (chưa có, không phải 0). Số nguyên giữ nguyên, trung vị làm tròn hai chữ số thập phân.
 */
export function aggregateTurns(entries) {
  const finished = entries.filter((e) => e.status === 'dat' || e.status === 'hong');
  return Object.fromEntries(
    TURN_FIELDS.map(([key]) => {
      const values = finished.map((e) => e.turns?.[key]).filter((v) => v !== null && v !== undefined);
      return [key, { count: values.length, median: values.length ? round2(median(values)) : null, total: values.length ? values.reduce((a, b) => a + b, 0) : null }];
    }),
  );
}

/** Số in cho người đọc: từ 1.000 trở lên phần nguyên có dấu chấm ngăn hàng nghìn, phần lẻ giữ dấu chấm thập phân; số dưới 1.000 và giá trị không phải số hữu hạn giữ nguyên. Chỉ dùng cho đầu ra chữ, không dùng cho JSON hay tệp ticket. */
export function formatCount(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return String(n);
  const [int, frac] = String(Math.abs(n)).split('.');
  if (!/^\d+$/.test(int) || int.length < 4) return String(n);
  return `${n < 0 ? '-' : ''}${int.replace(/\B(?=(\d{3})+$)/g, '.')}${frac === undefined ? '' : `.${frac}`}`;
}

// Số đo lượt in có dấu ngăn: lượt gọi công cụ, token, giây hook (số commit và số lần chạy lệnh nặng giữ nguyên).
const TURN_FIELD_PRINT = new Set(['toolCalls', 'tokens', 'hookSeconds']);

/** In phần tổng hợp số đo lượt agent (kết quả `aggregateTurns`): mỗi số một dòng, in không làm tròn; chưa ticket nào có số thì "chưa có". */
export function formatTurnsSummary(turns) {
  return TURN_FIELDS.map(([key, , name]) => {
    const t = turns?.[key];
    return t && t.count > 0 ? `Số đo lượt agent, ${name}: trung vị ${TURN_FIELD_PRINT.has(key) ? formatCount(t.median) : t.median}, tổng ${TURN_FIELD_PRINT.has(key) ? formatCount(t.total) : t.total} (${t.count} ticket có số).` : `Số đo lượt agent, ${name}: chưa có.`;
  }).join('\n');
}

/**
 * Thời gian review cả lô chia đều cho mỗi ticket cho agent (giây, làm tròn hai chữ số): tổng các lượt review cả lô chia số ticket
 * cho agent. Không có lượt nào hay không có ticket cho agent thì 0 (không chia cho 0).
 * @param {{ seconds: number }[] | null | undefined} reviews
 */
export function reviewSharePerTicket(reviews, agentCount) {
  const total = (reviews ?? []).reduce((a, r) => a + r.seconds, 0);
  return total > 0 && agentCount > 0 ? round2(total / agentCount) : 0;
}

/**
 * Tỉ lệ hook của lô: tổng giây hook đã ghi của các ticket đã xong chia tổng giây chặng thực hiện của các ticket đã xong có thời gian.
 * Thiếu một trong hai tổng hay tổng giây thực hiện bằng 0 thì `rate` là null (chưa có, không chia cho 0) và không gợi ý.
 * @param {ReturnType<typeof batchMetrics>} entries
 * @returns {{ hookSeconds: number | null, implementSeconds: number | null, rate: number | null, suggest: boolean }}
 */
export function hookShare(entries) {
  const finished = entries.filter((e) => e.status === 'dat' || e.status === 'hong');
  const sum = (values) => (values.length ? values.reduce((a, b) => a + b, 0) : null);
  const hookSeconds = sum(finished.map((e) => e.turns?.hookSeconds).filter((v) => v !== null && v !== undefined));
  const implementSeconds = sum(finished.map((e) => e.metrics?.timing?.implement).filter((v) => v !== null && v !== undefined));
  const ok = hookSeconds !== null && implementSeconds !== null && implementSeconds > 0;
  return {
    hookSeconds,
    implementSeconds,
    rate: ok ? hookSeconds / implementSeconds : null,
    // Từ 20% trở lên, tính cả đúng 20%: so bằng số nguyên để 1000/5000 không lệch vì số thực.
    suggest: ok && hookSeconds * 5 >= implementSeconds,
  };
}

/** Phần trăm một chữ số thập phân, dấu phẩy thập phân (0,2062 thành "20,6%"). */
export const formatPercent = (rate) => `${(Math.round(rate * 1000) / 10).toFixed(1).replace('.', ',')}%`;

/**
 * Số đo làm lại của lô, tách khỏi `aggregateBatch` (dạng trả về của hàm đó giữ nguyên). `entries` là kết quả `batchMetrics`.
 * - Ticket cho agent: mọi ticket trừ ticket cần người; ticket sửa là ticket có `fixSource`; đếm theo từng nguồn.
 * - Giây làm lại: chặng sửa lại của ticket không phải ticket sửa, cộng tổng thời gian của ticket sửa (chỉ ticket đã xong có thời gian);
 *   null khi chưa ticket nào có thời gian. Tỉ lệ = giây làm lại / phần làm (tổng thời gian các ticket đó), null khi phần làm là 0 hay chưa có.
 * - Hook mỗi commit: giây hook chia số commit của từng ticket đã xong có đủ hai số và commit lớn hơn 0; trung vị so với mục tiêu ticket
 *   (chỉ để in, không còn quyết định gợi ý).
 * - Gợi ý cổng nhẹ: tỉ lệ hook của lô (tổng giây hook chia tổng giây chặng thực hiện của các ticket đã xong, xem `hookShare`) từ 0,20 trở lên
 *   (tính cả đúng 0,20) mà repo chưa khai cổng nhẹ; thiếu một trong hai tổng hay giây thực hiện bằng 0 thì không gợi ý.
 * - Review cả lô chia đều: phần mỗi ticket nhận khi so với mục tiêu; `ticketsOver` là ticket đã xong vượt mục tiêu khi cộng phần đó.
 * @param {ReturnType<typeof batchMetrics>} entries
 * @param {{ targetSeconds: number, lightCommitGate?: boolean, reviews?: { seconds: number }[] }} options
 */
export function aggregateRework(entries, { targetSeconds, lightCommitGate = false, reviews = [] }) {
  const agent = entries.filter((e) => e.status !== 'can-nguoi');
  const fixes = agent.filter((e) => e.fixSource);
  const bySource = Object.fromEntries(FIX_SOURCES.map(([key]) => [key, fixes.filter((e) => e.fixSource === key).length]));
  const finished = entries.filter((e) => (e.status === 'dat' || e.status === 'hong') && e.metrics.timing);
  const workSeconds = finished.length ? finished.reduce((a, e) => a + e.metrics.timing.total, 0) : null;
  const reworkSeconds = finished.length ? finished.reduce((a, e) => a + (e.fixSource ? e.metrics.timing.total : (e.metrics.timing.fix ?? 0)), 0) : null;
  const perCommit = entries
    .filter((e) => (e.status === 'dat' || e.status === 'hong') && e.turns?.hookSeconds != null && e.turns?.commits > 0)
    .map((e) => e.turns.hookSeconds / e.turns.commits);
  const medianPerCommit = perCommit.length ? round2(median(perCommit)) : null;
  const hookOver = medianPerCommit !== null && medianPerCommit > targetSeconds;
  const share = hookShare(entries);
  const reviewShare = reviewSharePerTicket(reviews, agent.length);
  const ticketsOver = [];
  for (const e of finished) {
    const { total, ...phases } = e.metrics.timing;
    const over = overTarget(phases, targetSeconds, reviewShare);
    if (over) ticketsOver.push({ number: e.number, total: round2(over.total), target: targetSeconds });
  }
  return {
    agentCount: agent.length,
    fixCount: fixes.length,
    bySource,
    workSeconds,
    reworkSeconds,
    reworkRate: reworkSeconds !== null && workSeconds > 0 ? round2(reworkSeconds / workSeconds) : null,
    hook: {
      count: perCommit.length,
      medianPerCommit,
      targetSeconds,
      overTarget: hookOver,
      hookSeconds: share.hookSeconds,
      implementSeconds: share.implementSeconds,
      hookRate: share.rate,
      suggestLightGate: share.suggest && lightCommitGate !== true,
    },
    reviewSharePerTicket: reviewShare,
    ticketsOver,
  };
}

/** In phần số đo làm lại (kết quả `aggregateRework`): số không có hiện là "chưa có". */
export function formatReworkSummary(r) {
  const out = [
    `Ticket sửa: ${r.fixCount}/${r.agentCount}; theo nguồn: ${FIX_SOURCES.map(([key, label]) => `${label} ${r.bySource[key]}`).join(', ')}.`,
  ];
  if (r.reworkSeconds === null) out.push('Giây làm lại: chưa có.');
  else if (r.reworkRate === null) out.push(`Giây làm lại: ${formatCount(r.reworkSeconds)} giây (tỉ lệ trên phần làm: chưa có).`);
  else out.push(`Giây làm lại: ${formatCount(r.reworkSeconds)} giây (${Math.round(r.reworkRate * 100)}% phần làm của lô).`);
  if (r.hook.medianPerCommit === null) out.push('Hook mỗi commit: chưa có.');
  else {
    out.push(
      `Hook mỗi commit: trung vị ${formatCount(r.hook.medianPerCommit)} giây, mục tiêu ticket ${formatCount(r.hook.targetSeconds)} giây` +
        ` (${r.hook.overTarget ? 'dài hơn mục tiêu' : 'không dài hơn mục tiêu'}; ${r.hook.count} ticket có đủ số).`,
    );
  }
  out.push(
    `Hook của lô: tổng ${r.hook.hookSeconds == null ? 'chưa có' : `${formatCount(r.hook.hookSeconds)} giây`}, ` +
      `${r.hook.hookRate == null ? 'chưa có' : formatPercent(r.hook.hookRate)} thời gian thực hiện.`,
  );
  if (r.hook.suggestLightGate) out.push('Gợi ý: bật cổng commit nhẹ (repo.lightCommitGate) để hook không chạy test và typecheck ở mỗi commit.');
  if (r.reviewSharePerTicket > 0) {
    out.push(
      `Review cả lô chia đều: ${formatCount(r.reviewSharePerTicket)} giây mỗi ticket cho agent khi so với mục tiêu; ` +
        (r.ticketsOver.length ? `vượt mục tiêu: ${r.ticketsOver.map((o) => `${numberLabel(o.number)} (${formatCount(o.total)}/${formatCount(o.target)})`).join(', ')}.` : 'không ticket nào vượt.'),
    );
  }
  return out.join('\n');
}

/**
 * Khối "lệnh nặng" của tổng hợp lô (khoá `heavy`): số lần commit đi qua hook nặng, số lần agent chạy lệnh test và typecheck, số lượt kiểm
 * đầy đủ, tổng giây hook và tỉ lệ hook. Số chưa có là null (không phải 0).
 * - `hookCommits`: tổng số commit đã ghi (ticket đã xong) khi repo có hook, `hookChecks` không trống và cờ cổng nhẹ tắt; 0 khi cờ bật hoặc
 *   hook không có lệnh nặng; null khi hook nặng chạy mà chưa ticket nào ghi số commit.
 * - `agentTestRuns`, `agentTypecheckRuns`: tổng các lượt ghi của ticket đã xong; null khi chưa ticket nào có số.
 * - `fullChecks`: số lượt kiểm đầy đủ ở tệp mốc lô; null khi lô không có tệp mốc.
 * @param {ReturnType<typeof batchMetrics>} entries
 * @param {{ commitHook?: boolean, hookChecks?: string[], lightCommitGate?: boolean, marks?: { fullChecks?: unknown[] } | null }} [options]
 */
export function aggregateHeavy(entries, { commitHook = false, hookChecks = [], lightCommitGate = false, marks = null } = {}) {
  const turns = aggregateTurns(entries);
  const share = hookShare(entries);
  const heavyHook = commitHook === true && Array.isArray(hookChecks) && hookChecks.length > 0 && lightCommitGate !== true;
  return {
    hookCommits: heavyHook ? turns.commits.total : 0,
    agentTestRuns: turns.testRuns.total,
    agentTypecheckRuns: turns.typecheckRuns.total,
    fullChecks: marks ? (marks.fullChecks ?? []).length : null,
    hookSeconds: share.hookSeconds,
    hookRate: share.rate,
  };
}

/** In khối lệnh nặng (kết quả `aggregateHeavy`): mỗi số một mục, số chưa có hiện là "chưa có". */
export function formatHeavySummary(h) {
  const n = (v, unit = '') => (v === null || v === undefined ? 'chưa có' : `${formatCount(v)}${unit}`);
  return (
    `Lệnh nặng của lô: commit qua hook nặng ${n(h.hookCommits)}; agent chạy test ${n(h.agentTestRuns)} lần, typecheck ${n(h.agentTypecheckRuns)} lần; ` +
    `lượt kiểm đầy đủ ${n(h.fullChecks)}; tổng giây hook ${n(h.hookSeconds)}; tỉ lệ hook ${h.hookRate === null || h.hookRate === undefined ? 'chưa có' : formatPercent(h.hookRate)}.`
  );
}

const numberLabel = (n) =>(n === null ? '??' : String(n).padStart(2, '0'));

/** In phần tổng hợp cả lô (kết quả `aggregateBatch`) cho người đọc; số không có hiện là "không có", không phải 0. */
export function formatBatchSummary(b) {
  const secs = (v) => (v === null ? 'không có' : `${formatCount(v)} giây`);
  const out = [
    `Tổng thời gian lô (theo đồng hồ): ${secs(b.batchSeconds)}.`,
    `Phần làm: ${secs(b.workSeconds)}; phần chờ: ${secs(b.waitSeconds)}; phần tạm dừng: ${secs(b.pausedSeconds)}.`,
  ];
  if (b.greenGapCount) out.push(`Khoảng nghỉ sau xanh: ${formatCount(b.greenGapSeconds)} giây trong ${b.greenGapCount} lần (đã trừ khỏi tổng thời gian lô).`);
  if (b.batchBasis === 'gop-cuoi') out.push('Thời gian lô tính tới mốc gộp ticket cuối (lô chưa có mốc lô xanh).');
  if (b.targetSeconds === null || b.targetSeconds === undefined) {
    out.push('Đích thời gian lô: không có.');
  } else if (b.withinTarget === null || b.withinTarget === undefined) {
    out.push(`Đích thời gian lô: ${formatCount(b.targetSeconds)} giây; kết quả so với đích: không có (chưa có mốc lô xanh).`);
  } else {
    out.push(
      `Đích thời gian lô: ${formatCount(b.targetSeconds)} giây; kết quả: ` + (b.withinTarget ? 'đạt đích.' : `vượt đích ${formatCount(b.overTargetSeconds)} giây.`),
    );
  }
  if (b.parallel) {
    out.push(
      `Phần làm của các ticket (${formatCount(b.workSeconds)} giây) lớn hơn thời gian lô (${formatCount(b.batchSeconds)} giây): hai số khác nhau vì các ticket chạy cùng lúc.`,
    );
  }
  out.push(b.reviewCount ? `Review cả lô: ${b.reviewCount} lượt, tổng ${formatCount(b.reviewSeconds)} giây (không tính vào ticket nào).` : 'Review cả lô: không có.');
  out.push(
    b.queueWaitCount ? `Chờ hàng đợi lệnh nặng: ${b.queueWaitCount} lần, tổng ${formatCount(b.queueWaitSeconds)} giây (không tính vào ticket nào).` : 'Chờ hàng đợi lệnh nặng: không có.',
  );
  out.push(
    `Tổng giây hook của lô: ${secs(b.hookSeconds ?? null)}; tổng số lần commit của lô: ${b.commitCount === null || b.commitCount === undefined ? 'không có' : b.commitCount}.`,
  );
  // Không bị ngắt lần nào (hay không có tệp số đo) là null: in "không có", không in 0.
  out.push(
    b.interruptionCount === null || b.interruptionCount === undefined
      ? 'Phần gián đoạn: không có; số lần lô bị ngắt: không có.'
      : `Phần gián đoạn: ${formatCount(b.interruptionSeconds)} giây; số lần lô bị ngắt: ${b.interruptionCount}.`,
  );
  if (b.fullChecks.length) {
    const green = b.fullChecks.filter((c) => c.result === 'xanh').length;
    out.push(`Lượt kiểm đầy đủ sau đợt gộp: ${b.fullChecks.length} lượt (xanh ${green}, đỏ ${b.fullChecks.length - green}), tổng ${secs(b.fullCheckSeconds)}.`);
  } else {
    out.push('Lượt kiểm đầy đủ sau đợt gộp: không có.');
  }
  if (b.overTargetCount === null) {
    out.push('Ticket vượt mục tiêu: không có.');
  } else if (b.overTargetCount === 0) {
    out.push('Ticket vượt mục tiêu: 0.');
  } else {
    const items = b.overTarget.map((o) => `${numberLabel(o.number)} (chặng dài nhất ${phaseLabel(o.phase)} ${formatCount(o.seconds)} giây, tổng ${formatCount(o.total)}, mục tiêu ${formatCount(o.target)})`);
    out.push(`Ticket vượt mục tiêu: ${b.overTargetCount}: ${items.join('; ')}.`);
  }
  for (const [label, total, list] of [
    ['thời gian làm', b.workSeconds, b.workMissing],
    ['thời gian chờ', b.waitSeconds, b.waitMissing],
    ['thời gian tạm dừng', b.pausedSeconds, b.pausedMissing],
  ]) {
    // Chỉ liệt kê khi tổng có và còn ticket thiếu; cả lô đều thiếu thì tổng đã là "không có".
    if (total !== null && list.length) out.push(`Ticket thiếu ${label}, không tính vào tổng: ${list.map(numberLabel).join(', ')}.`);
  }
  return out.join('\n');
}

/** In phần tổng hợp cho người đọc (tiếng Việt). */
export function formatMetricsSummary(s) {
  const secs = (v) => (v === null ? 'chưa có' : `${formatCount(v)} giây`);
  const out = [
    `Ticket đã xong: ${s.finished} (có số đo: ${s.measured}, chưa có số đo: ${s.unmeasured.length}).`,
    `Thời gian mỗi ticket: trung bình ${secs(s.meanSeconds)}, trung vị ${secs(s.medianSeconds)} (trên ${s.timed} ticket có thời gian).`,
    `Đạt ngay lượt đầu: ${s.firstPass}/${s.measured}` + (s.firstPassRate === null ? ' (chưa có)' : ` (${Math.round(s.firstPassRate * 100)}%).`),
    `Số lần trượt theo loại (tổng ${s.failureTotal}): ` + FAILURE_KINDS.map(([key, label]) => `${label} ${s.failuresByKind[key]}`).join(', ') + '.',
  ];
  const reasons = s.failureReasons ?? [];
  if (reasons.length) {
    out.push('Lý do trượt theo loại:');
    for (const r of reasons) out.push(`  ${kindLabel(r.kind)}: ${r.reason ?? 'không có lý do'} (ticket ${r.tickets.map(numberLabel).join(', ')})`);
  } else {
    out.push('Lý do trượt theo loại: không có lần trượt nào.');
  }
  if (s.unmeasured.length) out.push(`Chưa có số đo: ${s.unmeasured.map((n) => (n === null ? '??' : String(n).padStart(2, '0'))).join(', ')}.`);
  return out.join('\n');
}
