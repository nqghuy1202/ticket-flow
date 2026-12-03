// Tệp số đo của lô: mốc mở và đóng từng chặng của từng ticket.
// Logic thuần: mọi giá trị (giờ epoch giây, số ticket, tên chặng) do người gọi truyền vào; module không xem đồng hồ
// và không đụng đĩa. Lớp lệnh của công cụ (`bin/tf-lo.mjs`) lấy giờ, đọc và ghi tệp.
//
// Ghi trong MỘT tệp `so-do-lo.json` nằm trong thư mục lô (cạnh `moc-lo.json` và các tệp ticket, tên không theo mẫu
// `NN-….md` nên công cụ đọc lô không nhầm với ticket):
//   { "tickets": { "1": { "phases": { "implement": [ { "start": 1000, "end": 1300 }, { "start": 2000 } ] } } } }
// - Khoá của `tickets` là số ticket (số nguyên từ 1, không đệm số 0); khoá của `phases` là khoá chặng chuẩn:
//   `implement` (thực hiện), `review`, `merge` (gộp), `fix` (sửa lại). Chặng `test` không ghi mốc ở đây.
// - Mỗi chặng là danh sách khoảng theo thứ tự thời gian; `start` là mốc mở, `end` là mốc đóng (epoch giây). Khoảng không có
//   `end` là đang mở và chỉ được là khoảng cuối của chặng. Số giây của chặng là tổng các khoảng đã đóng.
import { PHASES, PHASE_NAMES } from './metrics.mjs';
import { foldLabel } from './ticket.mjs';

/** Tên tệp số đo trong thư mục lô. */
export const TIMELINE_FILE = 'so-do-lo.json';

/** Các chặng ghi mốc: [khoá chuẩn, nhãn, tên người dùng gõ], theo thứ tự PHASES, bỏ chặng test. */
export const TIMELINE_PHASES = Object.freeze(
  PHASES.map(([key, label], i) => [key, label, PHASE_NAMES[i]]).filter(([key]) => key !== 'test'),
);

/** Tên chặng ghi mốc dạng người dùng gõ (ghi trong thông báo và cách dùng). */
export const TIMELINE_PHASE_NAMES = Object.freeze(TIMELINE_PHASES.map(([, , name]) => name));

const fold = (s) => foldLabel(s).replace(/[\s_]+/g, '-');
const PHASE_BY_NAME = new Map();
for (const [key, label, name] of TIMELINE_PHASES) for (const alias of [key, label, name]) PHASE_BY_NAME.set(fold(alias), key);
const PHASE_LABEL = new Map(TIMELINE_PHASES.map(([key, label]) => [key, label]));

const isSeconds = (v) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const isTicketNumber = (v) => Number.isSafeInteger(v) && v >= 1;
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const show = (v) => JSON.stringify(v) ?? String(v);

/** Tên chặng gõ vào (khoá, nhãn có dấu hay tên không dấu) → khoá chuẩn; ngoài danh sách (kể cả `test`) → null. */
export function normalizeTimelinePhase(raw) {
  return PHASE_BY_NAME.get(fold(String(raw ?? ''))) ?? null;
}

/**
 * Kiểm và chuẩn hoá nội dung tệp số đo. Thiếu trường, sai kiểu, khoá lạ, mốc âm hay mốc đóng sớm hơn mốc mở thì báo lỗi
 * kèm đường dẫn trường (vd `tickets.1.phases.implement[0].end`); không đoán, không bỏ khoá lạ.
 * @param {object} input
 * @returns {{ ok: true, timeline: { tickets: Record<string, { phases: Record<string, { start: number, end?: number }[]> }> } }
 *   | { ok: false, errors: string[] }}
 */
export function validateTimeline(input) {
  if (!isPlainObject(input)) return { ok: false, errors: ['số đo lô phải là một đối tượng'] };
  const errors = [];
  for (const key of Object.keys(input)) if (key !== 'tickets') errors.push(`trường lạ: ${key}`);
  if (!isPlainObject(input.tickets)) {
    errors.push(`thiếu trường tickets (phải là một đối tượng): ${show(input.tickets)}`);
    return { ok: false, errors };
  }
  const tickets = {};
  for (const [numberKey, entry] of Object.entries(input.tickets)) {
    const at = `tickets.${numberKey}`;
    if (!/^[1-9]\d*$/.test(numberKey) || !isTicketNumber(Number(numberKey))) {
      errors.push(`${at}: khoá phải là số ticket nguyên từ 1`);
      continue;
    }
    if (!isPlainObject(entry)) {
      errors.push(`${at}: phải là một đối tượng`);
      continue;
    }
    for (const key of Object.keys(entry)) if (key !== 'phases') errors.push(`${at}.${key}: trường lạ`);
    if (!isPlainObject(entry.phases)) {
      errors.push(`${at}.phases: thiếu hoặc không phải đối tượng: ${show(entry.phases)}`);
      continue;
    }
    const phases = {};
    for (const [phaseKey, list] of Object.entries(entry.phases)) {
      const where = `${at}.phases.${phaseKey}`;
      if (!PHASE_LABEL.has(phaseKey)) {
        errors.push(`${where}: chặng không có (hợp lệ: ${TIMELINE_PHASES.map(([key]) => key).join(', ')})`);
        continue;
      }
      if (!Array.isArray(list)) {
        errors.push(`${where}: phải là danh sách khoảng: ${show(list)}`);
        continue;
      }
      const clean = [];
      let previousEnd = 0;
      list.forEach((span, i) => {
        const here = `${where}[${i}]`;
        if (!isPlainObject(span)) {
          errors.push(`${here}: phải là một đối tượng { start, end }`);
          return;
        }
        for (const key of Object.keys(span)) if (key !== 'start' && key !== 'end') errors.push(`${here}.${key}: trường lạ`);
        if (!isSeconds(span.start)) {
          errors.push(`${here}.start: mốc mở phải là số giây epoch nguyên từ 0 trở lên: ${show(span.start)}`);
          return;
        }
        const out = { start: span.start };
        if (span.start < previousEnd) errors.push(`${here}.start: mốc mở (${span.start}) sớm hơn mốc đóng của khoảng trước (${previousEnd})`);
        if (span.end === undefined || span.end === null) {
          if (i !== list.length - 1) errors.push(`${here}.end: chỉ khoảng cuối của chặng được đang mở`);
        } else if (!isSeconds(span.end)) {
          errors.push(`${here}.end: mốc đóng phải là số giây epoch nguyên từ 0 trở lên: ${show(span.end)}`);
          return;
        } else if (span.end < span.start) {
          errors.push(`${here}.end: mốc đóng (${span.end}) sớm hơn mốc mở (${span.start})`);
          return;
        } else {
          out.end = span.end;
          previousEnd = span.end;
        }
        clean.push(out);
      });
      if (clean.length) phases[phaseKey] = clean;
    }
    tickets[numberKey] = { phases };
  }
  if (errors.length) return { ok: false, errors };
  // Thứ tự ghi ổn định: ticket theo số (JS đã sắp khoá số), chặng theo thứ tự PHASES.
  const ordered = {};
  for (const [numberKey, { phases }] of Object.entries(tickets)) {
    ordered[numberKey] = { phases: Object.fromEntries(TIMELINE_PHASES.filter(([key]) => phases[key]).map(([key]) => [key, phases[key]])) };
  }
  return { ok: true, timeline: { tickets: ordered } };
}

/**
 * Đọc nội dung tệp số đo. Không phải JSON hợp lệ hay giá trị sai thì báo lỗi, không đoán.
 * @param {string} text
 */
export function parseTimeline(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return { ok: false, errors: [`số đo lô không phải JSON: ${err.message}`] };
  }
  return validateTimeline(data);
}

/** Nội dung tệp số đo (JSON thụt hai khoảng trắng, kết thúc bằng xuống dòng). */
export const formatTimeline = (timeline) => `${JSON.stringify(timeline, null, 2)}\n`;

/**
 * Kiểm đầu vào của lệnh mở hay đóng: số ticket có trong lô, tên chặng trong danh sách, giờ là số nguyên không âm.
 * Giá trị lạ không bao giờ thành khoá trong tệp.
 */
function checkInput({ ticket, phase, at }, knownTickets) {
  const errors = [];
  if (!isTicketNumber(ticket) || !(knownTickets ?? []).includes(ticket)) {
    errors.push(`ticket không có trong lô: ${show(ticket)}`);
  }
  const key = normalizeTimelinePhase(phase);
  if (!key) errors.push(`chặng không có: ${show(phase)} (hợp lệ: ${TIMELINE_PHASE_NAMES.join(', ')})`);
  if (!isSeconds(at)) errors.push(`giờ phải là số giây epoch nguyên từ 0 trở lên: ${show(at)}`);
  return { errors, key };
}

const label = (ticket, key) => `ticket ${ticket}, chặng ${PHASE_LABEL.get(key)}`;
const clone = (timeline) => JSON.parse(JSON.stringify(timeline ?? { tickets: {} }));

/**
 * Mở một chặng của một ticket tại giờ `at`. Chặng đang mở thì từ chối; mở lại chặng đã đóng thì thêm một khoảng mới.
 * @param {object | null} existing số đo đã chuẩn hoá đang có (null nếu chưa có tệp)
 * @param {{ ticket: number, phase: string, at: number }} input
 * @param {number[]} knownTickets số các ticket có trong lô
 */
export function openPhase(existing, input, knownTickets) {
  const { errors, key } = checkInput(input, knownTickets);
  if (errors.length) return { ok: false, errors };
  const timeline = clone(existing);
  const entry = (timeline.tickets[input.ticket] ??= { phases: {} });
  const spans = (entry.phases[key] ??= []);
  const last = spans[spans.length - 1];
  if (last && last.end === undefined) return { ok: false, errors: [`${label(input.ticket, key)} đang mở từ ${last.start}, không mở lại`] };
  if (last && input.at < last.end) {
    return { ok: false, errors: [`giờ mở (${input.at}) sớm hơn mốc đóng gần nhất (${last.end}) của ${label(input.ticket, key)}`] };
  }
  spans.push({ start: input.at });
  return validateTimeline(timeline);
}

/**
 * Đóng một chặng đang mở của một ticket tại giờ `at`. Chặng chưa mở thì từ chối; giờ đóng sớm hơn giờ mở của khoảng đó thì từ chối.
 * Tham số như `openPhase`.
 */
export function closePhase(existing, input, knownTickets) {
  const { errors, key } = checkInput(input, knownTickets);
  if (errors.length) return { ok: false, errors };
  const timeline = clone(existing);
  const spans = timeline.tickets[input.ticket]?.phases?.[key] ?? [];
  const last = spans[spans.length - 1];
  if (!last || last.end !== undefined) return { ok: false, errors: [`${label(input.ticket, key)} chưa mở, không đóng được`] };
  if (input.at < last.start) {
    return { ok: false, errors: [`giờ đóng (${input.at}) sớm hơn giờ mở (${last.start}) của ${label(input.ticket, key)}`] };
  }
  last.end = input.at;
  return validateTimeline(timeline);
}

/**
 * Số giây từng chặng của một ticket: tổng các khoảng đã đóng. Chặng chưa có khoảng đã đóng nào thì `seconds` là null
 * (chưa có, không phải 0). `open` là true khi chặng đang mở.
 * @param {object | null} timeline
 * @param {number} ticket
 * @returns {Record<string, { seconds: number | null, open: boolean }>}
 */
export function phaseSeconds(timeline, ticket) {
  const phases = timeline?.tickets?.[ticket]?.phases ?? {};
  const out = {};
  for (const [key] of TIMELINE_PHASES) {
    const spans = phases[key] ?? [];
    const closed = spans.filter((s) => s.end !== undefined);
    out[key] = {
      seconds: closed.length ? closed.reduce((sum, s) => sum + (s.end - s.start), 0) : null,
      open: spans.some((s) => s.end === undefined),
    };
  }
  return out;
}

/** In số giây từng chặng của một ticket cho người đọc, mỗi chặng một dòng; chưa có thì ghi "chưa có". */
export function formatPhaseSeconds(ticket, seconds) {
  const lines = [`Số giây từng chặng của ticket ${ticket}:`];
  for (const [key, text] of TIMELINE_PHASES) {
    const { seconds: s, open } = seconds[key];
    lines.push(`  ${text}: ${s === null ? 'chưa có' : s}${open ? ' (đang mở)' : ''}`);
  }
  return lines.join('\n');
}
