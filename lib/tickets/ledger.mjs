// Sổ sự kiện của repo: một tệp markdown dùng chung cho mọi lô, mỗi dòng một sự kiện về repo kèm các ticket đã gặp nó.
// Logic thuần (không đụng đĩa): người gọi đọc tệp rồi truyền chuỗi; lệnh dòng lệnh ở `bin/tf-lo.mjs`.
// Trạng thái: chờ xác nhận (một ticket), đã xác nhận (từ hai ticket khác nhau), đã gỡ (dòng vẫn còn, kèm ticket và lý do gỡ).

export const LEDGER_FILE = 'su-kien-cua-repo.md';
export const MAX_FACT_LENGTH = 200;
export const CONFIRMATIONS_NEEDED = 2;

export const FACT_STATES = ['cho-xac-nhan', 'da-xac-nhan', 'da-go'];
const STATE_LABELS = { 'cho-xac-nhan': 'chờ xác nhận', 'da-xac-nhan': 'đã xác nhận', 'da-go': 'đã gỡ' };
export const stateLabel = (state) => STATE_LABELS[state] ?? state;

const TITLE = '# Sổ sự kiện của repo';
const HEADER = ['Trạng thái', 'Sự kiện', 'Ticket đã gặp', 'Ticket gỡ', 'Lý do gỡ'];
const CONTROL_CHARS = /[\p{Cc}\p{Zl}\p{Zp}]/u;
const TICKET_RE = /^([^\s/\\|]+)\/(\d+)$/;

/** Khoá so sánh: bỏ hoa thường và khoảng trắng thừa. */
export const factKey = (text) => text.trim().replace(/\s+/g, ' ').toLowerCase();

/** Lỗi của một dòng văn bản một dòng (sự kiện hay lý do); null nếu hợp lệ. */
export function lineError(what, text) {
  if (typeof text !== 'string') return `${what} phải là chuỗi`;
  if (text.trim() === '') return `${what} không được rỗng`;
  if (CONTROL_CHARS.test(text)) return `${what} phải là một dòng, không chứa xuống dòng hay ký tự điều khiển`;
  const length = [...text].length;
  if (length > MAX_FACT_LENGTH) return `${what} dài ${length} ký tự, tối đa ${MAX_FACT_LENGTH} ký tự`;
  return null;
}

/** Ticket phải đúng dạng `<lô>/<NN>`; trả `{ ref, batch, number }` hoặc `{ error }`. */
export function parseTicketRef(raw) {
  const m = typeof raw === 'string' ? TICKET_RE.exec(raw) : null;
  if (!m) return { error: `ticket phải đúng dạng <lô>/<NN>: ${JSON.stringify(raw)}` };
  // Số ticket chuẩn hoá (bỏ số 0 đầu thừa, tối thiểu hai chữ số) để `lo-a/1`, `lo-a/01` và `lo-a/001` là cùng một ticket.
  const digits = m[2].replace(/^0+(?=\d)/, '').padStart(2, '0');
  return { ref: `${m[1]}/${digits}`, batch: m[1], number: Number(m[2]) };
}

const escapeCell = (s) => s.replace(/\\/g, '\\\\').replace(/\|/g, '\\|');

function splitRow(line) {
  const cells = [];
  let cur = '';
  for (let i = 1; i < line.length; i++) {
    const c = line[i];
    if (c === '\\' && i + 1 < line.length) {
      cur += line[++i];
    } else if (c === '|') {
      cells.push(cur.trim());
      cur = '';
    } else cur += c;
  }
  return { cells, trailing: cur.trim() };
}

/**
 * Đọc tệp sổ. Tệp chưa có (null) là sổ trống. Hỏng định dạng thì trả `{ errors: ["dòng N: …"] }`.
 * @returns {{ facts: object[], errors?: string[] }}
 */
export function parseLedger(content) {
  if (content === null || content === undefined) return { facts: [] };
  const lines = content.split(/\r?\n/);
  const errors = [];
  const facts = [];
  const seen = new Map();
  let stage = 0; // 0: chờ tiêu đề, 1: chờ dòng đầu bảng, 2: chờ dòng gạch, 3: các dòng sự kiện
  lines.forEach((line, i) => {
    const at = `dòng ${i + 1}`;
    if (line.trim() === '') return;
    if (stage === 0) {
      if (line.trim() === TITLE) stage = 1;
      else errors.push(`${at}: thiếu tiêu đề "${TITLE}"`);
      return;
    }
    if (stage === 1) {
      const { cells, trailing } = splitRow(line.trim());
      if (line.trim().startsWith('|') && trailing === '' && cells.join('|') === HEADER.join('|')) stage = 2;
      else errors.push(`${at}: thiếu dòng đầu bảng "| ${HEADER.join(' | ')} |"`);
      return;
    }
    if (stage === 2) {
      if (/^\|(\s*-+\s*\|)+$/.test(line.trim())) stage = 3;
      else errors.push(`${at}: thiếu dòng gạch ngang dưới đầu bảng`);
      return;
    }
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) return errors.push(`${at}: dòng sự kiện phải bắt đầu bằng "|"`);
    const { cells, trailing } = splitRow(trimmed);
    if (trailing !== '' || cells.length !== HEADER.length) return errors.push(`${at}: dòng sự kiện phải có đúng ${HEADER.length} cột`);
    const [state, text, ticketsRaw, removedBy, reason] = cells;
    if (!FACT_STATES.includes(state)) return errors.push(`${at}: trạng thái lạ "${state}" (hợp lệ: ${FACT_STATES.join(', ')})`);
    const textProblem = lineError('sự kiện', text);
    if (textProblem) return errors.push(`${at}: ${textProblem}`);
    const rawTickets = ticketsRaw === '' ? [] : ticketsRaw.split(';').map((t) => t.trim());
    const badTicket = rawTickets.find((t) => parseTicketRef(t).error);
    const tickets = badTicket === undefined ? rawTickets.map((t) => parseTicketRef(t).ref) : rawTickets;
    if (tickets.length === 0 || badTicket !== undefined || new Set(tickets).size !== tickets.length) {
      return errors.push(`${at}: cột ticket đã gặp phải là danh sách <lô>/<NN> không trùng, không rỗng`);
    }
    if (state === 'da-go') {
      if (parseTicketRef(removedBy).error) return errors.push(`${at}: sự kiện đã gỡ phải có ticket gỡ đúng dạng <lô>/<NN>`);
      const reasonProblem = lineError('lý do gỡ', reason);
      if (reasonProblem) return errors.push(`${at}: ${reasonProblem}`);
    } else {
      if (removedBy !== '' || reason !== '') return errors.push(`${at}: sự kiện chưa gỡ không được có ticket gỡ hay lý do gỡ`);
      const want = tickets.length >= CONFIRMATIONS_NEEDED ? 'da-xac-nhan' : 'cho-xac-nhan';
      if (state !== want) return errors.push(`${at}: trạng thái ${state} không khớp số ticket đã gặp (${tickets.length}, phải là ${want})`);
    }
    const key = factKey(text);
    if (seen.has(key)) return errors.push(`${at}: trùng sự kiện ở dòng ${seen.get(key)}`);
    seen.set(key, i + 1);
    facts.push({ state, text, tickets, removedBy: state === 'da-go' ? parseTicketRef(removedBy).ref : null, reason: state === 'da-go' ? reason : null });
  });
  if (stage < 3 && errors.length === 0) {
    if (stage === 0 && content.trim() === '') return { facts: [] };
    errors.push(`dòng ${lines.length}: tệp sổ chưa đủ tiêu đề và đầu bảng`);
  }
  return errors.length ? { facts: [], errors } : { facts };
}

/** Ghi sổ ra chuỗi markdown. */
export function formatLedger(facts) {
  const row = (cells) => `| ${cells.join(' | ')} |`;
  const lines = [TITLE, '', row(HEADER), row(HEADER.map(() => '---'))];
  for (const f of facts) {
    lines.push(row([f.state, escapeCell(f.text), f.tickets.join('; '), f.removedBy ?? '', f.reason === null ? '' : escapeCell(f.reason)]));
  }
  return `${lines.join('\n')}\n`;
}

const fail = (...errors) => ({ errors });

/**
 * Thêm sự kiện từ một ticket. Kết quả `{ facts, outcome }` với outcome: `them` (dòng mới), `xac-nhan` (ticket khác xác nhận lại),
 * `da-co` (cùng ticket đã gặp, không đổi); hoặc `{ errors }` (đầu vào sai, hay sự kiện đã gỡ).
 */
export function addFact(facts, { text, ticket }) {
  const errors = [];
  const textProblem = lineError('sự kiện', text);
  if (textProblem) errors.push(textProblem);
  const ref = parseTicketRef(ticket);
  if (ref.error) errors.push(ref.error);
  if (errors.length) return fail(...errors);
  const key = factKey(text);
  const index = facts.findIndex((f) => factKey(f.text) === key);
  if (index === -1) {
    const fact = { state: 'cho-xac-nhan', text: text.trim(), tickets: [ref.ref], removedBy: null, reason: null };
    return { facts: [...facts, fact], outcome: 'them', fact };
  }
  const old = facts[index];
  if (old.state === 'da-go') return fail(`sự kiện đã bị gỡ bởi ${old.removedBy} (${old.reason}); không thêm lại`);
  if (old.tickets.includes(ref.ref)) return { facts, outcome: 'da-co', fact: old };
  const tickets = [...old.tickets, ref.ref];
  const fact = { ...old, tickets, state: tickets.length >= CONFIRMATIONS_NEEDED ? 'da-xac-nhan' : 'cho-xac-nhan' };
  return { facts: facts.map((f, i) => (i === index ? fact : f)), outcome: 'xac-nhan', fact };
}

/** Gỡ sự kiện kèm ticket và lý do: đổi trạng thái, giữ dòng. Sự kiện không có trong sổ thì lỗi; đã gỡ rồi thì không đổi. */
export function removeFact(facts, { text, ticket, reason }) {
  const errors = [];
  const textProblem = lineError('sự kiện', text);
  if (textProblem) errors.push(textProblem);
  const ref = parseTicketRef(ticket);
  if (ref.error) errors.push(ref.error);
  const reasonProblem = lineError('lý do gỡ', reason);
  if (reasonProblem) errors.push(reasonProblem);
  if (errors.length) return fail(...errors);
  const key = factKey(text);
  const index = facts.findIndex((f) => factKey(f.text) === key);
  if (index === -1) return fail(`không tìm thấy sự kiện trong sổ: ${text.trim()}`);
  const old = facts[index];
  if (old.state === 'da-go') return { facts, outcome: 'da-go-roi', fact: old };
  const fact = { ...old, state: 'da-go', removedBy: ref.ref, reason };
  return { facts: facts.map((f, i) => (i === index ? fact : f)), outcome: 'go', fact };
}

/** Vai trò của một lô với một sự kiện: them (ticket đầu), du-xac-nhan (ticket thứ hai), xac-nhan (ticket sau), go. */
export function rolesInBatch(fact, batch) {
  const roles = [];
  fact.tickets.forEach((t, i) => {
    if (parseTicketRef(t).batch !== batch) return;
    roles.push(i === 0 ? 'them' : i === CONFIRMATIONS_NEEDED - 1 ? 'du-xac-nhan' : 'xac-nhan');
  });
  if (fact.removedBy && parseTicketRef(fact.removedBy).batch === batch) roles.push('go');
  return roles;
}

/** Lọc sự kiện theo trạng thái và/hoặc lô (lô: mọi sự kiện mà lô có ticket thêm, xác nhận hay gỡ). Kết quả giữ thứ tự trong sổ. */
export function selectFacts(facts, { state, batch, role } = {}) {
  return facts
    .map((f) => ({ ...f, roles: batch === undefined ? [] : rolesInBatch(f, batch) }))
    .filter((f) => (state === undefined || f.state === state) && (batch === undefined || (role === undefined ? f.roles.length > 0 : f.roles.includes(role))));
}

/** Báo cáo chữ cho người đọc, nhóm theo trạng thái. */
export function formatFactList(selected) {
  if (selected.length === 0) return 'Sổ sự kiện trống.';
  const lines = [];
  for (const state of FACT_STATES) {
    const group = selected.filter((f) => f.state === state);
    if (!group.length) continue;
    lines.push(`${stateLabel(state)} (${group.length}):`);
    for (const f of group) {
      const extra = f.state === 'da-go' ? `; gỡ bởi ${f.removedBy}: ${f.reason}` : '';
      lines.push(`  - ${f.text} [${f.tickets.join(', ')}]${extra}`);
    }
  }
  return lines.join('\n');
}
