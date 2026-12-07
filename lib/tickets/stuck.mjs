// Phát hiện kẹt: chuẩn hoá dấu của một lỗi lặp và luật trả lời (tiếp tục, nhắc, đánh dấu cho người).
// Logic thuần: không xem đồng hồ, không đụng đĩa. Việc đếm theo ticket nằm trong tệp số đo (`timeline.mjs`, hàm `addStuck`).
//
// Dấu là đầu ra lỗi (hook, test) hay nội dung báo cáo agent gửi lại, đã chuẩn hoá: bỏ dấu thời gian, đường dẫn tuyệt đối,
// chuỗi hex dài (mã commit, hậu tố tệp tạm), số, ký tự điều khiển và khoảng trắng thừa; chỉ giữ MAX_SIGNATURE_LENGTH ký tự đầu.
// Luật trả lời cho mỗi dạng, theo số lần gặp dấu (kể cả lần này):
//   - lỗi (`error`): lần 1-2 tiếp tục, lần 3 nhắc, các lần sau khi đã nhắc là đánh dấu cho người;
//   - báo cáo gửi lặp (`report`): lần 1 tiếp tục, lần 2 nhắc dừng gửi, các lần sau khi đã nhắc là đánh dấu cho người.
// Không có câu trả lời nào là dừng agent.

/** Độ dài tối đa (ký tự Unicode) của dấu đã chuẩn hoá, dùng để so và lưu. */
export const MAX_SIGNATURE_LENGTH = 200;

/** Các dạng dấu: khoá chuẩn → tên người dùng gõ. */
export const STUCK_FORMS = Object.freeze({ error: 'loi', report: 'bao-cao' });

/** Tên các dạng dấu dạng người dùng gõ. */
export const STUCK_FORM_NAMES = Object.freeze(Object.values(STUCK_FORMS));

/** Số lần gặp một dấu thì nhắc: lỗi là lần thứ ba, báo cáo gửi lặp là lần thứ hai. */
export const NUDGE_AT = Object.freeze({ error: 3, report: 2 });

/** Các câu trả lời có thể có. Không có câu trả lời dừng. */
export const STUCK_ANSWERS = Object.freeze(['tiep-tuc', 'nhac', 'danh-dau']);

/** Câu nhắc mẫu cố định, gửi nguyên văn cho agent. */
export const NUDGE_MESSAGES = Object.freeze({
  error:
    'Bạn đã gặp lại cùng một lỗi lần thứ ba. Đừng thử lại đúng cách cũ: đọc lại thông báo lỗi từ đầu, nêu một giả thuyết khác về nguyên nhân, ' +
    'rồi sửa theo hướng khác; nếu có điều cản mà bạn không tự xử lý được thì nêu rõ điều đó trong báo cáo.',
  report:
    'Báo cáo này đã được gửi lặp. Đừng gửi lại cùng nội dung: nếu còn việc thì làm tiếp phần còn thiếu, ' +
    'nếu có điều cản thì nêu điều khác với báo cáo trước.',
});

/** Dạng gõ vào (khoá hay tên người dùng gõ) → khoá chuẩn; lạ → null. */
export function normalizeStuckForm(raw) {
  const text = String(raw ?? '').trim().toLowerCase();
  for (const [key, name] of Object.entries(STUCK_FORMS)) if (text === key || text === name) return key;
  return null;
}

const ANSI = /\x1b\[[0-9;?]*[ -\/]*[@-~]/g;
// Dấu thời gian dạng ngày: 2024-05-01T10:20:30.123Z, 2024-05-01 10:20:30 +0700, 2024-05-01. Giờ trần (10:20:30) đi qua LINE_COLUMN và DIGITS.
const TIMESTAMP = /\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?(?:\s?(?:Z|[+-]\d{2}:?\d{2}))?)?/g;
// Đường dẫn tuyệt đối (Unix, Windows, ~): từ dấu gốc tới khoảng trắng hay dấu ngoặc, nháy, hai chấm, phẩy; kèm ":dòng:cột" nếu có.
const ABSOLUTE_PATH = /(^|[\s'"`(\[=:])(?:[A-Za-z]:[\\/]|~\/|\/)[^\s'"`()\[\]:,;]*(?::\d+){0,2}/g;
// ":dòng" hay ":dòng:cột" còn lại sau tên tệp tương đối (và giờ trần như 10:20:30).
const LINE_COLUMN = /:\d+(?::\d+)?/g;
const LONG_HEX = /\b(?=[0-9a-f]*\d)[0-9a-f]{7,64}\b/gi;
const DIGITS = /\d+/g;
// Ký tự điều khiển (C0, DEL, C1) và dấu ngắt dòng/đoạn Unicode.
const CONTROL = /[\p{Cc}\p{Zl}\p{Zp}]/gu;

/**
 * Chuẩn hoá dấu: bỏ dấu thời gian, đường dẫn tuyệt đối (gồm đường dẫn tạm), chuỗi hex dài, số, ký tự điều khiển và khoảng trắng thừa,
 * rồi giữ MAX_SIGNATURE_LENGTH ký tự đầu (đếm theo ký tự Unicode). Đầu vào không phải chuỗi hay không còn gì thì trả chuỗi rỗng.
 * @param {unknown} raw
 * @returns {string}
 */
export function normalizeSignature(raw) {
  if (typeof raw !== 'string') return '';
  const text = raw
    .replace(ANSI, ' ')
    .replace(TIMESTAMP, ' ')
    .replace(ABSOLUTE_PATH, '$1 ')
    .replace(LINE_COLUMN, ' ')
    .replace(LONG_HEX, ' ')
    .replace(DIGITS, ' ')
    .replace(CONTROL, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return [...text].slice(0, MAX_SIGNATURE_LENGTH).join('').trim();
}

/**
 * Câu trả lời cho một dấu đã gặp `count` lần (kể cả lần này).
 * @param {'error' | 'report'} form
 * @param {number} count số lần gặp, từ 1
 * @param {boolean} nudged dấu này đã được nhắc từ trước
 * @returns {'tiep-tuc' | 'nhac' | 'danh-dau'}
 */
export function stuckAnswer(form, count, nudged) {
  if (nudged) return 'danh-dau';
  return count >= NUDGE_AT[form] ? 'nhac' : 'tiep-tuc';
}
