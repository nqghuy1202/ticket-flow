// Số đo của ticket: thời gian từng chặng, loại lý do trượt, và phép tổng hợp của lô.
// Logic thuần: mọi giá trị thời gian do người gọi truyền vào (giây), module không xem đồng hồ.
//
// Trong mục `## Kết quả` số đo ghi thành hai dòng danh sách:
//   - Thời gian (giây): thực hiện 120, test 30, review 45, gộp 10, sửa lại 200, tổng 405
//   - Các lần trượt: hook, test            (không trượt lần nào thì ghi "không có")
// Ticket cũ không có hai dòng này vẫn đọc được: `readMetrics` trả giá trị rỗng (null).
import { findResultSection, foldLabel, splitLines } from './ticket.mjs';

/** Các chặng đo: [khoá, nhãn ghi trong tệp]. Thứ tự là thứ tự ghi. */
export const PHASES = Object.freeze([
  ['implement', 'thực hiện'],
  ['test', 'test'],
  ['review', 'review'],
  ['merge', 'gộp'],
  ['fix', 'sửa lại'],
]);

/** Tập cố định các loại lý do trượt: [khoá, nhãn]. */
export const FAILURE_KINDS = Object.freeze([
  ['hook', 'hook'],
  ['test', 'test'],
  ['review', 'review'],
  ['conflict', 'xung đột'],
  ['no-commit', 'thiếu commit'],
]);

/** Nhãn dòng trong mục kết quả. */
export const TIMING_LABEL = 'Thời gian (giây)';
export const FAILURES_LABEL = 'Các lần trượt';
const NO_FAILURES = 'không có';

const fold = (s) => foldLabel(s).replace(/[\s_]+/g, '-');
const PHASE_BY_LABEL = new Map(PHASES.map(([key, label]) => [fold(label), key]));
const KIND_BY_LABEL = new Map(FAILURE_KINDS.map(([key, label]) => [fold(label), key]));
for (const [key] of FAILURE_KINDS) KIND_BY_LABEL.set(key, key);
for (const [key] of PHASES) PHASE_BY_LABEL.set(key, key);

/** Tên các loại lý do trượt dạng người dùng gõ (ghi trong thông báo và cách dùng). */
export const FAILURE_KIND_NAMES = Object.freeze(['hook', 'test', 'review', 'xung-dot', 'thieu-commit']);

/** Tên chặng dạng người dùng gõ (khớp thứ tự PHASES). */
export const PHASE_NAMES = Object.freeze(['thuc-hien', 'test', 'review', 'gop', 'sua-lai']);

/** Loại lý do trượt (nhận khoá tiếng Anh, tên không dấu hay có dấu) → khoá chuẩn; không có → null. */
export function normalizeFailureKind(raw) {
  return KIND_BY_LABEL.get(fold(String(raw ?? ''))) ?? null;
}

const isSeconds = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const kindLabel = (key) => FAILURE_KINDS.find(([k]) => k === key)[1];

/**
 * Kiểm và chuẩn hoá số đo đầu vào.
 * @param {{ durations?: Record<string, number>, failures?: string[] }} input
 * @returns {{ ok: true, durations?: Record<string, number>, failures?: string[] } | { ok: false, errors: string[] }}
 */
export function validateMetrics({ durations, failures } = {}) {
  const errors = [];
  const out = {};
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
      const kinds = [];
      for (const raw of failures) {
        const kind = normalizeFailureKind(raw);
        if (kind) kinds.push(kind);
        else errors.push(`loại lý do trượt không có: "${raw}" (hợp lệ: ${FAILURE_KIND_NAMES.join(', ')})`);
      }
      out.failures = kinds;
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true, ...out };
}

/** Tổng thời gian các chặng đã có. */
export const totalSeconds = (durations) => Object.values(durations).reduce((a, b) => a + b, 0);

/**
 * Các dòng của mục kết quả cho số đo đã chuẩn hoá (rỗng nếu không có gì để ghi).
 * Cả hai dòng đều là một dòng; không có ký tự xuống dòng.
 */
export function formatMetricLines({ durations, failures } = {}) {
  const out = [];
  if (durations && Object.keys(durations).length) {
    const parts = PHASES.filter(([key]) => durations[key] !== undefined).map(([key, label]) => `${label} ${durations[key]}`);
    parts.push(`tổng ${totalSeconds(durations)}`);
    out.push(`- ${TIMING_LABEL}: ${parts.join(', ')}`);
  }
  if (failures) out.push(`- ${FAILURES_LABEL}: ${failures.length ? failures.map(kindLabel).join(', ') : NO_FAILURES}`);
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
      failures = [];
      for (const part of m[2].split(',')) {
        const kind = normalizeFailureKind(part.trim());
        if (kind) failures.push(kind);
      }
    }
  }
  return { timing, failures };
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
  let firstPass = 0;
  for (const e of measured) {
    const fails = e.metrics.failures ?? [];
    for (const kind of fails) failuresByKind[kind]++;
    if (e.status === 'dat' && fails.length === 0) firstPass++;
  }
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
  };
}

/** Số đo của từng ticket trong lô đã đọc (`readBatch`) cộng tên tệp nội dung. */
export function batchMetrics(tickets, files) {
  const contentByName = new Map(files.map((f) => [f.name, f.content]));
  return tickets.map((t) => ({
    number: t.number,
    file: t.file,
    status: t.status,
    metrics: readMetrics(contentByName.get(t.file) ?? ''),
  }));
}

/** In phần tổng hợp cho người đọc (tiếng Việt). */
export function formatMetricsSummary(s) {
  const secs = (v) => (v === null ? 'chưa có' : `${v} giây`);
  const out = [
    `Ticket đã xong: ${s.finished} (có số đo: ${s.measured}, chưa có số đo: ${s.unmeasured.length}).`,
    `Thời gian mỗi ticket: trung bình ${secs(s.meanSeconds)}, trung vị ${secs(s.medianSeconds)} (trên ${s.timed} ticket có thời gian).`,
    `Đạt ngay lượt đầu: ${s.firstPass}/${s.measured}` + (s.firstPassRate === null ? ' (chưa có)' : ` (${Math.round(s.firstPassRate * 100)}%).`),
    `Số lần trượt theo loại (tổng ${s.failureTotal}): ` + FAILURE_KINDS.map(([key, label]) => `${label} ${s.failuresByKind[key]}`).join(', ') + '.',
  ];
  if (s.unmeasured.length) out.push(`Chưa có số đo: ${s.unmeasured.map((n) => (n === null ? '??' : String(n).padStart(2, '0'))).join(', ')}.`);
  return out.join('\n');
}
