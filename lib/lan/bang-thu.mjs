// Bảng kết quả bản thử và kết luận thắng hay chưa (logic thuần: không đọc đĩa, không xem đồng hồ).
// Trạng thái và thời gian của làn lấy từ `trang-thai.mjs` (foldEvents, measure), không tính lại ở đây.
//
// Sự kiện của phần này: { gio, loai: 'loi-nghiem-trong', moTa } do `ghi-loi` ghi; số lần trượt là số commit trượt theo `failedCommits` (như giới hạn lần sửa của làn).
import { failedCommits } from './dieu-kien.mjs';
import { foldEvents, measure, targetSecondsFor } from './trang-thai.mjs';
import { sizeOfWork } from './trang.mjs';

/** Loại sự kiện lỗi nghiêm trọng trong nhật ký. */
export const SERIOUS_EVENT = 'loi-nghiem-trong';

/** Cơ cấu bắt buộc của bản thử: 1 việc nhỏ và 2 việc vừa. */
export const REQUIRED = Object.freeze({ nho: 1, vua: 2 });
export const REQUIRED_TOTAL = 3;

const SIZE_NAMES = { nho: 'nhỏ', vua: 'vừa' };

/** Gộp mô tả nhiều dòng thành một dòng. */
export const collapseText = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/**
 * Một dòng của bảng từ nhật ký và số mốc của trang.
 * @returns {{ name: string, size: 'nho'|'vua'|null, targetSeconds: number|null, usedSeconds: number|null, waitSeconds: number|null,
 *   fails: number, serious: number, done: boolean, met: boolean|null }}
 */
export function buildRow({ name, events, milestoneCount, config, gio }) {
  const state = foldEvents(events);
  const size = sizeOfWork(milestoneCount);
  const targetSeconds = size === null ? null : targetSecondsFor(size, config);
  // Làn chưa duyệt không thể là đã xong: không có giờ bắt đầu để tính.
  const done = state.xong !== null && state.batDau !== null;
  const m = measure(state, gio, targetSeconds ?? 0);
  return {
    name,
    size,
    targetSeconds,
    usedSeconds: m === null ? null : m.usedSeconds,
    waitSeconds: m === null ? null : m.waitSeconds,
    fails: failedCommits(events).length,
    serious: events.filter((e) => e.loai === SERIOUS_EVENT).length,
    done,
    met: done && targetSeconds !== null ? m.withinTarget : null,
  };
}

const minutes = (seconds) => (seconds === null ? '-' : `${Number((seconds / 60).toFixed(1))}`);

/** Một dòng chữ của bảng. */
export function formatRow(r) {
  const status = !r.done ? 'chưa xong' : r.met ? 'đạt' : 'trễ';
  return [
    r.name,
    `loại ${r.size === null ? '-' : SIZE_NAMES[r.size]}`,
    `đích ${minutes(r.targetSeconds)} phút`,
    `${minutes(r.usedSeconds)} phút`,
    `chờ ${minutes(r.waitSeconds)} phút`,
    `trượt ${r.fails}`,
    `lỗi nghiêm trọng ${r.serious}`,
    status,
  ].join(' | ');
}

/**
 * Kết luận từ các dòng. Chỉ tính việc đã xong; cần đúng 3 việc, 1 nhỏ và 2 vừa.
 * @returns {{ verdict: 'thang'|'chua-thang'|'chua-du-du-lieu', text: string, reasons: string[], met: number, serious: number }}
 */
export function conclude(rows) {
  const done = rows.filter((r) => r.done);
  const met = done.filter((r) => r.met).length;
  const serious = done.reduce((s, r) => s + r.serious, 0);
  const reasons = [];
  if (done.length < REQUIRED_TOTAL) {
    reasons.push(`còn thiếu ${REQUIRED_TOTAL - done.length} việc đã xong (có ${done.length}/${REQUIRED_TOTAL})`);
  } else if (done.length > REQUIRED_TOTAL) {
    reasons.push(`có ${done.length} việc đã xong, nhiều hơn ${REQUIRED_TOTAL}: chọn đúng ${REQUIRED_TOTAL} việc (1 nhỏ, 2 vừa) rồi chạy lại`);
  } else {
    const count = (size) => done.filter((r) => r.size === size).length;
    if (count('nho') !== REQUIRED.nho || count('vua') !== REQUIRED.vua) {
      reasons.push(`sai cơ cấu: cần ${REQUIRED.nho} việc nhỏ và ${REQUIRED.vua} việc vừa, đang có ${count('nho')} nhỏ và ${count('vua')} vừa`);
    }
  }
  if (reasons.length > 0) return { verdict: 'chua-du-du-lieu', text: `Kết luận: chưa đủ dữ liệu: ${reasons.join('; ')}`, reasons, met, serious };
  const win = met >= 2 && serious === 0;
  const detail = `${met}/3 việc đạt đích, ${serious} lỗi nghiêm trọng`;
  return { verdict: win ? 'thang' : 'chua-thang', text: `Kết luận: ${win ? 'thắng' : 'chưa thắng'} (${detail})`, reasons: [], met, serious };
}
