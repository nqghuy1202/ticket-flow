// Tài liệu bộ quy tắc giao diện (`docs/quy-tac-giao-dien.md`): khi tài liệu có trong gói, phải đủ
// năm mã GD-1 đến GD-5 (mỗi mã có "Phải", "Không được", ví dụ đúng và ví dụ sai), nêu đủ nội dung
// của GD-1, GD-3, GD-5, có câu phạm vi máy tính, câu khi nào áp và câu repo đích thắng khi mâu thuẫn.
// Sự tồn tại của tài liệu trong gói do test của chính nó khẳng định (gói mẫu không có tài liệu vẫn xanh).
export const id = 'quy-tac-giao-dien';
export const description = 'Tài liệu quy tắc giao diện đủ mã GD-1..GD-5, nội dung chính và câu phạm vi.';

export const RULES_DOC = 'docs/quy-tac-giao-dien.md';
export const CODES = ['GD-1', 'GD-2', 'GD-3', 'GD-4', 'GD-5'];

/** Bốn phần bắt buộc của mỗi quy tắc, theo tiêu đề cấp ba. */
export const PARTS = ['Phải', 'Không được', 'Ví dụ đúng', 'Ví dụ sai'];

/** Các câu chung của tài liệu: { label, tests } — đủ khi mọi `tests` khớp. */
export const GENERAL_POINTS = [
  { label: 'câu phạm vi máy tính (web trên màn hình máy tính, rộng từ 1280 trở lên)', tests: [/màn hình máy tính/, /1280/] },
  { label: 'câu nói tablet và điện thoại chưa có quy tắc', tests: [/tablet/i, /điện thoại/, /chưa có quy tắc/] },
  { label: 'câu khi nào áp (ticket đổi phần hiển thị cho người dùng cuối)', tests: [/đổi phần hiển thị/, /người dùng cuối/] },
  { label: 'câu repo đích thắng khi mâu thuẫn', tests: [/hướng dẫn của repo đích thắng/, /mâu thuẫn/] },
];

/** GD-1: nội dung phải có trong phần "Phải". */
export const GD1_POINTS = [
  { label: 'tổng mỗi hàng 12 cột', tests: [/12 cột/] },
  { label: 'tối đa 6 trường một hàng', tests: [/tối đa 6 trường/] },
  { label: 'khoảng bề rộng trường ngắn (2 đến 3)', tests: [/2 đến 3/] },
  { label: 'khoảng bề rộng trường tên (3 đến 4)', tests: [/3 đến 4/] },
  { label: 'khoảng bề rộng ghi chú, diễn giải (4 đến 6)', tests: [/4 đến 6/] },
  { label: 'cách nới khi hàng thiếu (nới cho đầy, ưu tiên trường chữ dài, được vượt khoảng thường dùng)', tests: [/thiếu cột/, /nới/, /chữ dài/, /vượt/] },
];

/** GD-3: sáu điểm của mẫu hộp thoại, tìm trong phần "Phải". */
export const GD3_POINTS = [
  { label: 'mở theo địa chỉ trang', tests: [/địa chỉ/] },
  { label: 'form dựng sẵn nên hiện ngay', tests: [/dựng sẵn/, /hiện ngay/] },
  { label: 'tiêu đề và nút đóng ở trên, thân cuộn, Hủy và Lưu dính góc phải dưới', tests: [/tiêu đề/, /nút đóng/, /thân cuộn/, /góc phải dưới/] },
  { label: 'một bề rộng cố định, cao tối đa khoảng 85% màn hình', tests: [/bề rộng cố định/, /85%/] },
  { label: 'Esc, nút đóng và Hủy đóng được, bấm nền không đóng', tests: [/Esc/, /nền/, /không đóng/] },
  { label: 'con trỏ ở trường đầu tiên', tests: [/trường đầu tiên/] },
];

/** GD-5: hai trường hợp của repo, tìm trong phần "Phải"; việc cần người quyết, tìm trong cả quy tắc. */
export const GD5_CASES = [
  { label: 'trường hợp repo đã có Astryx (bắt buộc dùng component và token)', tests: [/đã có Astryx/, /token/] },
  { label: 'trường hợp repo chưa có Astryx (dùng bộ component chung, vẫn áp GD-1 đến GD-4)', tests: [/chưa có Astryx/, /GD-1 đến GD-4/] },
];
export const GD5_DECISION = { label: 'thêm Astryx là việc cần người quyết', tests: [/cần người quyết/] };

/** Điểm còn thiếu: ít nhất một mẫu không khớp (không phân biệt hoa thường, vì đầu câu viết hoa). */
const missing = (text, points) =>
  points.filter((p) => !p.tests.every((re) => new RegExp(re.source, re.flags.includes('i') ? re.flags : `${re.flags}i`).test(text)));

/**
 * Tách các quy tắc: mã → { body, parts: tên phần → nội dung }.
 * Quy tắc bắt đầu ở tiêu đề `## GD-<số>`; phần bắt đầu ở tiêu đề `### <tên>`.
 */
export function parseRules(text) {
  const rules = new Map();
  let code = null;
  let part = null;
  for (const line of text.split(/\r?\n/)) {
    const h2 = /^##\s+(.*)$/.exec(line);
    if (h2 && !line.startsWith('###')) {
      const m = /^(GD-\d+)\b/.exec(h2[1].trim());
      code = m ? m[1] : null;
      part = null;
      if (code && !rules.has(code)) rules.set(code, { body: '', parts: {} });
      continue;
    }
    if (!code) continue;
    const rule = rules.get(code);
    rule.body += `${line}\n`;
    const h3 = /^###\s+(.*)$/.exec(line);
    if (h3) {
      part = h3[1].trim();
      if (!(part in rule.parts)) rule.parts[part] = '';
    } else if (part) {
      rule.parts[part] += `${line}\n`;
    }
  }
  return rules;
}

/** Soát một văn bản tài liệu quy tắc; trả danh sách thông điệp thiếu sót. */
export function findRulesDocProblems(text) {
  const out = [];
  const rules = parseRules(text);

  for (const p of missing(text, GENERAL_POINTS)) out.push(`thiếu ${p.label}`);

  for (const code of CODES) {
    const rule = rules.get(code);
    if (!rule) {
      out.push(`thiếu quy tắc ${code}`);
      continue;
    }
    for (const part of PARTS) {
      if (!(part in rule.parts)) out.push(`${code} thiếu phần "${part}"`);
      else if (!rule.parts[part].trim()) out.push(`${code} có phần "${part}" nhưng để trống`);
    }
  }

  const must = rules.get('GD-1');
  if (must) for (const p of missing(must.parts['Phải'] ?? '', GD1_POINTS)) out.push(`GD-1 thiếu ${p.label}`);

  const dialog = rules.get('GD-3');
  if (dialog) for (const p of missing(dialog.parts['Phải'] ?? '', GD3_POINTS)) out.push(`GD-3 thiếu điểm: ${p.label}`);

  const astryx = rules.get('GD-5');
  if (astryx) {
    for (const p of missing(astryx.parts['Phải'] ?? '', GD5_CASES)) out.push(`GD-5 thiếu ${p.label}`);
    for (const p of missing(astryx.body, [GD5_DECISION])) out.push(`GD-5 thiếu ý ${p.label}`);
  }
  return out;
}

export function check(ctx) {
  if (!ctx.files.includes(RULES_DOC)) return [];
  return findRulesDocProblems(ctx.read(RULES_DOC)).map((message) => ({ file: RULES_DOC, message }));
}
