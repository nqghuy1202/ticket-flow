// Tài liệu hướng dẫn cho bộ quy tắc giao diện và số đo: mục bộ quy tắc, bảng cấu hình năm trường mới,
// số đo và mục tiêu 600 giây, danh sách kiểm trước lô đầu, liên kết nội bộ. Không mạng, không thời gian thực.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, checkPackage, createContext, formatProblems } from '../lib/check/index.mjs';
import { extractInternalLinks } from '../lib/check/rules/lien-ket-noi-bo.mjs';
import { DEFAULTS } from '../lib/config/index.mjs';
import { FAILURE_KIND_NAMES, PHASE_NAMES, PHASES, formatMetricLines, readMetrics } from '../lib/tickets/index.mjs';
import { FAILURES_LABEL, TIMING_LABEL } from '../lib/tickets/metrics.mjs';

const ctx = createContext(PACKAGE_ROOT);
const README = 'README.md';
const GUIDE = 'docs/huong-dan.md';
const RULES = 'docs/quy-tac-giao-dien.md';
const read = (f) => ctx.read(f);
const guide = read(GUIDE);
const readme = read(README);

/** Phần thân từ tiêu đề `## <đầu>` tới tiêu đề `## ` kế tiếp. */
function section(text, heading) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Các ô của một dòng bảng markdown (bỏ ô rỗng hai đầu). */
const cells = (line) => line.split('|').slice(1, -1).map((c) => c.trim());

/** Giá trị mặc định viết trong bảng: chuỗi rỗng là "trống", mảng và số và boolean ghi nguyên. */
function renderDefault(v) {
  if (v === '') return 'trống';
  if (Array.isArray(v)) return `\`${JSON.stringify(v)}\``;
  if (typeof v === 'boolean') return `\`${v}\``;
  return String(v);
}

const getPath = (obj, key) => key.split('.').reduce((o, k) => o[k], obj);

/** Năm trường cấu hình mới của lô quy tắc giao diện và tốc độ. */
const NEW_FIELDS = ['repo.webUi', 'repo.astryx', 'repo.docCouplingRule', 'repo.hookChecks', 'maxCriteria'];

/**
 * Vấn đề của bảng cấu hình so với giá trị mặc định: mỗi trường mới đúng một hàng, ô mặc định khớp.
 * Hàng có thể gộp nhiều trường (ô đầu liệt kê, ô mặc định liệt kê cùng thứ tự, cách nhau dấu phẩy).
 */
function configTableProblems(text, defaults = DEFAULTS, fields = NEW_FIELDS) {
  const rows = text.split('\n').filter((l) => l.startsWith('|')).map(cells).filter((c) => c.length === 3);
  const problems = [];
  for (const field of fields) {
    const found = rows.filter((c) => [...c[0].matchAll(/`([^`]+)`/g)].some((m) => m[1] === field));
    if (found.length !== 1) {
      problems.push(`${field}: có ${found.length} hàng, cần đúng 1`);
      continue;
    }
    const listed = [...found[0][0].matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    const expected = listed.map((f) => renderDefault(getPath(defaults, f))).join(', ');
    if (found[0][2] !== expected) problems.push(`${field}: mặc định trong bảng "${found[0][2]}" khác "${expected}"`);
  }
  return problems;
}

// ---------- Tiêu chí 1: mục bộ quy tắc giao diện ----------

test('trang hướng dẫn có mục bộ quy tắc giao diện, liên kết tới tài liệu quy tắc và nêu cách repo đích ghi đè', () => {
  const s = section(guide, 'Bộ quy tắc giao diện');
  // Liên kết nội bộ trỏ tới tài liệu quy tắc có thật (đường dẫn tương đối với thư mục docs/).
  const targets = extractInternalLinks(s).map((l) => l.target);
  assert.ok(targets.includes('quy-tac-giao-dien.md'), 'mục phải liên kết tới quy-tac-giao-dien.md');
  assert.ok(ctx.exists(RULES));
  // Bộ quy tắc là gì: đủ năm mã, tên lấy từ chính tài liệu quy tắc.
  const rules = read(RULES);
  for (const m of rules.matchAll(/^## (GD-\d): (.+)$/gm)) {
    assert.ok(s.includes(`| ${m[1]} | ${m[2]} |`), `mục thiếu hàng ${m[1]}: ${m[2]}`);
  }
  assert.equal([...s.matchAll(/^\| GD-\d \|/gm)].length, 5, 'đúng năm mã GD');
  // Áp khi nào, phạm vi.
  assert.match(s, /từ 1280 trở lên/);
  assert.match(s, /Tablet và điện thoại chưa có quy tắc nào/);
  assert.match(s, /đổi phần hiển thị/);
  assert.match(s, /`repo\.webUi`/);
  // Repo đích ghi đè thế nào.
  assert.match(s, /\*\*Repo đích ghi đè thế nào\.\*\*/);
  assert.match(s, /`CLAUDE\.md`, `AGENTS\.md`/);
  assert.match(s, /thắng bộ quy tắc khi hai bên mâu thuẫn/);
  assert.match(s, /ghi chỗ khác biệt vào báo cáo/);
  // Khớp tài liệu quy tắc: cùng nói tệp hướng dẫn của repo đích thắng, và phạm vi 1280.
  assert.match(rules, /Tệp hướng dẫn của repo đích thắng/);
  assert.match(rules, /rộng từ 1280 trở lên/);
});

test('trang vào dẫn tới tài liệu quy tắc giao diện và trang hướng dẫn; đoạn dán nhắc ghi đè quy tắc giao diện', () => {
  const targets = extractInternalLinks(readme).map((l) => l.target);
  assert.ok(targets.includes(RULES), 'README phải liên kết tới tài liệu quy tắc giao diện');
  assert.ok(targets.includes(GUIDE));
  const snippet = guide.slice(guide.indexOf('## Đoạn dán vào tệp hướng dẫn agent'), guide.indexOf('## Nguồn và giấy phép'));
  assert.match(snippet, /bộ quy tắc giao diện của gói \(GD-1 đến GD-5\)/);
  assert.match(snippet, /Quy tắc trong tệp này thắng/);
});

test('hai agent: trang hướng dẫn nêu đúng việc soát thêm của agent thực hiện và agent review như trong tệp agent', () => {
  const implementer = read('agents/implementer.md');
  const reviewer = read('agents/reviewer.md');
  // Tài liệu chỉ mô tả điều tệp agent thật sự có.
  for (const re of [/Chạy test gọn/, /Tự soát bốn mặt/, /bộ quy tắc giao diện/, /Không chạy cả bộ test của repo và không chạy riêng các lệnh mà hook commit chạy/, /đúng một lần cho mỗi lượt làm/]) assert.match(implementer, re);
  for (const re of [/Chấm bốn mặt/, /GD-1, GD-2, GD-3, GD-4, GD-5/, /Không chạy lại đủ bộ test/, /Chỉ kết luận TRƯỢT khi có lỗi cụ thể/]) assert.match(reviewer, re);
  const s = section(guide, '5. `/ticket-flow:begin` làm gì');
  const part = s.slice(s.indexOf('**Hai agent soát thêm gì.**'), s.indexOf('**Cổng kiểm của từng ticket**'));
  assert.ok(part.length > 0, 'thiếu đoạn "Hai agent soát thêm gì"');
  for (const re of [
    /không chạy riêng các lệnh của hook/,
    /commit đúng một lần mỗi lượt/,
    /test gọn/,
    /bốn mặt .*logic và ca biên, bảo mật, pattern sẵn có, hiệu năng/,
    /từng mã GD-1 đến GD-5/,
    /không chạy lại đủ bộ test vì lượt kiểm đầy đủ chạy trên nhánh lô sau khi gộp/,
    /chỉ kết luận `TRƯỢT` khi có lỗi cụ thể/,
  ]) assert.match(part, re);
  // Cách cũ (agent chạy lệnh kiểm của hook sớm; review không chạy test vì người điều phối chạy cùng lúc) không còn.
  assert.doesNotMatch(part, /ngay sau thay đổi đầu tiên/);
  assert.doesNotMatch(part, /đang chạy bộ test cùng lúc/);
});

// ---------- Tiêu chí 2: bảng trường cấu hình ----------

test('bảng trường cấu hình có năm trường mới, mỗi trường đúng một hàng, mặc định khớp cấu hình', () => {
  assert.deepEqual(configTableProblems(guide), []);
  // Giá trị mặc định thật như tài liệu giả định.
  assert.equal(DEFAULTS.maxCriteria, 3);
  assert.equal(DEFAULTS.repo.webUi, false);
  assert.equal(DEFAULTS.repo.astryx, false);
  assert.equal(DEFAULTS.repo.docCouplingRule, '');
  assert.deepEqual(DEFAULTS.repo.hookChecks, []);
  // Hàm kiểm đỏ khi lệch mặc định, thiếu hàng hay lặp hàng.
  const drift = { ...DEFAULTS, maxCriteria: 7, repo: { ...DEFAULTS.repo, webUi: true } };
  const problems = configTableProblems(guide, drift);
  assert.ok(problems.some((p) => /^maxCriteria: mặc định trong bảng "3"/.test(p)), problems.join('\n'));
  assert.ok(problems.some((p) => /^repo\.webUi: mặc định trong bảng "`false`, `false`"/.test(p)), problems.join('\n'));
  assert.ok(configTableProblems('| `a` | x | 1 |', DEFAULTS, ['repo.hookChecks']).some((p) => /có 0 hàng/.test(p)));
  const twice = '| `maxCriteria` | x | 5 |\n| `maxCriteria` | y | 5 |';
  assert.ok(configTableProblems(twice, DEFAULTS, ['maxCriteria']).some((p) => /có 2 hàng/.test(p)));
});

test('trang vào nêu năm trường cấu hình mới và mặc định của maxCriteria khớp cấu hình', () => {
  const s = section(readme, 'Quy tắc giao diện và số đo');
  for (const field of NEW_FIELDS) assert.ok(s.includes(`\`${field}\``), `README thiếu ${field}`);
  assert.ok(s.includes(`\`maxCriteria\` (${DEFAULTS.maxCriteria})`), 'mặc định maxCriteria khác cấu hình');
  assert.ok(s.includes(`\`repo.webUi\` (mặc định \`${DEFAULTS.repo.webUi}\`)`));
  assert.ok(s.includes(`\`repo.hookChecks\` (\`${JSON.stringify(DEFAULTS.repo.hookChecks)}\`)`));
});

test('trang hướng dẫn nêu bước thiết lập dò và hỏi lại năm trường, khớp lệnh thiết lập', () => {
  const setup = read('commands/setup.md');
  for (const f of ['repo.webUi', 'repo.astryx', 'repo.hookChecks', 'repo.docCouplingRule', 'maxCriteria']) assert.ok(setup.includes(`\`${f}\``), `setup.md không còn nhắc ${f}`);
  const s = section(guide, '1. Thiết lập một dự án');
  assert.match(s, /dò không chắc|không chắc.*thì hỏi lại/);
  assert.match(s, /`repo\.docCouplingRule`\) luôn được hỏi để bạn xác nhận/);
  assert.match(s, /lệnh kiểm trong hook/);
});

// ---------- Tiêu chí 3: số đo, loại lý do trượt, mục tiêu 600 giây (trước 0.6.0 là 5 đến 7 phút) ----------

test('tài liệu nêu số đo trong kết quả ticket: năm chặng, đúng nhãn và tuỳ chọn của công cụ', () => {
  const s = section(guide, 'Số đo và mục tiêu 600 giây');
  assert.ok(s.includes(`\`${TIMING_LABEL}\``));
  assert.ok(s.includes(`\`${FAILURES_LABEL}\``));
  // Số đo ghi bằng lệnh ghi mốc: mọi tên chặng có mốc nêu trong mục và có lệnh mo-chang, dong-chang, ghi-truot; tham số đã bỏ không còn.
  for (const name of PHASE_NAMES.filter((n) => n !== 'test')) assert.ok(s.includes(name), `thiếu chặng ${name}`);
  for (const cmd of ['tf-lo mo-chang', 'tf-lo dong-chang', 'tf-lo ghi-truot']) assert.ok(s.includes(cmd), `thiếu ${cmd}`);
  for (const name of PHASE_NAMES) assert.ok(!s.includes(`--tg-${name}`), `còn nhắc --tg-${name}`);
  assert.ok(!s.includes('--truot'));
  for (const [, label] of PHASES) assert.ok(s.includes(label), `thiếu chặng ${label}`);
  // Mọi tuỳ chọn dòng lệnh viết trong mục đều có thật trong cách dùng của công cụ.
  const help = spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs'), '--help'], { cwd: os.tmpdir(), encoding: 'utf8' }).stdout;
  assert.ok(help.includes('tong-hop'), 'công cụ không còn lệnh con tong-hop');
  for (const opt of new Set(s.match(/--[a-z][a-z-]*/g))) assert.ok(help.includes(opt), `công cụ không có tuỳ chọn ${opt}`);
  // Tổng tự cộng nên có thể lệch thời gian thật; chặng test của ticket luôn 0, lượt kiểm đầy đủ chung của đợt ghi riêng ở mức lô.
  assert.match(s, /tự cộng các chặng, nên có thể \*\*lệch khỏi thời gian thật\*\*/);
  assert.match(s, /Chặng `test` của ticket luôn là 0/);
  assert.match(s, /không chia vào ticket nào mà ghi riêng ở mức lô/);
  assert.doesNotMatch(s, /phần chia của lượt kiểm đầy đủ chung cho cả đợt gộp/);
  assert.doesNotMatch(s, /test và review chạy chồng lên nhau/);
});

test('ví dụ số đo trong trang hướng dẫn đúng định dạng thật và các chặng cộng ra đúng tổng', () => {
  const block = guide.slice(guide.indexOf('## Kết quả'), guide.indexOf('```', guide.indexOf('## Kết quả')));
  const m = readMetrics(block);
  assert.ok(m.timing, 'không đọc được dòng thời gian trong ví dụ');
  const { total, ...phases } = m.timing;
  assert.equal(Object.keys(phases).length, PHASES.length, 'ví dụ đủ năm chặng');
  assert.equal(Object.values(phases).reduce((a, b) => a + b, 0), total, 'tổng phải bằng tổng các chặng');
  assert.deepEqual(m.failures, ['test']);
  // Hai dòng trong ví dụ đúng từng chữ với đầu ra của hàm ghi.
  const lines = formatMetricLines({ durations: phases, failures: m.failures });
  for (const l of lines) assert.ok(block.includes(l), `ví dụ lệch định dạng ghi: ${l}`);
});

test('tài liệu nêu đủ các loại lý do trượt, khớp tập loại của công cụ', () => {
  const s = section(guide, 'Số đo và mục tiêu 600 giây');
  assert.deepEqual([...FAILURE_KIND_NAMES].sort(), ['hook', 'kiem-dot-gop', 'review', 'test', 'thieu-commit', 'xung-dot']);
  for (const kind of FAILURE_KIND_NAMES) assert.ok(s.includes(`| \`${kind}\` |`), `thiếu loại lý do ${kind}`);
  const rows = [...s.matchAll(/^\| `([a-z-]+)` \|/gm)].map((m) => m[1]);
  for (const kind of rows) assert.ok(FAILURE_KIND_NAMES.includes(kind), `bảng loại lý do có hàng thừa: ${kind}`);
  assert.equal(new Set(rows).size, rows.length, 'bảng loại lý do có hàng lặp');
});

test('tài liệu nêu mục tiêu 600 giây là mục tiêu đo được chưa phải cam kết, cách so và cách đọc tổng hợp', () => {
  const s = section(guide, 'Số đo và mục tiêu 600 giây');
  assert.match(s, /khoảng 600 giây, tức 10 phút/);
  assert.match(s, /mục tiêu để đo và so, chưa phải cam kết/);
  assert.match(s, /bằng hay nhỏ hơn 600 là đạt mục tiêu, lớn hơn là chậm hơn mục tiêu/);
  assert.match(s, /trung bình và cho trung vị/);
  assert.match(s, /tỉ lệ đạt ngay lượt đầu/);
  assert.match(s, /"chưa có"/);
  // Lệnh mẫu viết ở dạng chạy được (đường dẫn công cụ đầy đủ); test lệnh-mẫu-chạy-được chạy nó thật.
  assert.match(s, /bin\/tf-lo\.mjs" tong-hop "<lô>"/);
  assert.match(s, /--tieu-chi-toi-da N/);
  // Khớp lệnh review: cùng nguồn số (lệnh review chưa đổi ngưỡng so sánh theo mục tiêu 600 giây: ghi ở báo cáo của lô tài liệu 0.6.0).
  const review = read('commands/review.md');
  assert.match(review, /tong-hop/);
  // Cách đọc báo cáo review có hai phần mới.
  const reading = section(guide, '6. Cách đọc');
  assert.match(reading, /\*\*Bảng thời gian từng ticket:\*\*/);
  assert.match(reading, /\*\*Tổng hợp của lô:\*\*/);
  assert.match(reading, /mục tiêu 600 giây/);
});

test('trang vào nhắc lệnh con tong-hop, tuỳ chọn --tieu-chi-toi-da, số đo và mục tiêu 600 giây', () => {
  const s = section(readme, 'Quy tắc giao diện và số đo');
  assert.match(s, /`tong-hop`/);
  assert.match(s, /`--tieu-chi-toi-da N`/);
  assert.match(s, /khoảng 600 giây \(chưa phải cam kết\)/);
  for (const kind of ['hook', 'test', 'review', 'xung đột', 'thiếu commit']) assert.ok(s.includes(kind), `README thiếu loại ${kind}`);
});

// ---------- Tài liệu khớp lệnh thực hiện ----------

test('trang hướng dẫn mô tả kiểm nhánh đích, cổng kiểm của ticket không chạy test, lượt kiểm đầy đủ sau đợt gộp, khớp lệnh begin', () => {
  const begin = read('commands/begin.md');
  for (const s of ['repo.hookChecks', 'KHÔNG chạy lượt kiểm nhánh đích', 'KHÔNG chạy lệnh test cho từng ticket ở đây', 'đúng MỘT lượt, khi mọi ticket đã gộp']) {
    assert.ok(begin.includes(s), `begin.md không còn "${s}": cập nhật test và tài liệu`);
  }
  const s = section(guide, '5. `/ticket-flow:begin` làm gì');
  assert.match(s, /\*\*Kiểm nhánh đích trước khi giao\.\*\*/);
  assert.match(s, /`testCommand`, rồi từng lệnh trong `repo\.hookChecks`/);
  assert.match(s, /\*\*dừng lô\*\*: không giao ticket nào, không ghi gì vào tệp ticket/);
  assert.match(s, /chưa có ticket nào gộp/);
  // Cổng kiểm của ticket: ba điều, không có test; test của cả đợt là lượt kiểm đầy đủ trên nhánh lô.
  assert.match(s, /\*\*Cổng kiểm của từng ticket\*\* \(khi agent báo xong\), chỉ còn ba điều/);
  assert.match(s, /Người điều phối không chạy lệnh test cho từng ticket ở cổng này/);
  assert.match(s, /MỘT lượt kiểm đầy đủ trên nhánh lô, trong thư mục lô: .*`testCommand` rồi từng lệnh trong `repo\.hookChecks` không trùng với `testCommand`/);
  assert.match(s, /`fullCheckCommands` \(lint, typecheck, test\) khi khai/);
  assert.match(s, /Một lô chỉ có một lượt kiểm đầy đủ chạy tại một thời điểm/);
  assert.match(s, /Lô chỉ xong khi lượt kiểm đầy đủ cuối cùng xanh/);
  // Cách cũ không còn: test cùng lúc với review, bỏ kết luận review khi test đỏ, bỏ lượt test sau gộp.
  assert.doesNotMatch(s, /Cùng lúc với bước 2/);
  assert.doesNotMatch(s, /\*\*tự chạy\*\* lệnh test/);
  assert.doesNotMatch(s, /bỏ kết luận của review/);
  assert.doesNotMatch(s, /bỏ lượt test sau gộp/);
  assert.doesNotMatch(s, /\(hook chạy bình thường\), chạy lại lệnh test trên nhánh lô sau gộp, rồi ghi/);
  // Giới hạn số tiêu chí là lỗi lô và có trong ràng buộc ticket.
  assert.match(s, /vượt `maxCriteria` tiêu chí cũng là lỗi lô/);
  assert.match(section(guide, '4. Ràng buộc khi viết ticket'), /tối đa `maxCriteria` tiêu chí/);
});

// ---------- Tiêu chí 4: danh sách kiểm trước lô đầu và liên kết nội bộ ----------

test('danh sách kiểm trước lô đầu đã đổi hai mục: bỏ test xanh trên nhánh đích, thêm lệnh kiểm của hook và cách tìm tài liệu ghép', () => {
  const s = section(guide, 'Danh sách kiểm trước lô đầu');
  const items = s.split('\n').filter((l) => l.startsWith('- [ ] '));
  // Mục bỏ: không còn mục nào đòi tự chạy test xanh trên nhánh đích trước khi giao.
  assert.equal(items.filter((l) => /nhánh đích/.test(l) && /test/.test(l) && /xanh/.test(l)).length, 0, 'còn mục test xanh trên nhánh đích');
  // Mục thêm: đúng một mục, nhắc cả hai thứ cần khai, đúng tên trường.
  const added = items.filter((l) => /đã khai lệnh kiểm của hook/i.test(l));
  assert.equal(added.length, 1, 'cần đúng một mục "đã khai lệnh kiểm của hook"');
  assert.match(added[0], /cách tìm tài liệu ghép/);
  assert.match(added[0], /`repo\.hookChecks`/);
  assert.match(added[0], /`repo\.docCouplingRule`/);
  assert.match(added[0], /\/ticket-flow:setup/);
  // Lý do bỏ được nói ngay đầu mục: lệnh thực hiện đã tự kiểm nhánh đích.
  const intro = s.slice(0, s.indexOf('- [ ] '));
  assert.match(intro, /không có mục "lệnh test xanh trên nhánh đích" vì `\/ticket-flow:begin` đã tự kiểm/);
  assert.match(intro, /`repo\.hookChecks`/);
  assert.match(intro, /đỏ thì dừng lô/);
  // Các mục khác của danh sách còn nguyên: số mục không đổi so với trước (mười), vì đổi một bỏ một thêm.
  assert.equal(items.length, 10);
});

test('mọi liên kết nội bộ trong README và trang hướng dẫn trỏ tới tệp có thật, kể cả các liên kết mới', async () => {
  const problems = (await checkPackage(PACKAGE_ROOT)).filter((p) => p.rule === 'lien-ket-noi-bo' && [README, GUIDE, RULES].includes(p.file));
  assert.deepEqual(problems, [], formatProblems(problems));
  // Liên kết mới của lô này có mặt và trỏ tới tệp tồn tại.
  const fromGuide = extractInternalLinks(guide).map((l) => path.posix.normalize(path.posix.join('docs', l.target)));
  assert.ok(fromGuide.includes(RULES), 'trang hướng dẫn thiếu liên kết tới quy tắc giao diện');
  assert.ok(fromGuide.includes('bin/tf-lo.mjs'), 'trang hướng dẫn thiếu liên kết tới công cụ tf-lo');
  for (const target of fromGuide) assert.ok(ctx.exists(target), `liên kết gãy: ${target}`);
  const fromReadme = extractInternalLinks(readme).map((l) => path.posix.normalize(l.target));
  for (const target of fromReadme) assert.ok(ctx.exists(target), `liên kết gãy: ${target}`);
});
