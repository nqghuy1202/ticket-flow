// Tệp số đo của lô: mốc mở và đóng từng chặng, khoảng chờ, tạm dừng, sự cố treo, tài liệu cần cập nhật của từng ticket,
// cùng mốc mở của lượt kiểm đầy đủ.
// Logic thuần: mọi giá trị (giờ epoch giây, số ticket, tên chặng) do người gọi truyền vào; module không xem đồng hồ
// và không đụng đĩa. Lớp lệnh của công cụ (`bin/tf-lo.mjs`) lấy giờ, đọc và ghi tệp.
//
// Ghi trong MỘT tệp `so-do-lo.json` nằm trong thư mục lô (cạnh `moc-lo.json` và các tệp ticket, tên không theo mẫu
// `NN-….md` nên công cụ đọc lô không nhầm với ticket):
//   { "tickets": { "1": { "phases": { "implement": [ { "start": 1000, "end": 1300 }, { "start": 2000 } ] },
//                         "waits": [ { "start": 1300, "end": 1320 } ],
//                         "hangs": [ { "seconds": 600 } ],
//                         "failures": [ { "kind": "review", "reason": "thiếu test cho ca rỗng" } ],
//                         "docs": [ "docs/a.md", "docs/b, c.md" ] } },
//     "pauses": [ { "start": 1100, "end": 1160, "tickets": [ 1, 2 ] } ],
//     "interruptions": [ { "start": 1300, "end": 4300, "tickets": [ 1 ] } ],
//     "fullCheckStartedAt": 5000 }
// - Khoá của `tickets` là số ticket (số nguyên từ 1, không đệm số 0); khoá của `phases` là khoá chuẩn chặng:
//   `implement` (thực hiện), `review`, `merge` (gộp), `fix` (sửa lại). Chặng `test` không ghi mốc ở đây.
// - Mỗi chặng (và `waits`, khoảng chờ của ticket) là danh sách khoảng theo thứ tự thời gian; `start` là mốc mở, `end` là mốc
//   đóng (epoch giây). Khoảng không có `end` là đang mở và chỉ được là khoảng cuối. Số giây là tổng các khoảng đã đóng.
// - `hangs` là các sự cố treo của ticket, mỗi sự cố một số giây (không âm, có thể lẻ).
// - `failures` là các lần trượt của ticket theo đúng thứ tự ghi; mỗi lần có `kind` (khoá chuẩn của loại trượt, xem
//   `FAILURE_KINDS` trong metrics.mjs) và `reason` (một dòng, không rỗng, không ký tự điều khiển, tối đa 200 ký tự đếm theo
//   ký tự Unicode, giữ nguyên văn). Cùng loại và cùng lý do ghi hai lần là hai lần trượt.
// - `stuck` là sổ đếm dấu lỗi lặp của ticket (lệnh-con `phat-hien-ket`): `signatures` là danh sách { form, sig, count, nudged }
//   (`form` là `error` hay `report`, `sig` là dấu đã chuẩn hoá không rỗng, tối đa MAX_SIGNATURE_LENGTH ký tự, `count` là số lần gặp,
//   `nudged` là đã nhắc), `nudges` và `flags` là số lần đã trả lời nhắc và đánh dấu cho người.
// - `turns` là số đo cộng dồn của các lượt agent (thực hiện, sửa lại, review) của ticket (lệnh-con `ghi-luot`): đối tượng có các khoá
//   tuỳ chọn `toolCalls` (lượt gọi công cụ), `tokens`, `commits`, `hookSeconds` (giây hook), mỗi khoá là số nguyên không âm; khoá
//   chưa có lần ghi nào thì vắng mặt (chưa có, không phải 0).
// - `docs` là danh sách tên tài liệu cần cập nhật của ticket; không có khoá là chưa ghi, danh sách rỗng là đã ghi và không
//   có tài liệu nào. Mỗi tên là một chuỗi không rỗng, không chứa ký tự điều khiển (kể cả xuống dòng).
// - `notes` là các ghi chú "để sau" của ticket (lệnh-con `ghi-chu-sau`): danh sách chuỗi một dòng như lý do trượt, không trùng nhau;
//   không có khoá là chưa ghi. Chặng `notes` (sửa ghi chú) tính vào tổng thời gian nhưng không là lần trượt và không vào giây làm lại.
// - `pauses` là các khoảng tạm dừng của cả lô; `tickets` là các ticket có chặng mở lúc tạm dừng và được tính khoảng đó.
// - `interruptions` là các khoảng gián đoạn (lô bị ngắt rồi chạy lại): mỗi khoảng là MỘT lần ngắt của cả lô, từ mốc cuối cùng trên
//   đĩa (`start`) tới giờ bắt đầu phiên mới (`end`, luôn có); `tickets` là các ticket có chặng hay khoảng bị đóng lúc đó và được tính
//   khoảng này. Gián đoạn không tính vào chặng, chờ hay tạm dừng nào.
// - `fullCheckStartedAt` có mặt khi một lượt kiểm đầy đủ đang mở (mốc bắt đầu); kết thúc lượt thì khoá bị xoá và lượt
//   được ghi vào tệp mốc của lô.
import { FAILURE_KINDS, FAILURE_KIND_NAMES, PHASES, PHASE_NAMES, TURN_FIELDS, normalizeFailureKind } from './metrics.mjs';
import { cleanCheckCoverage, normalizeCheckResult, updateMarks } from './marks.mjs';
import { foldLabel } from './ticket.mjs';
import { MAX_SIGNATURE_LENGTH, NUDGE_MESSAGES, STUCK_FORMS, normalizeSignature, normalizeStuckForm, stuckAnswer } from './stuck.mjs';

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
const isDuration = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isTicketNumber = (v) => Number.isSafeInteger(v) && v >= 1;
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const show = (v) => JSON.stringify(v) ?? String(v);

// Ký tự điều khiển (C0, DEL, C1) và dấu ngắt dòng/đoạn của Unicode: không được nằm trong tên tài liệu.
const CONTROL_CHARS = /[\p{Cc}\p{Zl}\p{Zp}]/u;

/** Tên chặng gõ vào (khoá, nhãn có dấu hay tên không dấu) → khoá chuẩn; ngoài danh sách (kể cả `test`) → null. */
export function normalizeTimelinePhase(raw) {
  return PHASE_BY_NAME.get(fold(String(raw ?? ''))) ?? null;
}

/**
 * Kiểm danh sách khoảng { start, end? }: mốc mở và đóng là số giây epoch nguyên không âm, đóng không sớm hơn mở, khoảng sau
 * không mở sớm hơn mốc đóng khoảng trước, chỉ khoảng cuối được đang mở. Lỗi ghi vào `errors` kèm đường dẫn trường.
 * Khoảng sai kiểu bị bỏ khỏi kết quả (kèm lỗi).
 */
function cleanSpans(list, where, errors) {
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
      if (i !== list.length - 1) errors.push(`${here}.end: chỉ khoảng cuối được đang mở`);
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
  return clean;
}

/** Lỗi của một tên tài liệu (chuỗi, không rỗng, không ký tự điều khiển); hợp lệ thì null. */
export function docNameError(name) {
  if (typeof name !== 'string') return `tên tài liệu phải là chuỗi: ${show(name)}`;
  if (name.trim() === '') return 'tên tài liệu không được rỗng';
  if (CONTROL_CHARS.test(name)) return `tên tài liệu không được chứa xuống dòng hay ký tự điều khiển: ${show(name)}`;
  return null;
}

/** Độ dài tối đa của lý do một lần trượt, tính theo ký tự. */
export const MAX_FAILURE_REASON = 200;

/** Lỗi của lý do một lần trượt (một dòng, không rỗng, không ký tự điều khiển, tối đa 200 ký tự); hợp lệ thì null. */
export function failureReasonError(reason) {
  if (typeof reason !== 'string') return `lý do trượt phải là chuỗi: ${show(reason)}`;
  if (reason.trim() === '') return 'lý do trượt không được rỗng';
  if (CONTROL_CHARS.test(reason)) return `lý do trượt phải là một dòng, không chứa xuống dòng hay ký tự điều khiển: ${show(reason)}`;
  const length = [...reason].length;
  if (length > MAX_FAILURE_REASON) return `lý do trượt dài ${length} ký tự, tối đa ${MAX_FAILURE_REASON} ký tự`;
  return null;
}

/** Lỗi của một ghi chú "để sau": một dòng, không rỗng, không ký tự điều khiển, dài tối đa như lý do trượt; hợp lệ thì null. */
export function noteError(note) {
  if (typeof note !== 'string') return `ghi chú phải là chuỗi: ${show(note)}`;
  if (note.trim() === '') return 'ghi chú không được rỗng';
  if (CONTROL_CHARS.test(note)) return `ghi chú phải là một dòng, không chứa xuống dòng hay ký tự điều khiển: ${show(note)}`;
  const length = [...note].length;
  if (length > MAX_FAILURE_REASON) return `ghi chú dài ${length} ký tự, tối đa ${MAX_FAILURE_REASON} ký tự`;
  return null;
}

/** Tên loại trượt dạng người dùng gõ của một khoá chuẩn (khoá không có thì chính khoá đó). */
export const failureKindName = (key) => FAILURE_KIND_NAMES[FAILURE_KINDS.findIndex(([k]) => k === key)] ?? key;

const isCount = (v) => Number.isSafeInteger(v) && v >= 0;

/** Kiểm sổ đếm dấu lỗi lặp của một ticket; ghi lỗi vào `errors`, trả sổ sạch (hoặc null khi sai cấu trúc). */
function cleanStuck(stuck, at, errors) {
  if (!isPlainObject(stuck)) return void errors.push(`${at}: phải là một đối tượng { signatures, nudges, flags }`);
  for (const key of Object.keys(stuck)) if (!['signatures', 'nudges', 'flags'].includes(key)) errors.push(`${at}.${key}: trường lạ`);
  if (!isCount(stuck.nudges)) errors.push(`${at}.nudges: phải là số nguyên từ 0 trở lên: ${show(stuck.nudges)}`);
  if (!isCount(stuck.flags)) errors.push(`${at}.flags: phải là số nguyên từ 0 trở lên: ${show(stuck.flags)}`);
  if (!Array.isArray(stuck.signatures)) return void errors.push(`${at}.signatures: phải là danh sách dấu: ${show(stuck.signatures)}`);
  const signatures = [];
  const seen = new Set();
  stuck.signatures.forEach((item, i) => {
    const here = `${at}.signatures[${i}]`;
    if (!isPlainObject(item)) return void errors.push(`${here}: phải là một đối tượng { form, sig, count, nudged }`);
    let bad = false;
    for (const key of Object.keys(item)) if (!['form', 'sig', 'count', 'nudged'].includes(key)) errors.push(`${here}.${key}: trường lạ`);
    if (!Object.hasOwn(STUCK_FORMS, item.form)) {
      errors.push(`${here}.form: dạng dấu không có: ${show(item.form)} (khoá hợp lệ: ${Object.keys(STUCK_FORMS).join(', ')})`);
      bad = true;
    }
    if (typeof item.sig !== 'string' || item.sig.trim() === '' || CONTROL_CHARS.test(item.sig) || [...item.sig].length > MAX_SIGNATURE_LENGTH) {
      errors.push(`${here}.sig: dấu phải là chuỗi một dòng không rỗng, tối đa ${MAX_SIGNATURE_LENGTH} ký tự: ${show(item.sig)}`);
      bad = true;
    }
    if (!Number.isSafeInteger(item.count) || item.count < 1) {
      errors.push(`${here}.count: số lần gặp phải là số nguyên từ 1 trở lên: ${show(item.count)}`);
      bad = true;
    }
    if (typeof item.nudged !== 'boolean') {
      errors.push(`${here}.nudged: phải là true hay false: ${show(item.nudged)}`);
      bad = true;
    }
    if (bad) return;
    const key = `${item.form}\n${item.sig}`;
    if (seen.has(key)) return void errors.push(`${here}: dấu trùng với một dấu đã có cùng dạng: ${show(item.sig)}`);
    seen.add(key);
    signatures.push({ form: item.form, sig: item.sig, count: item.count, nudged: item.nudged });
  });
  return { signatures, nudges: stuck.nudges, flags: stuck.flags };
}

/** Kiểm các trường ngoài `phases` của một ticket; ghi lỗi vào `errors`, trả các trường sạch. */
function cleanTicketExtras(entry, at, errors) {
  const extras = {};
  if (entry.waits !== undefined) {
    if (!Array.isArray(entry.waits)) errors.push(`${at}.waits: phải là danh sách khoảng: ${show(entry.waits)}`);
    else {
      const waits = cleanSpans(entry.waits, `${at}.waits`, errors);
      if (waits.length) extras.waits = waits;
    }
  }
  if (entry.hangs !== undefined) {
    if (!Array.isArray(entry.hangs)) errors.push(`${at}.hangs: phải là danh sách sự cố treo: ${show(entry.hangs)}`);
    else {
      const hangs = [];
      entry.hangs.forEach((hang, i) => {
        const here = `${at}.hangs[${i}]`;
        if (!isPlainObject(hang)) return void errors.push(`${here}: phải là một đối tượng { seconds }`);
        for (const key of Object.keys(hang)) if (key !== 'seconds') errors.push(`${here}.${key}: trường lạ`);
        if (!isDuration(hang.seconds)) return void errors.push(`${here}.seconds: số giây treo phải là số từ 0 trở lên: ${show(hang.seconds)}`);
        hangs.push({ seconds: hang.seconds });
      });
      if (hangs.length) extras.hangs = hangs;
    }
  }
  if (entry.failures !== undefined) {
    if (!Array.isArray(entry.failures)) errors.push(`${at}.failures: phải là danh sách lần trượt: ${show(entry.failures)}`);
    else {
      const failures = [];
      entry.failures.forEach((item, i) => {
        const here = `${at}.failures[${i}]`;
        if (!isPlainObject(item)) return void errors.push(`${here}: phải là một đối tượng { kind, reason }`);
        let bad = false;
        for (const key of Object.keys(item)) if (key !== 'kind' && key !== 'reason') errors.push(`${here}.${key}: trường lạ`);
        if (!FAILURE_KINDS.some(([key]) => key === item.kind)) {
          errors.push(`${here}.kind: loại trượt không có: ${show(item.kind)} (khoá hợp lệ: ${FAILURE_KINDS.map(([key]) => key).join(', ')})`);
          bad = true;
        }
        const problem = failureReasonError(item.reason);
        if (problem) {
          errors.push(`${here}.reason: ${problem}`);
          bad = true;
        }
        if (!bad) failures.push({ kind: item.kind, reason: item.reason });
      });
      if (failures.length) extras.failures = failures;
    }
  }
  if (entry.stuck !== undefined) {
    const stuck = cleanStuck(entry.stuck, `${at}.stuck`, errors);
    if (stuck) extras.stuck = stuck;
  }
  if (entry.turns !== undefined) {
    const at2 = `${at}.turns`;
    if (!isPlainObject(entry.turns)) errors.push(`${at2}: phải là một đối tượng: ${show(entry.turns)}`);
    else {
      const turns = {};
      for (const [key, value] of Object.entries(entry.turns)) {
        if (!TURN_FIELDS.some(([k]) => k === key)) errors.push(`${at2}.${key}: trường lạ`);
        else if (!isCount(value)) errors.push(`${at2}.${key}: phải là số nguyên không âm (không quá ${Number.MAX_SAFE_INTEGER}): ${show(value)}`);
        else turns[key] = value;
      }
      if (Object.keys(turns).length) extras.turns = Object.fromEntries(TURN_FIELDS.filter(([k]) => turns[k] !== undefined).map(([k]) => [k, turns[k]]));
    }
  }
  if (entry.docs !== undefined) {
    if (!Array.isArray(entry.docs)) errors.push(`${at}.docs: phải là danh sách tên tài liệu: ${show(entry.docs)}`);
    else {
      const docs = [];
      entry.docs.forEach((name, i) => {
        const problem = docNameError(name);
        if (problem) errors.push(`${at}.docs[${i}]: ${problem}`);
        else docs.push(name);
      });
      extras.docs = docs;
    }
  }
  if (entry.notes !== undefined) {
    if (!Array.isArray(entry.notes)) errors.push(`${at}.notes: phải là danh sách ghi chú: ${show(entry.notes)}`);
    else {
      const notes = [];
      entry.notes.forEach((note, i) => {
        const problem = noteError(note);
        if (problem) errors.push(`${at}.notes[${i}]: ${problem}`);
        else if (!notes.includes(note)) notes.push(note);
      });
      if (notes.length) extras.notes = notes;
    }
  }
  return extras;
}

/** Kiểm danh sách khoảng tạm dừng của lô. */
function cleanPauses(list, errors) {
  if (!Array.isArray(list)) {
    errors.push(`pauses: phải là danh sách khoảng tạm dừng: ${show(list)}`);
    return [];
  }
  const clean = [];
  let previousEnd = 0;
  list.forEach((pause, i) => {
    const here = `pauses[${i}]`;
    if (!isPlainObject(pause)) return void errors.push(`${here}: phải là một đối tượng { start, end, tickets }`);
    for (const key of Object.keys(pause)) if (!['start', 'end', 'tickets'].includes(key)) errors.push(`${here}.${key}: trường lạ`);
    if (!isSeconds(pause.start)) return void errors.push(`${here}.start: mốc tạm dừng phải là số giây epoch nguyên từ 0 trở lên: ${show(pause.start)}`);
    const out = { start: pause.start };
    if (pause.start < previousEnd) errors.push(`${here}.start: mốc tạm dừng (${pause.start}) sớm hơn mốc chạy tiếp của khoảng trước (${previousEnd})`);
    if (pause.end === undefined || pause.end === null) {
      if (i !== list.length - 1) errors.push(`${here}.end: chỉ khoảng tạm dừng cuối được đang mở`);
    } else if (!isSeconds(pause.end)) {
      return void errors.push(`${here}.end: mốc chạy tiếp phải là số giây epoch nguyên từ 0 trở lên: ${show(pause.end)}`);
    } else if (pause.end < pause.start) {
      return void errors.push(`${here}.end: mốc chạy tiếp (${pause.end}) sớm hơn mốc tạm dừng (${pause.start})`);
    } else {
      out.end = pause.end;
      previousEnd = pause.end;
    }
    if (!Array.isArray(pause.tickets) || !pause.tickets.every(isTicketNumber) || new Set(pause.tickets).size !== pause.tickets.length) {
      return void errors.push(`${here}.tickets: phải là danh sách số ticket nguyên từ 1, không trùng: ${show(pause.tickets)}`);
    }
    out.tickets = [...pause.tickets].sort((a, b) => a - b);
    clean.push(out);
  });
  return clean;
}

/** Kiểm danh sách khoảng gián đoạn của lô: mỗi khoảng có đủ start, end (end không sớm hơn start) và tickets; khoảng sau không bắt đầu sớm hơn khoảng trước kết thúc. */
function cleanInterruptions(list, errors) {
  if (!Array.isArray(list)) {
    errors.push(`interruptions: phải là danh sách khoảng gián đoạn: ${show(list)}`);
    return [];
  }
  const clean = [];
  let previousEnd = 0;
  list.forEach((gap, i) => {
    const here = `interruptions[${i}]`;
    if (!isPlainObject(gap)) return void errors.push(`${here}: phải là một đối tượng { start, end, tickets }`);
    for (const key of Object.keys(gap)) if (!['start', 'end', 'tickets'].includes(key)) errors.push(`${here}.${key}: trường lạ`);
    if (!isSeconds(gap.start)) return void errors.push(`${here}.start: mốc bắt đầu gián đoạn phải là số giây epoch nguyên từ 0 trở lên: ${show(gap.start)}`);
    if (!isSeconds(gap.end)) return void errors.push(`${here}.end: mốc kết thúc gián đoạn phải là số giây epoch nguyên từ 0 trở lên: ${show(gap.end)}`);
    if (gap.end < gap.start) return void errors.push(`${here}.end: mốc kết thúc (${gap.end}) sớm hơn mốc bắt đầu (${gap.start})`);
    if (gap.start < previousEnd) errors.push(`${here}.start: mốc bắt đầu (${gap.start}) sớm hơn mốc kết thúc của khoảng trước (${previousEnd})`);
    if (!Array.isArray(gap.tickets) || !gap.tickets.every(isTicketNumber) || new Set(gap.tickets).size !== gap.tickets.length) {
      return void errors.push(`${here}.tickets: phải là danh sách số ticket nguyên từ 1, không trùng: ${show(gap.tickets)}`);
    }
    previousEnd = gap.end;
    clean.push({ start: gap.start, end: gap.end, tickets: [...gap.tickets].sort((a, b) => a - b) });
  });
  return clean;
}

/**
 * Kiểm và chuẩn hoá nội dung tệp số đo. Thiếu trường, sai kiểu, khoá lạ, mốc âm hay mốc đóng sớm hơn mốc mở thì báo lỗi
 * kèm đường dẫn trường (vd `tickets.1.phases.implement[0].end`); không đoán, không bỏ khoá lạ.
 * @param {object} input
 * @returns {{ ok: true, timeline: object } | { ok: false, errors: string[] }}
 */
export function validateTimeline(input) {
  if (!isPlainObject(input)) return { ok: false, errors: ['số đo lô phải là một đối tượng'] };
  const errors = [];
  for (const key of Object.keys(input)) if (!['tickets', 'pauses', 'interruptions', 'fullCheckStartedAt', 'fullCheckOpen'].includes(key)) errors.push(`trường lạ: ${key}`);
  let fullCheckOpen;
  if (input.fullCheckOpen !== undefined) {
    if (!isPlainObject(input.fullCheckOpen)) errors.push(`fullCheckOpen: phải là một đối tượng: ${show(input.fullCheckOpen)}`);
    else {
      for (const key of Object.keys(input.fullCheckOpen)) if (!['commit', 'tickets', 'merged'].includes(key)) errors.push(`fullCheckOpen.${key}: trường lạ`);
      fullCheckOpen = cleanCheckCoverage(input.fullCheckOpen, errors, 'lượt kiểm đang mở');
    }
  }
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
    for (const key of Object.keys(entry)) if (!['phases', 'waits', 'hangs', 'failures', 'stuck', 'turns', 'docs', 'notes'].includes(key)) errors.push(`${at}.${key}: trường lạ`);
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
      const clean = cleanSpans(list, where, errors);
      if (clean.length) phases[phaseKey] = clean;
    }
    tickets[numberKey] = { phases, extras: cleanTicketExtras(entry, at, errors) };
  }
  const pauses = input.pauses === undefined ? [] : cleanPauses(input.pauses, errors);
  const interruptions = input.interruptions === undefined ? [] : cleanInterruptions(input.interruptions, errors);
  let fullCheckStartedAt;
  if (input.fullCheckStartedAt !== undefined) {
    if (!isSeconds(input.fullCheckStartedAt)) {
      errors.push(`fullCheckStartedAt: mốc bắt đầu lượt kiểm phải là số giây epoch nguyên từ 0 trở lên: ${show(input.fullCheckStartedAt)}`);
    } else fullCheckStartedAt = input.fullCheckStartedAt;
  }
  if (errors.length) return { ok: false, errors };
  // Thứ tự ghi ổn định: ticket theo số (JS đã sắp khoá số), chặng theo thứ tự PHASES, rồi waits, hangs, docs.
  const ordered = {};
  for (const [numberKey, { phases, extras }] of Object.entries(tickets)) {
    ordered[numberKey] = {
      phases: Object.fromEntries(TIMELINE_PHASES.filter(([key]) => phases[key]).map(([key]) => [key, phases[key]])),
      ...Object.fromEntries(['waits', 'hangs', 'failures', 'stuck', 'turns', 'docs', 'notes'].filter((key) => extras[key]).map((key) => [key, extras[key]])),
    };
  }
  const timeline = { tickets: ordered };
  if (pauses.length) timeline.pauses = pauses;
  if (interruptions.length) timeline.interruptions = interruptions;
  if (fullCheckStartedAt !== undefined) timeline.fullCheckStartedAt = fullCheckStartedAt;
  if (fullCheckOpen !== undefined && Object.keys(fullCheckOpen).length) timeline.fullCheckOpen = fullCheckOpen;
  return { ok: true, timeline };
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

const fail = (...errors) => ({ ok: false, errors });

/** Lỗi của số ticket (phải có trong lô) và giờ (số nguyên không âm). */
function ticketErrors(ticket, knownTickets) {
  return !isTicketNumber(ticket) || !(knownTickets ?? []).includes(ticket) ? [`ticket không có trong lô: ${show(ticket)}`] : [];
}
const atErrors = (at) => (isSeconds(at) ? [] : [`giờ phải là số giây epoch nguyên từ 0 trở lên: ${show(at)}`]);

/**
 * Kiểm đầu vào của lệnh mở hay đóng: số ticket có trong lô, tên chặng trong danh sách, giờ là số nguyên không âm.
 * Giá trị lạ không bao giờ thành khoá trong tệp.
 */
function checkInput({ ticket, phase, at }, knownTickets) {
  const errors = ticketErrors(ticket, knownTickets);
  const key = normalizeTimelinePhase(phase);
  if (!key) errors.push(`chặng không có: ${show(phase)} (hợp lệ: ${TIMELINE_PHASE_NAMES.join(', ')})`);
  errors.push(...atErrors(at));
  return { errors, key };
}

/** Các chặng của ticket tự đóng khi mở chặng review của chính ticket đó. */
const AUTO_CLOSED_BY_REVIEW = Object.freeze(['implement', 'fix', 'notes']);

const label = (ticket, key) => `ticket ${ticket}, chặng ${PHASE_LABEL.get(key)}`;
const clone = (timeline) => JSON.parse(JSON.stringify(timeline ?? { tickets: {} }));
const entryOf = (timeline, ticket) => (timeline.tickets[ticket] ??= { phases: {} });

/** Mở một khoảng mới ở cuối `spans` tại giờ `at`; từ chối (trả lời lỗi) khi khoảng cuối đang mở hay `at` sớm hơn mốc đóng của nó. */
function openSpan(spans, at, what) {
  const last = spans[spans.length - 1];
  if (last && last.end === undefined) return `${what} đang mở từ ${last.start}, không mở lại`;
  if (last && at < last.end) return `giờ mở (${at}) sớm hơn mốc đóng gần nhất (${last.end}) của ${what}`;
  spans.push({ start: at });
  return null;
}

/** Đóng khoảng cuối đang mở của `spans` tại giờ `at`; từ chối (trả lời lỗi) khi chưa mở hay `at` sớm hơn mốc mở. */
function closeSpan(spans, at, what) {
  const last = spans[spans.length - 1];
  if (!last || last.end !== undefined) return `${what} chưa mở, không đóng được`;
  if (at < last.start) return `giờ đóng (${at}) sớm hơn giờ mở (${last.start}) của ${what}`;
  last.end = at;
  return null;
}

/**
 * Mở một chặng của một ticket tại giờ `at`. Chặng đang mở thì từ chối; mở lại chặng đã đóng thì thêm một khoảng mới.
 * @param {object | null} existing số đo đã chuẩn hoá đang có (null nếu chưa có tệp)
 * @param {{ ticket: number, phase: string, at: number }} input
 * @param {number[]} knownTickets số các ticket có trong lô
 */
export function openPhase(existing, input, knownTickets) {
  const { errors, key } = checkInput(input, knownTickets);
  if (errors.length) return fail(...errors);
  const timeline = clone(existing);
  const entry = entryOf(timeline, input.ticket);
  const spans = (entry.phases[key] ??= []);
  const problem = openSpan(spans, input.at, label(input.ticket, key));
  if (problem) return fail(problem);
  // Mở review thì đóng, tại cùng giờ, các chặng thực hiện, sửa lại, sửa ghi chú còn mở của chính ticket này (khỏi đếm trùng).
  const closed = [];
  if (key === 'review') {
    for (const other of AUTO_CLOSED_BY_REVIEW) {
      const open = entry.phases[other]?.[entry.phases[other].length - 1];
      if (!open || open.end !== undefined) continue;
      const refused = closeSpan(entry.phases[other], input.at, label(input.ticket, other));
      if (refused) return fail(refused);
      closed.push(other);
    }
  }
  const validated = validateTimeline(timeline);
  return validated.ok ? { ...validated, closed } : validated;
}

/**
 * Đóng một chặng đang mở của một ticket tại giờ `at`. Chặng chưa mở thì từ chối; giờ đóng sớm hơn giờ mở của khoảng đó thì từ chối.
 * Tham số như `openPhase`.
 */
export function closePhase(existing, input, knownTickets) {
  const { errors, key } = checkInput(input, knownTickets);
  if (errors.length) return fail(...errors);
  const timeline = clone(existing);
  const problem = closeSpan(timeline.tickets[input.ticket]?.phases?.[key] ?? [], input.at, label(input.ticket, key));
  return problem ? fail(problem) : validateTimeline(timeline);
}

/**
 * Mở khoảng chờ của một ticket tại giờ `at` (chờ ticket khác hay chờ gộp). Đang chờ thì từ chối; mở lại thì thêm khoảng mới.
 * @param {object | null} existing
 * @param {{ ticket: number, at: number }} input
 * @param {number[]} knownTickets
 */
export function openWait(existing, input, knownTickets) {
  const errors = [...ticketErrors(input.ticket, knownTickets), ...atErrors(input.at)];
  if (errors.length) return fail(...errors);
  const timeline = clone(existing);
  const problem = openSpan((entryOf(timeline, input.ticket).waits ??= []), input.at, `ticket ${input.ticket}, khoảng chờ`);
  return problem ? fail(problem) : validateTimeline(timeline);
}

/** Đóng khoảng chờ đang mở của một ticket tại giờ `at`. Chưa mở thì từ chối. Tham số như `openWait`. */
export function closeWait(existing, input, knownTickets) {
  const errors = [...ticketErrors(input.ticket, knownTickets), ...atErrors(input.at)];
  if (errors.length) return fail(...errors);
  const timeline = clone(existing);
  const problem = closeSpan(timeline.tickets[input.ticket]?.waits ?? [], input.at, `ticket ${input.ticket}, khoảng chờ`);
  return problem ? fail(problem) : validateTimeline(timeline);
}

/** Số các ticket đang có chặng mở (khoảng cuối của một chặng chưa đóng) trong số đo. */
function ticketsWithOpenPhase(timeline) {
  return Object.entries(timeline.tickets)
    .filter(([, { phases }]) => Object.values(phases).some((spans) => spans[spans.length - 1]?.end === undefined))
    .map(([number]) => Number(number));
}

/**
 * Ghi tạm dừng của cả lô tại giờ `at`. Khoảng tạm dừng tính cho mọi ticket đang có chặng mở lúc này (ghi lại danh sách đó).
 * Đang tạm dừng thì từ chối.
 * @param {object | null} existing
 * @param {{ at: number }} input
 */
export function startPause(existing, input) {
  const errors = atErrors(input.at);
  if (errors.length) return fail(...errors);
  const timeline = clone(existing);
  const pauses = (timeline.pauses ??= []);
  const last = pauses[pauses.length - 1];
  if (last && last.end === undefined) return fail(`lô đang tạm dừng từ ${last.start}, không tạm dừng lại`);
  if (last && input.at < last.end) return fail(`giờ tạm dừng (${input.at}) sớm hơn mốc chạy tiếp gần nhất (${last.end})`);
  pauses.push({ start: input.at, tickets: ticketsWithOpenPhase(timeline) });
  return validateTimeline(timeline);
}

/** Ghi chạy tiếp của cả lô tại giờ `at`. Lô không đang tạm dừng thì từ chối. Tham số như `startPause`. */
export function endPause(existing, input) {
  const errors = atErrors(input.at);
  if (errors.length) return fail(...errors);
  const timeline = clone(existing);
  const last = (timeline.pauses ?? [])[(timeline.pauses ?? []).length - 1];
  if (!last || last.end !== undefined) return fail('lô không đang tạm dừng, không chạy tiếp được');
  if (input.at < last.start) return fail(`giờ chạy tiếp (${input.at}) sớm hơn giờ tạm dừng (${last.start})`);
  last.end = input.at;
  return validateTimeline(timeline);
}

/**
 * Ghi một sự cố treo của một ticket kèm số giây (không âm, có thể lẻ).
 * @param {object | null} existing
 * @param {{ ticket: number, seconds: number }} input
 * @param {number[]} knownTickets
 */
export function addHang(existing, input, knownTickets) {
  const errors = ticketErrors(input.ticket, knownTickets);
  if (!isDuration(input.seconds)) errors.push(`số giây treo phải là số từ 0 trở lên: ${show(input.seconds)}`);
  if (errors.length) return fail(...errors);
  const timeline = clone(existing);
  (entryOf(timeline, input.ticket).hangs ??= []).push({ seconds: input.seconds });
  return validateTimeline(timeline);
}

/**
 * Ghi số đo của MỘT lượt agent (thực hiện, sửa lại hay review) của một ticket: lượt gọi công cụ, token, số commit, giây hook; mỗi số
 * tuỳ chọn (số nguyên không âm), phải có ít nhất một số. Cộng dồn vào số đã ghi của ticket; số không truyền giữ nguyên (không có lần
 * ghi nào thì vẫn vắng mặt). Gọi hai lần là hai lượt: lời lệnh chạy lô chịu trách nhiệm gọi đúng một lần mỗi lượt. Số sai dạng, không
 * có số nào, tổng vượt số nguyên an toàn hay ticket không có trong lô thì từ chối.
 * @param {object | null} existing
 * @param {{ ticket: number, toolCalls?: number, tokens?: number, commits?: number, hookSeconds?: number }} input
 * @param {number[]} knownTickets
 */
export function addTurnMetrics(existing, input, knownTickets) {
  const errors = ticketErrors(input.ticket, knownTickets);
  const given = TURN_FIELDS.filter(([key]) => input[key] !== undefined);
  for (const [key, option] of given) if (!isCount(input[key])) errors.push(`--${option} phải là số nguyên không âm: ${show(input[key])}`);
  if (!given.length) errors.push(`không có số nào để ghi (cần ít nhất một trong ${TURN_FIELDS.map(([, option]) => `--${option}`).join(', ')})`);
  if (errors.length) return fail(...errors);
  const timeline = clone(existing);
  const turns = (entryOf(timeline, input.ticket).turns ??= {});
  for (const [key, option] of given) {
    turns[key] = (turns[key] ?? 0) + input[key];
    if (!isCount(turns[key])) return fail(`--${option}: tổng cộng dồn vượt ${Number.MAX_SAFE_INTEGER}`);
  }
  return validateTimeline(timeline);
}

/**
 * Tổng bốn số đo lượt của một ticket: { toolCalls, tokens, commits, hookSeconds }, mỗi số là null khi chưa có lần ghi nào (chưa có, không phải 0).
 * @param {object | null} timeline
 * @param {number} ticket
 */
export function ticketTurns(timeline, ticket) {
  const turns = timeline?.tickets?.[ticket]?.turns ?? {};
  return Object.fromEntries(TURN_FIELDS.map(([key]) => [key, turns[key] ?? null]));
}

/**
 * Ghi một lần trượt của một ticket: loại (khoá tiếng Anh, tên không dấu hay có dấu của danh sách loại hiện có; ghi thành khoá
 * chuẩn) và lý do. Mỗi lần gọi thêm một lần trượt ở cuối danh sách, kể cả khi trùng loại và lý do với lần trước. Loại lạ, lý do
 * rỗng, nhiều dòng, có ký tự điều khiển hay dài hơn 200 ký tự, ticket không có trong lô thì từ chối.
 * @param {object | null} existing
 * @param {{ ticket: number, kind: string, reason: string }} input
 * @param {number[]} knownTickets
 */
export function addFailure(existing, input, knownTickets) {
  const errors = ticketErrors(input.ticket, knownTickets);
  const kind = normalizeFailureKind(input.kind);
  if (!kind) errors.push(`loại trượt không có: ${show(input.kind)} (hợp lệ: ${FAILURE_KIND_NAMES.join(', ')})`);
  const problem = failureReasonError(input.reason);
  if (problem) errors.push(problem);
  if (errors.length) return fail(...errors);
  const timeline = clone(existing);
  (entryOf(timeline, input.ticket).failures ??= []).push({ kind, reason: input.reason });
  return validateTimeline(timeline);
}

/**
 * Ghi một lần gặp dấu lỗi lặp của một ticket và trả lời: tiếp tục, nhắc (kèm câu nhắc mẫu) hay đánh dấu cho người (luật ở `stuck.mjs`).
 * Dấu được chuẩn hoá và cắt đầu; cùng dạng và cùng dấu thì đếm chung trong tệp số đo (đếm tiếp sau khi phiên bị ngắt). Dấu rỗng sau
 * chuẩn hoá, dạng lạ hay ticket không có trong lô thì từ chối. Không bao giờ trả lời dừng.
 * @param {object | null} existing
 * @param {{ ticket: number, form?: string, signature: string }} input `form` mặc định là `error`
 * @param {number[]} knownTickets
 * @returns {{ ok: true, timeline: object, answer: string, count: number, signature: string, form: string, message: string | null }
 *   | { ok: false, errors: string[] }}
 */
export function addStuck(existing, input, knownTickets) {
  const errors = ticketErrors(input.ticket, knownTickets);
  const form = normalizeStuckForm(input.form ?? 'error');
  if (!form) errors.push(`dạng dấu không có: ${show(input.form)} (hợp lệ: ${Object.values(STUCK_FORMS).join(', ')})`);
  const signature = normalizeSignature(input.signature);
  if (!signature) errors.push('dấu rỗng sau khi chuẩn hoá (bỏ số, đường dẫn, dấu thời gian, khoảng trắng), không ghi');
  if (errors.length) return fail(...errors);
  const timeline = clone(existing);
  const stuck = (entryOf(timeline, input.ticket).stuck ??= { signatures: [], nudges: 0, flags: 0 });
  let item = stuck.signatures.find((s) => s.form === form && s.sig === signature);
  if (!item) stuck.signatures.push((item = { form, sig: signature, count: 0, nudged: false }));
  item.count += 1;
  const answer = stuckAnswer(form, item.count, item.nudged);
  if (answer === 'nhac') {
    item.nudged = true;
    stuck.nudges += 1;
  } else if (answer === 'danh-dau') stuck.flags += 1;
  const validated = validateTimeline(timeline);
  if (!validated.ok) return validated;
  return { ok: true, timeline: validated.timeline, answer, count: item.count, signature, form, message: answer === 'nhac' ? NUDGE_MESSAGES[form] : null };
}

/**
 * Ghi danh sách tài liệu cần cập nhật của một ticket; ghi lại thì thay danh sách cũ. Danh sách rỗng là hợp lệ (ticket không có
 * tài liệu cần cập nhật, khác với chưa ghi). Tên có xuống dòng hay ký tự điều khiển, tên rỗng thì từ chối.
 * @param {object | null} existing
 * @param {{ ticket: number, docs: string[] }} input
 * @param {number[]} knownTickets
 */
export function setDocs(existing, input, knownTickets) {
  const errors = ticketErrors(input.ticket, knownTickets);
  if (!Array.isArray(input.docs)) errors.push('danh sách tài liệu phải là một danh sách');
  else input.docs.forEach((name) => void (docNameError(name) && errors.push(docNameError(name))));
  if (errors.length) return fail(...errors);
  const timeline = clone(existing);
  entryOf(timeline, input.ticket).docs = [...input.docs];
  return validateTimeline(timeline);
}

/**
 * Ghi một ghi chú "để sau" (một dòng) của một ticket; mỗi lần gọi thêm một ghi chú ở cuối danh sách. Ghi lặp đúng ghi chú đã có
 * của ticket đó thì không thêm dòng (`added` false, vẫn ok). Ghi chú rỗng, nhiều dòng, có ký tự điều khiển, dài hơn
 * MAX_FAILURE_REASON ký tự hay ticket không có trong lô thì từ chối. Ghi chú chỉ được lưu và in, không đem chạy.
 * @param {object | null} existing
 * @param {{ ticket: number, note: string }} input
 * @param {number[]} knownTickets
 */
export function addNote(existing, input, knownTickets) {
  const errors = ticketErrors(input.ticket, knownTickets);
  const problem = noteError(input.note);
  if (problem) errors.push(problem);
  if (errors.length) return fail(...errors);
  const timeline = clone(existing);
  const entry = entryOf(timeline, input.ticket);
  const added = !entry.notes?.includes(input.note);
  if (added) (entry.notes ??= []).push(input.note);
  const validated = validateTimeline(timeline);
  return validated.ok ? { ...validated, added } : validated;
}

/** Các ghi chú "để sau" của cả lô: danh sách { ticket, note }, ticket theo số rồi theo thứ tự ghi; không có thì danh sách rỗng. */
export function batchNotes(timeline) {
  return Object.entries(timeline?.tickets ?? {})
    .map(([number, entry]) => [Number(number), entry.notes ?? []])
    .sort((a, b) => a[0] - b[0])
    .flatMap(([ticket, notes]) => notes.map((note) => ({ ticket, note })));
}

/** In danh sách "Ghi chú đáng thành ticket" (kết quả `batchNotes`); không có thì ghi "không có". */
export function formatBatchNotes(notes) {
  if (!notes.length) return 'Ghi chú đáng thành ticket: không có.';
  return [`Ghi chú đáng thành ticket (${notes.length}):`, ...notes.map((n) => `- ticket ${String(n.ticket).padStart(2, '0')}: ${n.note}`)].join('\n');
}

/**
 * Ghi mốc bắt đầu một lượt kiểm đầy đủ tại giờ `at`. Một lượt đang mở thì từ chối.
 * @param {object | null} existing
 * @param {{ at: number }} input
 */
export function startFullCheck(existing, input, knownTickets) {
  const errors = atErrors(input.at);
  const coverage = cleanCheckCoverage(input, errors);
  errors.push(...unknownTicketErrors(coverage.tickets, knownTickets));
  if (errors.length) return fail(...errors);
  const timeline = clone(existing);
  if (timeline.fullCheckStartedAt !== undefined) return fail(`lượt kiểm đầy đủ đang mở từ ${timeline.fullCheckStartedAt}, không bắt đầu lại`);
  timeline.fullCheckStartedAt = input.at;
  if (Object.keys(coverage).length) timeline.fullCheckOpen = coverage;
  return validateTimeline(timeline);
}

/** Lỗi cho số ticket được phủ không có trong lô (`known` không truyền thì không kiểm). */
function unknownTicketErrors(tickets, known) {
  if (!tickets || !known) return [];
  const missing = tickets.filter((n) => !known.includes(n));
  return missing.length ? [`ticket được phủ không có trong lô: ${missing.join(', ')}`] : [];
}

/**
 * Ghi mốc kết thúc lượt kiểm đầy đủ đang mở tại giờ `at` kèm kết quả (`xanh`, `do`, `đỏ`). Công cụ tự tính độ dài lượt, nối
 * lượt vào mốc của lô (`existingMarks`, định dạng của `marks.mjs`) và xoá mốc mở khỏi số đo. Chưa có lượt mở, kết quả lạ hay
 * giờ sớm hơn mốc bắt đầu thì từ chối.
 * @param {object | null} existing số đo hiện có
 * @param {object | null} existingMarks mốc lô hiện có (đã chuẩn hoá)
 * @param {{ at: number, result: string }} input
 * @returns {{ ok: true, timeline: object, marks: object, seconds: number, result: string } | { ok: false, errors: string[] }}
 */
export function finishFullCheck(existing, existingMarks, input, knownTickets) {
  const errors = atErrors(input.at);
  const result = normalizeCheckResult(input.result);
  if (!result) errors.push(`kết quả lượt kiểm đầy đủ phải là xanh hoặc do: ${show(input.result)}`);
  const given = cleanCheckCoverage({ commit: input.commit, tickets: input.tickets }, errors);
  errors.push(...unknownTicketErrors(given.tickets, knownTickets));
  if (errors.length) return fail(...errors);
  const started = existing?.fullCheckStartedAt;
  if (started === undefined) return fail('chưa có mốc bắt đầu lượt kiểm đầy đủ, không kết thúc được');
  if (input.at < started) return fail(`giờ kết thúc lượt kiểm (${input.at}) sớm hơn giờ bắt đầu (${started})`);
  const seconds = input.at - started;
  // Điểm kiểm và ticket được phủ lúc kết thúc thắng cái đã ghi lúc bắt đầu; số mục gộp lấy lúc bắt đầu (trạng thái được kiểm), không có thì lúc kết thúc.
  const coverage = { ...(existing.fullCheckOpen ?? {}), ...given };
  if (coverage.tickets && coverage.merged === undefined) coverage.merged = existingMarks?.merges?.length ?? 0;
  const marked = updateMarks(existingMarks, { addFullChecks: [{ seconds, result, ...coverage }] });
  if (!marked.ok) return fail(...marked.errors);
  const timeline = clone(existing);
  delete timeline.fullCheckStartedAt;
  delete timeline.fullCheckOpen;
  const validated = validateTimeline(timeline);
  return validated.ok ? { ok: true, timeline: validated.timeline, marks: marked.marks, seconds, result } : validated;
}

/** Mốc muộn nhất trên đĩa (số đo và mốc lô) kèm lời mô tả; không có mốc nào thì null. */
function lastMark(timeline, marks) {
  let best = null;
  const see = (value, what) => {
    if (value !== undefined && (best === null || value > best.value)) best = { value, label: what };
  };
  for (const [number, entry] of Object.entries(timeline?.tickets ?? {})) {
    for (const [key, spans] of Object.entries(entry.phases)) {
      for (const s of spans) {
        see(s.start, `ticket ${number}, chặng ${PHASE_LABEL.get(key)}, mốc mở`);
        see(s.end, `ticket ${number}, chặng ${PHASE_LABEL.get(key)}, mốc đóng`);
      }
    }
    for (const s of entry.waits ?? []) {
      see(s.start, `ticket ${number}, khoảng chờ, mốc mở`);
      see(s.end, `ticket ${number}, khoảng chờ, mốc đóng`);
    }
  }
  for (const p of timeline?.pauses ?? []) {
    see(p.start, 'mốc tạm dừng của lô');
    see(p.end, 'mốc chạy tiếp của lô');
  }
  for (const g of timeline?.interruptions ?? []) see(g.end, 'mốc kết thúc gián đoạn trước');
  see(timeline?.fullCheckStartedAt, 'mốc bắt đầu lượt kiểm đầy đủ');
  see(marks?.startedAt, 'mốc bắt đầu lô');
  see(marks?.finishedAt, 'mốc gộp ticket cuối');
  return best;
}

/**
 * Bắt đầu một phiên chạy lô tại giờ `at`. Mốc bắt đầu lô chưa có thì ghi `at`; đã có thì giữ. Chặng, khoảng chờ, khoảng tạm dừng
 * hay lượt kiểm đầy đủ còn mở từ phiên trước bị đóng tại mốc cuối cùng trên đĩa (số đo và mốc lô); lượt kiểm đang mở bị bỏ, không
 * ghi thành một lượt. Khoảng từ mốc đó tới `at` ghi là một gián đoạn của cả lô, tính cho từng ticket có chặng hay khoảng bị đóng.
 * Không có gì mở thì không ghi gián đoạn (gọi lặp không ghi thêm). Giờ sớm hơn mốc cuối cùng trên đĩa thì từ chối.
 * @param {object | null} existing số đo hiện có (đã chuẩn hoá; null nếu chưa có tệp)
 * @param {object | null} existingMarks mốc lô hiện có (đã chuẩn hoá; null nếu chưa có tệp)
 * @param {{ at: number }} input
 * @returns {{ ok: true, timeline: object, marks: object | null, startedBatch: boolean, changedTimeline: boolean,
 *   closed: { phases: object[], waits: object[], pause: object | null, fullCheckDropped: number | null },
 *   interruption: { from: number, to: number, seconds: number, tickets: number[] } | null } | { ok: false, errors: string[] }}
 */
export function startSession(existing, existingMarks, input) {
  const errors = atErrors(input.at);
  if (errors.length) return fail(...errors);
  const { at } = input;
  const last = lastMark(existing, existingMarks);
  if (last && at < last.value) return fail(`giờ hiện tại (${at}) sớm hơn mốc cuối cùng trên đĩa (${last.value}, ${last.label})`);
  const timeline = clone(existing);
  const closed = { phases: [], waits: [], pause: null, fullCheckDropped: null };
  const affected = new Set();
  for (const [number, entry] of Object.entries(timeline.tickets)) {
    for (const [key] of TIMELINE_PHASES) {
      const span = entry.phases[key]?.at(-1);
      if (span && span.end === undefined) {
        span.end = last.value;
        closed.phases.push({ ticket: Number(number), phase: key, start: span.start, end: span.end });
        affected.add(Number(number));
      }
    }
    const wait = entry.waits?.at(-1);
    if (wait && wait.end === undefined) {
      wait.end = last.value;
      closed.waits.push({ ticket: Number(number), start: wait.start, end: wait.end });
      affected.add(Number(number));
    }
  }
  const pause = timeline.pauses?.at(-1);
  if (pause && pause.end === undefined) {
    pause.end = last.value;
    closed.pause = { start: pause.start, end: pause.end, tickets: [...pause.tickets] };
    for (const n of pause.tickets) affected.add(n);
  }
  if (timeline.fullCheckStartedAt !== undefined) {
    closed.fullCheckDropped = timeline.fullCheckStartedAt;
    delete timeline.fullCheckStartedAt;
    delete timeline.fullCheckOpen;
  }
  const changedTimeline = closed.phases.length > 0 || closed.waits.length > 0 || closed.pause !== null || closed.fullCheckDropped !== null;
  let interruption = null;
  if (changedTimeline) {
    const tickets = [...affected].sort((a, b) => a - b);
    (timeline.interruptions ??= []).push({ start: last.value, end: at, tickets });
    interruption = { from: last.value, to: at, seconds: at - last.value, tickets };
  }
  const validated = validateTimeline(timeline);
  if (!validated.ok) return validated;
  const startedBatch = existingMarks?.startedAt === undefined;
  let marks = existingMarks;
  if (startedBatch) {
    const marked = updateMarks(existingMarks, { startedAt: at });
    if (!marked.ok) return fail(...marked.errors);
    marks = marked.marks;
  }
  return { ok: true, timeline: validated.timeline, marks, startedBatch, changedTimeline, closed, interruption };
}

/**
 * Cờ "cần hỏi gộp nhánh đích" từ số commit nhánh lô đang sau nhánh đích: lớn hơn 0 thì có cờ kèm số commit, bằng 0 thì không.
 * Chủ dự án đã trả lời "khong-gop" thì cờ tắt (vẫn giữ số commit và nêu câu trả lời); "gop" hay chưa trả lời thì cờ theo số commit.
 * @param {number} behind
 * @param {string | null} [answer] câu trả lời đã ghi trong tệp mốc
 * @returns {{ ask: boolean, behind: number, answer?: string }}
 */
export function staleLotFlag(behind, answer = null) {
  const stale = Number.isInteger(behind) && behind > 0;
  if (answer === 'khong-gop') return { ask: false, behind, answer };
  return { ask: stale, behind };
}

/** Tóm tắt kết quả của `startSession` cho người đọc: mốc bắt đầu lô, những gì đã đóng, số giây gián đoạn. */
export function formatSession(result, at) {
  const lines = [result.startedBatch ? `Đã ghi mốc bắt đầu lô ${at}.` : 'Mốc bắt đầu lô đã có, giữ nguyên.'];
  const { closed, interruption } = result;
  if (!interruption) {
    lines.push('Không có gì đang mở từ phiên trước, không ghi gián đoạn.');
    return lines.join('\n');
  }
  for (const p of closed.phases) lines.push(`Đã đóng chặng ${PHASE_LABEL.get(p.phase)} của ticket ${p.ticket} tại ${p.end} (mở từ ${p.start}).`);
  for (const w of closed.waits) lines.push(`Đã đóng khoảng chờ của ticket ${w.ticket} tại ${w.end} (mở từ ${w.start}).`);
  if (closed.pause) lines.push(`Đã đóng khoảng tạm dừng của lô tại ${closed.pause.end} (từ ${closed.pause.start}).`);
  if (closed.fullCheckDropped !== null) lines.push(`Đã bỏ lượt kiểm đầy đủ đang mở từ ${closed.fullCheckDropped} (không ghi thành một lượt).`);
  lines.push(
    `Gián đoạn ${interruption.seconds} giây (từ ${interruption.from} tới ${interruption.to}), ` +
      `ghi cho ${interruption.tickets.length ? `ticket ${interruption.tickets.join(', ')}` : 'không ticket nào'} và một lần cho cả lô.`,
  );
  return lines.join('\n');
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

/**
 * Thời gian chờ, tạm dừng, sự cố treo và danh sách tài liệu của một ticket. Mục nào chưa ghi gì thì null (chưa có, không phải 0):
 * `waitSeconds` và `pausedSeconds` là tổng các khoảng đã đóng, `hangs` là { count, seconds }, `docs` là danh sách (có thể rỗng).
 * Khoảng tạm dừng tính cho ticket có tên trong `tickets` của khoảng đó. `waitOpen` và `pausedOpen` báo còn khoảng đang mở.
 * `failures` là danh sách { kind, name, reason } theo thứ tự ghi (khoá chuẩn, tên người dùng gõ và lý do nguyên văn; null nếu chưa ghi lần nào).
 * `interruptions` là { count, seconds } của các khoảng gián đoạn tính cho ticket (null nếu không có); gián đoạn không cộng vào chặng nào.
 * @param {object | null} timeline
 * @param {number} ticket
 */
export function ticketMeasures(timeline, ticket) {
  const entry = timeline?.tickets?.[ticket];
  const sum = (spans) => {
    const closed = spans.filter((s) => s.end !== undefined);
    return closed.length ? closed.reduce((total, s) => total + (s.end - s.start), 0) : null;
  };
  const waits = entry?.waits ?? [];
  const pauses = (timeline?.pauses ?? []).filter((p) => p.tickets.includes(ticket));
  const hangs = entry?.hangs ?? [];
  const gaps = (timeline?.interruptions ?? []).filter((g) => g.tickets.includes(ticket));
  return {
    interruptions: gaps.length ? { count: gaps.length, seconds: gaps.reduce((total, g) => total + (g.end - g.start), 0) } : null,
    waitSeconds: sum(waits),
    waitOpen: waits.some((s) => s.end === undefined),
    pausedSeconds: sum(pauses),
    pausedOpen: pauses.some((p) => p.end === undefined),
    hangs: hangs.length ? { count: hangs.length, seconds: hangs.reduce((total, h) => total + h.seconds, 0) } : null,
    failures: entry?.failures?.length ? entry.failures.map(({ kind, reason }) => ({ kind, name: failureKindName(kind), reason })) : null,
    turns: ticketTurns(timeline, ticket),
    stuck: entry?.stuck && (entry.stuck.nudges > 0 || entry.stuck.flags > 0) ? { nudges: entry.stuck.nudges, flags: entry.stuck.flags } : null,
    docs: entry?.docs ? [...entry.docs] : null,
    notes: entry?.notes?.length ? [...entry.notes] : null,
  };
}

/**
 * Số đo của một ticket để ghi vào mục kết quả, lấy từ tệp số đo (lệnh ghi kết quả không truyền tham số thời gian).
 * Ticket không có sự kiện nào trong tệp số đo (không chặng, không khoảng chờ, không sự cố treo, không lần trượt, không nằm trong
 * khoảng tạm dừng hay gián đoạn nào) thì `hasEvents` là false và không có số đo: phần số đo để trống, không ghi 0 thay cho không biết.
 * Có sự kiện: ticket còn chặng hay khoảng đang mở thì từ chối (nêu tên chặng); không thì trả số giây năm chặng (chặng không có
 * khoảng đã đóng, kể cả chặng test, là 0), chờ, tạm dừng, sự cố treo (0 lần khi không có), gián đoạn (chỉ khi lớn hơn 0) và danh sách
 * lần trượt { kind, reason } theo thứ tự ghi.
 * @param {object | null} timeline số đo đã chuẩn hoá (null nếu chưa có tệp)
 * @param {number | null} ticket số ticket (null: không tra được, coi như không có sự kiện)
 */
export function timelineResultMetrics(timeline, ticket) {
  const entry = isTicketNumber(ticket) ? timeline?.tickets?.[ticket] : undefined;
  const measures = isTicketNumber(ticket) ? ticketMeasures(timeline, ticket) : null;
  const hasEvents =
    measures !== null &&
    Boolean(
      Object.keys(entry?.phases ?? {}).length ||
        entry?.waits?.length ||
        entry?.hangs?.length ||
        entry?.failures?.length ||
        measures.stuck ||
        measures.interruptions ||
        (timeline?.pauses ?? []).some((p) => p.tickets.includes(ticket)),
    );
  const turns = measures !== null && Object.values(measures.turns).some((v) => v !== null) ? measures.turns : null;
  if (!hasEvents) return turns ? { ok: true, hasEvents: false, turns } : { ok: true, hasEvents: false };
  const seconds = phaseSeconds(timeline, ticket);
  const open = TIMELINE_PHASES.filter(([key]) => seconds[key].open).map(([, text]) => `chặng ${text}`);
  if (measures.waitOpen) open.push('khoảng chờ');
  if (measures.pausedOpen) open.push('khoảng tạm dừng');
  if (open.length) {
    return fail(`ticket ${ticket} còn đang mở: ${open.join(', ')}; đóng (dong-chang, dong-cho, chay-tiep) trước khi ghi kết quả`);
  }
  const durations = {};
  // Chặng sửa ghi chú chỉ có mặt khi ticket có chặng đó: ticket không có thì mục kết quả giữ nguyên như trước.
  for (const [key] of PHASES) if (key !== 'notes' || seconds.notes.seconds !== null) durations[key] = seconds[key]?.seconds ?? 0;
  return {
    ok: true,
    hasEvents: true,
    durations,
    waitSeconds: measures.waitSeconds ?? 0,
    pausedSeconds: measures.pausedSeconds ?? 0,
    hangs: measures.hangs ?? { count: 0, seconds: 0 },
    interruptions: measures.interruptions && measures.interruptions.seconds > 0 ? measures.interruptions : null,
    failures: (measures.failures ?? []).map(({ kind, reason }) => ({ kind, reason })),
    stuck: measures.stuck,
    turns,
  };
}

/**
 * Luật khớp giữa số lần trượt đã ghi và số lần sửa khi ghi kết quả cuối: trạng thái đạt thì hai số bằng nhau; trạng thái hỏng thì
 * số lần trượt bằng số lần sửa cộng một (lần trượt cuối không được sửa). Trạng thái khác không áp luật. Lệch thì trả lời lỗi nêu hai
 * con số; khớp (hay không áp) thì null.
 * @param {string} status trạng thái đã chuẩn hoá
 * @param {number} fixAttempts số lần sửa truyền vào (không truyền thì 0)
 * @param {number} failureCount số lần trượt đã ghi
 */
export function failureCountError(status, fixAttempts, failureCount) {
  if (status === 'dat' && failureCount !== fixAttempts) {
    return `trạng thái đạt: số lần sửa ${fixAttempts} khác số lần trượt đã ghi ${failureCount} (hai số phải bằng nhau; ghi lần trượt bằng ghi-truot)`;
  }
  if (status === 'hong' && failureCount !== fixAttempts + 1) {
    return `trạng thái hỏng: số lần trượt đã ghi ${failureCount} khác số lần sửa ${fixAttempts} cộng một (${fixAttempts + 1}) (ghi lần trượt bằng ghi-truot)`;
  }
  return null;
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

/** In thời gian chờ, tạm dừng, sự cố treo và tài liệu của một ticket (kết quả của `ticketMeasures`); mục chưa ghi in "chưa ghi". */
export function formatTicketMeasures(measures) {
  const seconds = (s, open) => `${s === null ? 'chưa ghi' : s}${open ? ' (đang mở)' : ''}`;
  const lines = [
    `  chờ: ${seconds(measures.waitSeconds, measures.waitOpen)}`,
    `  tạm dừng: ${seconds(measures.pausedSeconds, measures.pausedOpen)}`,
    `  sự cố treo: ${measures.hangs ? `${measures.hangs.count} lần, ${measures.hangs.seconds} giây` : 'chưa ghi'}`,
  ];
  if (measures.interruptions) lines.push(`  gián đoạn: ${measures.interruptions.seconds} (${measures.interruptions.count} lần, không tính vào chặng nào)`);
  if (measures.turns) {
    const none = TURN_FIELDS.every(([key]) => measures.turns[key] === null);
    lines.push(`  số đo lượt agent: ${none ? 'chưa ghi' : TURN_FIELDS.map(([key, , name]) => `${name} ${measures.turns[key] ?? 'chưa có'}`).join(', ')}`);
  }
  if (measures.stuck) lines.push(`  phát hiện kẹt: ${measures.stuck.nudges} lần nhắc, ${measures.stuck.flags} lần đánh dấu cho người`);
  if (measures.failures === null) lines.push('  lần trượt: chưa ghi');
  else lines.push(`  lần trượt (${measures.failures.length}):`, ...measures.failures.map((f, i) => `    ${i + 1}. ${f.name}: ${f.reason}`));
  if (measures.docs === null) lines.push('  tài liệu cần cập nhật: chưa ghi');
  else if (measures.docs.length === 0) lines.push('  tài liệu cần cập nhật: không có');
  else lines.push(`  tài liệu cần cập nhật (${measures.docs.length}):`, ...measures.docs.map((name) => `    - ${name}`));
  if (measures.notes) lines.push(`  ghi chú để sau (${measures.notes.length}):`, ...measures.notes.map((note) => `    - ${note}`));
  return lines.join('\n');
}
