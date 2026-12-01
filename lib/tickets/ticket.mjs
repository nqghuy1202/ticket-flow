// Đọc MỘT tệp ticket markdown: logic thuần, nhận tên tệp + nội dung, không đụng đĩa.
//
// Dạng ticket (mẫu `to-tickets`, nhãn tiếng Anh hoặc tiếng Việt):
//
//   # 02: Tiêu đề
//   **What to build:** mô tả…          (hoặc **Mô tả:**)
//   **Blocked by:** 01, 03 (ghi chú)   (hoặc **Bị chặn bởi:**; None/Không/trống = không bị chặn)
//   **Status:** ready-for-agent        (hoặc **Trạng thái:**; trống = ready-for-agent)
//   **Vùng chạm:** a, b, c             (hoặc **Areas:**; tên vùng là nhãn; trống/Không có/None = không khai vùng)
//   - [ ] tiêu chí chưa tích
//   - [x] tiêu chí đã tích
//   ## Kết quả                         (mục do người điều phối ghi; bỏ qua khi đọc trường và tiêu chí)
//
// Nhãn cũng nhận ở dạng đề mục (`## What to build`), giá trị là các dòng bên dưới.

/** Bộ trạng thái chuẩn của ticket, theo thứ tự vòng đời. */
export const TICKET_STATUSES = Object.freeze([
  'ready-for-agent', // sẵn sàng cho agent
  'dang-chay', // đang chạy
  'dat', // đạt
  'hong', // hỏng
  'bi-chan', // bị chặn bởi ticket hỏng
  'can-nguoi', // cần người quyết
]);

/** Trạng thái khi dòng trạng thái bỏ trống hoặc không có. */
export const DEFAULT_STATUS = 'ready-for-agent';

/** Bí danh → trạng thái chuẩn (khoá đã qua `foldKey`). */
export const STATUS_ALIASES = Object.freeze({
  'ready-for-human': 'can-nguoi',
  'san-sang-cho-agent': 'ready-for-agent',
  'bi-chan-boi-ticket-hong': 'bi-chan',
});

/** Nhãn trường → khoá trường (khoá nhãn đã qua `foldLabel`). */
export const FIELD_LABELS = Object.freeze({
  'what to build': 'description',
  'mo ta': 'description',
  'blocked by': 'blockedBy',
  'bi chan boi': 'blockedBy',
  status: 'status',
  'trang thai': 'status',
  'vung cham': 'areas',
  areas: 'areas',
});

/** Đề mục của mục kết quả do người điều phối ghi (khoá đã qua `foldLabel`). */
export const RESULT_HEADINGS = Object.freeze(['ket qua', 'result', 'results']);

/** Bỏ dấu tiếng Việt, chữ thường, gộp khoảng trắng: so nhãn ổn định. */
export function foldLabel(s) {
  return String(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Khoá so sánh tên vùng: không phân biệt hoa thường, dấu và khoảng trắng thừa. */
export const foldArea = foldLabel;

const foldKey = (s) => foldLabel(s).replace(/[\s_]+/g, '-');

/**
 * Chuẩn hoá chuỗi trạng thái về bộ chuẩn. Nhận có dấu hoặc không dấu
 * ("đang chạy" = "dang-chay"), bỏ dấu `code` và ghi chú trong ngoặc ở cuối.
 * @param {string | undefined | null} raw
 * @returns {string | null} trạng thái chuẩn; trống → DEFAULT_STATUS; không hợp lệ → null
 */
export function normalizeStatus(raw) {
  const cleaned = String(raw ?? '')
    .replace(/`/g, '')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim();
  if (!cleaned) return DEFAULT_STATUS;
  const key = foldKey(cleaned);
  if (TICKET_STATUSES.includes(key)) return key;
  return STATUS_ALIASES[key] ?? null;
}

/** Định dạng số ticket hai chữ số: 2 → "02". */
export const formatTicketNumber = (n) => String(n).padStart(2, '0');

/** Tệp nào trong thư mục lô là tệp ticket: `.md` bắt đầu bằng số (vd `02-ten.md`). */
export const isTicketFileName = (name) => /^\d+[^/\\]*\.md$/i.test(name);

const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const CRITERION = /^\s*[-*+]\s+\[([ xX])\]\s+(.*\S)\s*$/;
const BOLD_FIELD = /^\s*(?:[-*+]\s+)?\*\*([^*]+?)\*\*\s*:?\s*(.*)$/;

/** Dòng là nhãn trường (dạng đậm) → { key, value }; không phải → null. */
function boldField(line) {
  const m = BOLD_FIELD.exec(line);
  if (!m) return null;
  const key = FIELD_LABELS[foldLabel(m[1].replace(/:\s*$/, ''))];
  return key ? { key, value: m[2].trim() } : null;
}

/**
 * Tìm mục kết quả (`## Kết quả`) trong nội dung ticket.
 * Mục kéo tới đề mục cùng cấp hoặc cao hơn kế tiếp, hoặc hết tệp.
 * @param {string} text
 * @returns {{ start: number, end: number } | null} chỉ số dòng (0-based), `end` không tính
 */
export function findResultSection(text) {
  const lines = splitLines(text);
  let fence = null;
  let start = -1;
  let level = 0;
  for (let i = 0; i < lines.length; i++) {
    const f = FENCE.exec(lines[i]);
    if (f) {
      if (!fence) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
      continue;
    }
    if (fence) continue;
    const h = HEADING.exec(lines[i]);
    if (!h) continue;
    if (start === -1) {
      if (h[1].length >= 2 && RESULT_HEADINGS.includes(foldLabel(h[2].replace(/:\s*$/, '')))) {
        start = i;
        level = h[1].length;
      }
    } else if (h[1].length <= level) {
      return { start, end: i };
    }
  }
  return start === -1 ? null : { start, end: lines.length };
}

/** Tách dòng, bỏ BOM, chuẩn hoá NFC (so chuỗi tiếng Việt ổn định). */
export function splitLines(text) {
  return String(text).replace(/^﻿/, '').normalize('NFC').split(/\r?\n/);
}

/**
 * Đọc danh sách tham chiếu chặn. "None", "None (can start immediately)",
 * "None - can start immediately", "Không", trống → []. Nhận "01", "1", "#3",
 * "01, 03 (tiêu đề)", "01 and 09", "03 và 01", "01 04", "01 & 02", "01/02",
 * danh sách gạch đầu dòng, "Blocked by #2". Số trong ngoặc là chú thích, không tính.
 * Phần không đọc được (không bắt đầu bằng số, hoặc chú thích lẫn số đứng riêng) vào `bad`.
 * @param {string} raw
 * @returns {{ refs: number[], bad: string[] }}
 */
export function parseBlockedBy(raw) {
  const text = String(raw ?? '')
    .normalize('NFC')
    .replace(/`/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .trim();
  if (!text || /^[-–—]+$/.test(text) || /^(none|khong|n\/a)\b/.test(foldLabel(text))) return { refs: [], bad: [] };
  const refs = [];
  const bad = [];
  for (let line of text.split('\n')) {
    line = line
      .replace(/^\s*[-*+]\s+/, '')
      .trim()
      .replace(/^(blocked by|bị chặn bởi|bi chan boi)\s*:?\s*/i, '');
    for (let item of line.split(REF_SEPARATOR)) {
      item = item.trim();
      if (!item || /^(none|khong)\b/.test(foldLabel(item))) continue;
      // Đầu mục là một dãy số (cách nhau bởi khoảng trắng); phần chữ theo sau là chú thích.
      // Chú thích mà còn số đứng riêng thì không đoán được ý: báo lỗi thay vì bỏ im lặng.
      const tokens = item.split(/\s+/);
      let k = 0;
      const nums = [];
      for (; k < tokens.length; k++) {
        const m = REF_TOKEN.exec(tokens[k]);
        if (!m) break;
        nums.push(Number(m[1]));
      }
      if (nums.length === 0 || tokens.slice(k).some((tok) => /^#?\d+[.:]?$/.test(tok))) bad.push(item);
      else refs.push(...nums);
    }
  }
  return { refs: [...new Set(refs)], bad };
}

/**
 * Đọc danh sách tên vùng chạm: các tên cách nhau bằng dấu phẩy (hoặc mỗi tên một dòng gạch đầu dòng).
 * Trống, "Không có", "Không", "None", "N/A", "-" → []. Giữ cách viết của tên đầu tiên khi hai tên
 * trùng nhau theo `foldArea`.
 * @param {string} raw
 * @returns {string[]}
 */
export function parseAreas(raw) {
  const text = String(raw ?? '')
    .normalize('NFC')
    .replace(/`/g, '')
    .trim();
  const folded = foldArea(text);
  if (!folded || /^[-–—]+$/.test(text) || ['khong co', 'khong', 'none', 'n/a'].includes(folded)) return [];
  const seen = new Set();
  const areas = [];
  for (const line of text.split('\n')) {
    for (const part of line.replace(/^\s*[-*+]\s+/, '').split(',')) {
      const name = part.replace(/\s+/g, ' ').trim();
      const key = foldArea(name);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      areas.push(name);
    }
  }
  return areas;
}

/** Phân cách các tham chiếu chặn: dấu phẩy, `;`, `/`, `&`, chữ "and" / "và" / "va". */
const REF_SEPARATOR = /[,;/&]|\s(?:and|và|va)\s/iu;
/** Một tham chiếu: "01", "1", "#3", cho phép dấu "." hoặc ":" ở cuối. */
const REF_TOKEN = /^#?0*(\d+)[.:]?$/;

/**
 * Đọc một tệp ticket.
 * @param {string} file tên tệp (dùng để báo lỗi; số ticket lấy từ đây nếu tiêu đề không có số)
 * @param {string} text nội dung tệp
 * @returns {{ ticket: Ticket, errors: BatchError[] }}
 *
 * @typedef {{ text: string, done: boolean, lineIndex: number }} Criterion
 * @typedef {{
 *   file: string, number: number | null, title: string, description: string,
 *   blockedBy: number[], areas: string[], status: string | null, statusRaw: string,
 *   statusLineIndex: number | null, statusValueLineIndex: number | null,
 *   criteria: Criterion[], result: { start: number, end: number } | null,
 * }} Ticket
 *   `status` là trạng thái chuẩn (null nếu không hợp lệ); `statusLineIndex` (dòng nhãn),
 *   `statusValueLineIndex` (dòng chứa giá trị: chính dòng nhãn nếu ghi cùng dòng, null nếu bỏ trống),
 *   `criteria[].lineIndex`, `result.start/end` là chỉ số dòng 0-based trong nội dung tệp.
 * @typedef {{ file: string, code: string, message: string, line?: number }} BatchError
 */
export function parseTicket(file, text) {
  const lines = splitLines(text);
  const result = findResultSection(text);
  const errors = [];
  const fields = {};
  const criteria = [];
  let title = null;
  let headingNumber = null;
  let fence = null;
  let open = null; // trường đang gom dòng: { key, lines, lineIndexes, line, inline }

  const push = (line, i) => {
    open.lines.push(line);
    open.lineIndexes.push(i);
  };
  const close = () => {
    if (open && !(open.key in fields)) fields[open.key] = open;
    open = null;
  };

  for (let i = 0; i < lines.length; i++) {
    if (result && i >= result.start && i < result.end) {
      close();
      continue;
    }
    const line = lines[i];
    const f = FENCE.exec(line);
    if (f) {
      if (!fence) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
      if (open) push(line, i);
      continue;
    }
    if (fence) {
      if (open) push(line, i);
      continue;
    }

    const h = HEADING.exec(line);
    if (h) {
      close();
      if (h[1].length === 1 && title === null) {
        const m = /^#?0*(\d+)\s*[:.)\-–—]?\s*(.*)$/.exec(h[2]);
        if (m) {
          headingNumber = Number(m[1]);
          title = m[2].trim();
        } else {
          title = h[2].trim();
        }
        continue;
      }
      const key = h[1].length >= 2 ? FIELD_LABELS[foldLabel(h[2].replace(/:\s*$/, ''))] : undefined;
      if (key) open = { key, lines: [], lineIndexes: [], line: i, inline: '' };
      continue;
    }

    const c = CRITERION.exec(line);
    if (c) {
      close();
      criteria.push({ text: c[2], done: c[1] !== ' ', lineIndex: i });
      continue;
    }

    const bf = boldField(line);
    if (bf) {
      close();
      open = { key: bf.key, lines: bf.value ? [bf.value] : [], lineIndexes: bf.value ? [i] : [], line: i, inline: bf.value };
      continue;
    }

    if (open) push(line, i);
  }
  close();

  // Số ticket: ưu tiên tiêu đề, không có thì lấy tiền tố số của tên tệp.
  const base = String(file).split(/[\\/]/).pop();
  const fileNumber = /^0*(\d+)/.exec(base);
  const number = headingNumber ?? (fileNumber ? Number(fileNumber[1]) : null);
  if (number === null) {
    errors.push({ file, code: 'khong-so', message: 'không xác định được số ticket (tiêu đề "# NN: …" hoặc tên tệp "NN-…")' });
  }
  if (title === null || title === '') {
    errors.push({ file, code: 'thieu-tieu-de', message: 'thiếu dòng tiêu đề "# NN: Tiêu đề"' });
  }

  const description = fields.description ? fields.description.lines.join('\n').trim() : '';

  // Bị chặn bởi: giá trị trên cùng dòng nhãn, không có thì các dòng bên dưới.
  let blockedBy = [];
  if (fields.blockedBy) {
    const raw = fields.blockedBy.inline || fields.blockedBy.lines.join('\n');
    const { refs, bad } = parseBlockedBy(raw);
    blockedBy = refs;
    for (const b of bad) {
      errors.push({ file, line: fields.blockedBy.line + 1, code: 'tham-chieu-chan', message: `tham chiếu chặn không đọc được: "${b}"` });
    }
  }

  // Vùng chạm: giá trị trên cùng dòng nhãn, không có thì các dòng bên dưới; không khai = [].
  const areas = fields.areas ? parseAreas(fields.areas.inline || fields.areas.lines.join('\n')) : [];

  // Trạng thái: giá trị trên cùng dòng nhãn, không có thì dòng không trống đầu tiên bên dưới.
  const statusField = fields.status;
  const statusAt = statusField ? statusField.lines.findIndex((l) => l.trim()) : -1;
  const statusRaw = statusAt === -1 ? '' : statusField.lines[statusAt].trim();
  const status = normalizeStatus(statusRaw);
  if (status === null) {
    errors.push({
      file,
      line: statusField.line + 1,
      code: 'trang-thai',
      message: `trạng thái không hợp lệ: "${statusRaw}" (hợp lệ: ${TICKET_STATUSES.join(', ')}; ready-for-human = can-nguoi)`,
    });
  }

  return {
    ticket: {
      file,
      number,
      title: title ?? '',
      description,
      blockedBy,
      areas,
      status,
      statusRaw,
      statusLineIndex: statusField ? statusField.line : null,
      statusValueLineIndex: statusAt === -1 ? null : statusField.lineIndexes[statusAt],
      criteria,
      result,
    },
    errors,
  };
}
