// Trạng thái của một làn: nhật ký chỉ nối thêm `mot-lan.su-kien.jsonl` trong thư mục tính năng.
// Mỗi dòng một đối tượng JSON có `gio` (epoch giây, số nguyên không âm) và `loai` (chuỗi). Trạng thái hiện tại luôn được tính lại
// từ nhật ký, vì phiên chính, agent thực hiện và reviewer có thể ghi cùng lúc: mỗi sự kiện là một lần ghi nguyên dòng ở chế độ nối thêm.
//
// Sự kiện của phần này (loại khác được đọc và giữ nguyên, phần tính bỏ qua):
//   { gio, loai: 'duyet', dauVanTay }   trang đã duyệt với dấu vân tay này
//   { gio, loai: 'nhan', nhanh, worktree }  đã mở worktree của làn
//   { gio, loai: 'hoi', cau }           mở khoảng chờ người dùng
//   { gio, loai: 'tra-loi', noiDung }   đóng khoảng chờ
//   { gio, loai: 'xong-moc', ma }       mốc xong (ghi bởi lệnh của ticket sau)
//   { gio, loai: 'xong' }               làn xong (ghi bởi lệnh của ticket sau)
import fs from 'node:fs';
import path from 'node:path';
import { UsageError } from './loi.mjs';

/** Tên tệp nhật ký trong thư mục tính năng. */
export const LOG_FILE = 'mot-lan.su-kien.jsonl';

/** Nhật ký có dòng hỏng: mã thoát 2, nêu số dòng. */
export class LogError extends UsageError {}
/** Giờ truyền vào sớm hơn sự kiện cuối: mã thoát 2, không ghi gì. */
export class TimeError extends UsageError {}

/** Giờ `gio` không được sớm hơn sự kiện cuối của `events`; sớm hơn thì ném TimeError. */
export function checkGio(events, gio) {
  const last = events.length ? events[events.length - 1].gio : null;
  if (last !== null && gio < last) throw new TimeError(`giờ ${gio} sớm hơn sự kiện cuối của nhật ký (${last}); không ghi`);
}

/** Đọc nhật ký từ chuỗi. Dòng hỏng (không phải JSON, không phải đối tượng, thiếu `gio` nguyên không âm hay `loai` chuỗi) thì ném LogError nêu số dòng. */
export function parseLog(text) {
  const events = [];
  String(text ?? '').split('\n').forEach((raw, i) => {
    if (raw.trim() === '') return;
    let e;
    try {
      e = JSON.parse(raw);
    } catch {
      throw new LogError(`nhật ký ${LOG_FILE} hỏng ở dòng ${i + 1}: không phải JSON`);
    }
    if (e === null || typeof e !== 'object' || Array.isArray(e) || !Number.isInteger(e.gio) || e.gio < 0 || typeof e.loai !== 'string' || e.loai === '') {
      throw new LogError(`nhật ký ${LOG_FILE} hỏng ở dòng ${i + 1}: cần đối tượng có "gio" (số nguyên giây) và "loai" (chuỗi)`);
    }
    events.push(e);
  });
  return events;
}

/** Đọc nhật ký của thư mục tính năng; chưa có tệp thì danh sách rỗng. */
export function readLog(dir) {
  const file = path.join(dir, LOG_FILE);
  return fs.existsSync(file) ? parseLog(fs.readFileSync(file, 'utf8')) : [];
}

/**
 * Nối một sự kiện. Đọc và kiểm nhật ký trước (hỏng thì ném LogError, không ghi gì); `gio` sớm hơn sự kiện cuối thì ném TimeError.
 * Ghi đúng một lần ghi nguyên dòng ở chế độ nối thêm nên nhiều tiến trình ghi cùng lúc không làm mất hay xé dòng nào.
 * @returns {object[]} nhật ký trước khi nối
 */
export function appendEvent(dir, event) {
  const before = readLog(dir);
  checkGio(before, event.gio);
  fs.appendFileSync(path.join(dir, LOG_FILE), `${JSON.stringify(event)}\n`, { flag: 'a' });
  return before;
}

/**
 * Gấp nhật ký thành trạng thái (logic thuần).
 * Giờ bắt đầu là giờ của lần duyệt; duyệt lại trước khi mở worktree thì đặt lại giờ bắt đầu, sau khi đã mở thì giữ giờ cũ
 * (dấu vân tay vẫn cập nhật theo lần duyệt mới nhất).
 */
export function foldEvents(events) {
  const s = { dauVanTay: null, batDau: null, daMo: false, nhanh: null, worktree: null, dangCho: false, choTu: null, cau: null, choDong: 0, mocXong: [], xong: null };
  for (const e of events) {
    if (e.loai === 'duyet' && typeof e.dauVanTay === 'string') {
      if (s.batDau === null || !s.daMo) s.batDau = e.gio;
      s.dauVanTay = e.dauVanTay;
    } else if (e.loai === 'nhan') {
      s.daMo = true;
      s.nhanh = e.nhanh ?? null;
      s.worktree = e.worktree ?? null;
    } else if (e.loai === 'hoi' && !s.dangCho) {
      s.dangCho = true;
      s.choTu = e.gio;
      s.cau = e.cau ?? null;
    } else if (e.loai === 'tra-loi' && s.dangCho) {
      s.choDong += e.gio - s.choTu;
      s.dangCho = false;
      s.choTu = null;
      s.cau = null;
    } else if (e.loai === 'xong-moc' && typeof e.ma === 'string' && !s.mocXong.includes(e.ma)) s.mocXong.push(e.ma);
    else if (e.loai === 'xong' && s.xong === null) s.xong = e.gio;
  }
  return s;
}

/**
 * Thời gian tính đích tại giờ `gio`: (lúc xong hoặc `gio`) trừ lúc duyệt trừ tổng khoảng chờ; khoảng chờ còn mở tính tới mốc cuối đó.
 * Bằng đúng đích là đạt. Trả số giây (chưa duyệt thì null).
 * @returns {{ usedSeconds: number, waitSeconds: number, targetSeconds: number, withinTarget: boolean } | null}
 */
export function measure(state, gio, targetSeconds) {
  if (state.batDau === null) return null;
  const end = state.xong ?? gio;
  const open = state.dangCho ? Math.max(0, end - state.choTu) : 0;
  const waitSeconds = state.choDong + open;
  const usedSeconds = Math.max(0, end - state.batDau - waitSeconds);
  return { usedSeconds, waitSeconds, targetSeconds, withinTarget: usedSeconds <= targetSeconds };
}

/** Đích (giây) theo số mốc: 1 mốc là việc nhỏ, 2 đến 5 mốc là việc vừa; null khi số mốc ngoài khoảng. */
export function targetSecondsFor(size, config) {
  if (size === 'nho') return config.laneSmallTargetSeconds;
  if (size === 'vua') return config.laneMediumTargetSeconds;
  return null;
}
