// Frontier của lô: logic thuần trên danh sách ticket đã đọc (`readBatch`), không đụng đĩa hay git.
//
// - Chạy được: trạng thái `ready-for-agent` và mọi ticket chặn nó đã `dat`.
// - Frontier: các ticket chạy được, sắp theo số, lấy tối đa (song song − số đang chạy).
// - Bị chặn bởi ticket hỏng: ticket `ready-for-agent` mà trên chuỗi chặn (đi qua ticket chưa `dat`)
//   có ticket `hong`; người điều phối ghi các ticket này là `bi-chan`.
// - Lô xong: không còn ticket chạy được và không còn ticket đang chạy.
// `can-nguoi` không bao giờ vào frontier.
import { TICKET_STATUSES, formatTicketNumber } from './ticket.mjs';

const fmt = formatTicketNumber;

/** Kiểm giới hạn song song: số nguyên từ 1 trở lên. */
function checkParallel(parallel) {
  if (!Number.isInteger(parallel) || parallel < 1) {
    throw new RangeError(`số song song phải là số nguyên từ 1 trở lên: ${JSON.stringify(parallel)}`);
  }
}

const byNumber = (a, b) => (a.number ?? Infinity) - (b.number ?? Infinity) || String(a.file).localeCompare(String(b.file));

/** Bảng số → ticket (bỏ ticket không có số; trùng số thì lấy ticket đầu, lô trùng số đã bị `kiem` báo lỗi). */
function indexByNumber(tickets) {
  const map = new Map();
  for (const t of tickets) if (t.number !== null && !map.has(t.number)) map.set(t.number, t);
  return map;
}

/** Ticket chạy được (chưa tính giới hạn song song), sắp theo số. */
export function runnableTickets(tickets) {
  const map = indexByNumber(tickets);
  return tickets
    .filter((t) => t.status === 'ready-for-agent' && t.blockedBy.every((n) => map.get(n)?.status === 'dat'))
    .sort(byNumber);
}

/**
 * Frontier: ticket chạy được ngay, tối đa max(0, parallel − số đang chạy), sắp theo số.
 * @param {import('./ticket.mjs').Ticket[]} tickets
 * @param {{ parallel?: number }} [options] mặc định 3
 * @returns {import('./ticket.mjs').Ticket[]}
 */
export function frontier(tickets, { parallel = 3 } = {}) {
  checkParallel(parallel);
  const running = tickets.filter((t) => t.status === 'dang-chay').length;
  return runnableTickets(tickets).slice(0, Math.max(0, parallel - running));
}

/**
 * Ticket `ready-for-agent` bị chặn (trực tiếp hoặc qua chuỗi) bởi ticket `hong`.
 * Chuỗi đi qua mọi ticket chặn chưa `dat` (kể cả ticket đã ghi `bi-chan`); ticket `dat` thì dừng,
 * vì phần việc của nó đã xong.
 * @param {import('./ticket.mjs').Ticket[]} tickets
 * @returns {{ ticket: import('./ticket.mjs').Ticket, roots: number[], reason: string }[]}
 *   `roots`: số các ticket hỏng gốc, tăng dần; `reason`: câu để ghi vào mục kết quả.
 */
export function blockedByBroken(tickets) {
  const map = indexByNumber(tickets);
  const memo = new Map();
  /** Số các ticket hỏng nằm trên chuỗi chặn của ticket số n (không tính chính nó). */
  const brokenRoots = (n, seen) => {
    if (memo.has(n)) return memo.get(n);
    const roots = new Set();
    for (const ref of map.get(n)?.blockedBy ?? []) {
      const b = map.get(ref);
      if (!b || b.status === 'dat' || seen.has(ref)) continue;
      if (b.status === 'hong') roots.add(ref);
      seen.add(ref);
      for (const r of brokenRoots(ref, seen)) roots.add(r);
      seen.delete(ref);
    }
    const out = [...roots].sort((a, b) => a - b);
    memo.set(n, out);
    return out;
  };
  const out = [];
  for (const t of [...tickets].sort(byNumber)) {
    if (t.status !== 'ready-for-agent' || t.number === null) continue;
    const roots = brokenRoots(t.number, new Set([t.number]));
    if (roots.length) out.push({ ticket: t, roots, reason: `bị chặn bởi ticket hỏng ${roots.map(fmt).join(', ')}` });
  }
  return out;
}

/** Đếm ticket theo trạng thái chuẩn (đủ mọi khoá của TICKET_STATUSES; trạng thái không hợp lệ đếm ở `khong-hop-le`). */
export function summarize(tickets) {
  const counts = Object.fromEntries(TICKET_STATUSES.map((s) => [s, 0]));
  let invalid = 0;
  for (const t of tickets) {
    if (t.status in counts) counts[t.status]++;
    else invalid++;
  }
  if (invalid) counts['khong-hop-le'] = invalid;
  return counts;
}

/**
 * Trả lời đủ cho người điều phối trong một lần: frontier, ticket nên ghi `bi-chan`,
 * ticket đang chờ, lô đã xong chưa và tổng kết theo trạng thái.
 * @param {import('./ticket.mjs').Ticket[]} tickets
 * @param {{ parallel?: number }} [options]
 */
export function batchState(tickets, { parallel = 3 } = {}) {
  checkParallel(parallel);
  const map = indexByNumber(tickets);
  const runnable = runnableTickets(tickets);
  const running = tickets.filter((t) => t.status === 'dang-chay').sort(byNumber);
  const markBlocked = blockedByBroken(tickets);
  const marked = new Set(markBlocked.map((b) => b.ticket));
  const waiting = tickets
    .filter((t) => t.status === 'ready-for-agent' && !runnable.includes(t) && !marked.has(t))
    .sort(byNumber)
    .map((t) => ({ ticket: t, waitingOn: t.blockedBy.filter((n) => map.get(n)?.status !== 'dat') }));
  return {
    parallel,
    running,
    slots: Math.max(0, parallel - running.length),
    frontier: runnable.slice(0, Math.max(0, parallel - running.length)),
    runnable,
    markBlocked,
    waiting,
    done: runnable.length === 0 && running.length === 0,
    summary: summarize(tickets),
  };
}

/** In trạng thái lô cho người đọc. `parallelSource` mô tả nơi lấy số song song. */
export function formatBatchState(state, { parallelSource } = {}) {
  const line = (t) => `  ${t.number === null ? '??' : fmt(t.number)}  ${t.title || '(chưa có tiêu đề)'}`;
  const out = [
    `Song song: ${state.parallel}${parallelSource ? ` (${parallelSource})` : ''} | đang chạy: ${state.running.length} | còn chỗ: ${state.slots}`,
  ];
  out.push(`Chạy được ngay (${state.frontier.length}):`);
  if (state.frontier.length) out.push(...state.frontier.map(line));
  else out.push('  (không có)');
  const extra = state.runnable.length - state.frontier.length;
  if (extra > 0) out.push(`  (+${extra} ticket chạy được nữa, chờ chỗ trống)`);
  if (state.running.length) out.push(`Đang chạy (${state.running.length}):`, ...state.running.map(line));
  if (state.markBlocked.length) {
    out.push(`Nên ghi bi-chan (${state.markBlocked.length}):`);
    for (const b of state.markBlocked) out.push(`${line(b.ticket)}  | ${b.reason}`);
  }
  if (state.waiting.length) {
    out.push(`Đang chờ ticket chặn (${state.waiting.length}):`);
    for (const w of state.waiting) out.push(`${line(w.ticket)}  | chờ ${w.waitingOn.map(fmt).join(', ')}`);
  }
  out.push(state.done ? 'Lô đã xong.' : 'Lô chưa xong.');
  out.push(`Tổng kết: ${Object.entries(state.summary).map(([s, n]) => `${s} ${n}`).join(' | ')}`);
  return out.join('\n');
}
