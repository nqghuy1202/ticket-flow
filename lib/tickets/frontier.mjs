// Frontier của lô: logic thuần trên danh sách ticket đã đọc (`readBatch`), không đụng đĩa hay git.
//
// - Chạy được: trạng thái `ready-for-agent` và mọi ticket chặn nó đã `dat`.
// - Đụng vùng: hai ticket đụng nhau khi có chung ít nhất một tên vùng chạm (so không phân biệt hoa thường,
//   dấu, khoảng trắng thừa); ticket không khai vùng không đụng ai.
// - Frontier: đi theo số tăng dần trên các ticket chạy được, nhận ticket không đụng ticket đang chạy và không
//   đụng ticket đã nhận trong cùng lượt, tối đa (giới hạn − số đang chạy); giới hạn là số chỗ song song `parallel` của cấu hình, mặc định 1. Ticket bị giữ vì đụng không chặn
//   ticket sau nó.
// - Bị chặn bởi ticket hỏng: ticket `ready-for-agent` mà trên chuỗi chặn (đi qua ticket chưa `dat`)
//   có ticket `hong`; người điều phối ghi các ticket này là `bi-chan`.
// - Lô xong: không còn ticket chạy được và không còn ticket đang chạy.
// `can-nguoi` không bao giờ vào frontier.
// - Tới lượt người: ticket `can-nguoi` khai "chờ vòng tự thử" (`awaitsSelfTest`) chưa tới lượt người khi báo cáo thử
//   chưa ghi vòng thử xong (`selfTestDone` do người gọi đọc từ báo cáo thử và truyền vào): nó nằm ở `awaitingSelfTest`.
//   Sau khi báo cáo ghi xong, nó là ticket cần người (`human`). `humanTurn`: lô hết việc của agent, không còn ticket
//   chờ vòng tự thử, và có ít nhất một ticket cần người.
import { TICKET_STATUSES, foldArea, formatTicketNumber } from './ticket.mjs';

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
 * Tên vùng hai ticket cùng chạm (theo cách viết của ticket `a`), theo thứ tự khai của `a`.
 * @param {{ areas?: string[] }} a
 * @param {{ areas?: string[] }} b
 * @returns {string[]} rỗng nghĩa là không đụng
 */
export function sharedAreas(a, b) {
  const other = new Set((b.areas ?? []).map(foldArea));
  return (a.areas ?? []).filter((name) => other.has(foldArea(name)));
}

/**
 * Xếp lịch theo vùng: đi theo số tăng dần trên các ticket chạy được; nhận ticket khi còn chỗ và nó không đụng
 * ticket đang chạy hay ticket đã nhận; ticket đụng thì vào `held` (kèm ticket nó đụng và vùng chung) và không chặn
 * ticket sau. Ticket không đụng nhưng hết chỗ thì không vào đâu (chờ chỗ trống).
 * @param {import('./ticket.mjs').Ticket[]} tickets
 * @param {import('./ticket.mjs').Ticket[]} runnable đã sắp theo số
 * @param {import('./ticket.mjs').Ticket[]} running
 * @param {number} slots
 * @returns {{ frontier: import('./ticket.mjs').Ticket[], held: { ticket: import('./ticket.mjs').Ticket, conflicts: { number: number | null, areas: string[] }[] }[] }}
 */
function scheduleByArea(runnable, running, slots) {
  const taken = [...running];
  const frontier = [];
  const held = [];
  for (const t of runnable) {
    const conflicts = [];
    for (const other of taken) {
      const areas = sharedAreas(t, other);
      if (areas.length) conflicts.push({ number: other.number, areas });
    }
    if (conflicts.length) held.push({ ticket: t, conflicts });
    else if (frontier.length < slots) {
      frontier.push(t);
      taken.push(t);
    }
  }
  return { frontier, held };
}

/**
 * Frontier: ticket chạy được ngay, không đụng vùng với ticket đang chạy hay ticket đã nhận trong lượt,
 * tối đa max(0, parallel − số đang chạy), sắp theo số.
 * @param {import('./ticket.mjs').Ticket[]} tickets
 * @param {{ parallel?: number }} [options] mặc định 1; công cụ dòng lệnh truyền `parallel` của cấu hình
 * @returns {import('./ticket.mjs').Ticket[]}
 */
export function frontier(tickets, { parallel = 1 } = {}) {
  checkParallel(parallel);
  const running = tickets.filter((t) => t.status === 'dang-chay');
  return scheduleByArea(runnableTickets(tickets), running, Math.max(0, parallel - running.length)).frontier;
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
 * @param {{ parallel?: number, selfTestDone?: boolean }} [options]
 *   `selfTestDone`: báo cáo thử đã ghi vòng thử xong chưa (mặc định false: chưa có báo cáo).
 */
export function batchState(tickets, { parallel = 1, selfTestDone = false } = {}) {
  checkParallel(parallel);
  const map = indexByNumber(tickets);
  const runnable = runnableTickets(tickets);
  const running = tickets.filter((t) => t.status === 'dang-chay').sort(byNumber);
  const slots = Math.max(0, parallel - running.length);
  const scheduled = scheduleByArea(runnable, running, slots);
  const markBlocked = blockedByBroken(tickets);
  const marked = new Set(markBlocked.map((b) => b.ticket));
  const waiting = tickets
    .filter((t) => t.status === 'ready-for-agent' && !runnable.includes(t) && !marked.has(t))
    .sort(byNumber)
    .map((t) => ({ ticket: t, waitingOn: t.blockedBy.filter((n) => map.get(n)?.status !== 'dat') }));
  const done = runnable.length === 0 && running.length === 0;
  const needHuman = tickets.filter((t) => t.status === 'can-nguoi').sort(byNumber);
  const awaitingSelfTest = selfTestDone ? [] : needHuman.filter((t) => t.awaitsSelfTest);
  const human = needHuman.filter((t) => !awaitingSelfTest.includes(t));
  return {
    parallel,
    running,
    slots,
    frontier: scheduled.frontier,
    runnable,
    held: scheduled.held,
    markBlocked,
    waiting,
    done,
    selfTestDone,
    awaitingSelfTest,
    human,
    humanTurn: done && awaitingSelfTest.length === 0 && human.length > 0,
    summary: summarize(tickets),
  };
}

/** "đụng 01 ở vùng a, b; đụng 03 ở vùng c" */
const formatConflicts = (conflicts) =>
  conflicts.map((c) => `đụng ${c.number === null ? '??' : fmt(c.number)} ở vùng ${c.areas.join(', ')}`).join('; ');

/** In trạng thái lô cho người đọc. */
export function formatBatchState(state) {
  const line = (t) => `  ${t.number === null ? '??' : fmt(t.number)}  ${t.title || '(chưa có tiêu đề)'}`;
  const out = [
    `Số chỗ song song: ${state.parallel} | đang chạy: ${state.running.length} | còn chỗ: ${state.slots}`,
  ];
  out.push(`Chạy được ngay (${state.frontier.length}):`);
  if (state.frontier.length) out.push(...state.frontier.map(line));
  else out.push('  (không có)');
  const extra = state.runnable.length - state.frontier.length - state.held.length;
  if (extra > 0) out.push(`  (+${extra} ticket chạy được nữa, chờ chỗ trống)`);
  if (state.held.length) {
    out.push(`Bị giữ vì đụng vùng (${state.held.length}):`);
    for (const h of state.held) out.push(`${line(h.ticket)}  | ${formatConflicts(h.conflicts)}`);
  }
  if (state.running.length) out.push(`Đang chạy (${state.running.length}):`, ...state.running.map(line));
  if (state.markBlocked.length) {
    out.push(`Nên ghi bi-chan (${state.markBlocked.length}):`);
    for (const b of state.markBlocked) out.push(`${line(b.ticket)}  | ${b.reason}`);
  }
  if (state.waiting.length) {
    out.push(`Đang chờ ticket chặn (${state.waiting.length}):`);
    for (const w of state.waiting) out.push(`${line(w.ticket)}  | chờ ${w.waitingOn.map(fmt).join(', ')}`);
  }
  if (state.awaitingSelfTest.length) {
    out.push(`Ticket kiểm mắt chờ vòng tự thử (${state.awaitingSelfTest.length}; báo cáo thử chưa ghi vòng thử xong):`);
    out.push(...state.awaitingSelfTest.map(line));
  }
  if (state.human.length) {
    out.push(`Cần người (${state.human.length}):`);
    out.push(...state.human.map(line));
  }
  if (state.awaitingSelfTest.length) out.push(state.done ? 'Lô hết việc của agent; chưa tới phần của người: chờ vòng tự thử.' : 'Lô chưa xong.');
  else out.push(state.done ? 'Lô đã xong.' : 'Lô chưa xong.');
  if (state.humanTurn) out.push('Tới phần của người.');
  out.push(`Tổng kết: ${Object.entries(state.summary).map(([s, n]) => `${s} ${n}`).join(' | ')}`);
  return out.join('\n');
}
