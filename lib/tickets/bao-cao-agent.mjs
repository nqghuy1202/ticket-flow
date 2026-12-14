// Báo cáo của agent nằm trên đĩa: hàm thuần rút tóm tắt tối đa 10 dòng, tính dấu vân tay, so với sổ ghi nhận,
// kiểm tên tệp báo cáo; cùng tệp việc ngoài mục tiêu của lô. Không đụng đĩa: người gọi đọc và ghi tệp.
import { ASSIGNMENT_FORMS } from './assignment.mjs';
import { goalCardFingerprint } from './muc-tieu.mjs';
import { foldLabel, formatTicketNumber } from './ticket.mjs';
import { noteError } from './timeline.mjs';

/** Số dòng tối đa của tóm tắt in ra (gồm dòng kết luận và dòng đường dẫn tệp khi có kết luận). */
export const REPORT_SUMMARY_MAX = 10;
/** Tệp ghi nhận dấu vân tay của các báo cáo đã nhận, nằm trong thư mục lô. */
export const REPORT_LEDGER_FILE = 'bao-cao-da-nhan.json';
/** Tệp việc ngoài mục tiêu, nằm trong thư mục lô. */
export const OUT_OF_GOAL_FILE = 'ngoai-muc-tieu.md';
/** Dạng giao riêng của review cả lô (tên tệp `lo-review.md`). */
export const WHOLE_BATCH_KEY = 'lo-review';

const MAX_LINE = 240;
const clip = (s) => ([...s].length > MAX_LINE ? `${[...s].slice(0, MAX_LINE - 1).join('')}…` : s);

/**
 * Khoá và tên tệp báo cáo (không kèm thư mục) theo số ticket và dạng giao, hoặc `lo-review` khi review cả lô.
 * @throws {RangeError} số ticket không phải số nguyên từ 1, hay dạng giao lạ
 */
export function reportKey({ ticket, form, wholeBatch = false }) {
  if (wholeBatch) return { key: WHOLE_BATCH_KEY, fileName: `${WHOLE_BATCH_KEY}.md` };
  if (!Number.isSafeInteger(ticket) || ticket < 1) throw new RangeError(`số ticket phải là số nguyên từ 1: ${String(ticket)}`);
  if (!ASSIGNMENT_FORMS.includes(form)) throw new RangeError(`dạng giao lạ: ${String(form)} (chỉ nhận: ${ASSIGNMENT_FORMS.join(', ')})`);
  const key = `${formatTicketNumber(ticket)}-${form}`;
  return { key, fileName: `${key}.md` };
}

/** Dấu vân tay (sha256 thuần JS, bỏ khác biệt kiểu xuống dòng và khoảng trắng đầu cuối) của nội dung báo cáo. */
export const reportFingerprint = (content) => goalCardFingerprint(content);

const CONCLUSION_LABELED = /^[\s>*_#-]*kết luận\s*:\s*\S/iu;
const CONCLUSION_BARE = /^[\s>*_#-]*(?:ĐẠT|TRƯỢT|[Cc]hưa xong|[Xx]ong)(?![\p{L}])/u;
const ERROR_HEADING = /^[\s>*_#-]*lỗi phải sửa\b/iu;
const ACTION_LINE = /^[\s>*_#-]*(?:cần (?:người điều phối )?hành động|điểm cần hành động)\b/iu;
const BULLET = /^\s*(?:[-*]|\d+\.)\s+/;
// Dòng cố định của báo cáo agent thực hiện: số lần agent chạy lệnh test và typecheck. Sai dạng (chữ thay số, số âm) thì không nhận.
const HEAVY_LINE = /^[\s>*_#`-]*Lệnh nặng đã chạy\s*:\s*test\s+(\d+)\s+lần\s*,\s*typecheck\s+(\d+)\s+lần[\s.*_`]*$/iu;

/** Hai số của dòng "Lệnh nặng đã chạy": { test, typecheck, line }; thiếu dòng hay sai dạng thì { test: null, typecheck: null, line: null }. */
export function readHeavyRuns(content) {
  for (const raw of content.split(/\r?\n/)) {
    const m = HEAVY_LINE.exec(raw);
    if (!m) continue;
    const test = Number(m[1]);
    const typecheck = Number(m[2]);
    if (Number.isSafeInteger(test) && Number.isSafeInteger(typecheck)) return { test, typecheck, line: raw.trim() };
  }
  return { test: null, typecheck: null, line: null };
}

const NONE_LINE = /^[\s>*_#-]*(?:\d+\.\s*)?không có\b/iu;

/**
 * Tóm tắt báo cáo của agent.
 * Có dòng kết luận: dòng kết luận, đường dẫn tệp, rồi các dòng của mục "Lỗi phải sửa" và dòng cần hành động; tổng tối đa 10 dòng.
 * Không có dòng kết luận đọc được: 10 dòng đầu của tệp kèm một dòng cảnh báo.
 * Có dòng "Lệnh nặng đã chạy" đúng dạng thì dòng đó đứng sau dòng đường dẫn tệp và hai số của nó nằm ở `heavy`; không thì `heavy` là null cả hai.
 * @returns {{ conclusion: string | null, lines: string[], truncated: number, heavy: { test: number | null, typecheck: number | null } }}
 */
export function summarizeAgentReport(content, file) {
  const { line: heavyLine, ...heavy } = readHeavyRuns(content);
  const all = content.split(/\r?\n/);
  const at = all.findIndex((l) => CONCLUSION_LABELED.test(l) || CONCLUSION_BARE.test(l));
  if (at < 0) {
    return {
      conclusion: null,
      lines: [...all.slice(0, REPORT_SUMMARY_MAX).map(clip), 'Cảnh báo: báo cáo thiếu dòng kết luận đọc được (ĐẠT/TRƯỢT hay xong/chưa xong).', `Tệp báo cáo: ${file}`],
      truncated: Math.max(0, all.length - REPORT_SUMMARY_MAX),
      heavy,
    };
  }
  const problems = [];
  let inErrors = false;
  for (const line of all.slice(at + 1)) {
    if (ERROR_HEADING.test(line)) {
      inErrors = true;
      const rest = line.replace(/^[^:]*:/, '').trim();
      if (rest && !NONE_LINE.test(rest)) problems.push(rest);
      continue;
    }
    if (ACTION_LINE.test(line)) {
      problems.push(line.trim());
      continue;
    }
    if (!inErrors) continue;
    if (BULLET.test(line)) {
      const text = line.replace(BULLET, '').trim();
      if (text && !NONE_LINE.test(text)) problems.push(text);
    } else if (line.trim() !== '') {
      inErrors = false;
    }
  }
  const room = REPORT_SUMMARY_MAX - 2 - (heavyLine ? 1 : 0);
  const shown = problems.length > room ? problems.slice(0, room - 1) : problems;
  const lines = [clip(all[at].trim()), `Tệp báo cáo: ${file}`, ...(heavyLine ? [clip(heavyLine)] : []), ...shown.map((p) => clip(`- ${p}`))];
  if (problems.length > shown.length) lines.push(`… còn ${problems.length - shown.length} dòng lỗi hay điểm cần hành động, xem tệp.`);
  return { conclusion: all[at].trim(), lines, truncated: problems.length - shown.length, heavy };
}

/**
 * Đọc sổ ghi nhận báo cáo; `text` null là sổ trống. Sổ hỏng trả { ok: false, error }, người gọi không được ghi đè.
 * @returns {{ ok: true, reports: Record<string, { fingerprint: string }> } | { ok: false, error: string }}
 */
export function parseReportLedger(text) {
  if (text === null) return { ok: true, reports: {} };
  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return { ok: false, error: `không phải JSON (${err.message})` };
  }
  const reports = data?.reports;
  if (data === null || typeof data !== 'object' || Array.isArray(data) || reports === null || typeof reports !== 'object' || Array.isArray(reports)) {
    return { ok: false, error: 'thiếu khoá "reports" dạng đối tượng' };
  }
  for (const [key, value] of Object.entries(reports)) {
    if (value === null || typeof value !== 'object' || typeof value.fingerprint !== 'string') return { ok: false, error: `reports.${key}: thiếu dấu vân tay` };
  }
  return { ok: true, reports };
}

/** Báo cáo `key` với dấu vân tay `fingerprint` đã nhận từ trước chưa. */
export const isReportReceived = (reports, key, fingerprint) => reports[key]?.fingerprint === fingerprint;

/** Văn bản sổ sau khi ghi nhận báo cáo `key` (lần sau ghi đè lần trước). */
export function formatReportLedger(reports, key, fingerprint) {
  return `${JSON.stringify({ reports: { ...reports, [key]: { fingerprint } } }, null, 2)}\n`;
}

// ---------- Việc ngoài mục tiêu ----------

/** Nguồn của việc ngoài mục tiêu: khoá và tên tiếng Việt. */
export const OUT_OF_GOAL_SOURCES = Object.freeze([
  ['review', 'review'],
  ['vong-thu', 'vòng thử'],
  ['thuc-hien', 'agent thực hiện'],
  ['dieu-phoi', 'người điều phối'],
]);

/** Tên nguồn chuẩn (tiếng Việt có dấu) của khoá hay tên người gõ; không nhận ra thì null. */
export function normalizeOutOfGoalSource(raw) {
  if (typeof raw !== 'string') return null;
  const folded = foldLabel(raw);
  const hit = OUT_OF_GOAL_SOURCES.find(([key, name]) => folded === key || folded === foldLabel(name));
  return hit ? hit[1] : null;
}

/**
 * Dòng của tệp việc ngoài mục tiêu.
 * @throws {RangeError} nguồn lạ, số ticket sai, mô tả rỗng, nhiều dòng hay quá dài
 */
export function formatOutOfGoalLine({ source, ticket = null, text }) {
  const name = normalizeOutOfGoalSource(source);
  if (name === null) throw new RangeError(`nguồn lạ: ${String(source)} (chỉ nhận: ${OUT_OF_GOAL_SOURCES.map(([k]) => k).join(', ')})`);
  if (ticket !== null && (!Number.isSafeInteger(ticket) || ticket < 1)) throw new RangeError(`số ticket phải là số nguyên từ 1: ${String(ticket)}`);
  const problem = noteError(text);
  if (problem) throw new RangeError(problem.replace(/^ghi chú/, 'mô tả'));
  return `- [${name}] ${ticket === null ? '' : `ticket ${formatTicketNumber(ticket)}: `}${text.trim()}`;
}

/** Văn bản tệp sau khi thêm một dòng (tệp chưa có thì thêm đề mục). */
export function appendOutOfGoal(existing, line) {
  const base = existing === null || existing === '' ? '# Việc ngoài mục tiêu\n\n' : existing.endsWith('\n') ? existing : `${existing}\n`;
  return `${base}${line}\n`;
}

/** Các dòng việc của tệp, theo thứ tự ghi. */
export function parseOutOfGoal(text) {
  const entries = [];
  for (const line of (text ?? '').split(/\r?\n/)) {
    const m = /^- \[([^\]]+)\] (?:ticket (\d+): )?(.*)$/u.exec(line);
    if (m) entries.push({ source: m[1], ticket: m[2] === undefined ? null : Number(m[2]), text: m[3] });
  }
  return entries;
}
