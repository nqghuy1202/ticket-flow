// Đọc MỘT tệp ticket markdown: logic thuần, nhận tên tệp + nội dung, không đụng đĩa.
//
// Dạng ticket (mẫu `to-tickets`, nhãn tiếng Anh hoặc tiếng Việt):
//
//   # 02: Tiêu đề
//   **What to build:** mô tả…          (hoặc **Mô tả:**)
//   **Blocked by:** 01, 03 (ghi chú)   (hoặc **Bị chặn bởi:**; None/Không/trống = không bị chặn)
//   **Status:** ready-for-agent        (hoặc **Trạng thái:**; trống = ready-for-agent)
//   **Vùng chạm:** a, b, c             (hoặc **Areas:**; tên vùng là nhãn; trống/Không có/None = không khai vùng)
//   **Loại việc:** chuyển đổi          (hoặc **Kind:**; thêm mới | chuyển đổi | logic | rà toàn bộ | tài liệu; không khai = ticket cũ)
//   ## Hiện trạng phải giữ / ## Ca hỏng / ## Danh sách / ## Sự kiện đã kiểm   (mục bắt buộc theo loại việc, xem checkKindSections)
//   - [ ] tiêu chí chưa tích
//   - [x] tiêu chí đã tích
//   ## Kết quả                         (mục do người điều phối ghi; bỏ qua khi đọc trường và tiêu chí)
//
//   ## Kịch bản thử                    (tuỳ chọn; mỗi kịch bản một đề mục ###, xem scenarios.mjs)
//   **Sinh từ vòng thử:** có           (ticket sửa sinh từ vòng tự thử; hoặc **From test round:**; có | không)
//   **Nguồn sửa:** vòng thử            (ticket sửa; hoặc **Fix source:**; vòng thử | ghi chú review | người dùng báo | nhánh lô cũ, hoặc khoá không dấu)
//   **Mã lỗi gốc:** luu-khong-hien     (mã lỗi của báo cáo thử mà ticket sửa xử lý; hoặc **Origin error:**; bắt buộc khi sinh từ vòng thử)
//   **Chờ vòng tự thử:** có            (ticket kiểm mắt chờ vòng tự thử xong; hoặc **Awaits self-test:**; có | không)
// Nhãn cũng nhận ở dạng đề mục (`## What to build`), giá trị là các dòng bên dưới.
import { parseScenarioSection } from './scenarios.mjs';
import { parseImpactSection, parsePlanSection, parseSamplesSection } from './plan.mjs';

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
  'loai viec': 'kind',
  kind: 'kind',
  'hien trang phai giu': 'keep',
  'hien trang can giu': 'keep',
  'ca hong': 'brokenCases',
  'bang ca hong': 'brokenCases',
  'danh sach': 'list',
  'su kien da kiem': 'facts',
  'vi du da chot': 'examples',
  'ke hoach thuc hien': 'plan',
  'vung anh huong': 'impact',
  'mau that da xem': 'realSamples',
  'tai lieu ghep phai sua': 'couplingDocs',
  'kich ban thu': 'scenarios',
  'sinh tu vong thu': 'fromTestRound',
  'from test round': 'fromTestRound',
  'nguon sua': 'fixSource',
  'fix source': 'fixSource',
  'phuc vu': 'serves',
  serves: 'serves',
  'ma loi goc': 'originError',
  'origin error': 'originError',
  'cho vong tu thu': 'awaitsSelfTest',
  'awaits self-test': 'awaitsSelfTest',
  'awaits self test': 'awaitsSelfTest',
});

/** Bốn nguồn sửa của dòng `**Nguồn sửa:**`: [khoá chuẩn, nhãn]. Có dòng này là ticket sửa. */
export const FIX_SOURCES = Object.freeze([
  ['vong-thu', 'vòng thử'],
  ['ghi-chu-review', 'ghi chú review'],
  ['nguoi-dung-bao', 'người dùng báo'],
  ['nhanh-lo-cu', 'nhánh lô cũ'],
]);

/** Giá trị dòng "Nguồn sửa" (có dấu hoặc khoá không dấu, gạch nối hay cách) → khoá chuẩn; lạ → null. */
function normalizeFixSource(raw) {
  const key = foldLabel(raw).replace(/[\s_-]+/g, '-');
  return FIX_SOURCES.find(([k]) => k === key)?.[0] ?? null;
}

/**
 * Giá trị dòng `**Phục vụ:**` → mã chuẩn (hoa, bỏ trùng, giữ thứ tự) và các giá trị lạ (không phải mã dạng M1).
 * @returns {{ codes: string[], bad: string[] }}
 */
export function parseServes(raw) {
  const codes = [];
  const bad = [];
  for (const part of String(raw ?? '').split(/[,;]/)) {
    const token = part.trim();
    if (token === '') continue;
    if (!/^M\d+$/i.test(token)) {
      bad.push(token);
      continue;
    }
    const code = token.toUpperCase();
    if (!codes.includes(code)) codes.push(code);
  }
  return { codes, bad };
}

/** Loại việc chuẩn của ticket (dòng `**Loại việc:**`), theo thứ tự trình bày. */
export const TICKET_KINDS = Object.freeze(['them-moi', 'chuyen-doi', 'logic', 'ra-toan-bo', 'tai-lieu']);

/** Loại việc không cần mục "Sự kiện đã kiểm". */
const KINDS_WITHOUT_FACTS = Object.freeze(['tai-lieu']);

/** Các mục có đề mục con (`###`…) thuộc về mục, không kết thúc mục. */
const SECTION_KEYS = Object.freeze(['keep', 'brokenCases', 'list', 'facts', 'scenarios', 'examples', 'couplingDocs', 'plan', 'impact', 'realSamples']);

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

/**
 * Chuẩn hoá loại việc về bộ chuẩn. Nhận có dấu hoặc không dấu ("thêm mới" = "them-moi"),
 * bỏ dấu `code` và ghi chú trong ngoặc ở cuối.
 * @param {string | undefined | null} raw
 * @returns {string | null} loại việc chuẩn; trống hoặc lạ → null
 */
export function normalizeKind(raw) {
  const cleaned = String(raw ?? '')
    .replace(/`/g, '')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim();
  const key = foldKey(cleaned);
  return TICKET_KINDS.includes(key) ? key : null;
}

const TABLE_RULE = /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/;
const EMPTY_ITEM = /^(?:[-*+]\s+)?(?:khong co|khong|none|n\/a|tbd|todo|-+)\.?$/;
/** Dòng ghi số lượng: "Số lượng: 12", "Tổng: 12", "Count 12". */
const QUANTITY = /(?:so luong|tong so|tong|count|total)\W{0,6}\d+/;
/** Dòng ghi commit lúc kiểm: chữ "commit" rồi mã băm (7–40 ký tự thập lục phân, có ít nhất một chữ số) cùng dòng. */
const COMMIT_LINE = /commit[^\n]*?\b(?=[0-9a-f]*\d)[0-9a-f]{7,40}\b/i;

/** Dòng nội dung của một mục: bỏ dòng trống, hàng rào mã, dòng kẻ bảng và tiêu đề bảng, dòng "không có". */
function sectionItems(lines) {
  const kept = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || FENCE.test(line)) continue;
    if (TABLE_RULE.test(line)) {
      // Dòng kẻ bảng: bỏ cả dòng tiêu đề ngay trên nó.
      if (kept.length && kept[kept.length - 1].index === i - 1) kept.pop();
      continue;
    }
    if (EMPTY_ITEM.test(foldLabel(line))) continue;
    kept.push({ index: i, line });
  }
  return kept.map((k) => k.line);
}

/**
 * Mục bắt buộc theo loại việc đã khai: chuyển đổi cần hiện trạng phải giữ, logic cần ca hỏng,
 * rà toàn bộ cần danh sách có số lượng; mọi loại trừ tài liệu cần "Sự kiện đã kiểm" ghi commit lúc kiểm.
 * @param {string} file
 * @param {string} kind loại việc chuẩn
 * @param {Record<string, { lines: string[], line: number }>} fields các trường đã gom của ticket
 * @returns {{ file: string, code: string, message: string, line?: number }[]}
 */
function checkKindSections(file, kind, fields) {
  const errors = [];
  const fail = (code, message, at) => errors.push({ file, ...(at ? { line: at.line + 1 } : {}), code, message });
  const items = (key) => (fields[key] ? sectionItems(fields[key].lines) : []);

  if (kind === 'chuyen-doi' && items('keep').length === 0) {
    fail('thieu-hien-trang', 'ticket chuyển đổi cần mục "Hiện trạng phải giữ" có ít nhất một dòng', fields.keep);
  }
  if (kind === 'logic' && items('brokenCases').length === 0) {
    fail('thieu-ca-hong', 'ticket logic cần mục "Ca hỏng" có ít nhất một ca', fields.brokenCases);
  }
  if (kind === 'ra-toan-bo') {
    const lines = items('list');
    if (lines.filter((l) => !QUANTITY.test(foldLabel(l))).length === 0) {
      fail('thieu-danh-sach', 'ticket rà toàn bộ cần mục "Danh sách" có ít nhất một mục', fields.list);
    } else if (!lines.some((l) => QUANTITY.test(foldLabel(l)))) {
      fail('thieu-so-luong', 'mục "Danh sách" của ticket rà toàn bộ cần ghi số lượng, vd "Số lượng: 12"', fields.list);
    }
  }
  if (!KINDS_WITHOUT_FACTS.includes(kind)) {
    if (!fields.facts) {
      fail('thieu-su-kien', 'ticket có khai loại việc cần mục "Sự kiện đã kiểm" (con số và tên đã đối chiếu với code, kèm commit lúc kiểm)');
    } else if (!COMMIT_LINE.test(fields.facts.lines.join('\n'))) {
      fail('su-kien-thieu-commit', 'mục "Sự kiện đã kiểm" cần ghi commit lúc kiểm, vd "Commit lúc kiểm: 9a46010"', fields.facts);
    }
  }
  return errors;
}

const YES_VALUES = Object.freeze(['co', 'yes', 'true', 'y']);
const NO_VALUES = Object.freeze(['khong', 'no', 'false', 'n']);

/** Giá trị có/không của dòng khai ("có", "yes", "không", "no", …; bỏ dấu `code` và ghi chú trong ngoặc ở cuối). Lạ hoặc trống → null. */
function parseFlag(raw) {
  const key = foldLabel(
    String(raw ?? '')
      .replace(/`/g, '')
      .replace(/\s*\([^)]*\)\s*$/, '')
      .replace(/[.!]+$/, ''),
  );
  if (YES_VALUES.includes(key)) return true;
  if (NO_VALUES.includes(key)) return false;
  return null;
}

/** Giá trị của một trường: dòng không trống đầu tiên (cùng dòng nhãn hoặc bên dưới), bỏ dấu `code`; không có → ''. */
const fieldValue = (field) => field.lines.find((l) => l.trim())?.replace(/`/g, '').replace(/\s+/g, ' ').trim() ?? '';

/**
 * Hai dòng khai của ticket sửa sinh từ vòng thử (`**Sinh từ vòng thử:**`, `**Mã lỗi gốc:**`) và dòng khai của ticket kiểm mắt
 * (`**Chờ vòng tự thử:**`). Ticket sinh từ vòng thử mà thiếu mã lỗi gốc là lỗi lô (giới hạn ticket sửa đếm theo mã đó);
 * mã lỗi gốc mà không khai sinh từ vòng thử cũng là lỗi lô (hai dòng đi cùng nhau).
 * @param {string} file
 * @param {Record<string, { lines: string[], line: number }>} fields
 */
function readTestRoundFields(file, fields) {
  const errors = [];
  const fail = (code, message, at) => errors.push({ file, ...(at ? { line: at.line + 1 } : {}), code, message });

  let flagYes = false;
  let fromInvalid = false;
  if (fields.fromTestRound) {
    const flag = parseFlag(fieldValue(fields.fromTestRound));
    if (flag === null) {
      fromInvalid = true;
      fail('sinh-tu-vong-thu-la', 'dòng "Sinh từ vòng thử" phải ghi "có" hoặc "không"', fields.fromTestRound);
    } else flagYes = flag;
  }
  // Dòng "Nguồn sửa": một trong bốn nguồn; có dòng này là ticket sửa. "Sinh từ vòng thử: có" theo cách cũ được đọc là nguồn vòng thử.
  let fixSource = null;
  let sourceInvalid = false;
  if (fields.fixSource) {
    const raw = fieldValue(fields.fixSource);
    fixSource = normalizeFixSource(raw);
    if (fixSource === null) {
      sourceInvalid = true;
      const ticketNo = /^\d+/.exec(file)?.[0];
      fail(
        'nguon-sua-la',
        `${ticketNo ? `ticket ${ticketNo}: ` : ''}dòng "Nguồn sửa" có giá trị "${raw}" ngoài bốn giá trị (${FIX_SOURCES.map(([, label]) => label).join(', ')})`,
        fields.fixSource,
      );
    } else if (flagYes && fixSource !== 'vong-thu') {
      fail('nguon-sua-mau-thuan', `hai dòng mâu thuẫn: "Sinh từ vòng thử: có" nhưng "Nguồn sửa: ${raw}" khác vòng thử`, fields.fixSource);
    }
  } else if (flagYes) fixSource = 'vong-thu';
  const fromTestRound = flagYes || fixSource === 'vong-thu';
  const originRaw = fields.originError ? fieldValue(fields.originError) : '';
  const originError = originRaw === '' ? null : originRaw;
  if (fromTestRound && originError === null) {
    fail('thieu-ma-loi-goc', 'ticket sửa sinh từ vòng thử cần dòng "**Mã lỗi gốc:**" có mã lỗi của báo cáo thử (giới hạn ticket sửa đếm theo mã này)', fields.fixSource ?? fields.fromTestRound);
  }
  if (originError !== null && !fromTestRound && !fromInvalid && !sourceInvalid) {
    fail('thieu-sinh-tu-vong-thu', 'ticket có "Mã lỗi gốc" cần khai thêm "**Nguồn sửa:** vòng thử" (hoặc "**Sinh từ vòng thử:** có"; hai dòng đi cùng nhau)', fields.originError);
  }

  let awaitsSelfTest = false;
  if (fields.awaitsSelfTest) {
    const flag = parseFlag(fieldValue(fields.awaitsSelfTest));
    if (flag === null) fail('cho-vong-thu-la', 'dòng "Chờ vòng tự thử" phải ghi "có" hoặc "không"', fields.awaitsSelfTest);
    else awaitsSelfTest = flag;
  }
  return { errors, fromTestRound, fixSource, originError, awaitsSelfTest };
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

/** Nguyên văn các dòng của một mục, bỏ dòng trống đầu và cuối; null nếu không có mục hoặc mục rỗng. */
const sectionText = (field) => (field ? field.lines.join('\n').trim() || null : null);

/** Phân cách các tham chiếu chặn:dấu phẩy, `;`, `/`, `&`, chữ "and" / "và" / "va". */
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
 *   blockedBy: number[], areas: string[], kind: string | null, kindRaw: string | null,
 *   scenarios: import('./scenarios.mjs').ScenarioSection | null,
 *   facts: string[] | null (các dòng thô của mục "Sự kiện đã kiểm"; null nếu không có mục),
 *   examples: string[] | null (các dòng ví dụ của mục "Ví dụ đã chốt", đã bỏ dòng trống; null nếu không có đề mục),
 *   couplingDocs: string | null (nguyên văn mục "Tài liệu ghép phải sửa", bỏ dòng trống đầu và cuối; null nếu không có mục hoặc mục rỗng),
 *   plan: object | null (mục "Kế hoạch thực hiện": edits, creates, tests, testFiles, commit, commitLine; null nếu không có mục; xem plan.mjs),
 *   impact: object | null (mục "Vùng ảnh hưởng": entries, noCallers, search, testFiles, empty; null nếu không có mục),
 *   realSamples: string[] | null (các dòng mục "Mẫu thật đã xem"; null nếu không có mục),
 *   planText, impactText, realSamplesText: string | null (nguyên văn ba mục trên, bỏ dòng trống đầu và cuối; null nếu không có mục hoặc mục rỗng),
 *   fromTestRound: boolean, fixSource: string | null, originError: string | null, awaitsSelfTest: boolean,
 *   status: string | null, statusRaw: string,
 *   statusLineIndex: number | null, statusValueLineIndex: number | null,
 *   criteria: Criterion[], result: { start: number, end: number } | null,
 * }} Ticket
 *   `kind` là loại việc chuẩn (xem TICKET_KINDS); null khi ticket không có dòng loại việc (ticket cũ) hoặc giá trị lạ
 *   (khi đó `kindRaw` là chuỗi đã ghi; ticket cũ có `kindRaw` null).
 *   `fromTestRound` và `originError`: ticket sửa sinh từ vòng thử và mã lỗi gốc (xem readTestRoundFields); `awaitsSelfTest`:
 *   ticket kiểm mắt khai chờ vòng tự thử. Không khai thì false, null, false. `fixSource`: nguồn sửa (một khoá của FIX_SOURCES) khi ticket là
 *   ticket sửa, null khi không; "Sinh từ vòng thử: có" theo cách cũ được đọc là 'vong-thu'.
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
      const label = h[1].length >= 2 ? FIELD_LABELS[foldLabel(h[2].replace(/:\s*$/, ''))] : undefined;
      // Đề mục con (cấp sâu hơn, không phải nhãn trường) của mục "Hiện trạng", "Ca hỏng", "Danh sách",
      // "Sự kiện đã kiểm" thuộc về mục đó.
      if (open && !label && open.level && h[1].length > open.level && SECTION_KEYS.includes(open.key)) {
        push(line, i);
        continue;
      }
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
      if (label) open = { key: label, lines: [], lineIndexes: [], line: i, inline: '', level: h[1].length };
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
      // Mục kịch bản mở bằng nhãn đậm vẫn nhận đề mục `###` của từng kịch bản (coi như mục cấp 2).
      open = { key: bf.key, lines: bf.value ? [bf.value] : [], lineIndexes: bf.value ? [i] : [], line: i, inline: bf.value };
      if (bf.key === 'scenarios') open.level = 2;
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

  // Loại việc: giá trị trên cùng dòng nhãn, không có thì dòng không trống đầu tiên bên dưới.
  // Không có dòng loại việc = ticket cũ: không kiểm thêm mục nào.
  const kindField = fields.kind;
  let kind = null;
  let kindRaw = null;
  if (kindField) {
    const kindAt = kindField.lines.findIndex((l) => l.trim());
    kindRaw = kindAt === -1 ? '' : kindField.lines[kindAt].trim();
    kind = normalizeKind(kindRaw);
    if (kind === null) {
      errors.push({
        file,
        line: kindField.line + 1,
        code: 'loai-viec-la',
        message: `loại việc không hợp lệ: "${kindRaw}" (hợp lệ: ${TICKET_KINDS.join(', ')})`,
      });
    } else {
      errors.push(...checkKindSections(file, kind, fields));
    }
  }

  // Kịch bản thử: tuỳ chọn. Không có mục (ticket cũ) = null, không kiểm gì.
  let scenarios = null;
  if (fields.scenarios) {
    const parsedScenarios = parseScenarioSection(fields.scenarios);
    scenarios = parsedScenarios.scenarios;
    for (const e of parsedScenarios.errors) errors.push({ file, ...e });
  }

  // Ticket sửa sinh từ vòng thử và ticket kiểm mắt chờ vòng tự thử: dòng khai tuỳ chọn.
  const testRound = readTestRoundFields(file, fields);
  errors.push(...testRound.errors);

  // Phục vụ: dòng tuỳ chọn ở mức đọc ticket (không có dòng = null; lô có thẻ mới bắt buộc, xem `validateBatch`).
  let serves = null;
  if (fields.serves) {
    const raw = fields.serves.inline || fields.serves.lines.join(' ');
    const parsedServes = parseServes(raw);
    serves = parsedServes.codes;
    for (const b of parsedServes.bad) {
      errors.push({ file, line: fields.serves.line + 1, code: 'ma-phuc-vu-la', message: `mã phục vụ lạ: "${b}" (mã dạng M1, M2… của thẻ mục tiêu)` });
    }
  }

  return {
    ticket: {
      file,
      number,
      title: title ?? '',
      description,
      blockedBy,
      areas,
      kind,
      kindRaw,
      scenarios,
      facts: fields.facts ? fields.facts.lines : null,
      examples: fields.examples ? sectionItems(fields.examples.lines) : null,
      couplingDocs: fields.couplingDocs ? fields.couplingDocs.lines.join('\n').trim() || null : null,
      plan: fields.plan ? parsePlanSection(fields.plan) : null,
      impact: fields.impact ? parseImpactSection(fields.impact) : null,
      realSamples: fields.realSamples ? parseSamplesSection(fields.realSamples) : null,
      planText: sectionText(fields.plan),
      impactText: sectionText(fields.impact),
      realSamplesText: sectionText(fields.realSamples),
      fromTestRound: testRound.fromTestRound,
      fixSource: testRound.fixSource,
      serves,
      originError: testRound.originError,
      awaitsSelfTest: testRound.awaitsSelfTest,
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
