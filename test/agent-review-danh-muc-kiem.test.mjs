// Kiểm danh mục kiểm bắt buộc của agent review (agents/reviewer.md): bảy mục chia hai nhóm bảo mật và
// hiệu năng, khối "Danh mục kiểm" trong định dạng trả lời với ba kết quả cho phép, quy tắc "có vi phạm
// thì kết luận trượt", và các ràng buộc cũ còn nguyên. Mỗi điểm có hàm kiểm trả danh sách thiếu sót;
// test chạy hàm trên tệp thật (phải rỗng) và trên bản đã bị phá một ý (phải đỏ đúng chỗ).
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { DEFAULTS } from '../lib/config/index.mjs';

const ctx = createContext(PACKAGE_ROOT);
const REV = 'agents/reviewer.md';

const load = () => {
  assert.ok(ctx.files.includes(REV), `thiếu ${REV}`);
  const r = parseFrontmatter(ctx.read(REV));
  assert.ok(r.ok, `${REV}: ${r.error}`);
  return r;
};
const revText = () => load().body;

/** Văn bản của mục `## <tên>` tới mục `## ` kế tiếp. */
function section(text, name) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${name}`));
  assert.ok(start !== -1, `không có mục "${name}"`);
  const end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Phá một ý: thay `from` bằng `to`; báo lỗi nếu không có gì để thay. */
function break_(text, from, to) {
  assert.ok(text.includes(from), `không có "${from}" để phá`);
  return text.split(from).join(to);
}

const lacking = (text, points) => points.filter((p) => !p.tests.every((re) => re.test(text))).map((p) => p.label);

const SECURITY = ['Kiểm quyền', 'Dữ liệu vào', 'Bí mật', 'Chèn lệnh và chèn truy vấn'];
const PERF = ['Truy vấn lặp', 'Tải thừa dữ liệu', 'Việc nặng trong vòng lặp'];
const RESULTS = ['đạt', 'vi phạm', 'không áp dụng'];

// ---------- Tiêu chí 1: bảy mục, hai nhóm ----------

/** Văn bản của một nhóm trong mục danh mục: từ tiêu đề nhóm tới tiêu đề nhóm kế hoặc câu "Mỗi mục có". */
function group(catalog, head, nextHead) {
  const a = catalog.indexOf(head);
  const b = catalog.indexOf(nextHead, a + 1);
  return a !== -1 && b > a ? catalog.slice(a, b) : null;
}

const catalogProblems = (text) => {
  const catalog = section(text, 'Danh mục kiểm bắt buộc');
  const out = [];
  const sec = group(catalog, 'Nhóm bảo mật', 'Nhóm hiệu năng');
  const perf = group(catalog, 'Nhóm hiệu năng', 'Mỗi mục có');
  if (!sec || !perf) return ['không tách được hai nhóm theo thứ tự bảo mật rồi hiệu năng'];
  for (const item of SECURITY) if (!new RegExp(`^\\d\\. ${item}:`, 'm').test(sec)) out.push(`nhóm bảo mật thiếu mục "${item}"`);
  for (const item of PERF) if (!new RegExp(`^\\d\\. ${item}:`, 'm').test(perf)) out.push(`nhóm hiệu năng thiếu mục "${item}"`);
  for (const item of PERF) if (sec.includes(item)) out.push(`mục hiệu năng "${item}" nằm sai nhóm bảo mật`);
  for (const item of SECURITY) if (perf.includes(item)) out.push(`mục bảo mật "${item}" nằm sai nhóm hiệu năng`);
  if (!/bốn mục/.test(sec)) out.push('nhóm bảo mật không nói bốn mục');
  if (!/ba mục/.test(perf)) out.push('nhóm hiệu năng không nói ba mục');
  if (!/Mọi ticket đều phải soát đủ bảy mục/.test(catalog)) out.push('mục danh mục không bắt buộc cho mọi ticket');
  if (!/MỌI ticket/.test(section(text, 'Cách review'))) out.push('bước review không bắt buộc cho mọi ticket');
  if (!/bảy mục/.test(catalog)) out.push('không nói đủ bảy mục');
  if (!/Cách review/.test(text) || !/Soát danh mục kiểm bắt buộc/.test(section(text, 'Cách review'))) out.push('bước review không gọi danh mục');
  return out;
};

test('hướng dẫn agent review nêu đủ bảy mục danh mục, bốn bảo mật và ba hiệu năng, bắt buộc cho mọi ticket', () => {
  assert.deepEqual(catalogProblems(revText()), []);
});

test('thiếu một mục, sai nhóm hoặc bỏ bước gọi danh mục thì hàm kiểm đỏ đúng chỗ', () => {
  const t = revText();
  for (const item of [...SECURITY, ...PERF]) {
    const problems = catalogProblems(break_(t, `. ${item}:`, `. Mục khác:`));
    assert.ok(problems.some((p) => p.includes(`"${item}"`)), `phá "${item}": nhận ${JSON.stringify(problems)}`);
  }
  // Chuyển mục hiệu năng sang nhóm bảo mật: đổi thứ tự tiêu đề nhóm.
  const swapped = break_(break_(t, 'Nhóm bảo mật', 'XX'), 'Nhóm hiệu năng', 'Nhóm bảo mật').replace('XX', 'Nhóm hiệu năng');
  assert.ok(catalogProblems(swapped).length > 0, 'đổi tiêu đề nhóm phải đỏ');
  assert.ok(catalogProblems(break_(t, 'Soát danh mục kiểm bắt buộc', 'Soát thêm')).some((p) => /bước review/.test(p)));
  assert.ok(catalogProblems(break_(t, 'MỌI ticket', 'ticket lớn')).some((p) => /bước review không bắt buộc/.test(p)));
  assert.ok(catalogProblems(break_(t, 'Mọi ticket đều phải soát', 'Ticket lớn phải soát')).some((p) => /mục danh mục không bắt buộc/.test(p)));
});

// ---------- Tiêu chí 2: khối danh mục, ba kết quả, có vi phạm thì trượt ----------

const BLOCK_LINES = [
  'Bảo mật / Kiểm quyền',
  'Bảo mật / Dữ liệu vào',
  'Bảo mật / Bí mật',
  'Bảo mật / Chèn lệnh và chèn truy vấn',
  'Hiệu năng / Truy vấn lặp',
  'Hiệu năng / Tải thừa dữ liệu',
  'Hiệu năng / Việc nặng trong vòng lặp',
];

/** Phần của định dạng trả lời nằm trong khối ``` đầu tiên. */
const fence = (text) => {
  const m = section(text, 'Định dạng trả lời').match(/```text\n([\s\S]*?)\n```/);
  assert.ok(m, 'định dạng trả lời thiếu khối ```text');
  return m[1];
};

const formatProblems = (text) => {
  const f = fence(text);
  const out = [];
  const head = f.indexOf('Danh mục kiểm:');
  if (head === -1) out.push('thiếu khối "Danh mục kiểm:"');
  const lines = f.split('\n');
  for (const name of BLOCK_LINES) {
    const line = lines.find((l) => l.startsWith(`- ${name}:`));
    if (!line) {
      out.push(`khối thiếu dòng "${name}"`);
      continue;
    }
    for (const r of RESULTS) if (!line.includes(r)) out.push(`dòng "${name}" thiếu kết quả "${r}"`);
    if (!/vi phạm — <vị trí>/.test(line)) out.push(`dòng "${name}": vi phạm phải kèm vị trí`);
    if (!/không áp dụng — <lý do>/.test(line)) out.push(`dòng "${name}": không áp dụng phải kèm lý do`);
  }
  // Khối nằm giữa "Tiêu chí:" và "Lỗi phải sửa:".
  const at = ['Tiêu chí:', 'Danh mục kiểm:', 'Lỗi phải sửa:'].map((l) => f.indexOf(l));
  if (at.every((v) => v !== -1) && !(at[0] < at[1] && at[1] < at[2])) out.push('khối danh mục không nằm giữa "Tiêu chí:" và "Lỗi phải sửa:"');
  return out;
};

const failRuleProblems = (text) => lacking(['Danh mục kiểm bắt buộc', 'Khi nào kết luận TRƯỢT', 'Định dạng trả lời'].map((n) => section(text, n)).join('\n'), [
  { label: 'có mục vi phạm thì kết luận bắt buộc là TRƯỢT', tests: [/Có bất kỳ mục "vi phạm"/, /kết luận bắt buộc là TRƯỢT/] },
  { label: 'mục vi phạm nằm trong "Lỗi phải sửa"', tests: [/mỗi mục "vi phạm" phải xuất hiện thành một dòng trong "Lỗi phải sửa"/] },
  { label: 'định dạng nhắc có dòng vi phạm thì KẾT LUẬN là TRƯỢT', tests: [/có dòng "vi phạm" thì KẾT LUẬN phải là TRƯỢT/] },
  { label: 'danh mục có vi phạm là lý do trượt', tests: [/có mục "vi phạm" trong danh mục kiểm/] },
  { label: 'không áp dụng bắt buộc ghi lý do', tests: [/bắt buộc ghi lý do/] },
]);

test('định dạng trả lời có khối "Danh mục kiểm" đủ bảy dòng với ba kết quả đạt, vi phạm kèm vị trí, không áp dụng kèm lý do', () => {
  assert.deepEqual(formatProblems(revText()), []);
});

test('thiếu khối, thiếu dòng, thiếu một kết quả hoặc sai vị trí khối thì hàm kiểm đỏ', () => {
  const t = revText();
  const cases = [
    ['Danh mục kiểm:\n- Bảo mật', 'Mục khác:\n- Bảo mật', /thiếu khối/],
    ['- Bảo mật / Bí mật:', '- Bảo mật / Khác:', /thiếu dòng "Bảo mật \/ Bí mật"/],
    ['- Hiệu năng / Truy vấn lặp: đạt | vi phạm — <vị trí> | không áp dụng — <lý do>', '- Hiệu năng / Truy vấn lặp: đạt | vi phạm — <vị trí>', /Truy vấn lặp" thiếu kết quả "không áp dụng"/],
    ['- Bảo mật / Kiểm quyền: đạt | vi phạm — <vị trí> | không áp dụng — <lý do>', '- Bảo mật / Kiểm quyền: đạt | vi phạm | không áp dụng — <lý do>', /Kiểm quyền": vi phạm phải kèm vị trí/],
    ['- Bảo mật / Dữ liệu vào: đạt | vi phạm — <vị trí> | không áp dụng — <lý do>', '- Bảo mật / Dữ liệu vào: đạt | vi phạm — <vị trí> | không áp dụng', /Dữ liệu vào": không áp dụng phải kèm lý do/],
    ['- Bảo mật / Kiểm quyền: đạt | vi phạm — <vị trí> | không áp dụng — <lý do>', '- Bảo mật / Kiểm quyền: vi phạm — <vị trí> | không áp dụng — <lý do>', /Kiểm quyền" thiếu kết quả "đạt"/],
  ];
  for (const [from, to, re] of cases) {
    const problems = formatProblems(break_(t, from, to));
    assert.ok(problems.some((p) => re.test(p)), `phá "${from}": mong ${re}; nhận ${JSON.stringify(problems)}`);
  }
  // Đặt khối sai vị trí: cắt khối ra khỏi giữa rồi dán sau "Ghi chú không chặn:".
  const start = t.indexOf('Danh mục kiểm:\n- Bảo mật');
  const end = t.indexOf('Lỗi phải sửa:\n- <');
  assert.ok(start !== -1 && end > start, 'không tách được khối để chuyển');
  const block = t.slice(start, end);
  const tail = '(ghi "không có" nếu không có)\n';
  assert.ok(t.includes(tail), 'không tìm thấy cuối định dạng');
  const moved = t.slice(0, start) + t.slice(end).replace(tail, tail + block);
  assert.ok(formatProblems(moved).some((p) => /không nằm giữa/.test(p)), `nhận ${JSON.stringify(formatProblems(moved))}`);
});

test('agent review nói có mục vi phạm thì kết luận TRƯỢT và mục đó nằm trong lỗi phải sửa', () => {
  assert.deepEqual(failRuleProblems(revText()), []);
});

test('bỏ quy tắc "có vi phạm thì trượt" hoặc câu về lý do thì hàm kiểm đỏ', () => {
  const t = revText();
  for (const [from, to, re] of [
    ['kết luận bắt buộc là TRƯỢT', 'kết luận tuỳ ý', /bắt buộc là TRƯỢT/],
    ['mỗi mục "vi phạm" phải xuất hiện thành một dòng trong "Lỗi phải sửa"', 'mục "vi phạm" ghi tuỳ ý', /nằm trong "Lỗi phải sửa"/],
    ['có dòng "vi phạm" thì KẾT LUẬN phải là TRƯỢT', 'có dòng "vi phạm" vẫn có thể ĐẠT', /KẾT LUẬN là TRƯỢT/],
    ['có mục "vi phạm" trong danh mục kiểm', 'có mục khác', /lý do trượt/],
    ['bắt buộc ghi lý do', 'có thể bỏ lý do', /lý do/],
  ]) {
    const problems = failRuleProblems(break_(t, from, to));
    assert.ok(problems.some((p) => re.test(p)), `phá "${from}": mong ${re}; nhận ${JSON.stringify(problems)}`);
  }
});

// ---------- Tiêu chí 3: ràng buộc cũ còn nguyên ----------

const FORMAT_LINES = ['KẾT LUẬN: ĐẠT | TRƯỢT', 'Tiêu chí:', 'Lỗi phải sửa:', 'Ghi chú không chặn:'];

const oldConstraintProblems = (text) => {
  const out = lacking(section(text, 'Ràng buộc cứng'), [
    { label: 'chỉ đọc, không sửa tệp', tests: [/Chỉ đọc\. Không sửa, tạo hay xoá tệp/] },
    { label: 'không commit, đổi nhánh, gộp, push', tests: [/Không commit, không đổi nhánh, không gộp, không push/] },
    { label: 'thử ca biên chỉ trên bản sao tạm', tests: [/tạo một thư mục tạm mới/, /KHÔNG sao chép cả worktree và không kéo theo thư mục phụ thuộc/, /Không bao giờ thử trên worktree thật/] },
  ]);
  out.push(...lacking(section(text, 'Cách review'), [
    { label: 'không chạy lại đủ bộ test', tests: [/Không chạy lại đủ bộ test/, /lượt kiểm đầy đủ do người điều phối chạy sau khi/] },
    { label: 'diff ba chấm', tests: [/diff BA CHẤM/] },
  ]));
  const f = fence(text);
  const at = FORMAT_LINES.map((l) => f.indexOf(l));
  for (const [i, l] of FORMAT_LINES.entries()) if (at[i] === -1) out.push(`thiếu phần "${l}"`);
  if (at.every((v) => v !== -1) && at.some((v, i) => i > 0 && v < at[i - 1])) out.push('bốn phần cũ sai thứ tự');
  if (!/Lỗi phải sửa:[\s\S]*\(ghi "không có" nếu ĐẠT\)/.test(f)) out.push('thiếu quy ước "không có" nếu ĐẠT');
  return out;
};

test('agent review vẫn chỉ đọc, không chạy đủ bộ test, và định dạng giữ nguyên bốn phần cũ theo thứ tự', () => {
  assert.deepEqual(oldConstraintProblems(revText()), []);
});

test('phá ràng buộc cũ (chỉ đọc, đủ bộ test, một phần của định dạng) thì hàm kiểm đỏ', () => {
  const t = revText();
  for (const [from, to, re] of [
    ['Chỉ đọc. Không sửa, tạo hay xoá tệp', 'Được sửa tệp', /chỉ đọc/],
    ['Không commit, không đổi nhánh, không gộp, không push', 'Được commit', /không commit/],
    ['Không chạy lại đủ bộ test', 'Chạy lại đủ bộ test', /không chạy lại đủ bộ test/],
    ['Không bao giờ thử trên worktree thật', 'Thử trên worktree thật', /bản sao tạm/],
    ['KẾT LUẬN: ĐẠT | TRƯỢT', 'KẾT QUẢ: XONG', /thiếu phần "KẾT LUẬN/],
    ['Tiêu chí:\n- [x', 'Danh sách:\n- [x', /thiếu phần "Tiêu chí:"/],
    ['Ghi chú không chặn:\n- <', 'Ghi chú:\n- <', /thiếu phần "Ghi chú không chặn:"/],
  ]) {
    const problems = oldConstraintProblems(break_(t, from, to));
    assert.ok(problems.some((p) => re.test(p)), `phá "${from}": mong ${re}; nhận ${JSON.stringify(problems)}`);
  }
});

test('agent review vẫn không có công cụ sửa tệp, model và effort không đổi', () => {
  const { data } = load();
  assert.equal(data.model, 'claude-sonnet-5-5');
  assert.equal(data.effort, 'high');
  assert.equal(data.model, DEFAULTS.stages.reviewer.model);
  assert.equal(data.effort, DEFAULTS.stages.reviewer.effort);
  const list = String(data.tools).split(/[\s,]+/).filter(Boolean);
  assert.deepEqual(list, ['Read', 'Grep', 'Glob', 'Bash']);
});
