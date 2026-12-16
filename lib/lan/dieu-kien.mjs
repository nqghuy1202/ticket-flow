// Điều kiện xong của một làn: logic thuần trên danh sách sự kiện của nhật ký (không đọc đĩa, không chạy git, không xem đồng hồ).
//
// Sự kiện của phần này (ghi nối thêm vào nhật ký `mot-lan.su-kien.jsonl`, xem `trang-thai.mjs`):
//   { gio, loai: 'xong-moc', ma, commit }                  mốc xong ở commit này (báo lại sau khi sửa thì ghi thêm với commit mới)
//   { gio, loai: 'het-moc' }                                mọi mốc đã xong (ghi một lần)
//   { gio, loai: 'review', moc, commit, ketLuan, phatHien } một lượt đọc của reviewer; moc là mã mốc hoặc 'cuoi'; ketLuan 'dat'|'truot'
//   { gio, loai: 'kiem', commit, ketQua, lenh }            một lượt kiểm đầy đủ có hiệu lực; ketQua 'xanh'|'do'
//   { gio, loai: 'cham-dich', xong, conLai }               đã báo chạm đích (ghi một lần)
// Số thứ tự của một sự kiện là vị trí 1-based của nó trong nhật ký.

/** Các loại sự kiện phiên chính cần xử lý (lệnh `cho` chỉ trả những loại này). */
export const WAIT_KINDS = Object.freeze(['xong-moc', 'hoi', 'cham-dich', 'het-moc', 'xong']);

/** Mốc đã xong: Map mã mốc → { commit, idx } của lần báo gần nhất (idx là vị trí 0-based trong `events`). */
export function recordedMilestones(events) {
  const map = new Map();
  events.forEach((e, idx) => {
    if (e.loai === 'xong-moc' && typeof e.ma === 'string' && typeof e.commit === 'string') map.set(e.ma, { commit: e.commit, idx });
  });
  return map;
}

/** Các lượt đọc của reviewer theo thứ tự nhật ký: { idx, moc, commit, ketLuan, phatHien }. */
export function reviewsOf(events) {
  const list = [];
  events.forEach((e, idx) => {
    if (e.loai === 'review' && typeof e.moc === 'string' && (e.ketLuan === 'dat' || e.ketLuan === 'truot')) {
      list.push({ idx, moc: e.moc, commit: e.commit ?? null, ketLuan: e.ketLuan, phatHien: typeof e.phatHien === 'string' ? e.phatHien : '' });
    }
  });
  return list;
}

/**
 * Phát hiện chưa xử lý. Phát hiện của một lượt đọc trượt đã xử lý khi có lượt đọc đạt sau đó cho chính mốc ấy,
 * hoặc có kết luận cuối đạt sau đó. Phát hiện trượt của kết luận cuối chỉ được xử lý bởi kết luận cuối đạt sau đó.
 * @returns {{ moc: string, commit: string|null, phatHien: string }[]}
 */
export function openFindings(events) {
  const reviews = reviewsOf(events);
  return reviews
    .filter((r) => r.ketLuan === 'truot')
    .filter((r) => !reviews.some((o) => o.idx > r.idx && o.ketLuan === 'dat' && (o.moc === r.moc || o.moc === 'cuoi')))
    .map((r) => ({ moc: r.moc, commit: r.commit, phatHien: r.phatHien }));
}

/** Mỗi phát hiện một dòng `- [mốc @commit] nội dung`. */
export const findingLines = (findings) => findings.map((f) => `- [${f.moc}${f.commit ? ` @${f.commit.slice(0, 7)}` : ''}] ${f.phatHien.trim().replace(/\n+/g, '\n  ')}`);

/** Lượt đọc đầu tiên cho mốc `code` nằm sau vị trí `afterIdx`, hoặc null. */
export function reviewAfter(events, code, afterIdx) {
  return reviewsOf(events).find((r) => r.moc === code && r.idx > afterIdx) ?? null;
}

/** Mốc `code` đã có lượt đọc đạt sau lần báo gần nhất chưa. */
export function milestoneApproved(events, code) {
  const rec = recordedMilestones(events).get(code);
  if (!rec) return false;
  return reviewsOf(events).some((r) => r.moc === code && r.idx > rec.idx && r.ketLuan === 'dat');
}

/** Các commit bị tính là một lần trượt: lượt kiểm đỏ hoặc kết luận cuối trượt; một commit trượt cả hai chỉ tính một lần. */
export function failedCommits(events) {
  const set = new Set();
  for (const e of events) {
    if (e.loai === 'kiem' && e.ketQua === 'do' && typeof e.commit === 'string') set.add(e.commit);
    if (e.loai === 'review' && e.moc === 'cuoi' && e.ketLuan === 'truot' && typeof e.commit === 'string') set.add(e.commit);
  }
  return [...set];
}

/** Số lần trượt vượt `maxFixAttempts` thì làn dừng. */
export function isStopped(events, maxFixAttempts) {
  return failedCommits(events).length > maxFixAttempts;
}

export const STOP_TEXT = (events, maxFixAttempts) =>
  `Làn dừng: đã trượt ${failedCommits(events).length} lần, vượt giới hạn ${maxFixAttempts} lần sửa (maxFixAttempts). Hỏi người dùng cách làm tiếp; không kiểm hay ghi xong thêm.`;

/**
 * Điều còn thiếu để ghi xong trên commit `head`. Trả danh sách câu (rỗng là đủ).
 * @param {{ events: object[], codes: string[], head: string, dirtyCount: number }} input
 */
export function missingForDone({ events, codes, head, dirtyCount }) {
  const missing = [];
  const rec = recordedMilestones(events);
  const rest = codes.filter((c) => !rec.has(c));
  if (rest.length) missing.push(`mốc chưa xong: ${rest.join(', ')}`);
  if (dirtyCount > 0) missing.push(`worktree còn ${dirtyCount} tệp thay đổi chưa commit`);
  const short = head.slice(0, 7);

  const checks = events.filter((e) => e.loai === 'kiem');
  const onHead = checks.filter((e) => e.commit === head).at(-1);
  if (!onHead) missing.push(checks.length ? `chưa có lượt kiểm trên commit ${short} (kết quả cũ không còn hiệu lực): cần kiểm lại` : `chưa có lượt kiểm đầy đủ trên commit ${short}`);
  else if (onHead.ketQua !== 'xanh') missing.push(`lượt kiểm trên commit ${short} đỏ`);

  const finals = reviewsOf(events).filter((r) => r.moc === 'cuoi');
  const finalOnHead = finals.filter((r) => r.commit === head).at(-1);
  if (!finalOnHead) missing.push(finals.length ? `chưa có kết luận cuối trên commit ${short} (kết luận cũ không còn hiệu lực): cần review lại` : `chưa có kết luận cuối đạt trên commit ${short}`);
  else if (finalOnHead.ketLuan !== 'dat') missing.push(`kết luận cuối trên commit ${short} trượt`);
  return missing;
}

/**
 * Sự kiện kế tiếp cần phiên chính xử lý, sau số thứ tự `after`.
 * @returns {{ seq: number, event: object } | null}
 */
export function nextWaitEvent(events, after) {
  for (let i = Math.max(0, after); i < events.length; i += 1) {
    if (WAIT_KINDS.includes(events[i].loai)) return { seq: i + 1, event: events[i] };
  }
  return null;
}

/** Đã tới đích chưa báo: chưa xong, chưa có sự kiện chạm đích, và thời gian đã dùng đạt tới đích. */
export function shouldReportTarget({ events, state, used, target }) {
  if (target === null || state.xong !== null) return false;
  if (events.some((e) => e.loai === 'cham-dich')) return false;
  return used >= target;
}
