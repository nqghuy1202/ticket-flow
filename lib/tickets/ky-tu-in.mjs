// Số đo ký tự công cụ in ra: logic thuần, không đụng đĩa, không xem đồng hồ.
//
// Nhật ký ký tự là tệp `ky-tu-in.jsonl` trong thư mục lô, mỗi dòng một đối tượng JSON, chỉ thêm vào cuối:
//   { "at": 1700000000, "event": "in", "command": "kiem-ke-tiep", "chars": 812 }   (một lần lệnh con in ra)
//   { "at": 1700000000, "event": "phien" }                                        (mở phiên, ghi bởi bat-dau-phien)
//   { "at": 1700000000, "event": "dat" }                                          (một ticket đạt, ghi bởi ghi --trang-thai dat)
import { formatCount } from './metrics.mjs';

/** Tên tệp nhật ký ký tự trong thư mục lô. */
export const CHARS_LOG_FILE = 'ky-tu-in.jsonl';

const line = (obj) => `${JSON.stringify(obj)}\n`;

/** Dòng nhật ký (kèm xuống dòng) cho một lần lệnh con in ra `chars` ký tự. */
export const printLine = ({ at, command, chars }) => line({ at, event: 'in', command, chars });
/** Dòng nhật ký mở phiên. */
export const sessionLine = (at) => line({ at, event: 'phien' });
/** Dòng nhật ký dấu đạt. */
export const passLine = (at) => line({ at, event: 'dat' });

/** Đọc nhật ký: dòng hỏng (không phải JSON, thiếu hay sai trường) bị bỏ qua. */
export function parseCharLog(text) {
  const out = [];
  for (const raw of String(text ?? '').split('\n')) {
    if (raw.trim() === '') continue;
    let e;
    try {
      e = JSON.parse(raw);
    } catch {
      continue;
    }
    if (e === null || typeof e !== 'object' || !Number.isFinite(e.at)) continue;
    if (e.event === 'in' && typeof e.command === 'string' && Number.isInteger(e.chars) && e.chars >= 0) out.push({ at: e.at, event: 'in', command: e.command, chars: e.chars });
    else if (e.event === 'phien' || e.event === 'dat') out.push({ at: e.at, event: e.event });
  }
  return out;
}

/**
 * Gom theo phiên: dòng mở phiên bắt đầu phiên mới; dòng đứng trước mọi dòng mở phiên thuộc phiên đầu.
 * @returns {{ session: number, chars: number, passed: number, average: number | null }[]} trung bình làm tròn xuống, null khi không có ticket đạt
 */
export function summarizeSessions(entries) {
  const sessions = [];
  const current = () => {
    if (sessions.length === 0) sessions.push({ chars: 0, passed: 0 });
    return sessions[sessions.length - 1];
  };
  for (const e of entries) {
    if (e.event === 'phien') sessions.push({ chars: 0, passed: 0 });
    else if (e.event === 'in') current().chars += e.chars;
    else if (e.event === 'dat') current().passed += 1;
  }
  return sessions.map((s, i) => ({ session: i + 1, chars: s.chars, passed: s.passed, average: s.passed > 0 ? Math.floor(s.chars / s.passed) : null }));
}

/** Mỗi phiên một dòng cho người đọc (số có dấu ngăn hàng nghìn). */
export function formatCharSessions(sessions) {
  return sessions.map((s) => {
    const tail = s.average === null ? 'chưa có trung bình' : `trung bình ${formatCount(s.average)} ký tự mỗi ticket`;
    return `Phiên ${s.session}: công cụ in ${formatCount(s.chars)} ký tự cho phiên chính, ${s.passed} ticket đạt, ${tail}`;
  });
}
