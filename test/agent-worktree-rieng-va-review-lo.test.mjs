// Kiểm lời hai agent theo luồng worktree riêng cho mỗi ticket (agents/implementer.md, agents/reviewer.md):
// agent thực hiện làm trong worktree riêng, biết có agent khác chạy cùng lúc, không còn câu "chạy lần lượt trong
// thư mục lô", giữ luật một commit và cổng commit nhẹ; agent review có cách review cả lô. Mọi tiêu chí nói về chính
// văn bản của lời agent, nên dò văn bản trên tệp thật là cách kiểm đúng; mỗi điểm có hàm kiểm trả danh sách nhãn
// thiếu sót, chạy trên tệp thật (phải rỗng) và trên bản đã bị phá một ý (phải đỏ đúng chỗ).
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';

const ctx = createContext(PACKAGE_ROOT);
const load = (file) => {
  assert.ok(ctx.files.includes(file), `thiếu ${file}`);
  const r = parseFrontmatter(ctx.read(file));
  assert.ok(r.ok, `${file}: ${r.error}`);
  return r;
};
const impl = () => load('agents/implementer.md').body;
const rev = () => load('agents/reviewer.md').body;

function section(text, name) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${name}`));
  assert.ok(start !== -1, `không có mục "${name}"`);
  const end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}
function break_(text, from, to) {
  assert.ok(text.includes(from), `không có "${from}" để phá`);
  return text.split(from).join(to);
}
const lacking = (text, points) => points.filter((p) => !p.tests.every((re) => re.test(text))).map((p) => p.label);
const present = (text, points) => points.filter((p) => p.tests.some((re) => re.test(text))).map((p) => p.label);

// ---------- Tiêu chí 1: worktree riêng, agent khác chạy cùng lúc, không còn chạy lần lượt ----------

const WORKTREE = [
  { label: 'làm trong worktree riêng của ticket', tests: [/trong worktree riêng của ticket/] },
  { label: 'có agent khác chạy cùng lúc ở worktree khác', tests: [/agent khác đang chạy cùng lúc ở worktree khác/] },
];
const OLD_SEQUENTIAL = [
  { label: 'ticket chạy lần lượt', tests: [/ticket chạy lần lượt/, /chạy lần lượt/] },
  { label: 'thư mục lô đã chuyển sẵn nhánh ticket', tests: [/chuyển sẵn sang nhánh ticket/, /nhánh ticket đã được chuyển sẵn/] },
];

test('lời agent thực hiện nói làm trong worktree riêng, có agent khác chạy cùng lúc, không còn chạy lần lượt trong thư mục lô', () => {
  assert.deepEqual(lacking(impl(), WORKTREE), []);
  assert.deepEqual(present(impl(), OLD_SEQUENTIAL), []);
  const t = impl();
  for (const [from, to, re] of [
    ['trong worktree riêng của ticket', 'trong thư mục lô', /worktree riêng/],
    ['agent khác đang chạy cùng lúc ở worktree khác', 'không ai khác', /agent khác/],
  ]) {
    const problems = lacking(break_(t, from, to), WORKTREE);
    assert.ok(problems.some((p) => re.test(p)), `phá "${from}": nhận ${JSON.stringify(problems)}`);
  }
  // Câu cũ quay lại thì hàm kiểm đỏ.
  const back = `${t}\nKhông kéo nhánh lô vào nhánh ticket: ticket chạy lần lượt trong thư mục lô.\n`;
  assert.ok(present(back, OLD_SEQUENTIAL).length > 0);
});

// ---------- Tiêu chí 2: giữ luật cũ, thêm cổng commit nhẹ ----------

const KEPT = [
  { label: 'một commit cho mỗi lượt làm', tests: [/đúng một lần cho mỗi lượt làm/] },
  { label: 'thấy test đỏ trước', tests: [/thấy nó đỏ đúng lý do/] },
  { label: 'tự soát bốn mặt', tests: [/Tự soát bốn mặt/, /Logic và ca biên/, /Bảo mật/, /Pattern sẵn có/, /Hiệu năng/] },
];
const LIGHT = [
  { label: 'nói về cổng commit nhẹ theo lời giao việc', tests: [/lời giao việc báo repo có cổng commit nhẹ/] },
  { label: 'tự chạy test liên quan', tests: [/tự chạy test liên quan/] },
  { label: 'typecheck đúng một lần qua hàng đợi lệnh nặng', tests: [/typecheck đúng một lần/, /hàng đợi lệnh nặng/] },
];

test('lời agent thực hiện giữ luật một commit, test đỏ trước, tự soát bốn mặt và có lời dặn cổng commit nhẹ', () => {
  assert.deepEqual(lacking(impl(), KEPT), []);
  assert.deepEqual(lacking(section(impl(), 'Ràng buộc cứng'), LIGHT), []);
  const t = impl();
  for (const [from, to, re] of [
    ['đúng một lần cho mỗi lượt làm', 'nhiều lần', /một commit/],
    ['thấy nó đỏ đúng lý do', 'bỏ qua', /test đỏ/],
    ['Tự soát bốn mặt', 'Tự soát', /bốn mặt/],
  ]) {
    assert.ok(lacking(break_(t, from, to), KEPT).some((p) => re.test(p)), `phá "${from}"`);
  }
  for (const [from, to, re] of [
    ['lời giao việc báo repo có cổng commit nhẹ', 'repo có hook', /cổng commit nhẹ/],
    ['tự chạy test liên quan', 'chạy đủ bộ test', /test liên quan/],
    ['hàng đợi lệnh nặng', 'chạy thẳng', /hàng đợi/],
  ]) {
    const problems = lacking(break_(section(t, 'Ràng buộc cứng'), from, to), LIGHT);
    assert.ok(problems.some((p) => re.test(p)), `phá "${from}": nhận ${JSON.stringify(problems)}`);
  }
});

// ---------- Tiêu chí 3: cách review cả lô ----------

const BATCH = [
  { label: 'mục review cả lô', tests: [/review cả lô/] },
  { label: 'diff ba chấm giữa nhánh đích và nhánh lô', tests: [/diff <nhánh-đích>\.\.\.<nhánh-lô>/, /BA CHẤM/] },
  { label: 'đối chiếu tiêu chí của từng ticket', tests: [/từng tiêu chí `- \[ \]` của từng ticket/] },
  { label: 'số ticket ở mỗi dòng tiêu chí', tests: [/số ticket ở đầu mỗi dòng tiêu chí/] },
  { label: 'số ticket ở mỗi dòng lỗi phải sửa', tests: [/đầu mỗi dòng trong "Lỗi phải sửa"/] },
  { label: 'một khối danh mục kiểm bảy mục cho cả lô', tests: [/MỘT khối "Danh mục kiểm" bảy mục cho cả lô/] },
];
const NO_TEST = [
  { label: 'không chạy test trong thư mục lô khi lượt kiểm đầy đủ đang chạy', tests: [/không chạy test trong thư mục lô khi lượt kiểm đầy đủ đang chạy ở đó/] },
];

test('lời agent review có cách review cả lô và không chạy test trong thư mục lô khi lượt kiểm đầy đủ đang chạy', () => {
  assert.deepEqual(lacking(section(rev(), 'Review cả lô'), BATCH), []);
  assert.deepEqual(lacking(section(rev(), 'Ràng buộc cứng'), NO_TEST), []);
  const t = rev();
  for (const [from, to, re] of [
    ['diff <nhánh-đích>...<nhánh-lô>', 'diff <nhánh-đích>..<nhánh-lô>', /diff ba chấm/],
    ['số ticket ở đầu mỗi dòng tiêu chí', 'tên người viết', /dòng tiêu chí/],
    ['đầu mỗi dòng trong "Lỗi phải sửa"', 'cuối báo cáo', /lỗi phải sửa/],
    ['MỘT khối "Danh mục kiểm" bảy mục cho cả lô', 'mỗi ticket một khối', /một khối danh mục/],
    ['từng tiêu chí `- [ ]` của từng ticket', 'tiêu chí chung', /từng ticket/],
  ]) {
    const problems = lacking(break_(section(t, 'Review cả lô'), from, to), BATCH);
    assert.ok(problems.some((p) => re.test(p)), `phá "${from}": nhận ${JSON.stringify(problems)}`);
  }
  const problems = lacking(break_(section(t, 'Ràng buộc cứng'), 'không chạy test trong thư mục lô khi lượt kiểm đầy đủ đang chạy ở đó', 'chạy test thoải mái'), NO_TEST);
  assert.equal(problems.length, 1);
});

// ---------- Tiêu chí 4: bảy mục, tiêu đề định dạng, điều kiện trượt ----------

test('agent review giữ bảy mục danh mục kiểm, tiêu đề định dạng trả lời và điều kiện kết luận trượt', () => {
  const t = rev();
  const catalog = section(t, 'Danh mục kiểm bắt buộc');
  for (const item of ['Kiểm quyền', 'Dữ liệu vào', 'Bí mật', 'Chèn lệnh và chèn truy vấn', 'Truy vấn lặp', 'Tải thừa dữ liệu', 'Việc nặng trong vòng lặp']) {
    assert.match(catalog, new RegExp(`^\\d\\. ${item}:`, 'm'), item);
  }
  assert.equal((catalog.match(/^\d\. /gm) ?? []).length, 7);
  const fmt = section(t, 'Định dạng trả lời');
  const heads = ['KẾT LUẬN: ĐẠT | TRƯỢT', 'Tiêu chí:', 'Đối chiếu sự kiện:', 'Danh mục kiểm:', 'Lỗi phải sửa:', 'Ghi chú không chặn:'];
  let at = -1;
  for (const h of heads) {
    const i = fmt.indexOf(`\n${h}`) === -1 ? fmt.indexOf(h) : fmt.indexOf(`\n${h}`);
    assert.ok(i > at, `tiêu đề "${h}" thiếu hoặc sai thứ tự`);
    at = i;
  }
  assert.match(section(t, 'Khi nào kết luận TRƯỢT'), /Có bất kỳ mục "vi phạm" nào trong khối "Danh mục kiểm" thì kết luận bắt buộc là TRƯỢT/);
  assert.match(fmt, /TRƯỢT khi có tiêu chí chưa đạt/);
});

// ---------- Tiêu chí 5: phần đầu hai tệp ----------

test('phần đầu của hai tệp agent giữ nguyên model và mức suy luận', () => {
  const a = load('agents/implementer.md').data;
  const b = load('agents/reviewer.md').data;
  assert.equal(a.model, 'claude-sonnet-5-5');
  assert.equal(a.effort, 'medium');
  assert.equal(b.model, 'claude-sonnet-5-5');
  assert.equal(b.effort, 'high');
});
