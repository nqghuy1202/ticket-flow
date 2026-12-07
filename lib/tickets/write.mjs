// Ghi trạng thái và mục kết quả vào nội dung MỘT tệp ticket: chuỗi vào → chuỗi ra, không đụng đĩa.
//
// Chỉ đổi đúng các dòng cần đổi (dòng trạng thái, mục `## Kết quả`, dấu tích tiêu chí);
// mọi dòng khác giữ nguyên từng ký tự, kể cả dòng trống, BOM và kiểu xuống dòng (LF hoặc CRLF).
// Tệp luôn có đúng một mục kết quả; mục mới viết dạng danh sách `- Trạng thái: …`.
import { formatMetricLines, validateMetrics } from './metrics.mjs';
import { FIELD_LABELS, findResultSection, foldLabel, normalizeStatus, parseTicket, TICKET_STATUSES } from './ticket.mjs';

/** Trạng thái phải kèm lý do. */
export const STATUSES_NEEDING_REASON = Object.freeze(['hong', 'bi-chan']);

/** Thứ tự và nhãn các dòng trong mục kết quả. */
export const RESULT_FIELDS = Object.freeze([
  ['status', 'Trạng thái'],
  ['fixAttempts', 'Số lần sửa đã dùng'],
  ['test', 'Kết quả test'],
  ['review', 'Nhận xét review'],
  ['model', 'Model'],
  ['branch', 'Nhánh'],
  ['reason', 'Lý do'],
]);

const HEADING = /^\s{0,3}#{1,6}\s/;
const TITLE = /^\s{0,3}#\s/;
const BOLD_VALUE = /^\s*(?:[-*+]\s+)?\*\*[^*]+?\*\*\s*:?\s*(.*)$/;
const UNTICKED = /^(\s*[-*+]\s+\[) \]/;

/** Tách nội dung thành các dòng kèm ký tự xuống dòng của chính dòng đó (dòng cuối `eol` = ''). */
function toLines(text) {
  const parts = String(text).split(/(\r?\n)/);
  const lines = [];
  for (let i = 0; i < parts.length; i += 2) lines.push({ text: parts[i], eol: parts[i + 1] ?? '' });
  return lines;
}

const fromLines = (lines) => lines.map((l) => l.text + l.eol).join('');
const eolOf = (text) => (/\r\n/.test(text) ? '\r\n' : '\n');
const isBlank = (line) => line.text.replace(/^\uFEFF/, '').trim() === '';

/** Mọi mục kết quả của tệp (chỉ số dòng), theo thứ tự. */
function resultSections(lines) {
  const out = [];
  let offset = 0;
  while (offset < lines.length) {
    const s = findResultSection(lines.slice(offset).map((l) => l.text).join('\n'));
    if (!s) break;
    out.push({ start: s.start + offset, end: s.end + offset });
    offset += s.end;
  }
  return out;
}

/**
 * Chuẩn hoá và kiểm đầu vào của `writeResult`. Trả { ok, result } hoặc { ok: false, errors }.
 * @param {ResultInput} input
 *
 * @typedef {{
 *   status: string, fixAttempts?: number, test?: string, review?: string,
 *   model?: string, branch?: string, reason?: string,
 *   durations?: { implement?: number, test?: number, review?: number, merge?: number, fix?: number },
 *   failures?: string[], waitSeconds?: number, pausedSeconds?: number,
 *   hangs?: { count: number, seconds: number }, verifiedBy?: string, targetSeconds?: number,
 * }} ResultInput
 *   `durations` là số giây từng chặng (người gọi đo và truyền vào), `failures` là loại lý do của từng lần trượt
 *   (hook, test, review, conflict/xung-dot, no-commit/thieu-commit, merge-check/kiem-dot-gop). Không truyền thì
 *   mục kết quả không có dòng số đo. `waitSeconds`, `pausedSeconds`, `hangs`, `verifiedBy` ghi thành các dòng riêng
 *   (chờ và tạm dừng không vào tổng thời gian làm); `targetSeconds` làm dòng "vượt mục tiêu" xuất hiện khi tổng làm lớn hơn nó.
 */
export function validateResult(input = {}) {
  const errors = [];
  const raw = String(input.status ?? '').trim();
  const status = raw ? normalizeStatus(raw) : null;
  if (!status) errors.push(`trạng thái không hợp lệ: "${raw}" (hợp lệ: ${TICKET_STATUSES.join(', ')})`);
  const result = { status };
  if (input.fixAttempts !== undefined) {
    if (!Number.isInteger(input.fixAttempts) || input.fixAttempts < 0) {
      errors.push(`số lần sửa phải là số nguyên từ 0 trở lên: ${JSON.stringify(input.fixAttempts)}`);
    }
    result.fixAttempts = input.fixAttempts;
  }
  for (const key of ['test', 'review', 'model', 'branch', 'reason']) {
    if (input[key] === undefined || input[key] === null) continue;
    const v = String(input[key]).replace(/\r\n?/g, '\n').trim();
    if (v) result[key] = v;
  }
  const metrics = validateMetrics(input);
  if (!metrics.ok) errors.push(...metrics.errors);
  else {
    if (metrics.durations) result.durations = metrics.durations;
    if (metrics.failures) result.failures = metrics.failures;
    for (const key of ['failureReasons', 'interruptions', 'waitSeconds', 'pausedSeconds', 'hangs', 'stuck', 'turns', 'verifiedBy', 'targetSeconds']) {
      if (metrics[key] !== undefined) result[key] = metrics[key];
    }
  }
  if (STATUSES_NEEDING_REASON.includes(status) && !result.reason) errors.push(`trạng thái ${status} phải kèm lý do`);
  return errors.length ? { ok: false, errors } : { ok: true, result };
}

/**
 * Dòng của mục kết quả (không kèm ký tự xuống dòng). Giá trị nhiều dòng thì các dòng sau
 * thụt 4 khoảng trắng, để không bị đọc thành đề mục, rào code hay mục danh sách mới.
 */
export function formatResultSection(result) {
  const out = ['## Kết quả', ''];
  for (const [key, label] of RESULT_FIELDS) {
    if (result[key] === undefined) continue;
    const [first, ...rest] = String(result[key]).split('\n');
    out.push(`- ${label}: ${first}`.trimEnd(), ...rest.map((l) => (l.trim() ? `    ${l}` : '')));
  }
  // Số đo (thời gian từng chặng, các lần trượt) ghi cuối mục, sau các dòng trên.
  out.push(...formatMetricLines(result));
  return out;
}

/** Nhãn trạng thái theo ngôn ngữ nhãn của tệp (tệp dùng nhãn tiếng Việt thì ghi "Trạng thái"). */
function statusLabel(lines) {
  const vi = lines.some((l) => {
    const m = /^\s*(?:[-*+]\s+)?\*\*([^*]+?)\*\*/.exec(l.text);
    const key = m && foldLabel(m[1].replace(/:\s*$/, ''));
    return key && FIELD_LABELS[key] && /^(mo ta|bi chan boi|trang thai)$/.test(key);
  });
  return vi ? '**Trạng thái:**' : '**Status:**';
}

/** Các sửa đổi cho dòng trạng thái: [{ start, deleteCount, items: string[] }]. */
function statusEdits(lines, ticket, status) {
  const valueAt = ticket.statusValueLineIndex;
  if (valueAt !== null) {
    const line = lines[valueAt].text;
    if (valueAt === ticket.statusLineIndex) {
      // `**Status:** giá-trị`: giữ phần nhãn, thay phần giá trị.
      const value = BOLD_VALUE.exec(line)[1];
      return [{ start: valueAt, deleteCount: 1, items: [line.slice(0, line.length - value.length) + status], keepEol: true }];
    }
    return [{ start: valueAt, deleteCount: 1, items: [/^\s*/.exec(line)[0] + status], keepEol: true }];
  }
  const at = ticket.statusLineIndex;
  if (at !== null) {
    const line = lines[at].text;
    if (HEADING.test(line)) return [{ start: at + 1, deleteCount: 0, items: ['', status] }];
    return [{ start: at, deleteCount: 1, items: [`${line.trimEnd()} ${status}`], keepEol: true }];
  }
  // Không có dòng trạng thái: thêm ngay sau dòng tiêu đề (không có tiêu đề thì ở đầu tệp).
  const title = lines.findIndex((l) => TITLE.test(l.text));
  const label = `${statusLabel(lines)} ${status}`;
  return title === -1 ? [{ start: 0, deleteCount: 0, items: [label, ''] }] : [{ start: title + 1, deleteCount: 0, items: ['', label] }];
}

/**
 * Áp các sửa đổi từ dưới lên để chỉ số dòng của sửa đổi phía trên không lệch;
 * cùng vị trí thì sửa đổi thêm sau được áp trước (chèn trạng thái đứng trước mục kết quả).
 */
function applyEdits(lines, edits, eol) {
  const out = [...lines];
  const order = edits.map((e, k) => ({ e, k })).sort((a, b) => b.e.start - a.e.start || b.k - a.k);
  for (const { e } of order) {
    const items = e.items.map((text, k) => ({
      text,
      eol: e.keepEol && k === e.items.length - 1 ? out[e.start].eol : eol,
    }));
    out.splice(e.start, e.deleteCount, ...items);
  }
  return out;
}

/**
 * Ghi trạng thái và mục kết quả. Ghi nhiều lần vẫn chỉ có một mục kết quả (mục cũ, kể cả mục ghi tay,
 * được thay tại chỗ; có nhiều mục thì gộp về một ở vị trí mục đầu). Không tích tiêu chí: xem `tickCriteria`.
 * @param {string} text nội dung tệp ticket
 * @param {ResultInput} input
 * @returns {string} nội dung mới
 * @throws {TypeError} đầu vào không hợp lệ (trạng thái sai, thiếu lý do khi hỏng/bị chặn, số lần sửa sai)
 */
export function writeResult(text, input) {
  const checked = validateResult(input);
  if (!checked.ok) throw new TypeError(checked.errors.join('; '));
  const { result } = checked;
  const eol = eolOf(text);
  const lines = toLines(text);
  // Dòng cuối chưa có xuống dòng: thêm xuống dòng cho nó (nội dung dòng giữ nguyên).
  if (lines[lines.length - 1].text !== '') {
    lines[lines.length - 1].eol = eol;
    lines.push({ text: '', eol: '' });
  }
  const { ticket } = parseTicket('ticket.md', text);
  const block = formatResultSection(result);

  const edits = statusEdits(lines, ticket, result.status);
  const sections = resultSections(lines);
  if (sections.length) {
    const [first, ...others] = sections;
    // Sau mục đầu còn nội dung khác (không phải mục kết quả thừa) thì chừa một dòng trống trước nội dung đó.
    const followed = lines.some((_, i) => i >= first.end && !sections.some((s) => i >= s.start && i < s.end));
    edits.push({ start: first.start, deleteCount: first.end - first.start, items: followed ? [...block, ''] : block });
    for (const s of others) edits.push({ start: s.start, deleteCount: s.end - s.start, items: [] });
  } else {
    // Thay dòng giả cuối tệp (sau ký tự xuống dòng cuối) bằng mục kết quả, cách nội dung một dòng trống.
    const last = lines.length - 1;
    const needBlank = last > 0 && !isBlank(lines[last - 1]);
    edits.push({ start: last, deleteCount: 1, items: needBlank ? ['', ...block] : block });
  }
  return fromLines(applyEdits(lines, edits, eol));
}

/**
 * Tích tiêu chí (`- [ ]` → `- [x]`). Tiêu chí đã tích giữ nguyên; tiêu chí trong mục kết quả hay
 * trong rào code không tính.
 * @param {string} text nội dung tệp ticket
 * @param {'all' | number[]} which 'all' hoặc các chỉ số tiêu chí 0-based theo thứ tự trong tệp
 * @returns {string} nội dung mới
 * @throws {RangeError} chỉ số không có
 */
export function tickCriteria(text, which = 'all') {
  const { ticket } = parseTicket('ticket.md', text);
  const picked = which === 'all' ? ticket.criteria : [...new Set(which)].map((i) => {
    if (!Number.isInteger(i) || i < 0 || i >= ticket.criteria.length) {
      throw new RangeError(`tiêu chí số ${Number.isInteger(i) ? i + 1 : i} không có (ticket có ${ticket.criteria.length} tiêu chí)`);
    }
    return ticket.criteria[i];
  });
  const lines = toLines(text);
  for (const c of picked) lines[c.lineIndex].text = lines[c.lineIndex].text.replace(UNTICKED, '$1x]');
  return fromLines(lines);
}
