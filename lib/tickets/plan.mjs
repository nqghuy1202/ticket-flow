// Đọc ba mục mới của ticket: "Kế hoạch thực hiện", "Vùng ảnh hưởng", "Mẫu thật đã xem". Logic thuần, không đụng đĩa.
//
// Kế hoạch (mỗi dòng một tệp, tệp là mã thông báo đầu dòng, thường trong dấu `):
//   - `lib/a.mjs`: `hàm`, `Ký hiệu`            tệp và ký hiệu phải sửa
//   - `lib/moi.mjs` (tạo mới): mô tả            tệp tạo mới (dòng có chữ "tạo mới")
//   - `test/a.test.mjs`: đầu vào …, kết quả …    dòng test (tệp nằm trong thư mục test hoặc tên có .test./.spec.)
//   - Commit lúc lập: 9a48881                    dòng commit lúc lập
// Vùng ảnh hưởng:
//   - `lib/b.mjs`: `hàm` — phải sửa theo
//   - `lib/c.mjs`: `hàm` — phải giữ (test: `test/c.test.mjs`)
//   - Cách tìm: grep -rn "tênHàm" lib bin
//   - không có nơi gọi nào                       (khi không có dòng nơi gọi nào; vẫn cần dòng "Cách tìm")
// Mẫu thật: các dòng cấu trúc đã xem, hoặc "không đọc dữ liệu có sẵn", hoặc "chưa có mẫu thật".
// Tệp này và `ticket.mjs` nhập lẫn nhau; mọi chỗ gọi `foldLabel` đều nằm trong hàm, không ở mức module.
import { foldLabel } from './ticket.mjs';
import { parseSymbols } from './facts.mjs';

const FENCE_LINE = /^\s{0,3}(`{3,}|~{3,})/;
const COMMIT_HASH = /commit[^\n]*?\b(?=[0-9a-f]*\d)[0-9a-f]{7,40}\b/i;
const COMMIT_HASH_ONLY = /\b(?=[0-9a-f]*\d)[0-9a-f]{7,40}\b/i;

/** Đường dẫn là tệp test: nằm dưới thư mục test(s) hoặc tên có .test. / .spec. */
export const isTestPath = (file) => /(^|\/)(tests?|__tests__)\//i.test(file) || /\.(test|spec)\.[A-Za-z0-9]+$/.test(file);

/** Dòng nội dung của mục: bỏ dòng trống, hàng rào mã và đề mục con; kèm chỉ số dòng 0-based trong tệp ticket. */
function contentLines(field) {
  const out = [];
  field.lines.forEach((raw, k) => {
    const line = raw.trim();
    if (!line || FENCE_LINE.test(line) || line.startsWith('#')) return;
    out.push({ line, index: field.lineIndexes[k] });
  });
  return out;
}

const stripMarker = (line) => line.replace(/^(?:[-*+]\s+|\d+[.)]\s+)/, '').trim();

/** Tệp ở đầu dòng: đoạn trong dấu ` đầu dòng, hoặc mã thông báo tới khoảng trắng hay dấu hai chấm. Không giống đường dẫn → null. */
function leadingFile(line) {
  const body = stripMarker(line);
  const m = /^`([^`]+)`/.exec(body) ?? /^([^\s`:]+)/.exec(body);
  if (!m) return null;
  const file = m[1].trim();
  if (!/[/.]/.test(file) || /^\.+$/.test(file) || /\s/.test(file)) return null;
  return { file, rest: body.slice(m[0].length) };
}

/** Các tệp test được nhắc tới trong đoạn chữ (mã thông báo có dạng đường dẫn test), bỏ trùng. */
function testFilesIn(text) {
  const files = [];
  for (const token of text.replace(/[`()]/g, ' ').split(/[\s,;]+/)) {
    const t = token.replace(/[:.]+$/, '');
    if (/[/.]/.test(t) && isTestPath(t) && !files.includes(t)) files.push(t);
  }
  return files;
}

/** Phần ký hiệu của dòng: sau dấu hai chấm đầu tiên của phần còn lại. */
const symbolsOf = (rest) => parseSymbols(rest.includes(':') ? rest.slice(rest.indexOf(':') + 1) : rest);

/**
 * Đọc mục "Kế hoạch thực hiện".
 * @param {{ lines: string[], lineIndexes: number[] }} field
 * @returns {{ edits: { file: string, symbols: string[], line: number }[], creates: { file: string, line: number }[],
 *   tests: { file: string, text: string, line: number }[], testFiles: string[], commit: string | null, commitLine: boolean }}
 */
export function parsePlanSection(field) {
  const plan = { edits: [], creates: [], tests: [], testFiles: [], commit: null, commitLine: false };
  for (const { line, index } of contentLines(field)) {
    const folded = foldLabel(line);
    if (/\bcommit\b/.test(folded) && folded.includes('luc lap')) {
      plan.commitLine = true;
      if (plan.commit === null && COMMIT_HASH.test(line)) plan.commit = COMMIT_HASH_ONLY.exec(line.replace(/^.*?commit/i, ''))[0];
      continue;
    }
    const lead = leadingFile(line);
    if (!lead) continue;
    const { file, rest } = lead;
    if (folded.includes('tao moi')) plan.creates.push({ file, line: index + 1 });
    if (isTestPath(file)) {
      plan.tests.push({ file, text: rest.replace(/^\s*(?:\([^)]*\))?\s*:?\s*/, ''), line: index + 1 });
      if (!plan.testFiles.includes(file)) plan.testFiles.push(file);
    } else if (!folded.includes('tao moi')) {
      plan.edits.push({ file, symbols: symbolsOf(rest), line: index + 1 });
    }
  }
  return plan;
}

/** Nhãn của dòng vùng ảnh hưởng → khoá chuẩn. */
export const IMPACT_LABELS = Object.freeze([
  ['phai sua theo', 'phai-sua-theo'],
  ['phai giu', 'phai-giu'],
]);

/**
 * Đọc mục "Vùng ảnh hưởng".
 * @param {{ lines: string[], lineIndexes: number[] }} field
 * @returns {{ entries: { file: string, symbols: string[], label: 'phai-sua-theo' | 'phai-giu', tests: string[], line: number }[],
 *   noCallers: boolean, search: string | null, testFiles: string[], empty: boolean }}
 */
export function parseImpactSection(field) {
  const impact = { entries: [], noCallers: false, search: null, testFiles: [], empty: true };
  for (const { line, index } of contentLines(field)) {
    const folded = foldLabel(stripMarker(line));
    if (/^cach tim\b/.test(folded)) {
      impact.search = stripMarker(line).replace(/^[^:]*:\s*/, '').replace(/`/g, '').trim() || stripMarker(line);
      continue;
    }
    if (folded.includes('khong co noi goi nao')) {
      impact.noCallers = true;
      impact.empty = false;
      continue;
    }
    const lead = leadingFile(line);
    const label = IMPACT_LABELS.find(([key]) => folded.includes(key))?.[1];
    if (!lead || !label) continue;
    const tests = testFilesIn(lead.rest).filter((f) => f !== lead.file);
    impact.entries.push({ file: lead.file, symbols: symbolsOf(lead.rest), label, tests, line: index + 1 });
    impact.empty = false;
    if (label === 'phai-giu') for (const f of tests) if (!impact.testFiles.includes(f)) impact.testFiles.push(f);
  }
  return impact;
}

const normalizePath = (p) => String(p).trim().replace(/^\.\//, '');

/**
 * Tệp đã đổi trên nhánh ticket mà không nằm trong mục "Kế hoạch thực hiện" (tệp sửa, tạo mới, test) hay "Vùng ảnh hưởng" (tệp và test kê ở đó).
 * Ticket loại tài liệu hay không có mục kế hoạch thì không tính: danh sách rỗng kèm ghi chú.
 * @param {string[]} changed tệp đã đổi (đường dẫn tương đối trong repo)
 * @param {{ kind?: string | null, plan?: object | null, impact?: object | null }} ticket kết quả `parseTicket`
 * @returns {{ counted: boolean, files: string[], note: string | null }}
 */
export function filesOutsidePlan(changed, ticket) {
  if (ticket?.kind === 'tai-lieu') return { counted: false, files: [], note: 'ticket loại tài liệu: không tính tệp đổi ngoài kế hoạch' };
  if (!ticket?.plan) return { counted: false, files: [], note: 'ticket không có mục kế hoạch thực hiện: không tính tệp đổi ngoài kế hoạch' };
  const known = new Set();
  const add = (f) => known.add(normalizePath(f));
  for (const e of ticket.plan.edits ?? []) add(e.file);
  for (const c of ticket.plan.creates ?? []) add(c.file);
  for (const t of ticket.plan.testFiles ?? []) add(t);
  for (const e of ticket.impact?.entries ?? []) {
    add(e.file);
    for (const t of e.tests ?? []) add(t);
  }
  for (const t of ticket.impact?.testFiles ?? []) add(t);
  const files = [...new Set((changed ?? []).map(normalizePath))].filter((f) => !known.has(f));
  return { counted: true, files, note: null };
}

/** Đọc mục "Mẫu thật đã xem": các dòng nội dung (đã bỏ dấu đầu dòng). */
export function parseSamplesSection(field) {
  return contentLines(field).map(({ line }) => stripMarker(line));
}

/** Mẫu thật ghi "chưa có mẫu thật". */
export const samplesMissing = (samples) => (samples ?? []).some((l) => foldLabel(l).includes('chua co mau that'));
