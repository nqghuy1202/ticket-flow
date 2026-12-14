// Mốc của lô: mốc bắt đầu, mốc gộp ticket cuối và thời gian từng lượt kiểm đầy đủ sau đợt gộp.
// Logic thuần: mọi giá trị do người gọi truyền vào (giây), module không xem đồng hồ và không đụng đĩa.
//
// Ghi trong MỘT tệp `moc-lo.json` nằm trong thư mục lô (cạnh các tệp ticket, tên không theo mẫu `NN-….md`
// nên công cụ đọc lô không nhầm với ticket):
//   { "startedAt": 1700000000, "finishedAt": 1700001800,
//     "fullChecks": [ { "seconds": 120, "result": "do" }, { "seconds": 95, "result": "xanh", "commit": "abc123", "tickets": [3, 4], "merged": 4 } ],
//     "merges": [ { "ticket": 2, "commit": "abc123" } ] }
// `merges` là thứ tự gộp của lô (lệnh nop-ticket nối thêm mỗi lần gộp: số ticket và điểm gộp). Ticket sửa rồi gộp lại là một mục mới.
// Lượt kiểm ghi theo cách cũ không có `commit`, `tickets`, `merged` (điểm kiểm, ticket được phủ, số mục gộp lúc bắt đầu lượt).
// `greenGaps` (nếu có) là các khoảng nghỉ sau xanh { start: mốc lô xanh, end: giờ mở chặng đầu tiên sau đó } (ghi bằng mo-chang, nhan-ticket); bị trừ khỏi tổng thời gian lô.
// `queueWaits` (nếu có) là số giây mỗi lần một lệnh nặng của lô chờ trong hàng đợi toàn máy (lệnh con xep-hang ghi khi có --lo).
// `testEnvAnswer` (nếu có) là câu trả lời về môi trường thử trống: `chay-tiep` hay `dung-khai` (lệnh con ghi-tra-loi-moi-truong-thu).
// `staleLotAnswer` (nếu có) là câu trả lời về nhánh lô đang sau nhánh đích: `gop` hay `khong-gop` (lệnh con ghi-tra-loi-nhanh-lo-cu).
// `cleanBreakAt` (nếu có) là mốc nghỉ sạch đã ghi nhận gần nhất: số ticket đạt là bội của khoảng nghỉ (lệnh con ghi-moc-nghi).
// `startedAt` và `finishedAt` là mốc epoch (giây); `seconds` là độ dài của lượt kiểm; `result` là `xanh` hay `do`.
// Thời gian của lượt kiểm đầy đủ chỉ nằm ở đây, không bao giờ được cộng vào ticket nào.
import { foldLabel } from './ticket.mjs';

/** Tên tệp mốc trong thư mục lô. */
export const MARKS_FILE = 'moc-lo.json';

/** Câu trả lời của chủ dự án về môi trường thử trống: chạy tiếp và nhận kịch bản chưa thử, hoặc dừng để khai môi trường thử. */
export const TEST_ENV_ANSWERS = Object.freeze(['chay-tiep', 'dung-khai']);

/** Câu trả lời của chủ dự án về nhánh lô đang sau nhánh đích: gộp nhánh đích vào, hay chạy tiếp như cũ. */
export const STALE_LOT_ANSWERS = Object.freeze(['gop', 'khong-gop']);

/**
 * Lô có cần hỏi chủ dự án về môi trường thử không. Cần hỏi khi cả ba điều đúng: lô có ít nhất một kịch bản thử,
 * địa chỉ môi trường thử trống, và chưa có câu trả lời "chay-tiep" (câu trả lời "dung-khai" mà địa chỉ vẫn trống thì vẫn hỏi).
 * @param {{ scenarioCount: number, target: string, answer?: string | null }} input
 * @returns {{ ask: boolean, reason: string }}
 */
export function needsTestEnvQuestion({ scenarioCount, target, answer }) {
  if (!(scenarioCount >= 1)) return { ask: false, reason: 'lô không có kịch bản thử nào' };
  if (typeof target === 'string' && target.trim() !== '') return { ask: false, reason: 'địa chỉ môi trường thử đã khai' };
  if (answer === 'chay-tiep') return { ask: false, reason: 'chủ dự án đã trả lời chạy tiếp' };
  return { ask: true, reason: 'lô có kịch bản thử, địa chỉ môi trường thử trống và chưa có câu trả lời chạy tiếp' };
}

/** Kết quả của lượt kiểm đầy đủ: khoá chuẩn ghi trong tệp (người dùng gõ `xanh`, `do` hoặc `đỏ`). */
export const CHECK_RESULTS = Object.freeze(['xanh', 'do']);

const isSeconds = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isTicketNo = (v) => Number.isInteger(v) && v >= 1;
const isCommit = (v) => typeof v === 'string' && v !== '' && !/[\p{Cc}\s]/u.test(v);

/**
 * Kiểm thông tin phủ của một lượt kiểm đầy đủ: `commit` (điểm kiểm, chuỗi không rỗng, không khoảng trắng; chỉ lưu, không đem chạy),
 * `tickets` (danh sách số ticket nguyên từ 1, không rỗng, không trùng) và `merged` (số mục gộp đã có lúc bắt đầu lượt, số nguyên từ 0).
 * Trả về phần hợp lệ; lỗi đẩy vào `errors`.
 */
export function cleanCheckCoverage(src, errors, where = 'lượt kiểm') {
  const out = {};
  if (src?.commit !== undefined) {
    if (!isCommit(src.commit)) errors.push(`điểm kiểm của ${where} phải là chuỗi không rỗng, không có khoảng trắng: ${JSON.stringify(src.commit)}`);
    else out.commit = src.commit;
  }
  if (src?.tickets !== undefined) {
    const list = src.tickets;
    if (!Array.isArray(list) || list.length === 0 || !list.every(isTicketNo) || new Set(list).size !== list.length) {
      errors.push(`danh sách ticket được phủ của ${where} phải là danh sách số ticket nguyên từ 1, không rỗng, không trùng: ${JSON.stringify(list)}`);
    } else out.tickets = [...list];
  }
  if (src?.merged !== undefined) {
    if (!Number.isInteger(src.merged) || src.merged < 0) errors.push(`số mục gộp của ${where} phải là số nguyên từ 0: ${JSON.stringify(src.merged)}`);
    else out.merged = src.merged;
  }
  return out;
}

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
  if (src.testEnvAnswer !== undefined && src.testEnvAnswer !== null) {
    if (!TEST_ENV_ANSWERS.includes(src.testEnvAnswer)) errors.push(`câu trả lời về môi trường thử phải là ${TEST_ENV_ANSWERS.join(' hoặc ')}: ${JSON.stringify(src.testEnvAnswer)}`);
    else marks.testEnvAnswer = src.testEnvAnswer;
  }
  if (src.staleLotAnswer !== undefined && src.staleLotAnswer !== null) {
    if (!STALE_LOT_ANSWERS.includes(src.staleLotAnswer)) errors.push(`câu trả lời về nhánh lô lỗi thời phải là ${STALE_LOT_ANSWERS.join(' hoặc ')}: ${JSON.stringify(src.staleLotAnswer)}`);
    else marks.staleLotAnswer = src.staleLotAnswer;
  }
  if (src.cleanBreakAt !== undefined && src.cleanBreakAt !== null) {
    if (!Number.isInteger(src.cleanBreakAt) || src.cleanBreakAt < 0) errors.push(`mốc nghỉ sạch đã ghi nhận phải là số nguyên từ 0: ${JSON.stringify(src.cleanBreakAt)}`);
    else marks.cleanBreakAt = src.cleanBreakAt;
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
        else marks.fullChecks.push({ seconds, result, ...cleanCheckCoverage(check, errors) });
      }
    }
  }
  if (src.greenGaps !== undefined && src.greenGaps !== null) {
    if (!Array.isArray(src.greenGaps)) {
      errors.push(`các khoảng nghỉ sau xanh phải là danh sách: ${JSON.stringify(src.greenGaps)}`);
    } else {
      marks.greenGaps = [];
      for (const gap of src.greenGaps) {
        if (!isSeconds(gap?.start) || !isSeconds(gap?.end) || gap.end < gap.start) {
          errors.push(`khoảng nghỉ sau xanh phải có mốc đầu và mốc cuối là số giây từ 0 trở lên, cuối không sớm hơn đầu: ${JSON.stringify(gap)}`);
        } else marks.greenGaps.push({ start: gap.start, end: gap.end });
      }
      if (!marks.greenGaps.length) delete marks.greenGaps;
    }
  }
  if (src.merges !== undefined && src.merges !== null) {
    if (!Array.isArray(src.merges)) {
      errors.push(`các mục gộp phải là danh sách: ${JSON.stringify(src.merges)}`);
    } else {
      marks.merges = [];
      for (const merge of src.merges) {
        if (!isTicketNo(merge?.ticket)) errors.push(`số ticket của mục gộp phải là số nguyên từ 1: ${JSON.stringify(merge?.ticket)}`);
        else if (!isCommit(merge?.commit)) errors.push(`điểm gộp của ticket ${merge.ticket} phải là chuỗi không rỗng, không có khoảng trắng: ${JSON.stringify(merge?.commit)}`);
        else marks.merges.push({ ticket: merge.ticket, commit: merge.commit });
      }
      if (!marks.merges.length) delete marks.merges;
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
export function updateMarks(existing, { startedAt, finishedAt, greenAt, addFullChecks, addQueueWaits, addMerges, addGreenGaps, testEnvAnswer, staleLotAnswer, cleanBreakAt } = {}) {
  const base = existing ?? { fullChecks: [] };
  return validateMarks({
    ...base,
    startedAt: startedAt ?? base.startedAt,
    finishedAt: finishedAt ?? base.finishedAt,
    greenAt: greenAt ?? base.greenAt,
    testEnvAnswer: testEnvAnswer ?? base.testEnvAnswer,
    staleLotAnswer: staleLotAnswer ?? base.staleLotAnswer,
    cleanBreakAt: cleanBreakAt ?? base.cleanBreakAt,
    fullChecks: [...(base.fullChecks ?? []), ...(addFullChecks ?? [])],
    queueWaits: [...(base.queueWaits ?? []), ...(addQueueWaits ?? [])],
    merges: [...(base.merges ?? []), ...(addMerges ?? [])],
    greenGaps: [...(base.greenGaps ?? []), ...(addGreenGaps ?? [])],
  });
}

/**
 * Lần mở chặng đầu tiên sau một mốc lô xanh ghi một khoảng nghỉ sau xanh { start: mốc xanh, end: giờ mở }.
 * Không có mốc xanh, khoảng của mốc xanh này đã ghi, hay giờ sớm hơn mốc xanh thì không ghi gì.
 * @returns {{ ok: true, marks: object, added: boolean } | { ok: false, errors: string[] }}
 */
export function recordGreenGap(existing, at) {
  const green = existing?.greenAt;
  const gaps = existing?.greenGaps ?? [];
  if (green === undefined || !isSeconds(at) || at < green || gaps.some((g) => g.start === green)) {
    return { ok: true, marks: existing, added: false };
  }
  const updated = updateMarks(existing, { addGreenGaps: [{ start: green, end: at }] });
  return updated.ok ? { ...updated, added: true } : updated;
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
