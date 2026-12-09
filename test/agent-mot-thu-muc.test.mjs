// Kiểm lời hai agent theo luồng một thư mục (agents/implementer.md, agents/reviewer.md): công cụ khai rõ, agent
// thực hiện không còn kéo nhánh lô, có luật thời hạn, cấm vòng chờ, typecheck một lần, báo cáo có mục tự dò và số
// lần commit; agent review chạy test ngay trong thư mục lô. Mọi tiêu chí nói về chính văn bản của lời agent hoặc
// phần đầu tệp, nên đọc tệp thật và dò văn bản là cách kiểm đúng (ngoại lệ của luật test). Mỗi điểm có hàm kiểm
// trả danh sách nhãn lỗi; test chạy hàm trên tệp thật (phải rỗng) và trên bản đã bị phá một ý (phải đỏ đúng chỗ).
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';

const ctx = createContext(PACKAGE_ROOT);
const IMPL = 'agents/implementer.md';
const REV = 'agents/reviewer.md';

const load = (file) => {
  assert.ok(ctx.files.includes(file), `thiếu ${file}`);
  const r = parseFrontmatter(ctx.read(file));
  assert.ok(r.ok, `${file}: ${r.error}`);
  return r;
};
const impl = () => load(IMPL).body;
const rev = () => load(REV).body;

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

const toolSet = (file) =>
  String(load(file).data.tools ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .sort();

const lacking = (text, points) => points.filter((p) => !p.tests.every((re) => re.test(text))).map((p) => p.label);
const present = (text, points) => points.filter((p) => p.tests.some((re) => re.test(text))).map((p) => p.label);

// ---------- Tiêu chí 1: hiện trạng phải giữ (xanh trước và sau khi sửa) ----------

test('giữ hiện trạng: luật hook, một commit mỗi lượt, review chỉ đọc với ĐẠT/TRƯỢT theo tiêu chí, model và effort', () => {
  const i = impl();
  assert.match(i, /Không sửa hook commit, không bỏ qua hook \(không `--no-verify`, không biến môi trường tắt hook\)/);
  assert.match(i, /Commit trên nhánh ticket đúng một lần cho mỗi lượt làm/);
  assert.match(i, /tạo commit MỚI \(không sửa lịch sử đã commit\), đúng một commit cho lượt sửa đó/);
  const r = rev();
  assert.match(r, /^- Chỉ đọc\./m);
  assert.match(r, /KẾT LUẬN: ĐẠT \| TRƯỢT/);
  assert.match(r, /Tiêu chí:\n- \[x\|✗\]/);
  assert.match(r, /Danh mục kiểm:/);
  const a = load(IMPL).data;
  const b = load(REV).data;
  assert.equal(a.model, 'claude-sonnet-5-5');
  assert.equal(a.effort, 'medium');
  assert.equal(b.model, 'claude-sonnet-5-5');
  assert.equal(b.effort, 'high');
});

// ---------- Tiêu chí 2: công cụ khai ở phần đầu tệp ----------

test('phần đầu tệp agent thực hiện khai đúng sáu công cụ; agent review giữ bốn công cụ', () => {
  assert.deepEqual(toolSet(IMPL), ['Bash', 'Edit', 'Glob', 'Grep', 'Read', 'Write']);
  assert.deepEqual(toolSet(REV), ['Bash', 'Glob', 'Grep', 'Read']);
});

// ---------- Tiêu chí 3: bỏ kéo nhánh lô, thêm luật thời hạn, cấm vòng chờ, typecheck một lần ----------

const MERGE_GONE = [
  { label: 'bước kéo nhánh lô trước commit cuối', tests: [/kéo nhánh lô mới nhất vào nhánh ticket/, /Ngay trước lần commit cuối/] },
  { label: 'lệnh git merge của cách thường', tests: [/git merge/] },
  { label: 'ngoại lệ commit gộp do git sinh ra', tests: [/commit gộp/, /would be overwritten by merge/] },
  { label: 'cho phép gộp nhánh lô vào nhánh ticket', tests: [/gộp nhánh lô VÀO nhánh ticket/] },
];

const NEW_RULES = [
  { label: 'làm trong worktree riêng của ticket trên nhánh ticket đang checkout, không đổi nhánh', tests: [/worktree riêng của ticket/, /nhánh ticket đang checkout/, /không đổi nhánh/] },
  { label: 'thời hạn 600000 ms cho lệnh commit và lệnh test', tests: [/600000 ms/, /lệnh commit/, /lệnh test/] },
  { label: 'cấm vòng chờ bằng sleep hay pgrep', tests: [/Cấm vòng chờ/, /`sleep`/, /`pgrep`/] },
  { label: 'typecheck đúng một lần ngay trước commit', tests: [/typecheck đúng một lần/, /ngay trước commit/] },
];

test('lời agent thực hiện không còn bước kéo nhánh lô hay ngoại lệ commit gộp', () => {
  assert.deepEqual(present(impl(), MERGE_GONE), []);
  // Hàm kiểm đỏ khi bước kéo nhánh lô quay lại.
  const back = `${impl()}\n10. Ngay trước lần commit cuối, kéo nhánh lô mới nhất vào nhánh ticket; chạy \`git merge <nhánh-lô>\` (commit gộp do git sinh ra).\n`;
  assert.deepEqual(present(back, MERGE_GONE).slice(0, 2), [MERGE_GONE[0].label, MERGE_GONE[1].label]);
});

test('lời agent thực hiện có luật thư mục lô, thời hạn 600000 ms, cấm vòng chờ và typecheck một lần trước commit', () => {
  assert.deepEqual(lacking(impl(), NEW_RULES), []);
  const t = impl();
  const cases = [
    ['worktree riêng của ticket', 'thư mục lô', /worktree riêng/],
    ['600000 ms', '60000 ms', /600000/],
    ['Cấm vòng chờ', 'Được dùng vòng chờ', /vòng chờ/],
    ['`pgrep`', '`ps`', /sleep hay pgrep/],
    ['typecheck đúng một lần', 'typecheck nhiều lần', /typecheck/],
    ['không đổi nhánh', 'đổi nhánh khi cần', /không đổi nhánh/],
  ];
  for (const [from, to, re] of cases) {
    const problems = lacking(break_(t, from, to), NEW_RULES);
    assert.ok(problems.some((p) => re.test(p)), `phá "${from}": mong ${re}; nhận ${JSON.stringify(problems)}`);
  }
});

// ---------- Tiêu chí 4: báo cáo có mục tự dò và số lần commit kèm thời gian ----------

const REPORT = [
  { label: 'mục "Điều đã phải tự dò"', tests: [/Điều đã phải tự dò/] },
  { label: 'tự dò gồm lệnh, bẫy, mẫu lặp lại mà ticket không nói', tests: [/lệnh, bẫy, mẫu lặp lại mà ticket không nói/] },
  { label: 'số lần commit của lượt', tests: [/[Ss]ố lần commit của lượt/] },
  { label: 'thời gian mỗi lần commit', tests: [/thời gian mỗi lần commit/] },
];

test('báo cáo của agent thực hiện có mục "Điều đã phải tự dò" và số lần commit kèm thời gian mỗi lần', () => {
  const rep = section(impl(), 'Báo cáo');
  assert.deepEqual(lacking(rep, REPORT), []);
  const cases = [
    ['Điều đã phải tự dò', 'Ghi chú thêm', /Điều đã phải tự dò/],
    ['lệnh, bẫy, mẫu lặp lại mà ticket không nói', 'ghi chú', /lệnh, bẫy/],
    ['thời gian mỗi lần commit', 'ghi chú giờ', /thời gian mỗi lần commit/],
  ];
  for (const [from, to, re] of cases) {
    const problems = lacking(break_(rep, from, to), REPORT);
    assert.ok(problems.some((p) => re.test(p)), `phá "${from}": mong ${re}; nhận ${JSON.stringify(problems)}`);
  }
});

// ---------- Tiêu chí 5: agent review chạy test trong thư mục lô, không còn git archive ----------

const REV_POINTS = [
  { label: 'làm trong thư mục lô', tests: [/thư mục lô/] },
  { label: 'chạy test liên quan ngay trong thư mục lô', tests: [/chạy riêng test liên quan ngay trong thư mục lô/] },
  { label: 'vẫn chỉ đọc, không đổi nhánh', tests: [/^- Chỉ đọc\./m, /không đổi nhánh/] },
];

test('lời agent review chạy test liên quan trong thư mục lô và không còn git archive sang thư mục tạm', () => {
  const t = rev();
  assert.doesNotMatch(t, /git -C <worktree> archive|archive/);
  assert.doesNotMatch(t, /thư-mục-tạm|mktemp/);
  assert.deepEqual(lacking(t, REV_POINTS), []);
  // Đưa lại git archive hoặc bỏ chỗ chạy trong thư mục lô thì hàm kiểm đỏ.
  const withArchive = `${t}\n- \`git -C <worktree> archive <nhánh-ticket> | tar -x -C <thư-mục-tạm>\`\n`;
  assert.match(withArchive, /archive/);
  const noRun = lacking(break_(t, 'chạy riêng test liên quan ngay trong thư mục lô', 'chạy test trên bản xuất'), REV_POINTS);
  assert.ok(noRun.some((p) => /chạy test liên quan ngay trong thư mục lô/.test(p)), JSON.stringify(noRun));
});
