// Mốc của lô: mốc bắt đầu, mốc gộp ticket cuối và thời gian từng lượt kiểm đầy đủ sau đợt gộp.
// Logic thuần: mọi giá trị do người gọi truyền vào (giây), module không xem đồng hồ và không đụng đĩa.
//
// Ghi trong MỘT tệp `moc-lo.json` nằm trong thư mục lô (cạnh các tệp ticket, tên không theo mẫu `NN-….md`
// nên công cụ đọc lô không nhầm với ticket):
//   { "startedAt": 1700000000, "finishedAt": 1700001800,
//     "fullChecks": [ { "seconds": 120, "result": "do" }, { "seconds": 95, "result": "xanh" } ] }
// `queueWaits` (nếu có) là số giây mỗi lần một lệnh nặng của lô chờ trong hàng đợi toàn máy (lệnh con xep-hang ghi khi có --lo).
// `startedAt` và `finishedAt` là mốc epoch (giây); `seconds` là độ dài của lượt kiểm; `result` là `xanh` hay `do`.
// Thời gian của lượt kiểm đầy đủ chỉ nằm ở đây, không bao giờ được cộng vào ticket nào.
import { foldLabel } from './ticket.mjs';

/** Tên tệp mốc trong thư mục lô. */
export const MARKS_FILE = 'moc-lo.json';

/** Kết quả của lượt kiểm đầy đủ: khoá chuẩn ghi trong tệp (người dùng gõ `xanh`, `do` hoặc `đỏ`). */
export const CHECK_RESULTS = Object.freeze(['xanh', 'do']);

const isSeconds = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Kết quả lượt kiểm (`xanh`, `do`, `đỏ`, không phân biệt hoa thường) → khoá chuẩn; không hợp lệ → null. */
export function normalizeCheckResult(raw) {
  const key = foldLabel(raw ?? '');
  return CHECK_RESULTS.includes(key) ? key : null;
}

/**
 * Kiểm và chuẩn hoá mốc của lô. Khoá lạ bị bỏ; `fullChecks` luôn là danh sách (có thể rỗng).
 * @param {{ startedAt?: number | null, finishedAt?: number | null, fullChecks?: { seconds: number, result: string }[] }} input
 * @returns {{ ok: true, marks: { startedAt?: number, finishedAt?: number, fullChecks: { seconds: number, result: string }[] } }
 *   | { ok: false, errors: string[] }}
 */
export function validateMarks(input) {
  const errors = [];
  const marks = { fullChecks: [] };
  const src = input !== null && typeof input === 'object' && !Array.isArray(input) ? input : null;
  if (!src) return { ok: false, errors: ['mốc lô phải là một đối tượng'] };
  for (const [key, label] of [['startedAt', 'mốc bắt đầu'], ['finishedAt', 'mốc kết thúc'], ['greenAt', 'mốc lô xanh'], ['reviewStartedAt', 'mốc bắt đầu lượt review cả lô']]) {
    const value = src[key];
    if (value === undefined || value === null) continue;
    if (!isSeconds(value)) errors.push(`${label} phải là số giây epoch từ 0 trở lên: ${JSON.stringify(value)}`);
    else marks[key] = value;
  }
  if (marks.startedAt !== undefined && marks.finishedAt !== undefined && marks.finishedAt < marks.startedAt) {
    errors.push(`mốc kết thúc (${marks.finishedAt}) không được sớm hơn mốc bắt đầu (${marks.startedAt})`);
  }
  if (marks.startedAt !== undefined && marks.greenAt !== undefined && marks.greenAt < marks.startedAt) {
    errors.push(`mốc lô xanh (${marks.greenAt}) không được sớm hơn mốc bắt đầu (${marks.startedAt})`);
  }
  if (src.reviews !== undefined && src.reviews !== null) {
    if (!Array.isArray(src.reviews)) {
      errors.push(`các lượt review cả lô phải là danh sách: ${JSON.stringify(src.reviews)}`);
    } else {
      marks.reviews = [];
      for (const review of src.reviews) {
        if (!isSeconds(review?.seconds)) errors.push(`thời gian lượt review cả lô phải là số giây từ 0 trở lên: ${JSON.stringify(review?.seconds)}`);
        else marks.reviews.push({ seconds: review.seconds });
      }
      if (!marks.reviews.length) delete marks.reviews;
    }
  }
  if (src.queueWaits !== undefined && src.queueWaits !== null) {
    if (!Array.isArray(src.queueWaits)) {
      errors.push(`các lần chờ hàng đợi lệnh nặng phải là danh sách: ${JSON.stringify(src.queueWaits)}`);
    } else {
      marks.queueWaits = [];
      for (const seconds of src.queueWaits) {
        if (!isSeconds(seconds)) errors.push(`thời gian chờ hàng đợi lệnh nặng phải là số giây từ 0 trở lên: ${JSON.stringify(seconds)}`);
        else marks.queueWaits.push(seconds);
      }
      if (!marks.queueWaits.length) delete marks.queueWaits;
    }
  }
  if (src.fullChecks !== undefined && src.fullChecks !== null) {
    if (!Array.isArray(src.fullChecks)) {
      errors.push(`các lượt kiểm đầy đủ phải là danh sách: ${JSON.stringify(src.fullChecks)}`);
    } else {
      for (const check of src.fullChecks) {
        const seconds = check?.seconds;
        const result = normalizeCheckResult(check?.result);
        if (!isSeconds(seconds)) errors.push(`thời gian lượt kiểm đầy đủ phải là số giây từ 0 trở lên: ${JSON.stringify(seconds)}`);
        else if (!result) errors.push(`kết quả lượt kiểm đầy đủ phải là xanh hoặc do: ${JSON.stringify(check?.result)}`);
        else marks.fullChecks.push({ seconds, result });
      }
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true, marks };
}

/**
 * Đọc nội dung tệp mốc. Không phải JSON hợp lệ hay giá trị sai thì báo lỗi, không đoán.
 * @param {string} text
 */
export function parseMarks(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return { ok: false, errors: [`tệp mốc không phải JSON: ${err.message}`] };
  }
  return validateMarks(data);
}

/**
 * Gộp thay đổi vào mốc hiện có: mốc bắt đầu / kết thúc nếu truyền thì thay, lượt kiểm đầy đủ thì nối thêm vào cuối.
 * Kiểm lại toàn bộ kết quả gộp (kể cả kết thúc không sớm hơn bắt đầu giữa mốc cũ và mốc mới).
 * @param {object | null} existing mốc đã chuẩn hoá đang có (null nếu chưa có tệp)
 * @param {{ startedAt?: number, finishedAt?: number, addFullChecks?: { seconds: number, result: string }[] }} change
 */
export function updateMarks(existing, { startedAt, finishedAt, greenAt, addFullChecks, addQueueWaits } = {}) {
  const base = existing ?? { fullChecks: [] };
  return validateMarks({
    ...base,
    startedAt: startedAt ?? base.startedAt,
    finishedAt: finishedAt ?? base.finishedAt,
    greenAt: greenAt ?? base.greenAt,
    fullChecks: [...(base.fullChecks ?? []), ...(addFullChecks ?? [])],
    queueWaits: [...(base.queueWaits ?? []), ...(addQueueWaits ?? [])],
  });
}

/** Nội dung tệp mốc (JSON thụt hai khoảng trắng, kết thúc bằng xuống dòng). */
export const formatMarks = (marks) => `${JSON.stringify(marks, null, 2)}\n`;

/**
 * Bắt đầu một lượt review cả lô tại giờ `at` (số giây epoch nguyên từ 0). Lượt trước chưa kết thúc thì từ chối.
 * @param {object | null} existing mốc đã chuẩn hoá (null nếu chưa có tệp)
 * @param {number} at
 */
export function startBatchReview(existing, at) {
  if (!isSeconds(at)) return { ok: false, errors: [`giờ phải là số giây epoch từ 0 trở lên: ${JSON.stringify(at)}`] };
  if (existing?.reviewStartedAt !== undefined) {
    return { ok: false, errors: [`lượt review cả lô đang mở từ ${existing.reviewStartedAt}, kết thúc lượt đó trước khi bắt đầu lượt mới`] };
  }
  return validateMarks({ ...(existing ?? {}), reviewStartedAt: at });
}

/**
 * Kết thúc lượt review cả lô đang mở tại giờ `at`: nối độ dài lượt (giây) vào `reviews` và xoá mốc mở. Chưa bắt đầu hay giờ sớm hơn mốc bắt đầu thì từ chối.
 * @returns {{ ok: true, marks: object, seconds: number } | { ok: false, errors: string[] }}
 */
export function finishBatchReview(existing, at) {
  if (!isSeconds(at)) return { ok: false, errors: [`giờ phải là số giây epoch từ 0 trở lên: ${JSON.stringify(at)}`] };
  const started = existing?.reviewStartedAt;
  if (started === undefined) return { ok: false, errors: ['chưa bắt đầu lượt review cả lô, không kết thúc được'] };
  if (at < started) return { ok: false, errors: [`giờ kết thúc lượt review cả lô (${at}) sớm hơn giờ bắt đầu (${started})`] };
  const seconds = at - started;
  const { reviewStartedAt: _open, ...rest } = existing;
  const validated = validateMarks({ ...rest, reviews: [...(existing.reviews ?? []), { seconds }] });
  return validated.ok ? { ok: true, marks: validated.marks, seconds } : validated;
}
