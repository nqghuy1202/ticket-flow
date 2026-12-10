// Hướng dẫn và README cho lô rút ngắn thời gian: cổng kiểm hai tầng, vùng chạm, bản đồ hệ thống, danh mục kiểm của agent review,
// số đo mới, phát hiện treo, bốn trường cấu hình mới, mục chạy nhiều phiên cùng lúc, và số phiên bản của gói.
// Dữ liệu cố định, không mạng, không thời gian thực.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, checkPackage, createContext, formatProblems } from '../lib/check/index.mjs';
import { extractInternalLinks } from '../lib/check/rules/lien-ket-noi-bo.mjs';
import { SPLIT_SCENARIOS } from '../lib/check/tep-tach.mjs';
import { DEFAULTS, DOC_UPDATE_TIMINGS } from '../lib/config/index.mjs';
import { parseMap } from '../lib/tickets/map.mjs';

const ctx = createContext(PACKAGE_ROOT);
const read = (f) => ctx.read(f);
// Lời chính của lệnh chạy lô cộng bốn tệp tách của nó: các ý của hướng dẫn được đối chiếu với cả lời chính lẫn nội dung đã tách.
const readBegin = () => [read('commands/begin.md'), ...SPLIT_SCENARIOS.map((s) => read(s.file))].join('\n');
const guide = read('docs/huong-dan.md');
const readme = read('README.md');
const HELP = spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs'), '--help'], { cwd: os.tmpdir(), encoding: 'utf8' }).stdout;

/** Phần thân từ tiêu đề `## <đầu>` tới tiêu đề `## ` kế tiếp (không tính dòng trong khối code). */
function section(text, heading) {
  const lines = text.split('\n');
  let fenced = false;
  const isHeading = lines.map((l) => {
    if (l.startsWith('```')) fenced = !fenced;
    return !fenced && l.startsWith('## ');
  });
  const start = lines.findIndex((l, i) => isHeading[i] && l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = isHeading.findIndex((h, i) => i > start && h);
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

const getPath = (obj, key) => key.split('.').reduce((o, k) => o[k], obj);

/** Cách tài liệu ghi giá trị mặc định trong ngoặc: số ghi nguyên, chuỗi và null trong dấu huyền. */
const renderDefault = (v) => (typeof v === 'number' ? String(v) : `\`${v}\``);

/** Bốn trường cấu hình mới của lô rút ngắn thời gian. */
const FOUR_FIELDS = ['ticketTargetSeconds', 'silenceThresholdSeconds', 'repo.docUpdateTiming', 'repo.systemMap'];

// ---------- Tiêu chí 1: các mục về cổng kiểm hai tầng, vùng chạm, bản đồ hệ thống, số đo mới, phát hiện treo ----------

test('hướng dẫn có mục cổng kiểm hai tầng: hai tầng, người điều phối không chạy test từng ticket, một lượt tại một thời điểm, đánh đổi', () => {
  const s = section(guide, 'Cổng kiểm hai tầng và đánh đổi của nó');
  assert.match(s, /\| Tầng 1: từng ticket \|/);
  assert.match(s, /\| Tầng 2: cả lô \|/);
  assert.match(s, /Có commit mới, không còn thay đổi chưa commit; kiểm khi nộp .*review độc lập đạt/);
  assert.match(s, /Người điều phối không chạy test cho từng ticket/);
  assert.match(s, /`testCommand` rồi từng lệnh trong `repo\.hookChecks` không trùng với `testCommand`/);
  assert.match(s, /Lượt chạy qua hàng đợi lệnh nặng toàn máy/);
  assert.match(s, /`kiem-dot-gop`/);
  assert.match(s, /chạy bộ kiểm ở đầu nhánh đích để tách lỗi có sẵn/);
  // Đánh đổi: lỗi liên ticket lộ ra muộn, ở cuối lô.
  assert.match(s, /\*\*Đánh đổi:\*\* lỗi liên ticket/);
  assert.match(s, /với `cuoi-lo` nó lộ muộn, ở cuối lô/);
  // Agent thực hiện chỉ chạy test liên quan và commit một lần.
  assert.match(s, /chỉ chạy test liên quan.*commit đúng một lần mỗi lượt/);
  // Khớp lệnh begin và tệp agent thật.
  const begin = readBegin();
  assert.match(begin, /Cổng của từng ticket là ba điều do lệnh nộp ticket kiểm: có commit mới, không còn thay đổi chưa commit, và kết quả kiểm khi nộp .*xanh; review là bước 5 mục 2/);
  assert.match(begin, /Lượt chạy qua hàng đợi lệnh nặng của máy/);
  assert.match(read('agents/implementer.md'), /Không chạy cả bộ test của repo/);
});

test('hướng dẫn có mục vùng chạm: dòng khai, ticket không đụng vùng chạy song song còn ticket trùng vùng chạy lần lượt, khoá held, cảnh báo thiếu vùng', () => {
  const s = section(guide, 'Vùng chạm và xếp lịch theo vùng');
  assert.match(s, /\*\*Vùng chạm:\*\*/);
  assert.match(s, /Ticket chạy song song .* khi không đụng vùng nhau; ticket đụng vùng.* chạy lần lượt/);
  assert.match(s, /chọn phần trích của bản đồ hệ thống/);
  assert.match(s, /khoá `held`/);
  assert.match(s, /không hỏng, không `bi-chan`/);
  assert.match(s, /`tf-lo kiem` cảnh báo/);
  // Công cụ thật có khoá held và cảnh báo thiếu vùng.
  assert.match(HELP, /khoá "held"/);
  assert.match(HELP, /không khai "\*\*Vùng chạm:\*\*" thì chỉ cảnh báo/);
  // Dòng khai vùng của ví dụ đúng nhãn mà bộ đọc ticket nhận.
  assert.match(read('lib/tickets/ticket.mjs'), /\*\*Vùng chạm:\*\*/);
});

test('hướng dẫn có mục bản đồ hệ thống: định dạng đọc được, ba lệnh con, cách giữ mới, và hai hạn chế đã biết', () => {
  const s = section(guide, 'Bản đồ hệ thống');
  // Ví dụ bản đồ trong hướng dẫn đúng định dạng của gói.
  const example = s.slice(s.indexOf('```markdown') + '```markdown'.length, s.indexOf('```', s.indexOf('```markdown') + 3));
  const parsed = parseMap(example);
  assert.equal(parsed.ok, true, JSON.stringify(parsed.errors));
  assert.equal(parsed.map.areas.length, 1);
  assert.equal(parsed.map.areas[0].name, 'Cấu hình');
  // Ba lệnh con có thật trong công cụ và được nêu trong mục.
  for (const sub of ['ban-do', 'ban-do-vung-cu', 'ban-do-trich']) {
    assert.ok(s.includes(`\`${sub}\``), `mục thiếu lệnh con ${sub}`);
    assert.ok(HELP.includes(`  ${sub} <tệp-bản-đồ>`), `công cụ không còn lệnh con ${sub}`);
  }
  assert.match(s, /`\/ticket-flow:setup` lập bản đồ/);
  assert.match(s, /chỉ dò lại các vùng có tệp đổi kể từ commit ghi trong bản đồ/);
  assert.match(s, /`<workDir>\/<tính-năng>\/ban-do-cap-nhat\.md`/);
  assert.match(s, /không sửa tệp bản đồ của repo và không commit/);
  // Hai hạn chế có thật trong bộ đọc: nếu bộ đọc được sửa thì test này đỏ để cập nhật mục.
  assert.match(s, /\*\*Hai hạn chế đã biết/);
  assert.match(s, /`## C#` bị cắt thành `C`/);
  assert.match(s, /`\*\*Từ lạ\*\*` bị coi là nhãn lạ/);
  const cSharp = parseMap('**Commit:** abcdef1\n\n## C#\n**Đường dẫn:** src/\n');
  assert.equal(cSharp.map.areas[0].name, 'C', 'bộ đọc không còn cắt tên vùng C#: cập nhật mục hạn chế');
  const lost = parseMap('**Commit:** abcdef1\n\n## V\n**Đường dẫn:** src/\n**Quy ước:** một\n**Từ lạ** hai\nba\n');
  assert.equal(lost.map.areas[0].conventions, 'một', 'bộ đọc không còn bỏ dòng sau nhãn lạ: cập nhật mục hạn chế');
});

test('hướng dẫn có mục danh mục kiểm của agent review: bảy mục, ba kết quả, vi phạm thì trượt, khớp tệp agent', () => {
  const s = section(guide, 'Danh mục kiểm của agent review');
  const reviewer = read('agents/reviewer.md');
  assert.match(s, /Bảo mật \(bốn mục\)/);
  assert.match(s, /Hiệu năng \(ba mục\)/);
  for (const item of ['kiểm quyền', 'dữ liệu vào', 'bí mật', 'chèn lệnh và chèn truy vấn', 'truy vấn lặp', 'tải thừa dữ liệu', 'việc nặng trong vòng lặp']) {
    assert.ok(s.includes(item), `mục thiếu "${item}"`);
  }
  assert.match(reviewer, /Nhóm bảo mật \(bốn mục\)/);
  assert.match(reviewer, /Nhóm hiệu năng \(ba mục\)/);
  assert.match(s, /khối `Danh mục kiểm:`/);
  assert.match(reviewer, /^Danh mục kiểm:$/m);
  for (const result of ['`đạt`', '`vi phạm — <vị trí>`', '`không áp dụng — <lý do>`']) {
    assert.ok(s.includes(result), `mục thiếu kết quả ${result}`);
    assert.ok(reviewer.includes(result), `tệp agent thiếu kết quả ${result}`);
  }
  assert.match(s, /Có bất kỳ mục `vi phạm` nào thì kết luận là `TRƯỢT`/);
});

test('hướng dẫn có mục số đo mới: tuỳ chọn có thật, không cộng đếm hai lần, vượt mục tiêu chỉ để soi', () => {
  const s = section(guide, 'Số đo mới của lô');
  for (const opt of ['--kiem-bang', '--muc-tieu', '--ket-qua']) assert.ok(s.includes(opt), `mục thiếu ${opt}`);
  for (const cmd of ['mo-cho', 'dong-cho', 'tam-dung', 'chay-tiep', 'ghi-treo', 'bat-dau-lo', 'gop-cuoi', 'bat-dau-kiem', 'ket-thuc-kiem']) {
    assert.ok(s.includes(`tf-lo ${cmd}`), `mục thiếu lệnh ${cmd}`);
    assert.ok(HELP.includes(`  ${cmd} <thư-mục-lô>`), `công cụ không có lệnh ${cmd}`);
  }
  // Tham số đã bỏ không còn trong mục; mọi tuỳ chọn còn nêu có thật trong cách dùng.
  for (const opt of ['--tg-cho', '--tg-tam-dung', '--treo', '--bat-dau', '--ket-thuc', '--kiem-day-du']) assert.ok(!s.includes(opt), `mục còn nhắc tham số đã bỏ ${opt}`);
  for (const opt of new Set(s.match(/--[a-z][a-z-]*/g))) assert.ok(HELP.includes(opt), `công cụ không có tuỳ chọn ${opt}`);
  assert.match(s, /`moc-lo\.json`/);
  assert.match(s, /khoá `batch` và `marks`/);
  // Mọi khoá của `batch` nêu trong hướng dẫn có trong lệnh review (nguồn mô tả đầu ra của công cụ).
  const review = read('commands/review.md');
  for (const key of ['batchSeconds', 'workSeconds', 'waitSeconds', 'pausedSeconds', 'fullCheckSeconds', 'overTarget']) {
    assert.ok(s.includes(`\`${key}\``), `mục thiếu khoá ${key}`);
    assert.ok(review.includes(`\`${key}\``), `review.md thiếu khoá ${key}`);
  }
  assert.match(s, /`null`, đọc là "không có", không đọc là 0/);
  // Vượt mục tiêu: dữ liệu để soi, không agent nào bị dừng.
  assert.match(s, /`Vượt mục tiêu \(giây\)`/);
  assert.match(s, /\*\*không agent nào bị dừng, bị hối hay bị thay vì vượt mục tiêu\.\*\*/);
  assert.match(readBegin(), /Không agent nào bị dừng vì vượt mục tiêu/);
  // Kiểm đầy đủ tính riêng ở mức lô: chặng test của ticket luôn 0, không chia lượt kiểm vào ticket nào.
  assert.match(s, /\*\*Kiểm đầy đủ tính riêng ở mức lô\.\*\*/);
  assert.match(s, /Chặng `test` của mỗi ticket luôn là 0, nên `workSeconds` không chứa giây nào của lượt kiểm đầy đủ/);
  assert.match(s, /`fullCheckSeconds` của lô là tổng các lượt kiểm đầy đủ, một số riêng không thuộc ticket nào/);
  assert.match(s, /bốn số tách bạch, không đếm trùng nhau/);
  assert.doesNotMatch(s, /chia đều cho các ticket của đợt|đếm hai lần phần kiểm đầy đủ|đã gồm phần chia của lượt kiểm đầy đủ/);
  assert.match(s, /phần tạm dừng rơi giữa một lượt kiểm đầy đủ: phần đó vẫn nằm trong số giây của lượt đó/);
  // begin.md cũng nói cùng một điều: chặng test luôn 0 (công cụ ghi), lượt kiểm đầy đủ không chia vào ticket nào.
  const begin = readBegin();
  assert.match(begin, /Chặng test không có mốc[^\n]*công cụ ghi 0\. Thời gian lượt kiểm đầy đủ cuối lô[^]*KHÔNG chia vào ticket nào/);
  assert.doesNotMatch(begin, /chia đều cho các ticket của đợt|được chia đều như trên/);
});

test('hướng dẫn có mục phát hiện treo: đầu vào và ra, ngưỡng, hỏi lại một lần mỗi lần im lặng, không dừng agent, tạm dừng', () => {
  const s = section(guide, 'Phát hiện treo và tạm dừng');
  assert.match(s, /lệnh con `tf-lo treo`/);
  assert.ok(HELP.includes('  treo <thư-mục-lô>'));
  for (const opt of new Set(s.match(/--[a-z][a-z-]*/g))) assert.ok(HELP.includes(opt), `công cụ không có tuỳ chọn ${opt}`);
  assert.ok(s.includes('--bay-gio') && s.includes('--agent') && s.includes('--nguong'));
  assert.match(s, /`silenceThresholdSeconds` \(mặc định 600 giây\)/);
  assert.equal(DEFAULTS.silenceThresholdSeconds, 600);
  assert.match(s, /khoá `ask`/);
  assert.match(s, /LỚN HƠN ngưỡng \(đúng bằng ngưỡng không tính\)/);
  assert.match(s, /\*\*Hỏi lại đúng một lần mỗi lần im lặng:\*\*/);
  assert.match(s, /\*\*Không dừng, không thay agent vì treo\.\*\*/);
  assert.match(s, /tạm dừng/);
  assert.match(s, /giữ máy thức/);
  assert.match(readBegin(), /KHÔNG dừng và KHÔNG thay agent vì treo/);
});

// ---------- Tiêu chí 2: bốn trường cấu hình mới, mặc định khớp, lời nhắc chạy lại lệnh thiết lập ----------

test('hướng dẫn nêu đủ bốn trường cấu hình mới với mặc định khớp mặc định thật, mỗi trường một hàng trong bảng cấu hình', () => {
  const s = section(guide, 'Bốn trường cấu hình mới và nâng cấp từ bản trước');
  for (const field of FOUR_FIELDS) {
    const expected = `\`${field}\` (mặc định ${renderDefault(getPath(DEFAULTS, field))})`;
    assert.ok(s.includes(`- ${expected}:`), `mục thiếu hoặc lệch mặc định: ${expected}`);
    // Hàng của bảng cấu hình ở mục 1: đúng một hàng, ô mặc định khớp.
    const rows = guide.split('\n').filter((l) => l.startsWith('| `' + field + '`'));
    assert.equal(rows.length, 1, `${field}: cần đúng một hàng trong bảng cấu hình`);
    const cells = rows[0].split('|').slice(1, -1).map((c) => c.trim());
    const want = getPath(DEFAULTS, field);
    assert.equal(cells[2], typeof want === 'number' ? String(want) : `\`${want}\``, `${field}: mặc định trong bảng lệch`);
  }
  // Giá trị mặc định thật như tài liệu giả định; cả hai giá trị hợp lệ của docUpdateTiming đều được nêu.
  assert.deepEqual([DEFAULTS.ticketTargetSeconds, DEFAULTS.silenceThresholdSeconds, DEFAULTS.repo.docUpdateTiming, DEFAULTS.repo.systemMap], [180, 600, 'cung-commit', null]);
  for (const v of DOC_UPDATE_TIMINGS) assert.ok(s.includes(`\`${v}\``), `mục thiếu giá trị ${v}`);
  // Mức suy luận mặc định mới của chặng thực hiện khớp cấu hình và tệp agent.
  assert.equal(DEFAULTS.stages.implementer.effort, 'medium');
  assert.match(read('agents/implementer.md'), /^effort: medium$/m);
  assert.match(s, /`stages\.implementer\.effort`\) hạ từ `high` xuống `medium`/);
  // Hàm so mặc định đỏ khi lệch: mặc định giả khác thì kỳ vọng khác.
  assert.notEqual(`\`ticketTargetSeconds\` (mặc định ${renderDefault(300)})`, `\`ticketTargetSeconds\` (mặc định ${renderDefault(DEFAULTS.ticketTargetSeconds)})`);
});

test('hướng dẫn nhắc repo đang dùng bản trước chạy lại lệnh thiết lập, nói cấu hình cũ vẫn hợp lệ, hỏi hạ effort, và hai giá trị của docUpdateTiming', () => {
  const s = section(guide, 'Bốn trường cấu hình mới và nâng cấp từ bản trước');
  assert.match(s, /\*\*Repo đang dùng bản trước: chạy lại `\/ticket-flow:setup`\.\*\*/);
  assert.match(s, /Cấu hình cũ vẫn hợp lệ và các giá trị mới nhận mặc định/);
  assert.match(s, /hạ về `medium` không khi cấu hình cũ đang ghi `high` cho chặng thực hiện/);
  // Bước dò đề xuất cuoi-lo khi không thấy bằng chứng, khác mặc định cung-commit của cấu hình: nói rõ cả hai.
  assert.match(s, /không thấy bằng chứng buộc thì đề xuất `cuoi-lo`/);
  assert.match(s, /khác giá trị mặc định của cấu hình \(`cung-commit`/);
  const setup = read('commands/setup.md');
  assert.match(setup, /không buộc thì đề xuất `cuoi-lo`/);
  assert.match(setup, /HỎI có hạ về mặc định không/);
  // Mục thiết lập (mục 1) và README cũng nhắc chạy lại.
  assert.match(section(guide, '1. Thiết lập một dự án'), /Repo đang dùng bản trước của gói cần chạy lại lệnh này một lần/);
  const r = section(readme, 'Chạy lô nhanh hơn');
  assert.match(r, /Repo đang dùng bản trước chạy lại `\/ticket-flow:setup`/);
  for (const field of FOUR_FIELDS) {
    assert.ok(r.includes(`\`${field}\` (${renderDefault(getPath(DEFAULTS, field))})`), `README thiếu hoặc lệch mặc định của ${field}`);
  }
  assert.match(r, /mặc định của chặng thực hiện là `medium`/);
});

// ---------- Tiêu chí 3: mục chạy nhiều phiên cùng lúc ----------

test('hướng dẫn có mục chạy nhiều phiên cùng lúc với ba ý: giữ máy thức, nhiều lô làm chậm nhau, chưa xếp hàng bộ kiểm giữa các phiên', () => {
  const s = section(guide, 'Chạy nhiều phiên cùng lúc');
  const items = s.split('\n').filter((l) => /^\d+\. /.test(l));
  assert.equal(items.length, 3, 'đúng ba ý đánh số');
  assert.match(items[0], /^1\. \*\*Nên giữ máy thức\.\*\*/);
  assert.match(items[0], /Máy ngủ làm agent đứng/);
  assert.match(items[0], /không tự đổi cài đặt nguồn hay giấc ngủ của máy/);
  assert.match(items[1], /^2\. \*\*Nhiều lô cùng chạy làm chậm nhau\.\*\*/);
  assert.match(items[1], /cùng một máy/);
  assert.match(items[1], /Lần đo ngày 2026-12-01: ba lô chạy cùng lúc/);
  assert.match(items[1], /giữ số lô chạy cùng lúc thấp/);
  assert.match(items[2], /^3\. \*\*Hàng đợi chỉ phủ lệnh chạy qua công cụ của gói\.\*\*/);
  assert.match(items[2], /hook của repo đích và phiên không dùng gói nằm ngoài hàng đợi/);
  // Khớp lệnh begin: dòng nhắc giữ máy thức ở đầu lô.
  assert.match(readBegin(), /hãy giữ máy thức \(đừng để máy ngủ\)/);
  // README nhắc đúng ba ý.
  const r = section(readme, 'Chạy lô nhanh hơn');
  assert.match(r, /nên giữ máy thức; nhiều lô cùng chạy làm chậm nhau; lượt kiểm đầy đủ và typecheck của agent xếp hàng chung toàn máy/);
});

test('phần giới thiệu của gói (README) nói đúng hành vi mới: cổng kiểm hai tầng, vùng chạm, bản đồ, danh mục kiểm, số đo', () => {
  const r = section(readme, 'Chạy lô nhanh hơn');
  for (const re of [/\*\*Cổng kiểm hai tầng:\*\*/, /lượt kiểm đầy đủ trên nhánh lô theo `fullCheckTiming`/, /lỗi liên ticket lộ ra ở lượt kiểm đầy đủ/, /\*\*Vùng chạm:\*\*/, /\*\*Bản đồ hệ thống:\*\*/, /\*\*Danh mục kiểm của agent review:\*\*/, /không agent nào bị dừng vì vượt/, /phát hiện treo/]) {
    assert.match(r, re);
  }
  // Hàng lệnh begin và review trong bảng quy trình đã đổi theo hành vi mới.
  const begin = readme.split('\n').find((l) => l.startsWith('| 5 | `/ticket-flow:begin`'));
  assert.match(begin, /kiểm đầy đủ chạy nền sau gộp/);
  assert.doesNotMatch(begin, /test và review chạy cùng lúc/);
  assert.match(readme.split('\n').find((l) => l.startsWith('| 6 | `/ticket-flow:review`')), /số đo cả lô/);
});

// ---------- Hai tệp agent: tài liệu ghép ở cuối lô ----------

test('hai tệp agent nói rõ "trừ khi lời giao việc nói tài liệu được sửa ở cuối lô", khớp chế độ cuoi-lo của begin.md', () => {
  const implementer = read('agents/implementer.md');
  const reviewer = read('agents/reviewer.md');
  const line = (text, re) => text.split('\n').find((l) => re.test(l));
  assert.match(line(implementer, /cập nhật trong cùng commit/), /trừ khi lời giao việc nói tài liệu được sửa ở cuối lô/);
  assert.match(line(reviewer, /tài liệu ghép được cập nhật cùng commit/), /trừ khi lời giao việc nói tài liệu được sửa ở cuối lô/);
  assert.match(reviewer, /không trượt vì lý do đó/);
  assert.match(readBegin(), /lời dặn này thay dòng "cập nhật tài liệu cùng commit" trong tệp agent/);
});

// ---------- Tiêu chí 4: số phiên bản ----------

/** Mọi số phiên bản khai trong các tệp JSON của gói: bản kê plugin, chợ plugin (từng mục plugin) và tệp gói Node nếu có. */
function declaredVersions() {
  const found = [];
  for (const file of ctx.files.filter((f) => f.endsWith('.json'))) {
    const json = JSON.parse(read(file));
    if (typeof json?.version === 'string') found.push([file, json.version]);
    for (const [i, p] of (Array.isArray(json?.plugins) ? json.plugins : []).entries()) {
      if (typeof p?.version === 'string') found.push([`${file}#plugins[${i}]`, p.version]);
    }
  }
  return found;
}

/** Vấn đề của danh sách [nơi khai, phiên bản]: sai dạng, khác nhau, hoặc thấp hơn 0.3.0 (kể cả số cũ 0.2.0). */
function versionProblems(versions) {
  const problems = [];
  for (const [file, v] of versions) if (!/^\d+\.\d+\.\d+$/.test(v)) problems.push(`${file}: phiên bản phải dạng x.y.z: ${v}`);
  if (new Set(versions.map(([, v]) => v)).size > 1) problems.push(`các nơi khai phiên bản khác nhau: ${JSON.stringify(versions)}`);
  for (const [file, v] of versions) {
    const [major, minor] = v.split('.').map(Number);
    if (major === 0 && minor < 3) problems.push(`${file}: phiên bản ${v} thấp hơn 0.3.0`);
  }
  return problems;
}

test('số phiên bản mới của gói giống nhau ở mọi nơi khai phiên bản, đã tăng so với 0.2.0, và bộ kiểm bản kê gói vẫn qua', async () => {
  const versions = declaredVersions();
  assert.ok(versions.some(([f]) => f === '.claude-plugin/plugin.json'), 'bản kê plugin phải khai phiên bản');
  assert.deepEqual(versionProblems(versions), []);
  // Số cũ không còn ở bất kỳ tệp JSON nào của gói.
  for (const file of ctx.files.filter((f) => f.endsWith('.json'))) assert.doesNotMatch(read(file), /0\.2\.0/, `${file} còn số phiên bản cũ`);
  const problems = (await checkPackage(PACKAGE_ROOT)).filter((p) => p.rule === 'ban-ke-plugin');
  assert.deepEqual(problems, [], formatProblems(problems));
});

test('bộ so phiên bản đỏ khi hai nơi khai phiên bản khác nhau, khi còn số cũ hay khi sai dạng', () => {
  assert.deepEqual(versionProblems([['a.json', '0.3.0'], ['b.json', '0.3.0']]), []);
  assert.ok(versionProblems([['a.json', '0.3.0'], ['b.json', '0.3.1']]).some((p) => /khác nhau/.test(p)));
  assert.ok(versionProblems([['a.json', '0.2.0']]).some((p) => /thấp hơn 0\.3\.0/.test(p)));
  assert.ok(versionProblems([['a.json', 'v0.3']]).some((p) => /dạng x\.y\.z/.test(p)));
});

// ---------- Tiêu chí 5: liên kết nội bộ ----------

test('mọi liên kết nội bộ trong README và hướng dẫn trỏ tới tệp có thật, kể cả liên kết mới tới bộ đọc bản đồ', async () => {
  const problems = (await checkPackage(PACKAGE_ROOT)).filter((p) => p.rule === 'lien-ket-noi-bo');
  assert.deepEqual(problems, [], formatProblems(problems));
  const fromGuide = extractInternalLinks(guide).map((l) => path.posix.normalize(path.posix.join('docs', l.target)));
  assert.ok(fromGuide.includes('lib/tickets/map.mjs'), 'hướng dẫn thiếu liên kết tới định dạng bản đồ');
  for (const target of fromGuide) assert.ok(ctx.exists(target), `liên kết gãy: ${target}`);
});
