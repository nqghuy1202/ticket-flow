// Kiểm mục "Sự kiện đã kiểm" của một ticket với code thật (chỉ đọc).
//
// Dạng dòng sự kiện đọc được (mỗi dòng một tệp):
//   - `đường/dẫn/tệp.mjs`: `tênKýHiệu`, `tênHàm(đối số)`, …
//   - đường/dẫn/tệp.mjs: tênKýHiệu, tênHàm
// Đường dẫn là mã thông báo đầu dòng (bỏ gạch đầu dòng, bỏ dấu `) ngay trước dấu hai chấm đầu tiên, không có khoảng trắng, có "/" hoặc "." trong tên.
// Ký hiệu là các đoạn trong dấu ` sau dấu hai chấm (không có dấu ` thì tách theo dấu phẩy); một ký hiệu là định danh
// (chữ, số, `_`, `$`; có thể kèm "(…)" ở cuối, phần đó bị bỏ). Đoạn không phải định danh (vd cụm từ, cờ `--json`) bị bỏ qua.
// Dòng không có dạng này (dòng "Commit lúc kiểm: …", dòng mô tả) bị bỏ qua, không tính là lệch.
// Mỗi ký hiệu phải có trong tệp như một từ trọn (không phải chỉ một phần của từ dài hơn).
// Logic thuần: việc đọc tệp (và chặn đường dẫn ra ngoài repo) do người gọi truyền vào qua `readFile` (xem bin/tf-lo.mjs).

const FACT_LINE = /^\s*(?:[-*+]\s+)?`?([^\s`:]+)`?\s*:\s*(.*)$/;
const IDENTIFIER = /^([A-Za-z_$][\w$]*)(?:\(.*\))?$/;

/** Ký hiệu cần kiểm của phần sau dấu hai chấm (đã bỏ trùng, giữ thứ tự). */
export function parseSymbols(rest) {
  const raw = rest.includes('`') ? [...rest.matchAll(/`([^`]*)`/g)].map((m) => m[1]) : rest.split(',');
  const symbols = [];
  for (const piece of raw) {
    const m = IDENTIFIER.exec(piece.trim());
    if (m && !symbols.includes(m[1])) symbols.push(m[1]);
  }
  return symbols;
}

/**
 * Các dòng sự kiện đọc được: { file, symbols }. Dòng không có dạng "tệp: ký hiệu" bị bỏ qua.
 * @param {string[]} lines
 */
export function parseFactLines(lines) {
  const entries = [];
  for (const line of lines) {
    const m = FACT_LINE.exec(line);
    if (!m) continue;
    const file = m[1];
    if (!/[/.]/.test(file) || /^\.+$/.test(file)) continue;
    entries.push({ file, symbols: parseSymbols(m[2]) });
  }
  return entries;
}

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hasWord = (text, symbol) => new RegExp(`(?<![\\w$])${escapeRegex(symbol)}(?![\\w$])`).test(text);

/**
 * Kiểm sự kiện của một ticket (đã qua parseTicket) với code do `readFile` đọc. Ticket có mục kế hoạch thì kiểm thêm: tệp phải sửa
 * tồn tại và chứa các ký hiệu, tệp đánh dấu tạo mới chưa tồn tại (`ticket.plan`, xem plan.mjs).
 * Kết quả: { ok, skipped, reason?, checked: [{ file, symbols }], mismatches: [{ file, symbol?, code, message }] }.
 * `skipped` true khi ticket loại tài liệu (ok true, không kiểm). Không có mục sự kiện hay không có dòng đọc được thì ok false.
 * @param {{ kind: string | null, facts: string[] | null }} ticket
 * @param {(file: string) => { text: string } | { code: string, reason: string }} readFile
 *   đọc tệp theo đường dẫn ghi trong ticket; tự từ chối đường dẫn ra ngoài repo (code 'ngoai-repo'), không có tệp ('khong-co-tep'), không đọc được ('khong-doc-duoc')
 */
export function checkFacts(ticket, readFile) {
  if (ticket.kind === 'tai-lieu') {
    return { ok: true, skipped: true, reason: 'ticket loại tài liệu: không cần kiểm sự kiện', checked: [], mismatches: [] };
  }
  if (ticket.facts === null) {
    return { ok: false, skipped: false, reason: 'ticket không có mục "Sự kiện đã kiểm"', checked: [], mismatches: [] };
  }
  const checked = parseFactLines(ticket.facts);
  if (checked.length === 0) {
    return {
      ok: false,
      skipped: false,
      reason: 'mục "Sự kiện đã kiểm" không có dòng đọc được (dạng "- `tệp`: `ký hiệu`, `ký hiệu`")',
      checked,
      mismatches: [],
    };
  }
  const mismatches = [];
  const plan = ticket.plan ?? null;
  const entries = plan ? [...checked, ...plan.edits] : checked;
  for (const { file, symbols } of entries) {
    const read = readFile(file);
    if (!('text' in read)) {
      mismatches.push({ file, code: read.code, message: read.reason });
      continue;
    }
    for (const symbol of symbols) {
      if (!hasWord(read.text, symbol)) {
        mismatches.push({ file, symbol, code: 'thieu-ky-hieu', message: `không có ký hiệu "${symbol}"` });
      }
    }
  }
  // Kế hoạch: tệp đánh dấu tạo mới chưa được tồn tại; đường dẫn ngoài repo là lệch.
  for (const { file } of plan?.creates ?? []) {
    const read = readFile(file);
    if ('text' in read) mismatches.push({ file, code: 'da-co-tep', message: 'tệp đánh dấu tạo mới nhưng đã có' });
    else if (read.code !== 'khong-co-tep') mismatches.push({ file, code: read.code, message: read.reason });
  }
  // Cùng một lệch nêu ở cả mục sự kiện và kế hoạch chỉ báo một lần.
  const seen = new Set();
  const unique = mismatches.filter((m) => {
    const key = `${m.file}\0${m.symbol ?? ''}\0${m.code}`;
    return seen.has(key) ? false : seen.add(key);
  });
  return { ok: unique.length === 0, skipped: false, checked: entries, mismatches: unique };
}

/** Văn bản người đọc của kết quả checkFacts. */
export function formatFactsCheck(result) {
  if (result.skipped) return `Không cần kiểm: ${result.reason}.`;
  if (result.reason) return `Không kiểm được: ${result.reason}.`;
  const lines = [];
  for (const m of result.mismatches) lines.push(`Lệch: ${m.file}: ${m.message}`);
  lines.push(
    result.ok
      ? `Đã kiểm ${result.checked.length} dòng sự kiện, khớp code.`
      : `Đã kiểm ${result.checked.length} dòng sự kiện, ${result.mismatches.length} chỗ lệch.`,
  );
  return lines.join('\n');
}
