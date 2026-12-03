// Kiểm nội dung agents/reviewer.md về ba việc thêm và một việc bỏ: đọc tệp ticket gốc theo đường dẫn, đối chiếu sự kiện
// trong ticket với code (lệch làm sai tiêu chí thì trượt, lệch không ảnh hưởng thì ghi chú, luôn nêu trong kết luận),
// luật test chứng minh hành vi (cùng cách gọi tên với agents/implementer.md), một định dạng kết luận duy nhất kèm khối
// danh mục kiểm, không nhận lệnh test đầy đủ, và cách thử ca biên không kéo theo thư mục phụ thuộc.
// Mọi tiêu chí ở đây nói về chính văn bản của lời agent, nên dò văn bản là cách kiểm đúng (ngoại lệ của luật test);
// riêng lệnh xuất tệp cho ca biên được lấy từ chính lời agent rồi chạy thật trên một repo tạm.
// Mỗi điểm có hàm kiểm trả danh sách nhãn thiếu sót; test chạy hàm trên tệp thật (phải rỗng) và trên bản đã bị phá
// một ý (phải đỏ đúng chỗ).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';

const ctx = createContext(PACKAGE_ROOT);
const REV = 'agents/reviewer.md';
const IMPL = 'agents/implementer.md';

const bodyOf = (file) => {
  assert.ok(ctx.files.includes(file), `thiếu ${file}`);
  const r = parseFrontmatter(ctx.read(file));
  assert.ok(r.ok, `${file}: ${r.error}`);
  return r.body;
};
const body = () => bodyOf(REV);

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

/** Nhãn của các điểm không khớp hết các mẫu, tìm trong mục điểm khai (không khai thì cả văn bản). */
const lacking = (text, points) =>
  points
    .filter((p) => !p.tests.every((re) => re.test(p.section ? section(text, p.section) : text)))
    .map((p) => p.label);

/** Kiểm điểm thật (rỗng) rồi phá từng ý (phải báo đúng nhãn). */
function checkPoints(points, breaks) {
  assert.deepEqual(lacking(body(), points), []);
  const t = body();
  for (const [from, to, re] of breaks) {
    const problems = lacking(break_(t, from, to), points);
    assert.ok(problems.some((p) => re.test(p)), `phá "${from}": mong ${re}; nhận ${JSON.stringify(problems)}`);
  }
}

// ---------- Tiêu chí 1: đọc tệp ticket gốc theo đường dẫn, đối chiếu sự kiện với code ----------

const FACT_CHECK = [
  { label: 'đọc tệp ticket gốc theo đường dẫn tuyệt đối', tests: [/Đọc tệp ticket gốc bằng công cụ đọc, theo đường dẫn tuyệt đối trong lời giao review/] },
  { label: 'không dựa vào bản chép', tests: [/không dựa vào bản chép nội dung ticket trong lời giao việc/] },
  { label: 'bản chép khác tệp gốc thì theo tệp gốc và nêu chỗ khác', tests: [/lấy tệp gốc làm chuẩn và nêu chỗ khác/] },
  { label: 'đối chiếu con số, tên và sự kiện trong ticket với code', tests: [/Đối chiếu sự kiện: với mọi con số, tên/, /sự kiện \(hiện trạng, hành vi, thứ tự\) nêu trong ticket, tìm trong code/] },
  { label: 'lệch làm sai tiêu chí thì trượt tiêu chí đó', tests: [/Chỗ lệch làm sai một tiêu chí/, /thì tiêu chí đó trượt/, /ghi ✗ ở "Tiêu chí" và một dòng ở "Lỗi phải sửa"/] },
  { label: 'lệch không ảnh hưởng thì ghi chú không chặn', tests: [/Chỗ lệch không ảnh hưởng tiêu chí nào thì ghi vào "Ghi chú không chặn"/] },
  { label: 'mọi chỗ lệch được nêu trong kết luận', tests: [/Mọi chỗ lệch, dù trượt hay ghi chú, đều phải được nêu trong mục "Đối chiếu sự kiện" của kết luận/] },
].map((p) => ({ ...p, section: 'Cách review' }));

test('lời agent yêu cầu đọc tệp ticket gốc theo đường dẫn và đối chiếu sự kiện trong ticket với code, lệch thì trượt hoặc ghi chú', () => {
  checkPoints(FACT_CHECK, [
    ['Đọc tệp ticket gốc bằng công cụ đọc, theo đường dẫn tuyệt đối trong lời giao review', 'Đọc nội dung ticket trong lời giao review', /đọc tệp ticket gốc/],
    ['không dựa vào bản chép nội dung ticket trong lời giao việc', 'dựa vào bản chép nội dung ticket trong lời giao việc', /không dựa vào bản chép/],
    ['lấy tệp gốc làm chuẩn và nêu chỗ khác', 'lấy bản chép làm chuẩn', /theo tệp gốc/],
    ['Đối chiếu sự kiện: với mọi con số, tên', 'Xem qua con số, tên', /đối chiếu con số/],
    ['thì tiêu chí đó trượt', 'thì chỉ ghi nhận', /trượt tiêu chí đó/],
    ['Chỗ lệch không ảnh hưởng tiêu chí nào thì ghi vào "Ghi chú không chặn"', 'Chỗ lệch không ảnh hưởng tiêu chí nào thì bỏ qua', /ghi chú không chặn/],
    ['Mọi chỗ lệch, dù trượt hay ghi chú, đều phải được nêu trong mục "Đối chiếu sự kiện" của kết luận', 'Chỗ lệch nêu hay không tuỳ ý', /nêu trong kết luận/],
  ]);
});

test('agent review được phép đọc tệp ticket gốc ngoài worktree nhưng vẫn không sửa nó', () => {
  const rules = section(body(), 'Ràng buộc cứng');
  assert.match(rules, /Tệp ticket gốc nằm ngoài worktree: chỉ đọc nó, không sửa/);
  assert.match(rules, /Chỉ đọc\. Không sửa, tạo hay xoá tệp trong worktree, checkout chính hay thư mục ticket/);
});

test('đối chiếu sự kiện đứng sau bước đọc tệp ticket gốc và diff, trước bước chấm từng tiêu chí', () => {
  const steps = section(body(), 'Cách review').split('\n').filter((l) => /^\d+\. /.test(l));
  const at = (re) => steps.findIndex((l) => re.test(l));
  const read = at(/^\d+\. Đọc tệp ticket gốc/);
  const diff = at(/^\d+\. Xem thay đổi bằng diff BA CHẤM/);
  const facts = at(/^\d+\. Đối chiếu sự kiện:/);
  const criteria = at(/^\d+\. Đối chiếu từng tiêu chí/);
  assert.ok([read, diff, facts, criteria].every((v) => v !== -1), JSON.stringify({ read, diff, facts, criteria }));
  assert.ok(read < diff && diff < facts && facts < criteria);
});

// ---------- Tiêu chí 2: luật test chứng minh hành vi và ngoại lệ ----------

const BEHAVIOR_RULE = [
  { label: 'gọi tên luật giống lời agent thực hiện', tests: [/Luật test chứng minh hành vi:/] },
  { label: 'tiêu chí hành vi phải có test gọi code thật', tests: [/tiêu chí về hành vi phải có test gọi code thật/] },
  { label: 'test kiểm đầu ra hoặc tác dụng', tests: [/kiểm đầu ra hoặc tác dụng của nó/] },
  { label: 'chỉ có test dò chuỗi mã nguồn là lý do trượt', tests: [/Tiêu chí về hành vi mà chỉ có test dò chuỗi trong mã nguồn thì TRƯỢT/, /vẫn xanh khi code chạy sai/] },
  { label: 'ngoại lệ: tiêu chí về văn bản dùng test dò văn bản', tests: [/Ngoại lệ: tiêu chí nói về chính văn bản/, /thì test dò văn bản là đủ, không trượt vì lý do này/] },
  { label: 'định dạng trả lời nêu lý do trượt này', tests: [/kể cả tiêu chí hành vi chỉ có test dò chuỗi trong mã nguồn, trừ tiêu chí nói về văn bản/] },
].map((p, i) => ({ ...p, section: i === 5 ? 'Định dạng trả lời' : 'Cách review' }));

test('lời agent có luật test chứng minh hành vi là lý do trượt, cùng ngoại lệ cho tiêu chí về văn bản', () => {
  checkPoints(BEHAVIOR_RULE, [
    ['Luật test chứng minh hành vi:', 'Gợi ý về test:', /gọi tên luật/],
    ['tiêu chí về hành vi phải có test gọi code thật', 'tiêu chí về hành vi chỉ cần có test', /gọi code thật/],
    ['kiểm đầu ra hoặc tác dụng của nó', 'kiểm có chạy là đủ', /đầu ra/],
    ['chỉ có test dò chuỗi trong mã nguồn thì TRƯỢT', 'chỉ có test dò chuỗi trong mã nguồn thì vẫn ĐẠT', /lý do trượt/],
    ['Ngoại lệ: tiêu chí nói về chính văn bản', 'Ngoại lệ: tiêu chí nói về mọi thứ', /ngoại lệ/],
    ['thì test dò văn bản là đủ, không trượt vì lý do này', 'thì vẫn trượt', /ngoại lệ/],
    ['kể cả tiêu chí hành vi chỉ có test dò chuỗi trong mã nguồn, trừ tiêu chí nói về văn bản', 'kể cả điều khác', /định dạng trả lời nêu lý do/],
  ]);
});

test('luật test chứng minh hành vi của agent review khớp lời agent thực hiện (cùng tên luật, cùng ngoại lệ)', () => {
  const impl = bodyOf(IMPL);
  const rev = body();
  for (const phrase of ['Luật test chứng minh hành vi:', 'gọi code thật', 'kiểm đầu ra hoặc tác dụng của nó', 'dò chuỗi trong mã nguồn', 'Ngoại lệ:', 'chính văn bản (nội dung tài liệu, lời của agent, thông báo cố định)']) {
    assert.ok(impl.includes(phrase), `agent thực hiện thiếu "${phrase}" (test này giữ hai lời agent khớp nhau)`);
    assert.ok(rev.includes(phrase), `agent review thiếu "${phrase}"`);
  }
});

// ---------- Tiêu chí 3: một định dạng kết luận duy nhất có khối danh mục kiểm, không nhận lệnh test đầy đủ ----------

const HEADINGS = ['KẾT LUẬN: ĐẠT | TRƯỢT', 'Tiêu chí:', 'Đối chiếu sự kiện:', 'Danh mục kiểm:', 'Lỗi phải sửa:', 'Ghi chú không chặn:'];

/** Khối ```text của định dạng trả lời; báo lỗi nếu không đúng một khối. */
const fences = (text) => [...section(text, 'Định dạng trả lời').matchAll(/```text\n([\s\S]*?)\n```/g)].map((m) => m[1]);

const formatProblems = (text) => {
  const out = [];
  const all = fences(text);
  if (all.length !== 1) out.push(`phải có đúng một khối định dạng kết luận, nhận ${all.length}`);
  const f = all[0] ?? '';
  const at = HEADINGS.map((h) => f.split('\n').findIndex((l) => l.startsWith(h)));
  for (const [i, h] of HEADINGS.entries()) if (at[i] === -1) out.push(`thiếu dòng tiêu đề "${h}"`);
  if (at.every((v) => v !== -1) && at.some((v, i) => i > 0 && v < at[i - 1])) out.push('các dòng tiêu đề sai thứ tự');
  const start = at[HEADINGS.indexOf('Danh mục kiểm:')];
  const end = at[HEADINGS.indexOf('Lỗi phải sửa:')];
  if (start !== -1 && end > start) {
    const items = f.split('\n').slice(start + 1, end).filter((l) => l.startsWith('- '));
    if (items.length !== 7) out.push(`khối danh mục kiểm phải có bảy dòng, nhận ${items.length}`);
  }
  if (!/định dạng kết luận DUY NHẤT/.test(section(text, 'Định dạng trả lời'))) out.push('không nói đây là định dạng duy nhất');
  if (!/dù lời giao việc có nói gì khác về cách trả lời/.test(section(text, 'Định dạng trả lời'))) out.push('không nói lời giao việc không đổi được định dạng');
  return out;
};

test('lời agent nêu đúng một định dạng kết luận, có khối danh mục kiểm đủ bảy dòng và dòng đối chiếu sự kiện', () => {
  assert.deepEqual(formatProblems(body()), []);
});

test('thiếu khối, thiếu tiêu đề, sai thứ tự, thêm khối thứ hai hoặc bỏ câu "duy nhất" thì hàm kiểm định dạng đỏ', () => {
  const t = body();
  for (const h of HEADINGS) {
    const problems = formatProblems(break_(t, `\n${h}`, `\nMục khác:`));
    assert.ok(problems.some((p) => p.includes(`"${h}"`)), `phá "${h}": nhận ${JSON.stringify(problems)}`);
  }
  assert.ok(formatProblems(break_(t, '- Hiệu năng / Tải thừa dữ liệu: đạt | vi phạm — <vị trí> | không áp dụng — <lý do>\n', '')).some((p) => /bảy dòng/.test(p)));
  assert.ok(formatProblems(break_(t, 'Đây là định dạng kết luận DUY NHẤT', 'Đây là một định dạng')).some((p) => /duy nhất/.test(p)));
  assert.ok(formatProblems(break_(t, 'dù lời giao việc có nói gì khác về cách trả lời', 'tuỳ lời giao việc')).some((p) => /lời giao việc/.test(p)));
  // Thêm một khối định dạng thứ hai: không còn là định dạng duy nhất.
  const doubled = break_(t, 'TRƯỢT khi có tiêu chí chưa đạt', '```text\nKẾT LUẬN: khác\n```\n\nTRƯỢT khi có tiêu chí chưa đạt');
  assert.ok(formatProblems(doubled).some((p) => /đúng một khối/.test(p)));
  // Đảo thứ tự hai tiêu đề.
  const swapped = break_(break_(t, '\nLỗi phải sửa:', '\nXX:'), '\nGhi chú không chặn:', '\nLỗi phải sửa:').replace('\nXX:', '\nGhi chú không chặn:');
  assert.ok(formatProblems(swapped).some((p) => /sai thứ tự/.test(p)));
});

/** Các câu (tách theo dấu chấm hoặc xuống dòng) nhắc tới lệnh test mà không phủ định việc nhận hay chạy nó. */
const fullTestCommandProblems = (text) => {
  const out = [];
  for (const s of text.split(/(?<=\.)\s+|\n/)) {
    if (/\bnhận\b[^.]*\blệnh test\b/.test(s) && !/không nhận/.test(s)) out.push(`câu nói agent nhận lệnh test: "${s.trim()}"`);
    if (/chạy lệnh test(?! riêng)/.test(s) && !/không chạy/.test(s)) out.push(`câu nói agent chạy lệnh test: "${s.trim()}"`);
  }
  if (!/Bạn không nhận và không chạy lệnh test đầy đủ của repo/.test(text)) out.push('thiếu câu "không nhận và không chạy lệnh test đầy đủ"');
  if (!/bạn không nhận lệnh test đầy đủ/.test(section(text, 'Cách review'))) out.push('bước review không nói không nhận lệnh test đầy đủ');
  if (!/Chỉ khi nghi một tiêu chí thì chạy riêng test liên quan tới tiêu chí đó/.test(section(text, 'Cách review'))) out.push('thiếu việc chỉ chạy riêng test liên quan khi nghi một tiêu chí');
  if (!/Không chạy lại đủ bộ test/.test(section(text, 'Cách review'))) out.push('thiếu "Không chạy lại đủ bộ test"');
  return out;
};

test('lời agent không còn câu nào nói agent nhận lệnh test đầy đủ; chỉ chạy riêng test liên quan khi nghi một tiêu chí', () => {
  assert.deepEqual(fullTestCommandProblems(body()), []);
});

test('đưa lại câu nhận lệnh test, bỏ câu không nhận hoặc bỏ việc chạy riêng khi nghi thì hàm kiểm đỏ', () => {
  const t = body();
  const old = break_(t, 'Bạn nhận đường dẫn tuyệt đối', 'Bạn chỉ nhận lệnh test, đường dẫn tuyệt đối');
  assert.ok(fullTestCommandProblems(old).some((p) => /nhận lệnh test/.test(p)), JSON.stringify(fullTestCommandProblems(old)));
  assert.ok(fullTestCommandProblems(break_(t, 'chạy riêng test liên quan khi nghi một tiêu chí (xem bước 5)', 'chạy lệnh test')).some((p) => /chạy lệnh test/.test(p)));
  assert.ok(fullTestCommandProblems(break_(t, 'Bạn không nhận và không chạy lệnh test đầy đủ của repo.', '')).some((p) => /không nhận và không chạy/.test(p)));
  assert.ok(fullTestCommandProblems(break_(t, 'bạn không nhận lệnh test đầy đủ', 'bạn có lệnh test')).some((p) => /bước review/.test(p)));
  assert.ok(fullTestCommandProblems(break_(t, 'Chỉ khi nghi một tiêu chí thì chạy riêng test liên quan tới tiêu chí đó', 'Luôn chạy test')).some((p) => /chạy riêng test liên quan/.test(p)));
});

// ---------- Tiêu chí 4: cách thử ca biên không sao chép thư mục phụ thuộc ----------

const EDGE_CASE = [
  { label: 'ca biên thử trong thư mục tạm mới', tests: [/tạo một thư mục tạm mới/] },
  { label: 'chỉ xuất các tệp đã commit của nhánh ticket', tests: [/chỉ các tệp đã commit của nhánh ticket/, /git -C <worktree> archive <nhánh-ticket> \| tar -x -C <thư-mục-tạm>/] },
  { label: 'không sao chép cả worktree, không kéo theo thư mục phụ thuộc', tests: [/KHÔNG sao chép cả worktree và không kéo theo thư mục phụ thuộc/, /`node_modules`/] },
  { label: 'ca cần thư mục phụ thuộc thì không thử, ghi vào ghi chú', tests: [/Ca biên cần thư mục phụ thuộc mới chạy được thì không thử, ghi điều đó vào "Ghi chú không chặn"/] },
  { label: 'không thử trên worktree thật', tests: [/Không bao giờ thử trên worktree thật/] },
].map((p) => ({ ...p, section: 'Ràng buộc cứng' }));

test('cách thử ca biên không sao chép cả worktree hay thư mục phụ thuộc, chỉ xuất tệp đã commit vào thư mục tạm', () => {
  checkPoints(EDGE_CASE, [
    ['tạo một thư mục tạm mới', 'dùng luôn thư mục hiện tại', /thư mục tạm mới/],
    ['chỉ các tệp đã commit của nhánh ticket', 'toàn bộ tệp của worktree', /tệp đã commit/],
    ['git -C <worktree> archive <nhánh-ticket> | tar -x -C <thư-mục-tạm>', 'cp -R <worktree> <thư-mục-tạm>', /tệp đã commit/],
    ['KHÔNG sao chép cả worktree và không kéo theo thư mục phụ thuộc', 'Sao chép cả worktree', /không sao chép cả worktree/],
    ['Ca biên cần thư mục phụ thuộc mới chạy được thì không thử', 'Ca biên cần thư mục phụ thuộc thì sao chép nó', /không thử, ghi vào ghi chú/],
    ['Không bao giờ thử trên worktree thật', 'Thử trên worktree thật', /không thử trên worktree thật/],
  ]);
  const t = body();
  assert.doesNotMatch(t, /sao chép worktree sang/, 'không còn câu bảo sao chép worktree');
  assert.match(section(t, 'Cách review'), /không kéo theo thư mục phụ thuộc/);
});

/** Chạy git trong `cwd` với danh tính cố định; trả về đầu ra, ném lỗi nếu git thoát khác 0. */
const git = (cwd, ...args) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' });

test('lệnh xuất tệp trong lời agent chạy được thật: ra tệp đã commit, không ra thư mục phụ thuộc hay thay đổi chưa commit', () => {
  const m = section(body(), 'Ràng buộc cứng').match(/`(git -C <worktree> archive <nhánh-ticket> \| tar -x -C <thư-mục-tạm>)`/);
  assert.ok(m, 'lời agent phải nêu lệnh xuất tệp đã commit');
  const dir = mkdtempSync(join(tmpdir(), 'tf-rv-'));
  try {
    const wt = join(dir, 'wt');
    const out = join(dir, 'out');
    mkdirSync(wt);
    mkdirSync(out);
    git(wt, 'init', '-q', '-b', 'ticket');
    writeFileSync(join(wt, '.gitignore'), 'node_modules/\n');
    writeFileSync(join(wt, 'a.mjs'), 'export const a = 1;\n');
    git(wt, 'add', '.');
    git(wt, 'commit', '-qm', 'base');
    // Thư mục phụ thuộc (bị bỏ qua), tệp chưa commit và thay đổi chưa commit: không được xuất ra.
    mkdirSync(join(wt, 'node_modules', 'dep'), { recursive: true });
    writeFileSync(join(wt, 'node_modules', 'dep', 'index.js'), 'x\n');
    writeFileSync(join(wt, 'chua-commit.txt'), 'x\n');
    writeFileSync(join(wt, 'a.mjs'), 'export const a = 2;\n');

    const cmd = m[1].replace('<worktree>', `'${wt}'`).replace('<nhánh-ticket>', 'ticket').replace('<thư-mục-tạm>', `'${out}'`);
    execFileSync('sh', ['-c', cmd], { encoding: 'utf8' });

    assert.equal(readFileSync(join(out, 'a.mjs'), 'utf8'), 'export const a = 1;\n', 'xuất đúng bản đã commit');
    assert.ok(!existsSync(join(out, 'node_modules')), 'không kéo theo thư mục phụ thuộc');
    assert.ok(!existsSync(join(out, 'chua-commit.txt')), 'không kéo theo tệp chưa commit');
    assert.equal(readFileSync(join(wt, 'a.mjs'), 'utf8'), 'export const a = 2;\n', 'worktree thật không bị đụng');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('phần đầu tệp agent review (mô tả, model, effort, công cụ) vẫn nguyên', () => {
  const { data } = parseFrontmatter(ctx.read(REV));
  assert.equal(data.name, 'reviewer');
  assert.equal(data.model, 'claude-sonnet-5-5');
  assert.equal(data.effort, 'high');
  assert.deepEqual(String(data.tools).split(/[\s,]+/).filter(Boolean), ['Read', 'Grep', 'Glob', 'Bash']);
});
