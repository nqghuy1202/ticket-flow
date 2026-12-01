// Kiểm cấu trúc hai agent (agents/implementer.md, agents/reviewer.md) sau khi thêm việc soát chất lượng:
// kiểm hook sớm, chạy test gọn, bốn mặt tự soát, quy tắc giao diện, điều kiện trượt của review.
// Mỗi điểm có hàm kiểm trả danh sách thiếu sót; test chạy hàm trên tệp thật (phải rỗng) và trên
// bản đã bị phá một ý (phải đỏ đúng chỗ), nên test đỏ khi hành vi sai.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { DEFAULTS } from '../lib/config/index.mjs';
import { CODES, RULES_DOC } from '../lib/check/rules/quy-tac-giao-dien.mjs';
import { extractInternalLinks } from '../lib/check/rules/lien-ket-noi-bo.mjs';

const ctx = createContext(PACKAGE_ROOT);
const IMPL = 'agents/implementer.md';
const REV = 'agents/reviewer.md';

function load(file) {
  assert.ok(ctx.files.includes(file), `thiếu ${file}`);
  const r = parseFrontmatter(ctx.read(file));
  assert.ok(r.ok, `${file}: ${r.error}`);
  return r;
}

/** Điểm còn thiếu: danh sách nhãn của các điểm không khớp. */
const lacking = (text, points) => points.filter((p) => !p.tests.every((re) => re.test(text))).map((p) => p.label);

/** Phá một ý: thay `from` bằng `to`; báo lỗi nếu không có gì để thay. */
function break_(text, from, to) {
  assert.ok(text.includes(from), `không có "${from}" để phá`);
  return text.split(from).join(to);
}

/** Văn bản của mục `## <tên>` tới mục `## ` kế tiếp. */
function section(text, name) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${name}`));
  assert.ok(start !== -1, `không có mục "${name}"`);
  const end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

// ---------- Điểm cần có ở agent thực hiện ----------

const HOOK_EARLY = [
  { label: 'dùng danh sách lệnh kiểm của hook được giao', tests: [/repo\.hookChecks/, /lệnh kiểm của hook/] },
  { label: 'chạy ngay sau thay đổi đầu tiên', tests: [/ngay sau thay đổi đầu tiên/] },
  { label: 'chạy lại trước mỗi lần commit', tests: [/trước mỗi lần commit/] },
  { label: 'không có lệnh kiểm nào được giao thì bỏ bước và ghi vào báo cáo', tests: [/không có lệnh kiểm nào/, /bỏ bước này/] },
];

const LEAN_TESTS = [
  { label: 'trong lúc viết chỉ chạy test liên quan', tests: [/trong lúc viết chỉ chạy test liên quan/] },
  { label: 'chạy đủ bộ test đúng một lần trước khi commit', tests: [/đủ bộ test/, /đúng một lần trước khi commit/] },
];

const SELF_REVIEW = [
  { label: 'mặt logic và ca biên', tests: [/Logic và ca biên/, /giá trị biên/] },
  { label: 'mặt bảo mật (quyền, dữ liệu vào, bí mật, chèn lệnh hay truy vấn)', tests: [/Bảo mật/, /kiểm quyền/, /dữ liệu vào/, /bí mật/, /chèn lệnh hay chèn truy vấn/] },
  { label: 'mặt pattern và component sẵn có', tests: [/Pattern sẵn có/, /pattern và component sẵn có của repo thay vì dựng mới/] },
  { label: 'mặt hiệu năng (truy vấn lặp, tải thừa, việc nặng trong vòng lặp)', tests: [/Hiệu năng/, /truy vấn lặp/, /tải thừa/, /việc nặng trong vòng lặp/] },
  { label: 'tự soát xong trước khi commit', tests: [/Tự soát bốn mặt trước khi commit/] },
];

const REPORT_LINES = [
  { label: 'dòng báo cáo mặt logic và ca biên', tests: [/Tự soát logic và ca biên:/] },
  { label: 'dòng báo cáo mặt bảo mật', tests: [/Tự soát bảo mật:/] },
  { label: 'dòng báo cáo mặt pattern sẵn có', tests: [/Tự soát pattern sẵn có:/] },
  { label: 'dòng báo cáo mặt hiệu năng', tests: [/Tự soát hiệu năng:/] },
  { label: 'một dòng cho mỗi mặt đã soát', tests: [/một dòng cho mỗi mặt đã soát/] },
];

const IMPL_UI = [
  { label: 'ticket đổi phần hiển thị thì làm theo bộ quy tắc giao diện', tests: [/đổi phần hiển thị/, /bộ quy tắc giao diện/, /GD-1 đến GD-5/] },
  { label: 'liên kết tới tài liệu quy tắc', tests: [/\]\(\.\.\/docs\/quy-tac-giao-dien\.md\)/] },
  { label: 'hướng dẫn của repo đích thắng khi mâu thuẫn', tests: [/hướng dẫn của repo đích thắng/i] },
  { label: 'dòng báo cáo quy tắc giao diện', tests: [/Quy tắc giao diện:/] },
];

const implText = () => load(IMPL).body;
const implProblems = (t) => [
  ...lacking(t, HOOK_EARLY),
  ...lacking(section(t, 'Cách làm'), LEAN_TESTS),
  ...lacking(section(t, 'Cách làm'), SELF_REVIEW),
];

// Tiêu chí 1 --------------------------------------------------------------

test('agent thực hiện có bước kiểm hook sớm và trước mỗi commit, test gọn, đủ bốn mặt tự soát', () => {
  assert.deepEqual(implProblems(implText()), []);
});

test('agent thực hiện thiếu một ý của tiêu chí 1 thì hàm kiểm đỏ đúng ý', () => {
  const t = implText();
  const cases = [
    [t, 'ngay sau thay đổi đầu tiên', 'khi tiện', /chạy ngay sau thay đổi đầu tiên/],
    [t, 'Lời giao việc không có lệnh kiểm nào', 'Lời giao việc trống', /không có lệnh kiểm nào/],
    [t, 'trong lúc viết chỉ chạy test liên quan', 'trong lúc viết chạy mọi test', /chỉ chạy test liên quan/],
    [t, 'đúng một lần trước khi commit', 'nhiều lần', /đúng một lần/],
    [t, 'Logic và ca biên', 'Logic', /mặt logic/],
    [t, 'Bảo mật', 'An toàn', /mặt bảo mật/],
    [t, 'chèn lệnh hay chèn truy vấn', 'tiêm mã', /mặt bảo mật/],
    [t, 'Pattern sẵn có', 'Kiểu viết', /mặt pattern/],
    [t, 'truy vấn lặp', 'vòng chậm', /mặt hiệu năng/],
    [t, 'Tự soát bốn mặt trước khi commit', 'Soát sau khi commit', /tự soát xong trước khi commit/],
  ];
  for (const [text, from, to, re] of cases) {
    const problems = implProblems(break_(text, from, to));
    assert.ok(problems.some((p) => re.test(p)), `phá "${from}": mong ${re}; nhận ${JSON.stringify(problems)}`);
  }
  // Trước mỗi lần commit: bỏ hết các lần nhắc thì đỏ.
  const noCommitCheck = break_(t, 'trước mỗi lần commit', 'cuối ngày');
  assert.ok(implProblems(noCommitCheck).some((p) => /trước mỗi lần commit/.test(p)));
});

// Tiêu chí 2 --------------------------------------------------------------

test('agent thực hiện tham chiếu bộ quy tắc giao diện cho ticket đổi phần hiển thị và báo cáo có dòng cho từng mặt đã soát', () => {
  const t = implText();
  assert.deepEqual(lacking(section(t, 'Cách làm'), IMPL_UI.slice(0, 3)), []);
  const report = section(t, 'Báo cáo');
  assert.deepEqual(lacking(report, [...REPORT_LINES, IMPL_UI[3]]), []);
});

test('agent thực hiện thiếu tham chiếu quy tắc giao diện hoặc dòng báo cáo thì hàm kiểm đỏ', () => {
  const t = implText();
  const ui = (x) => lacking(section(x, 'Cách làm'), IMPL_UI.slice(0, 3));
  assert.ok(ui(break_(t, 'đổi phần hiển thị', 'có màn hình')).some((p) => /phần hiển thị/.test(p)));
  assert.ok(ui(break_(t, '(../docs/quy-tac-giao-dien.md)', '(../docs/khac.md)')).some((p) => /liên kết/.test(p)));
  assert.ok(ui(break_(t, 'GD-1 đến GD-5', 'các quy tắc')).some((p) => /phần hiển thị/.test(p)));
  const rep = (x) => lacking(section(x, 'Báo cáo'), [...REPORT_LINES, IMPL_UI[3]]);
  for (const [from, re] of [
    ['Tự soát logic và ca biên:', /logic/],
    ['Tự soát bảo mật:', /bảo mật/],
    ['Tự soát pattern sẵn có:', /pattern/],
    ['Tự soát hiệu năng:', /hiệu năng/],
    ['Quy tắc giao diện:', /quy tắc giao diện/],
  ]) {
    assert.ok(rep(break_(t, from, 'Ghi chú:')).some((p) => re.test(p)), `phá "${from}"`);
  }
});

// ---------- Điểm cần có ở agent review ----------

const REV_FOUR_FACES = [
  { label: 'mặt logic và ca biên', tests: [/Logic và ca biên/] },
  { label: 'mặt bảo mật', tests: [/Bảo mật/, /kiểm quyền/, /dữ liệu vào/, /bí mật/, /chèn lệnh hay chèn truy vấn/] },
  { label: 'mặt pattern sẵn có', tests: [/Pattern sẵn có/] },
  { label: 'mặt hiệu năng', tests: [/Hiệu năng/, /truy vấn lặp/, /tải thừa/, /việc nặng trong vòng lặp/] },
  { label: 'chấm bốn mặt bằng cách đọc thay đổi', tests: [/Chấm bốn mặt chất lượng bằng cách đọc thay đổi/] },
];

const revCodeLines = (t) => lacking(section(t, 'Cách review'), [
  ...CODES.map((c) => ({ label: `mã ${c}`, tests: [new RegExp(`\\b${c}\\b`)] })),
  { label: 'chấm khi thay đổi chạm phần hiển thị', tests: [/chạm phần hiển thị/, /mỗi mã một kết luận/] },
  { label: 'liên kết tới tài liệu quy tắc', tests: [/\]\(\.\.\/docs\/quy-tac-giao-dien\.md\)/] },
]);

const NO_FULL_SUITE = [
  { label: 'không chạy lại đủ bộ test', tests: [/Không chạy lại đủ bộ test/] },
  { label: 'người điều phối đã chạy bộ test', tests: [/người điều phối đã chạy/] },
  { label: 'chỉ thử ca biên trên bản sao khi nghi một tiêu chí', tests: [/Chỉ khi nghi một tiêu chí/, /ca biên trên bản sao/] },
];

const FAIL_ONLY_WITH_DEFECT = [
  { label: 'chỉ trượt khi có lỗi cụ thể', tests: [/Chỉ kết luận TRƯỢT khi có lỗi cụ thể/] },
  { label: 'kèm cách tái hiện hoặc vị trí', tests: [/cách tái hiện hoặc vị trí/] },
  { label: 'lỗi giao diện kèm mã quy tắc', tests: [/Lỗi giao diện ghi kèm mã quy tắc/] },
  { label: 'nhận xét không đủ cụ thể vào phần không chặn', tests: [/Nhận xét chung/, /Ghi chú không chặn/, /không dùng làm lý do trượt/] },
];

const FORMAT_LINES = ['KẾT LUẬN: ĐẠT | TRƯỢT', 'Tiêu chí:', 'Lỗi phải sửa:', 'Ghi chú không chặn:'];
/** Bốn mục đúng thứ tự trong khối định dạng. */
const formatProblems = (text) => {
  const block = section(text, 'Định dạng trả lời');
  const at = FORMAT_LINES.map((l) => block.indexOf(l));
  const out = FORMAT_LINES.filter((_, i) => at[i] === -1).map((l) => `thiếu mục "${l}"`);
  if (out.length === 0 && at.some((v, i) => i > 0 && v < at[i - 1])) out.push('bốn mục sai thứ tự');
  if (!/Lỗi phải sửa:[\s\S]*\(ghi "không có" nếu ĐẠT\)/.test(block)) out.push('mục lỗi phải sửa thiếu quy ước "không có"');
  return out;
};

const revProblems = (t) => [
  ...lacking(section(t, 'Cách review'), REV_FOUR_FACES),
  ...revCodeLines(t),
  ...lacking(section(t, 'Cách review'), NO_FULL_SUITE),
  ...lacking(section(t, 'Khi nào kết luận TRƯỢT'), FAIL_ONLY_WITH_DEFECT),
  ...formatProblems(t),
];
const revText = () => load(REV).body;

// Tiêu chí 3 --------------------------------------------------------------

test('agent review chấm đủ bốn mặt và năm mã GD, nói không chạy lại đủ bộ test', () => {
  const t = revText();
  assert.deepEqual(lacking(section(t, 'Cách review'), REV_FOUR_FACES), []);
  assert.deepEqual(revCodeLines(t), []);
  assert.deepEqual(lacking(section(t, 'Cách review'), NO_FULL_SUITE), []);
});

test('agent review thiếu một mặt, một mã GD hoặc câu không chạy đủ bộ test thì hàm kiểm đỏ đúng chỗ', () => {
  const t = revText();
  for (const [from, to, re] of [
    ['Logic và ca biên', 'Logic', /mặt logic/],
    ['Bảo mật', 'An toàn', /mặt bảo mật/],
    ['Pattern sẵn có', 'Kiểu viết', /mặt pattern/],
    ['Hiệu năng', 'Tốc độ', /mặt hiệu năng/],
    ['Không chạy lại đủ bộ test', 'Chạy lại bộ test', /không chạy lại đủ bộ test/],
    ['Chỉ khi nghi một tiêu chí', 'Luôn luôn', /chỉ thử ca biên/],
    ['(../docs/quy-tac-giao-dien.md)', '(../docs/khac.md)', /liên kết/],
  ]) {
    const problems = revProblems(break_(t, from, to));
    assert.ok(problems.some((p) => re.test(p)), `phá "${from}": mong ${re}; nhận ${JSON.stringify(problems)}`);
  }
  for (const code of CODES) {
    // Bỏ mọi lần nhắc một mã trong phần cách review: phải đỏ đúng mã đó.
    const body = section(t, 'Cách review');
    const stripped = t.replace(body, body.split(code).join('GD-?'));
    assert.ok(revProblems(stripped).includes(`mã ${code}`), `bỏ ${code}`);
  }
});

// Tiêu chí 4 --------------------------------------------------------------

test('agent review chỉ trượt khi có lỗi cụ thể, lỗi giao diện kèm mã quy tắc, định dạng trả lời đủ bốn mục', () => {
  const t = revText();
  assert.deepEqual(lacking(section(t, 'Khi nào kết luận TRƯỢT'), FAIL_ONLY_WITH_DEFECT), []);
  assert.deepEqual(formatProblems(t), []);
  assert.deepEqual(revProblems(t), []);
});

test('agent review thiếu điều kiện trượt hoặc mục của định dạng trả lời thì hàm kiểm đỏ', () => {
  const t = revText();
  for (const [from, to, re] of [
    ['Chỉ kết luận TRƯỢT khi có lỗi cụ thể', 'Kết luận TRƯỢT khi nghi ngờ', /chỉ trượt khi có lỗi cụ thể/],
    ['cách tái hiện hoặc vị trí', 'ghi chú', /cách tái hiện/],
    ['Lỗi giao diện ghi kèm mã quy tắc', 'Lỗi giao diện ghi tuỳ ý', /mã quy tắc/],
    ['không dùng làm lý do trượt', 'dùng làm lý do trượt', /phần không chặn/],
    ['Lỗi phải sửa:', 'Sửa:', /thiếu mục "Lỗi phải sửa:"/],
    ['Ghi chú không chặn:', 'Ghi chú:', /thiếu mục "Ghi chú không chặn:"/],
    ['Tiêu chí:', 'Danh sách:', /thiếu mục "Tiêu chí:"/],
    ['KẾT LUẬN: ĐẠT | TRƯỢT', 'KẾT QUẢ: XONG', /thiếu mục "KẾT LUẬN/],
  ]) {
    const problems = revProblems(break_(t, from, to));
    assert.ok(problems.some((p) => re.test(p)), `phá "${from}": mong ${re}; nhận ${JSON.stringify(problems)}`);
  }
  // Sai thứ tự bốn mục.
  const swapped = break_(break_(t, 'Lỗi phải sửa:\n- <', 'XX\n- <'), 'Tiêu chí:\n- [x', 'Lỗi phải sửa:\n- [x').replace('XX\n- <', 'Tiêu chí:\n- <');
  assert.ok(formatProblems(swapped).length > 0);
});

// Tiêu chí 5 --------------------------------------------------------------

test('hai agent vẫn khai Sonnet 5.5 (thực hiện mức medium, review mức high) và agent review vẫn không có công cụ sửa tệp', () => {
  for (const [file, stage] of [[IMPL, 'implementer'], [REV, 'reviewer']]) {
    const { data } = load(file);
    assert.equal(data.model, 'claude-sonnet-5-5', `${file}: model`);
    assert.equal(data.effort, stage === 'implementer' ? 'medium' : 'high', `${file}: effort`);
    assert.equal(data.model, DEFAULTS.stages[stage].model);
    assert.equal(data.effort, DEFAULTS.stages[stage].effort);
  }
  const tools = load(REV).data.tools;
  assert.ok(tools, 'agent review phải khai tools');
  const list = tools.split(/[\s,]+/).filter(Boolean);
  for (const banned of ['Edit', 'Write', 'NotebookEdit', 'MultiEdit']) {
    assert.ok(!list.includes(banned), `agent review không được có ${banned}`);
  }
  assert.deepEqual(list, ['Read', 'Grep', 'Glob', 'Bash']);
});

// ---------- Liên kết tới tài liệu quy tắc đúng ----------

test('liên kết của hai agent tới tài liệu quy tắc giao diện trỏ đúng tệp có thật trong gói', () => {
  assert.ok(ctx.exists(RULES_DOC));
  for (const file of [IMPL, REV]) {
    const links = extractInternalLinks(ctx.read(file)).map((l) => l.target);
    assert.ok(links.includes('../docs/quy-tac-giao-dien.md'), `${file}: thiếu liên kết tới tài liệu quy tắc`);
    for (const target of links) assert.ok(ctx.exists(new URL(target, `file:///${file}`).pathname.slice(1)), `${file}: liên kết gãy ${target}`);
  }
});
