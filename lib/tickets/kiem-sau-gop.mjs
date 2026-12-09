// Việc kiểm đầy đủ kế tiếp sau khi ticket gộp: logic thuần, không đụng đĩa, không xem đồng hồ.
//
// Đầu vào do người gọi đọc từ tệp của lô:
//   merges: thứ tự gộp [{ ticket, commit }] (mục sau là lần gộp sau; ticket sửa rồi gộp lại là một mục mới);
//   checks: các lượt kiểm đã kết thúc [{ result: 'xanh'|'do', commit?, tickets?, merged? }] theo thứ tự ghi
//     (`tickets` là các ticket được phủ, `merged` là số mục gộp đã có lúc bắt đầu lượt; lượt không có `tickets` là lượt ghi theo cách cũ, không phủ gì);
//   running: có lượt đang chạy thì { tickets?, commit? }, không thì null;
//   timing: 'moi-dot' (kiểm sau mỗi lần gộp) hay 'cuoi-lo' (một lần khi mọi ticket cho agent đã gộp);
//   agentTickets: số các ticket cho agent của lô (chỉ dùng cho 'cuoi-lo').
//
// Một lượt phủ các mục gộp (trong `merged` mục đầu) của những ticket nó liệt kê. Kết quả của một mục gộp là kết quả của lượt gần nhất
// có điểm kiểm đúng bằng điểm gộp của mục đó.
//
// Kết quả `kind`: 'khong-co-gi' | 'kiem-nhom' | 'tim-thu-pham' | 'da-co-thu-pham'; kèm `point` (điểm cần kiểm, null là trạng thái mới
// nhất của nhánh lô), `tickets`, `culprit` (số ticket, hoặc null), `reason` (một dòng cho người đọc).

/** Mục gộp của một lượt kiểm: chỉ số các mục (trong `merged` mục đầu) có ticket nằm trong danh sách của lượt. */
function coveredEntries(check, merges) {
  if (!Array.isArray(check.tickets) || check.tickets.length === 0) return [];
  const limit = Number.isInteger(check.merged) ? Math.min(check.merged, merges.length) : merges.length;
  const out = [];
  for (let i = 0; i < limit; i += 1) if (check.tickets.includes(merges[i].ticket)) out.push(i);
  return out;
}

const idle = (reason) => ({ kind: 'khong-co-gi', point: null, tickets: [], culprit: null, reason });
const ticketsOf = (merges, indices) => [...new Set(indices.map((i) => merges[i].ticket))];

/**
 * Cách chia nhóm: duyệt các lượt theo thứ tự, mỗi lượt phủ thêm những mục chưa lượt nào phủ; những mục đó là một nhóm
 * (với kết quả và điểm kiểm của lượt). Lượt không phủ thêm mục nào là lượt dò trong một nhóm cũ.
 */
function groupsOf(checks, merges) {
  const covered = new Set();
  const groups = [];
  for (const check of checks) {
    const fresh = coveredEntries(check, merges).filter((i) => !covered.has(i));
    for (const i of fresh) covered.add(i);
    if (fresh.length) groups.push({ entries: fresh, result: check.result, commit: check.commit });
  }
  return { groups, covered };
}

/** Kết quả của điểm gộp `commit`: lượt gần nhất có điểm kiểm trùng (kể cả lượt chưa phủ gì); chưa có thì null. */
function resultAt(checks, commit) {
  for (let i = checks.length - 1; i >= 0; i -= 1) if (checks[i].commit === commit) return checks[i].result;
  return null;
}

/** Việc kế tiếp cho một nhóm đỏ chưa xử lý xong; nhóm đã có ticket gộp lại sau thủ phạm thì trả null (đã được sửa). */
function redGroupStep(group, checks, merges) {
  const { entries } = group;
  const members = ticketsOf(merges, entries);
  const found = (index) => {
    const culprit = merges[index].ticket;
    const fixed = merges.some((m, j) => j > index && m.ticket === culprit);
    return fixed ? null : { kind: 'da-co-thu-pham', point: merges[index].commit, tickets: members, culprit, reason: `ticket ${culprit} là thủ phạm` };
  };
  if (entries.length === 1) return found(entries[0]);
  for (let k = 0; k < entries.length; k += 1) {
    const index = entries[k];
    const result = resultAt(checks, merges[index].commit);
    if (result === 'do') return found(index);
    if (result === null) {
      return {
        kind: 'tim-thu-pham', point: merges[index].commit, tickets: [merges[index].ticket], culprit: null,
        reason: `nhóm ${members.join(', ')} đỏ: kiểm điểm gộp của ticket ${merges[index].ticket}`,
      };
    }
  }
  // Mọi điểm gộp xanh mà trạng thái nhóm đỏ.
  const superseded = entries.some((index) => merges.some((m, j) => j > index && m.ticket === merges[index].ticket));
  if (superseded) return null;
  return { kind: 'da-co-thu-pham', point: null, tickets: members, culprit: null, reason: `không tìm ra thủ phạm trong nhóm ${members.join(', ')}: mọi điểm gộp đều xanh mà trạng thái nhóm đỏ; kiểm nhánh đích` };
}

/**
 * Việc kiểm đầy đủ kế tiếp.
 * @param {{ merges: { ticket: number, commit: string }[], checks: object[], running?: object | null, timing: 'moi-dot' | 'cuoi-lo', agentTickets?: number[] }} input
 */
export function nextCheck({ merges = [], checks = [], running = null, timing = 'moi-dot', agentTickets = [] }) {
  if (running) return { ...idle('đang có một lượt kiểm chạy'), running: true, tickets: running.tickets ?? [] };
  if (merges.length === 0) return idle('chưa ticket nào gộp');
  const { groups, covered } = groupsOf(checks, merges);
  for (const group of groups) {
    if (group.result !== 'do') continue;
    const step = redGroupStep(group, checks, merges);
    if (step) return step;
  }
  const fresh = merges.map((_, i) => i).filter((i) => !covered.has(i));
  if (fresh.length === 0) return idle('mọi ticket đã gộp nằm trong một lượt xanh');
  if (timing === 'cuoi-lo') {
    const merged = new Set(merges.map((m) => m.ticket));
    const waiting = agentTickets.filter((n) => !merged.has(n));
    if (waiting.length) return idle(`thời điểm cuối lô: còn ticket chưa gộp (${waiting.join(', ')})`);
  }
  const tickets = ticketsOf(merges, fresh);
  return { kind: 'kiem-nhom', point: null, tickets, culprit: null, reason: `kiểm trạng thái mới nhất của nhánh lô cho ticket ${tickets.join(', ')}` };
}

/** Lời cho người đọc của một việc kiểm kế tiếp. */
export function formatNextCheck(next) {
  const list = next.tickets.length ? ` (ticket ${next.tickets.join(', ')})` : '';
  if (next.kind === 'khong-co-gi') return `Không có gì để kiểm: ${next.reason}${next.running ? list : ''}.`;
  if (next.kind === 'kiem-nhom') return `Kiểm nhóm: ${next.reason}.`;
  if (next.kind === 'tim-thu-pham') return `Kiểm để tìm thủ phạm: ${next.reason}; điểm cần kiểm ${next.point}.`;
  return next.culprit === null ? `Đã có kết luận: ${next.reason}.` : `Đã có thủ phạm: ticket ${next.culprit}.`;
}

/**
 * Các ticket đã gộp mà chưa nằm trong lượt xanh nào, và lượt gần nhất có thông tin phủ có đỏ không.
 * Lô không có mục gộp nào và không lượt nào có thông tin phủ thì `legacy` là true và không có gì bị chặn.
 * @returns {{ legacy: boolean, uncovered: number[], latestRed: boolean }}
 */
export function greenCoverage({ merges = [], checks = [] }) {
  const withInfo = checks.filter((c) => Array.isArray(c.tickets) && c.tickets.length > 0);
  // Chỉ lô không có mục gộp nào (lô thật sự cũ) được miễn; đã có mục gộp mà chưa lượt nào phủ thì mọi ticket đã gộp là chưa phủ.
  if (withInfo.length === 0 && merges.length === 0) return { legacy: true, uncovered: [], latestRed: false };
  const covered = new Set();
  for (const check of withInfo) if (check.result === 'xanh') for (const i of coveredEntries(check, merges)) covered.add(i);
  const uncovered = ticketsOf(merges, merges.map((_, i) => i).filter((i) => !covered.has(i)));
  return { legacy: false, uncovered, latestRed: withInfo.at(-1)?.result === 'do' };
}
