// Kiểm nội dung agents/implementer.md theo cách làm gọn: chỉ chạy test của phần đã chạm, commit đúng một lần
// mỗi lượt, ghi code bằng công cụ sửa tại chỗ, không mở trình duyệt hay dựng máy chủ, báo cáo có dòng test đã chạy.
// Mỗi điểm có hàm kiểm trả danh sách thiếu sót hoặc vi phạm; test chạy hàm trên tệp thật (phải rỗng) và trên bản
// đã bị phá một ý (phải đỏ đúng chỗ), nên test đỏ khi hành vi sai.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';

const ctx = createContext(PACKAGE_ROOT);
const IMPL = 'agents/implementer.md';

const body = () => {
  assert.ok(ctx.files.includes(IMPL), `thiếu ${IMPL}`);
  const r = parseFrontmatter(ctx.read(IMPL));
  assert.ok(r.ok, `${IMPL}: ${r.error}`);
  return r.body;
};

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

/** Nhãn của các điểm không khớp hết các mẫu. */
const lacking = (text, points) => points.filter((p) => !p.tests.every((re) => re.test(text))).map((p) => p.label);
/** Nhãn của các lời dặn cũ còn xuất hiện. */
const present = (text, points) => points.filter((p) => p.tests.some((re) => re.test(text))).map((p) => p.label);

// ---------- Tiêu chí 1: bỏ lời dặn cũ ----------

const REMOVED = [
  { label: 'chạy lệnh kiểm của hook ngay sau thay đổi đầu tiên', tests: [/ngay sau thay đổi đầu tiên/] },
  { label: 'chạy lại lệnh kiểm trước mỗi lần commit', tests: [/trước mỗi lần commit/] },
  { label: 'dùng danh sách lệnh kiểm của hook được giao', tests: [/repo\.hookChecks/, /lệnh kiểm của hook/, /Kiểm hook sớm/] },
  { label: 'chạy đủ bộ test trước khi commit', tests: [/đủ bộ test/, /đúng một lần trước khi commit/] },
];

test('hướng dẫn agent thực hiện không còn dặn chạy lệnh kiểm của hook và chạy đủ bộ test', () => {
  assert.deepEqual(present(body(), REMOVED), []);
});

test('lời dặn cũ về kiểm hook sớm hoặc chạy đủ bộ test mà quay lại thì hàm kiểm đỏ đúng ý', () => {
  const t = body();
  const cases = [
    ['Chạy test gọn', 'Chạy test gọn; chạy các lệnh kiểm ngay sau thay đổi đầu tiên', /ngay sau thay đổi đầu tiên/],
    ['Chạy test gọn', 'Chạy test gọn; chạy lại lệnh kiểm trước mỗi lần commit', /trước mỗi lần commit/],
    ['Chạy test gọn', 'Kiểm hook sớm', /lệnh kiểm của hook/],
    ['Chạy test gọn', 'Chạy test gọn; chạy đủ bộ test ở gốc worktree', /đủ bộ test/],
    ['Chạy test gọn', 'Chạy test gọn; chạy `repo.hookChecks`', /lệnh kiểm của hook/],
  ];
  for (const [from, to, re] of cases) {
    const problems = present(break_(t, from, to), REMOVED);
    assert.ok(problems.some((p) => re.test(p)), `thêm "${to}": mong ${re}; nhận ${JSON.stringify(problems)}`);
  }
});

// ---------- Tiêu chí 2: chỉ chạy test liên quan, commit một lần mỗi lượt ----------

const LEAN = [
  { label: 'chỉ chạy test của phần đã chạm', tests: [/chỉ chạy test của phần bạn chạm tới/] },
  { label: 'cách một: lệnh test của vùng trong phần trích bản đồ', tests: [/phần trích bản đồ/, /lệnh test của vùng/] },
  { label: 'cách hai: tệp test thêm hoặc sửa và test nằm cạnh code đã sửa', tests: [/tệp test bạn thêm hoặc sửa/, /test nằm cạnh code đã sửa/] },
  { label: 'không chạy cả bộ test của repo', tests: [/Không chạy cả bộ test của repo/] },
];
const ONE_COMMIT = [
  { label: 'commit đúng một lần cho mỗi lượt làm', tests: [/Commit trên nhánh ticket đúng một lần cho mỗi lượt làm/] },
  { label: 'đúng một commit mới cho mỗi lượt sửa lại', tests: [/tạo commit MỚI/, /đúng một commit cho lượt sửa đó/] },
];
const leanProblems = (t) => [...lacking(section(t, 'Cách làm'), [...LEAN, ...ONE_COMMIT])];

test('hướng dẫn dặn chỉ chạy test liên quan (nêu cả hai cách xác định) và commit đúng một lần cho mỗi lượt', () => {
  assert.deepEqual(leanProblems(body()), []);
});

test('thiếu một ý của chạy test gọn hoặc commit một lần mỗi lượt thì hàm kiểm đỏ đúng ý', () => {
  const t = body();
  for (const [from, to, re] of [
    ['chỉ chạy test của phần bạn chạm tới', 'chạy test tuỳ ý', /chỉ chạy test của phần/],
    ['phần trích bản đồ', 'phần phụ lục', /cách một/],
    ['lệnh test của vùng', 'lệnh test chung', /cách một/],
    ['tệp test bạn thêm hoặc sửa', 'mọi tệp test', /cách hai/],
    ['test nằm cạnh code đã sửa', 'test ở đâu đó', /cách hai/],
    ['Không chạy cả bộ test của repo', 'Chạy cả bộ test của repo', /không chạy cả bộ test/],
    ['đúng một lần cho mỗi lượt làm', 'nhiều lần trong một lượt', /mỗi lượt làm/],
    ['đúng một commit cho lượt sửa đó', 'vài commit cho lượt sửa đó', /lượt sửa lại/],
  ]) {
    const problems = leanProblems(break_(t, from, to));
    assert.ok(problems.some((p) => re.test(p)), `phá "${from}": mong ${re}; nhận ${JSON.stringify(problems)}`);
  }
});

// ---------- Tiêu chí 3: cách ghi code, không trình duyệt, không máy chủ ----------

const HARD = [
  { label: 'sửa tệp có sẵn bằng công cụ sửa tại chỗ', tests: [/sửa tệp có sẵn bằng công cụ sửa tại chỗ/] },
  { label: 'chỉ viết nguyên tệp khi tạo tệp mới', tests: [/chỉ viết nguyên tệp khi tạo tệp mới/] },
  { label: 'không ghi hay sửa code bằng lệnh shell', tests: [/không ghi hay sửa code bằng lệnh shell/] },
  { label: 'không mở trình duyệt', tests: [/Không mở trình duyệt/] },
  { label: 'không dựng máy chủ chạy thử', tests: [/không dựng máy chủ chạy thử/] },
  { label: 'không chụp màn hình', tests: [/không chụp màn hình/] },
];
const hardProblems = (t) => lacking(section(t, 'Ràng buộc cứng'), HARD);

test('hướng dẫn có ba ràng buộc về cách ghi code và ràng buộc không mở trình duyệt, không dựng máy chủ chạy thử', () => {
  assert.deepEqual(hardProblems(body()), []);
});

test('thiếu một ràng buộc về cách ghi code hay trình duyệt thì hàm kiểm đỏ đúng ý', () => {
  const t = body();
  for (const [from, to, re] of [
    ['sửa tệp có sẵn bằng công cụ sửa tại chỗ', 'sửa tệp có sẵn bằng cách nào cũng được', /sửa tại chỗ/],
    ['chỉ viết nguyên tệp khi tạo tệp mới', 'viết nguyên tệp khi cần', /nguyên tệp/],
    ['không ghi hay sửa code bằng lệnh shell', 'ghi code bằng lệnh shell khi tiện', /lệnh shell/],
    ['Không mở trình duyệt', 'Mở trình duyệt khi cần', /trình duyệt/],
    ['không dựng máy chủ chạy thử', 'dựng máy chủ chạy thử khi cần', /máy chủ/],
    ['không chụp màn hình', 'chụp màn hình khi cần', /chụp màn hình/],
  ]) {
    const problems = hardProblems(break_(t, from, to));
    assert.ok(problems.some((p) => re.test(p)), `phá "${from}": mong ${re}; nhận ${JSON.stringify(problems)}`);
  }
});

test('ticket đổi phần hiển thị vẫn làm theo bộ quy tắc giao diện, kiểm bằng cách đọc code', () => {
  const step = section(body(), 'Cách làm').split('\n').find((l) => /bộ quy tắc giao diện/.test(l)) ?? '';
  assert.match(step, /GD-1 đến GD-5/);
  assert.match(step, /kiểm bằng cách đọc code, không mở trình duyệt hay chụp màn hình/);
});

// ---------- Tiêu chí 4: mẫu báo cáo và ràng buộc về hook ----------

const REPORT = [
  { label: 'dòng Test đã chạy', tests: [/`Test đã chạy: …`/, /liệt kê các test/] },
  { label: 'dòng tự soát logic và ca biên', tests: [/Tự soát logic và ca biên:/] },
  { label: 'dòng tự soát bảo mật', tests: [/Tự soát bảo mật:/] },
  { label: 'dòng tự soát pattern sẵn có', tests: [/Tự soát pattern sẵn có:/] },
  { label: 'dòng tự soát hiệu năng', tests: [/Tự soát hiệu năng:/] },
  { label: 'đúng bốn dòng tự soát', tests: [/đúng bốn dòng/] },
];
const HOOK = [
  { label: 'không sửa hook commit', tests: [/Không sửa hook commit/] },
  { label: 'không bỏ qua hook (không --no-verify, không tắt hook bằng biến môi trường)', tests: [/không bỏ qua hook \(không `--no-verify`, không biến môi trường tắt hook\)/] },
  { label: 'hook chặn thì sửa nguyên nhân rồi commit lại', tests: [/Hook chặn thì sửa nguyên nhân rồi commit lại/] },
];
const reportProblems = (t) => [
  ...lacking(section(t, 'Báo cáo'), REPORT),
  ...lacking(section(t, 'Ràng buộc cứng'), HOOK),
];

test('mẫu báo cáo có dòng liệt kê test đã chạy, đủ bốn dòng tự soát, và ràng buộc không sửa, không bỏ qua hook còn nguyên', () => {
  assert.deepEqual(reportProblems(body()), []);
});

test('thiếu dòng test đã chạy, một dòng tự soát hoặc ràng buộc hook thì hàm kiểm đỏ đúng ý', () => {
  const t = body();
  for (const [from, to, re] of [
    ['`Test đã chạy: …`', '`Ghi chú: …`', /Test đã chạy/],
    ['Tự soát logic và ca biên:', 'Ghi chú:', /logic/],
    ['Tự soát bảo mật:', 'Ghi chú:', /bảo mật/],
    ['Tự soát pattern sẵn có:', 'Ghi chú:', /pattern/],
    ['Tự soát hiệu năng:', 'Ghi chú:', /hiệu năng/],
    ['Không sửa hook commit', 'Sửa hook commit khi cần', /không sửa hook/],
    ['không bỏ qua hook (không `--no-verify`, không biến môi trường tắt hook)', 'bỏ qua hook khi vội', /không bỏ qua hook/],
    ['Hook chặn thì sửa nguyên nhân rồi commit lại', 'Hook chặn thì bỏ qua', /sửa nguyên nhân/],
  ]) {
    const problems = reportProblems(break_(t, from, to));
    assert.ok(problems.some((p) => re.test(p)), `phá "${from}": mong ${re}; nhận ${JSON.stringify(problems)}`);
  }
});

test('phần đầu tệp agent thực hiện (mô tả, model, effort) vẫn nguyên', () => {
  const { data } = parseFrontmatter(ctx.read(IMPL));
  assert.equal(data.name, 'implementer');
  assert.equal(data.model, 'claude-sonnet-5-5');
  assert.equal(data.effort, 'medium');
  assert.ok(data.description?.trim());
});
