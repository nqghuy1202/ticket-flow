// Đọc cả LÔ ticket và báo lỗi lô: logic thuần, nhận danh sách { name, content }.
// Báo đủ mọi lỗi, theo từng tệp, không dừng ở lỗi đầu.
import { formatTicketNumber, isTicketFileName, parseTicket } from './ticket.mjs';
import { samplesMissing } from './plan.mjs';
import { GOAL_APPROVAL_FILE, GOAL_CARD_FILE, goalApprovalState, parseGoalCard } from './muc-tieu.mjs';

/** Mã lỗi của lô → mô tả ngắn (để người gọi lọc/nhóm). */
export const BATCH_ERROR_CODES = Object.freeze({
  'lo-rong': 'thư mục không có tệp ticket nào',
  'khong-so': 'không xác định được số ticket',
  'thieu-tieu-de': 'thiếu dòng tiêu đề',
  'trang-thai': 'trạng thái không hợp lệ',
  'tham-chieu-chan': 'tham chiếu chặn không đọc được',
  'thieu-tieu-chi': 'ticket sẵn sàng cho agent mà không có tiêu chí',
  'thieu-vi-du': 'ticket logic sẵn sàng hoặc cần người thiếu mục "Ví dụ đã chốt" hoặc mục rỗng',
  'chan-khong-ton-tai': 'tham chiếu chặn tới số không có trong lô',
  'vong-phu-thuoc': 'vòng phụ thuộc',
  'trung-so': 'hai ticket trùng số',
  'loai-viec-la': 'giá trị loại việc không thuộc năm loại hợp lệ',
  'thieu-hien-trang': 'ticket chuyển đổi thiếu mục "Hiện trạng phải giữ" hoặc mục không có dòng nào',
  'thieu-ca-hong': 'ticket logic thiếu mục "Ca hỏng" hoặc mục không có ca nào',
  'thieu-danh-sach': 'ticket rà toàn bộ thiếu mục "Danh sách" hoặc mục không có mục nào',
  'thieu-so-luong': 'mục "Danh sách" của ticket rà toàn bộ không ghi số lượng',
  'thieu-su-kien': 'ticket có khai loại việc (trừ tài liệu) thiếu mục "Sự kiện đã kiểm"',
  'su-kien-thieu-commit': 'mục "Sự kiện đã kiểm" không ghi commit lúc kiểm',
  'kich-ban-thieu-buoc': 'kịch bản trong mục "Kịch bản thử" không có bước nào',
  'kich-ban-thieu-ket-qua': 'kịch bản trong mục "Kịch bản thử" không có kết quả mong đợi',
  'kich-ban-trong': 'mục "Kịch bản thử" không có kịch bản nào và không ghi "Không có kịch bản thử"',
  'kich-ban-thieu-ly-do': 'ticket ghi "Không có kịch bản thử" mà không kèm lý do',
  'kich-ban-mau-thuan': 'mục "Kịch bản thử" vừa ghi "Không có kịch bản thử" vừa có kịch bản',
  'sinh-tu-vong-thu-la': 'dòng "Sinh từ vòng thử" không ghi có hoặc không',
  'thieu-ma-loi-goc': 'ticket sửa sinh từ vòng thử thiếu dòng "Mã lỗi gốc" hoặc dòng không có mã',
  'thieu-sinh-tu-vong-thu': 'ticket có "Mã lỗi gốc" mà không khai "Sinh từ vòng thử: có"',
  'nguon-sua-la': 'dòng "Nguồn sửa" có giá trị ngoài bốn giá trị (vòng thử, ghi chú review, người dùng báo, nhánh lô cũ)',
  'nguon-sua-mau-thuan': 'ticket khai "Sinh từ vòng thử: có" mà "Nguồn sửa" khác vòng thử',
  'cho-vong-thu-la': 'dòng "Chờ vòng tự thử" không ghi có hoặc không',
  'ke-hoach-thieu-commit': 'mục "Kế hoạch thực hiện" không ghi commit lúc lập',
  'phai-giu-thieu-test': 'dòng "phải giữ" của mục "Vùng ảnh hưởng" không kèm tệp test chứng minh',
  'vung-thieu-cach-tim': 'mục "Vùng ảnh hưởng" không có dòng "Cách tìm"',
  'the-sai-dang': 'thẻ mục tiêu sai dạng (rỗng, thiếu mục, mục "Làm gì" không có mã, mã trùng)',
  'the-chua-duyet': 'thẻ mục tiêu chưa được duyệt (không có tệp duyệt hoặc tệp duyệt hỏng)',
  'the-da-doi': 'thẻ mục tiêu đã đổi sau khi duyệt',
  'thieu-phuc-vu': 'lô có thẻ mục tiêu mà ticket thiếu dòng "Phục vụ"',
  'ma-phuc-vu-la': 'dòng "Phục vụ" có giá trị không phải mã dạng M1',
  'phuc-vu-ngoai-the': 'dòng "Phục vụ" trỏ tới mã không có trong thẻ mục tiêu',
  'thieu-lenh-bu': 'cổng commit nhẹ bật mà lượt kiểm đầy đủ (fullCheckCommands) thiếu lệnh trong repo.hookChecks',
});

/**
 * Lệnh của `repo.hookChecks` không có trong `fullCheckCommands` (so sau khi bỏ khoảng trắng đầu cuối), theo thứ tự của hookChecks, bỏ trùng.
 * Cờ cổng nhẹ tắt, hay danh sách lệnh kiểm đầy đủ trống (lượt kiểm tự lấy lệnh test cộng lệnh hook), thì không thiếu gì: trả [].
 * @param {{ lightCommitGate?: boolean, hookChecks?: string[], fullCheckCommands?: string[] }} [gate]
 */
export function missingFullCheckCommands(gate = {}) {
  const full = Array.isArray(gate.fullCheckCommands) ? gate.fullCheckCommands : [];
  if (gate.lightCommitGate !== true || full.length === 0) return [];
  const have = new Set(full.map((c) => String(c).trim()));
  const hooks = (Array.isArray(gate.hookChecks) ? gate.hookChecks : []).map((c) => String(c).trim()).filter(Boolean);
  return [...new Set(hooks)].filter((c) => !have.has(c));
}

/** Mã cảnh báo của lô (không làm lô hỏng) → mô tả ngắn. */
export const BATCH_WARNING_CODES = Object.freeze({
  'thieu-vung': 'ticket sẵn sàng cho agent mà không khai vùng chạm (không được bảo vệ khỏi xung đột khi chạy song song)',
  'qua-nhieu-tieu-chi': 'ticket sẵn sàng cho agent có số tiêu chí vượt mức gợi ý của cấu hình',
  'thieu-ke-hoach': 'ticket cho agent (trừ loại tài liệu) thiếu mục "Kế hoạch thực hiện" hoặc mục rỗng',
  'thieu-vung-anh-huong': 'ticket cho agent (trừ loại tài liệu) thiếu mục "Vùng ảnh hưởng" hoặc mục không có dòng nào',
  'chua-co-mau-that': 'mục "Mẫu thật đã xem" ghi "chưa có mẫu thật"',
  'khong-co-the': 'lô không có thẻ mục tiêu (muc-tieu.md cạnh thư mục ticket)',
  'qua-nhieu-ticket': 'số tệp ticket của lô vượt maxTickets của cấu hình',
});

/** Ticket còn được xét ba mục mới: chưa đạt, hỏng hay bị chặn (lô cũ không bị xét). */
const isLiveStatus = (t) => t.status === 'ready-for-agent' || t.status === 'dang-chay' || t.status === 'can-nguoi';

const fmt = formatTicketNumber;

/**
 * Giới hạn số tiêu chí khi người gọi không truyền: bằng `maxCriteria` mặc định của module cấu hình
 * (module này chỉ nạp tệp tương đối nên không nạp cấu hình; test giữ hai giá trị khớp nhau).
 */
export const DEFAULT_MAX_CRITERIA = 3;

/**
 * Kiểm lô ticket đã đọc: thiếu tiêu chí, quá nhiều tiêu chí, chặn tới số không tồn tại, vòng phụ thuộc, trùng số.
 * (Trạng thái không hợp lệ và lỗi đọc từng tệp do `parseTicket` báo.)
 * Giới hạn tiêu chí chỉ xét ticket `ready-for-agent`; ticket ở trạng thái khác (đạt, cần người, ...) không bị xét.
 * @param {import('./ticket.mjs').Ticket[]} tickets
 * @param {{ maxCriteria?: number }} [options] `maxCriteria` lấy từ cấu hình; không truyền thì dùng mặc định của cấu hình.
 * @returns {import('./ticket.mjs').BatchError[]}
 */
export function validateBatch(tickets, options = {}) {
  const maxCriteria = options.maxCriteria ?? DEFAULT_MAX_CRITERIA;
  const errors = [];
  const byNumber = new Map();
  for (const t of tickets) {
    if (t.number === null) continue;
    if (!byNumber.has(t.number)) byNumber.set(t.number, []);
    byNumber.get(t.number).push(t);
  }

  for (const [n, group] of byNumber) {
    if (group.length < 2) continue;
    for (const t of group) {
      const others = group.filter((o) => o !== t).map((o) => o.file).join(', ');
      errors.push({ file: t.file, code: 'trung-so', message: `trùng số ${fmt(n)} với ${others}` });
    }
  }

  for (const t of tickets) {
    if (t.status === 'ready-for-agent' && t.criteria.length === 0) {
      errors.push({ file: t.file, code: 'thieu-tieu-chi', message: 'ticket sẵn sàng cho agent mà không có tiêu chí "- [ ]" nào' });
    }
    // Ticket logic sẵn sàng hoặc cần người phải có ví dụ đã chốt; trạng thái khác (lô cũ) không bị xét.
    if (t.kind === 'logic' && (t.status === 'ready-for-agent' || t.status === 'can-nguoi') && (t.examples ?? []).length === 0) {
      errors.push({
        file: t.file,
        code: 'thieu-vi-du',
        message: `ticket ${t.number === null ? '??' : fmt(t.number)} loại logic cần mục "Ví dụ đã chốt" có ít nhất một dòng (hoặc dòng "không có quy tắc có đơn vị")`,
      });
    }
    if (isLiveStatus(t)) errors.push(...checkNewSections(t));
    for (const ref of t.blockedBy) {
      if (!byNumber.has(ref)) {
        errors.push({ file: t.file, code: 'chan-khong-ton-tai', message: `bị chặn bởi ${fmt(ref)} nhưng lô không có ticket số ${fmt(ref)}` });
      }
    }
  }

  // Vòng phụ thuộc: mỗi thành phần liên thông mạnh có từ 2 đỉnh, hoặc ticket tự chặn mình.
  const edges = new Map();
  for (const [n, group] of byNumber) {
    edges.set(n, [...new Set(group.flatMap((t) => t.blockedBy.filter((r) => byNumber.has(r))))]);
  }
  for (const scc of stronglyConnected([...byNumber.keys()].sort((a, b) => a - b), edges)) {
    const selfLoop = scc.length === 1 && edges.get(scc[0]).includes(scc[0]);
    if (scc.length < 2 && !selfLoop) continue;
    const chain = cyclePath(scc, edges).map(fmt).join(' → ');
    for (const n of scc) {
      for (const t of byNumber.get(n)) {
        errors.push({ file: t.file, code: 'vong-phu-thuoc', message: `nằm trong vòng phụ thuộc ${chain}` });
      }
    }
  }
  return errors;
}

const planIsEmpty = (p) => p.edits.length === 0 && p.creates.length === 0 && p.tests.length === 0 && !p.commitLine;

/** Lỗi lô của ba mục mới: kế hoạch thiếu commit lúc lập, dòng "phải giữ" không kèm test, vùng ảnh hưởng thiếu "Cách tìm". Mục rỗng chỉ bị cảnh báo. */
function checkNewSections(t) {
  const errors = [];
  const label = `ticket ${t.number === null ? '??' : fmt(t.number)}`;
  if (t.plan && !planIsEmpty(t.plan) && t.plan.commit === null) {
    errors.push({ file: t.file, code: 'ke-hoach-thieu-commit', message: `${label}: mục "Kế hoạch thực hiện" cần ghi commit lúc lập, vd "Commit lúc lập: 9a46010"` });
  }
  if (t.impact && !t.impact.empty) {
    for (const e of t.impact.entries) {
      if (e.label === 'phai-giu' && e.tests.length === 0) {
        errors.push({ file: t.file, line: e.line, code: 'phai-giu-thieu-test', message: `${label}: dòng "phải giữ" (${e.file}) không kèm tệp test chứng minh` });
      }
    }
    if (t.impact.search === null) {
      errors.push({ file: t.file, code: 'vung-thieu-cach-tim', message: `${label}: mục "Vùng ảnh hưởng" cần dòng "Cách tìm" ghi mẫu tìm kiếm đã dùng` });
    }
  }
  return errors;
}

/** Tarjan: các thành phần liên thông mạnh (mỗi thành phần sắp tăng dần). */
function stronglyConnected(nodes, edges) {
  let index = 0;
  const idx = new Map();
  const low = new Map();
  const stack = [];
  const onStack = new Set();
  const out = [];
  const visit = (v) => {
    idx.set(v, index);
    low.set(v, index);
    index++;
    stack.push(v);
    onStack.add(v);
    for (const w of edges.get(v)) {
      if (!idx.has(w)) {
        visit(w);
        low.set(v, Math.min(low.get(v), low.get(w)));
      } else if (onStack.has(w)) {
        low.set(v, Math.min(low.get(v), idx.get(w)));
      }
    }
    if (low.get(v) === idx.get(v)) {
      const comp = [];
      let w;
      do {
        w = stack.pop();
        onStack.delete(w);
        comp.push(w);
      } while (w !== v);
      out.push(comp.sort((a, b) => a - b));
    }
  };
  for (const v of nodes) if (!idx.has(v)) visit(v);
  return out.sort((a, b) => a[0] - b[0]);
}

/** Một đường vòng cụ thể trong thành phần, bắt đầu và kết thúc ở số nhỏ nhất. */
function cyclePath(scc, edges) {
  const inScc = new Set(scc);
  const start = scc[0];
  const path = [start];
  const seen = new Set([start]);
  const dfs = (v) => {
    for (const w of edges.get(v)) {
      if (!inScc.has(w)) continue;
      if (w === start) {
        path.push(start);
        return true;
      }
      if (seen.has(w)) continue;
      seen.add(w);
      path.push(w);
      if (dfs(w)) return true;
      path.pop();
    }
    return false;
  };
  dfs(start);
  return path;
}

/**
 * Cảnh báo lô (không phải lỗi): ticket sẵn sàng cho agent mà không khai vùng chạm.
 * Thêm: ticket sẵn sàng có số tiêu chí vượt mức gợi ý `maxCriteria` (chỉ cảnh báo, lô vẫn hợp lệ).
 * @param {import('./ticket.mjs').Ticket[]} tickets
 * @param {{ maxCriteria?: number }} [options]
 * @returns {import('./ticket.mjs').BatchError[]}
 */
export function warnBatch(tickets, options = {}) {
  const maxCriteria = options.maxCriteria ?? DEFAULT_MAX_CRITERIA;
  const warnings = [];
  for (const t of tickets) {
    // Ticket cũ không khai loại việc không bị xét (như mục "Sự kiện đã kiểm").
    if (isLiveStatus(t) && t.kind !== null && t.kind !== 'tai-lieu') {
      if (t.plan === null || planIsEmpty(t.plan)) {
        warnings.push({ file: t.file, code: 'thieu-ke-hoach', message: 'ticket cho agent thiếu mục "Kế hoạch thực hiện" (hoặc mục rỗng)' });
      }
      if (t.impact === null || t.impact.empty) {
        warnings.push({ file: t.file, code: 'thieu-vung-anh-huong', message: 'ticket cho agent thiếu mục "Vùng ảnh hưởng" (hoặc mục không có dòng nào, kể cả dòng "không có nơi gọi nào")' });
      }
      if (samplesMissing(t.realSamples)) {
        warnings.push({ file: t.file, code: 'chua-co-mau-that', message: 'mục "Mẫu thật đã xem" ghi "chưa có mẫu thật"; đọc một mẫu thật trước khi trình ticket' });
      }
    }
    if (t.status !== 'ready-for-agent') continue;
    if (t.areas.length === 0) {
      warnings.push({ file: t.file, code: 'thieu-vung', message: 'ticket sẵn sàng cho agent mà không khai "**Vùng chạm:**"; không được bảo vệ khỏi xung đột khi chạy song song' });
    }
    if (t.criteria.length > maxCriteria) {
      warnings.push({
        file: t.file,
        code: 'qua-nhieu-tieu-chi',
        message: `ticket sẵn sàng cho agent có ${t.criteria.length} tiêu chí, vượt mức gợi ý ${maxCriteria}; cân nhắc tách ticket`,
      });
    }
  }
  return warnings;
}

/**
 * Đọc cả lô: chỉ lấy tệp ticket (`NN-….md`), bỏ qua spec hay tệp khác.
 * @param {{ name: string, content: string }[]} files
 * @param {{ maxCriteria?: number, maxTickets?: number, goalCard?: { text: string, approvalText: string | null } | null }} [options]
 *   xem `validateBatch`. `goalCard`: không truyền = không xét thẻ; `null` = lô không có thẻ (một cảnh báo); đối tượng = thẻ và tệp duyệt (null nếu không có).
 *   `maxTickets`: vượt thì cảnh báo; không truyền thì không xét.
 *   `lightGate`: { lightCommitGate, hookChecks, fullCheckCommands } từ cấu hình; thiếu lệnh bù thì lỗi `thieu-lenh-bu`; không truyền thì không xét.
 * @returns {{ ok: boolean, tickets: import('./ticket.mjs').Ticket[], errors: import('./ticket.mjs').BatchError[], warnings: import('./ticket.mjs').BatchError[] }}
 *   `tickets` sắp theo số rồi tên tệp; `errors` sắp theo tên tệp, giữ thứ tự phát hiện trong một tệp;
 *   `warnings` (xem `warnBatch`) không ảnh hưởng `ok`.
 */
export function readBatch(files, options = {}) {
  const ticketFiles = files.filter((f) => isTicketFileName(String(f.name).split(/[\\/]/).pop()));
  const tickets = [];
  const errors = [];
  for (const { name, content } of ticketFiles) {
    const parsed = parseTicket(name, content);
    tickets.push(parsed.ticket);
    errors.push(...parsed.errors);
  }
  if (ticketFiles.length === 0) {
    errors.push({ file: '.', code: 'lo-rong', message: 'không có tệp ticket nào (tên tệp dạng "NN-ten.md")' });
  }
  errors.push(...validateBatch(tickets, options));
  if (options.lightGate) {
    const missing = missingFullCheckCommands(options.lightGate);
    if (missing.length > 0) {
      errors.push({
        file: '.',
        code: 'thieu-lenh-bu',
        message: `cổng commit nhẹ bật nhưng fullCheckCommands thiếu lệnh của hook: ${missing.map((c) => `"${c}"`).join(', ')}; ` +
          'thêm các lệnh này vào fullCheckCommands bằng lệnh thiết lập (tf-config write --set fullCheckCommands=[...]) để lượt kiểm cuối lô bù phần hook đã bỏ',
      });
    }
  }

  const goal = options.goalCard ? checkGoalCard(tickets, options.goalCard) : null;
  if (goal) errors.push(...goal.errors);

  tickets.sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity) || a.file.localeCompare(b.file));
  const order = new Map(errors.map((e, i) => [e, i]));
  errors.sort((a, b) => a.file.localeCompare(b.file) || order.get(a) - order.get(b));
  const warnings = warnBatch(tickets, options);
  if (options.goalCard === null) {
    warnings.push({ file: '.', code: 'khong-co-the', message: 'lô không có thẻ mục tiêu "muc-tieu.md" cạnh thư mục ticket; ticket không bị buộc bám mục tiêu nào' });
  }
  if (options.maxTickets !== undefined && ticketFiles.length > options.maxTickets) {
    warnings.push({
      file: '.',
      code: 'qua-nhieu-ticket',
      message: `lô có ${ticketFiles.length} tệp ticket, vượt maxTickets ${options.maxTickets} của cấu hình; cân nhắc tách lô`,
    });
  }
  return { ok: errors.length === 0, tickets, errors, warnings, goalCodes: goal ? goal.codes : [] };
}

/**
 * Kiểm lô có thẻ mục tiêu: dạng thẻ, đã duyệt, chưa đổi sau duyệt; mỗi ticket có dòng phục vụ trỏ tới mã có trong thẻ.
 * @param {import('./ticket.mjs').Ticket[]} tickets
 * @param {{ text: string, approvalText: string | null }} card
 * @returns {{ errors: import('./ticket.mjs').BatchError[], codes: string[] }}
 */
function checkGoalCard(tickets, card) {
  const errors = [];
  const parsed = parseGoalCard(card.text);
  for (const e of parsed.errors) errors.push({ file: GOAL_CARD_FILE, code: e.code, message: e.message });
  if (parsed.ok) {
    const state = goalApprovalState(card.text, card.approvalText);
    const how = `chạy "tf-lo duyet-muc-tieu <đường-dẫn>/${GOAL_CARD_FILE}" sau khi người dùng duyệt thẻ`;
    if (state === 'chua-duyet') {
      errors.push({ file: GOAL_CARD_FILE, code: 'the-chua-duyet', message: `thẻ mục tiêu chưa duyệt (không có tệp ${GOAL_APPROVAL_FILE} hợp lệ): ${how}` });
    } else if (state === 'da-doi') {
      errors.push({ file: GOAL_CARD_FILE, code: 'the-da-doi', message: `thẻ mục tiêu đã đổi sau khi duyệt: ${how} để duyệt lại` });
    }
  }
  for (const t of tickets) {
    if (!t.serves || t.serves.length === 0) {
      errors.push({ file: t.file, code: 'thieu-phuc-vu', message: 'lô có thẻ mục tiêu: ticket thiếu dòng "**Phục vụ:** M1, …"' });
      continue;
    }
    if (!parsed.ok) continue;
    for (const code of t.serves) {
      if (!parsed.codes.includes(code)) {
        errors.push({ file: t.file, code: 'phuc-vu-ngoai-the', message: `dòng "Phục vụ" trỏ tới ${code} nhưng thẻ mục tiêu chỉ có ${parsed.codes.join(', ')}` });
      }
    }
  }
  return { errors, codes: parsed.codes };
}

/**
 * In kết quả đọc lô cho người đọc: bảng ticket rồi lỗi nhóm theo tệp.
 * @param {{ ok: boolean, tickets: import('./ticket.mjs').Ticket[], errors: import('./ticket.mjs').BatchError[], warnings?: import('./ticket.mjs').BatchError[] }} batch
 */
export function formatBatch(batch) {
  const out = [];
  if (batch.tickets.length) {
    out.push(`Lô có ${batch.tickets.length} ticket:`);
    for (const t of batch.tickets) {
      const done = t.criteria.filter((c) => c.done).length;
      const blocked = t.blockedBy.length ? t.blockedBy.map(fmt).join(', ') : 'không';
      out.push(
        `  ${t.number === null ? '??' : fmt(t.number)}  ${t.title || '(chưa có tiêu đề)'}` +
          `  | bị chặn bởi: ${blocked} | trạng thái: ${t.status ?? `"${t.statusRaw}" (không hợp lệ)`}` +
          (t.kind ? ` | loại: ${t.kind}` : '') +
          ` | tiêu chí: ${done}/${t.criteria.length}`,
      );
    }
  }
  if (batch.errors.length === 0) {
    out.push('Lô hợp lệ.');
  } else {
    out.push(`Lô có ${batch.errors.length} lỗi:`);
    let current = null;
    for (const e of batch.errors) {
      if (e.file !== current) {
        current = e.file;
        out.push(`  ${e.file}`);
      }
      out.push(`    - ${e.line ? `dòng ${e.line}: ` : ''}${e.message}`);
    }
  }
  if (batch.warnings?.length) {
    out.push(`Cảnh báo (${batch.warnings.length}, không làm lô hỏng):`);
    let current = null;
    for (const w of batch.warnings) {
      if (w.file !== current) {
        current = w.file;
        out.push(`  ${w.file}`);
      }
      out.push(`    - ${w.message}`);
    }
  }
  return out.join('\n');
}
