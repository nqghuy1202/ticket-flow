// Lệnh chạy lô (commands/begin.md) ghi số đo mới và xử lý thời gian chờ: mốc lô và thời gian lượt kiểm đầy đủ,
// thời gian chờ / tạm dừng / sự cố treo của từng ticket, vòng kiểm treo, tạm dừng và chạy tiếp, dòng nhắc giữ máy thức,
// không dừng agent vì vượt mục tiêu, tổng kết lô, chạy lại sau khi bị ngắt.
// Mỗi điểm có hàm kiểm trả danh sách thiếu sót: chạy trên tệp thật (phải rỗng) và trên bản đã bị phá một ý (phải đỏ
// đúng chỗ). Các lệnh trong văn bản được lấy ra và chạy thật trên lô tạm; dữ liệu cố định, không mạng, không đồng hồ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { readExtraMetrics, readMetrics } from '../lib/tickets/index.mjs';
import { readSplit, readMainWithSplits } from '../lib/check/tep-tach.mjs';

const ctx = createContext(PACKAGE_ROOT);
const fm = parseFrontmatter(ctx.read('commands/begin.md'));
assert.ok(fm.ok, fm.error);
const TEXT = readMainWithSplits(ctx);
const MEASURE_HEADING = 'Số đo của lô, chờ, tạm dừng và phát hiện treo';
// Vòng kiểm treo, tạm dừng và chạy lại sau khi bị ngắt nằm ở hai tệp tách (lời chính chỉ giữ câu dẫn): tệp treo và
// tạm dừng có hai mục `## `, tệp chạy lại là cả tệp.
const SPLIT = readSplit(ctx);
const TREO_TAM_DUNG = SPLIT.treoTamDung;
const CHAY_LAI = SPLIT.chayLai;

/** Phần thân từ tiêu đề `## <đầu>` tới tiêu đề `## ` kế tiếp (tiêu đề `### ` thuộc về phần này). */
function section(text, heading) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Phần thân của tiêu đề con `### <đầu>` tới tiêu đề `##`/`###` kế tiếp. */
function subsection(text, heading) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`### ${heading}`));
  assert.ok(start !== -1, `thiếu mục "### ${heading}"`);
  const end = lines.findIndex((l, i) => i > start && /^#{2,3} /.test(l));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Mục đánh số `n. ` của một phần (từ đầu mục tới mục đánh số kế tiếp ở cột đầu). */
function item(text, n) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`${n}. `));
  assert.ok(start !== -1, `thiếu mục ${n}`);
  const end = lines.findIndex((l, i) => i > start && /^\d+\. /.test(l));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Điểm còn thiếu: nhãn của các điểm có mẫu không khớp. */
const lacking = (text, points) => points.filter((p) => !p.tests.every((re) => re.test(text))).map((p) => p.label);

/** Phá một ý: thay `from` bằng `to`; báo lỗi nếu không có gì để thay. */
function broken(text, from, to = '') {
  assert.ok(text.includes(from), `không có "${from}" để phá`);
  return text.split(from).join(to);
}

/** Kiểm hàm kiểm: bản thật không thiếu gì, bản bị phá thiếu đúng điểm có nhãn đó. */
function assertDetects(text, points, breaks) {
  assert.deepEqual(lacking(text, points), []);
  for (const [label, from, to] of breaks) assert.ok(lacking(broken(text, from, to), points).includes(label), `phá "${from}" mà không báo thiếu: ${label}`);
}

/** Lệnh trong khối ``` của văn bản, khớp mẫu; phải có đúng một. */
function fencedCommand(text, re) {
  const found = [...text.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1].trim()).filter((c) => re.test(c));
  assert.equal(found.length, 1, `mong đúng một khối lệnh khớp ${re}, được ${found.length}`);
  return found[0];
}

/** Các lần gọi `tf-lo.mjs" ghi …` (tới hết dòng hoặc dấu backtick) kèm cờ và trạng thái. */
function ghiCalls(text) {
  return [...text.matchAll(/tf-lo\.mjs"\s+ghi(\s[^`\n]*)/g)].map((m) => ({
    line: m[1],
    flags: [...m[1].matchAll(/(?<![\w-])--[a-z][a-z-]*/g)].map((x) => x[0]),
    status: /--trang-thai\s+([a-z-]+)/.exec(m[1])?.[1],
  }));
}

// ---------- Hạ tầng chạy lệnh của tài liệu trên lô tạm ----------

const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

/** Thay chỗ giữ chỗ trong lệnh của tài liệu bằng giá trị thật. */
function fill(cmd, map = {}) {
  let out = cmd.replaceAll('${CLAUDE_PLUGIN_ROOT}', PACKAGE_ROOT);
  for (const [k, v] of Object.entries(map)) out = out.replaceAll(k, v);
  return out;
}

function run(cmd, cwd) {
  const r = spawnSync('sh', ['-c', cmd], { cwd, env: cleanEnv(), encoding: 'utf8' });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, out: `${r.stdout}${r.stderr}`.trim() };
}

const TICKET = '# 01: Mẫu\n\n**What to build:** việc\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n- [ ] tiêu chí một\n';

/** Lô tạm có một ticket; trả về thư mục lô và đường dẫn tệp ticket. Không có tệp cấu hình nên mọi ngưỡng là mặc định. */
function lot(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-so-do-treo-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const issues = path.join(dir, 'issues');
  fs.mkdirSync(issues);
  const file = path.join(issues, '01-mau.md');
  fs.writeFileSync(file, TICKET);
  return { dir, issues, file };
}

// Mục số đo của lời chính cộng nội dung hai tệp tách: các ý và lệnh của vòng treo, tạm dừng, chạy lại vẫn được canh.
const MEASURE = [section(TEXT, MEASURE_HEADING), TREO_TAM_DUNG, CHAY_LAI].join('\n');

// ---------- Tiêu chí 1: mốc lô, thời gian lượt kiểm đầy đủ, chờ, tạm dừng và treo của ticket ----------

const BATCH_MARKS = [
  { label: 'mốc bắt đầu lô ghi ở cuối bước 1 bằng bat-dau-phien', tests: [/Bắt đầu phiên và mốc bắt đầu lô: gọi ở cuối bước 1 \(mục 7\)/, /bat-dau-phien "<lô>"/, /ở MỌI lần chạy lệnh này/] },
  { label: 'chạy lại lô đã có mốc bắt đầu thì giữ mốc cũ, tổng thời gian lô gồm cả khoảng bị ngắt', tests: [/GIỮ mốc cũ, không ghi lại/, /gồm cả khoảng lô bị ngắt/] },
  { label: 'mốc gộp ticket cuối ghi sau mỗi lần gộp bằng gop-cuoi, thay mốc cũ', tests: [/Mốc gộp ticket cuối: mỗi lần một ticket gộp vào nhánh lô xong/, /gop-cuoi "<lô>"/, /mỗi lần thay mốc cũ/] },
  { label: 'thời gian từng lượt kiểm đầy đủ ghi bằng bat-dau-kiem và ket-thuc-kiem, kể cả lượt đỏ', tests: [/Thời gian từng lượt kiểm đầy đủ/, /bat-dau-kiem "<lô>"/, /ket-thuc-kiem "<lô>" --ket-qua <xanh\|do>/, /kể cả lượt đỏ/] },
  { label: 'thời gian lượt kiểm đầy đủ không vào ticket nào', tests: [/không vào thời gian làm của ticket nào/] },
];

const TICKET_MEASURES = [
  { label: 'chờ, tạm dừng và treo ghi riêng, không cộng vào thời gian làm và không nằm trong chặng nào', tests: [/ghi RIÊNG, KHÔNG cộng vào thời gian làm/, /không nằm trong chặng nào/, /mỗi giây chỉ được tính vào một loại/] },
  { label: 'thời gian chờ gồm chờ review, chờ gộp vì nhánh lô đang bận, và khoảng treo', tests: [/Chờ review: từ lúc agent thực hiện/, /Chờ gộp: từ lúc review từng ticket ĐẠT/, /nhánh lô đang bận \(thư mục lô chưa sạch hay đang gộp ticket khác\)/, /Khoảng treo đã phát hiện/] },
  { label: 'khoảng chờ không tính vào chặng nào và không đếm hai lần', tests: [/không được tính vào chặng nào/, /không bị đếm hai lần/] },
  { label: 'chờ ghi bằng mo-cho và dong-cho, cộng dồn', tests: [/mo-cho "<lô>" --ticket <NN>/, /dong-cho "<lô>" --ticket <NN>/, /cộng dồn qua mọi lần làm lại/] },
  { label: 'sự cố treo ghi bằng ghi-treo kèm silentSeconds, không phải lần trượt', tests: [/ghi-treo "<lô>" --ticket <NN> --giay <silentSeconds>/, /không phải lần trượt/, /MỘT sự cố/] },
  { label: 'khoảng lặng của treo không nằm trong chặng: đóng chặng tại hoạt động gần nhất rồi mở lại', tests: [/dong-chang "<lô>" --ticket <NN> --chang <chặng-đang-mở> --gio <hoạt-động-gần-nhất>/, /mở lại chặng đó bằng `mo-chang`/] },
];

test('lệnh mô tả ghi bắt đầu phiên, mốc gộp ticket cuối và thời gian từng lượt kiểm đầy đủ bằng công cụ đọc lô', () => {
  assertDetects(MEASURE, BATCH_MARKS, [
    ['mốc bắt đầu lô ghi ở cuối bước 1 bằng bat-dau-phien', 'bat-dau-phien "<lô>"', 'ghi-mốc "<lô>"'],
    ['chạy lại lô đã có mốc bắt đầu thì giữ mốc cũ, tổng thời gian lô gồm cả khoảng bị ngắt', 'GIỮ mốc cũ, không ghi lại', 'ghi lại mốc'],
    ['mốc gộp ticket cuối ghi sau mỗi lần gộp bằng gop-cuoi, thay mốc cũ', 'gop-cuoi "<lô>"', ''],
    ['thời gian từng lượt kiểm đầy đủ ghi bằng bat-dau-kiem và ket-thuc-kiem, kể cả lượt đỏ', 'kể cả lượt đỏ', ''],
    ['thời gian lượt kiểm đầy đủ không vào ticket nào', 'không vào thời gian làm của ticket nào', 'vào thời gian làm của ticket'],
  ]);
  // Bước 5 mục 4 và 5 và bước 1 nhắc đúng việc ghi mốc ở đúng chỗ.
  assert.match(item(section(TEXT, 'Bước 5'), 1), /`gop-cuoi`/);
  assert.match(item(section(TEXT, 'Bước 5'), 3), /`bat-dau-kiem`[^\n]*`ket-thuc-kiem --ket-qua <xanh\|do>`/);
  assert.match(item(section(TEXT, 'Bước 1'), 7), /bắt đầu phiên bằng công cụ đọc lô/);
  assert.match(item(section(TEXT, 'Bước 1'), 7), /`bat-dau-phien`/);
});

test('lệnh mô tả ghi thời gian chờ, thời gian tạm dừng và sự cố treo của ticket, riêng khỏi thời gian làm', () => {
  assertDetects(MEASURE, TICKET_MEASURES, [
    ['chờ, tạm dừng và treo ghi riêng, không cộng vào thời gian làm và không nằm trong chặng nào', 'ghi RIÊNG, KHÔNG cộng vào thời gian làm', 'cộng vào thời gian làm'],
    ['thời gian chờ gồm chờ review, chờ gộp vì nhánh lô đang bận, và khoảng treo', 'Khoảng treo đã phát hiện', 'Khoảng khác'],
    ['khoảng chờ không tính vào chặng nào và không đếm hai lần', 'không bị đếm hai lần', 'có thể đếm hai lần'],
    ['chờ ghi bằng mo-cho và dong-cho, cộng dồn', 'dong-cho "<lô>" --ticket <NN>', 'dong-cho'],
    ['sự cố treo ghi bằng ghi-treo kèm silentSeconds, không phải lần trượt', '--giay <silentSeconds>', '--giay <giây>'],
    ['khoảng lặng của treo không nằm trong chặng: đóng chặng tại hoạt động gần nhất rồi mở lại', 'mở lại chặng đó bằng `mo-chang`', 'để chặng chạy tiếp'],
  ]);
  // Số đo nằm trên đĩa nên không còn bảng ghi chú thời gian của ticket trong đầu người điều phối.
  const measuring = section(TEXT, 'Đo thời gian và loại lý do trượt');
  assert.match(measuring, /không giữ bảng ghi chú thời gian hay danh sách lý do trượt trong đầu/);
  assert.ok(!/bảng ghi chú (riêng )?(cho|theo) ticket|bảng ghi chú của ticket/.test(TEXT), 'còn bảng ghi chú theo ticket');
  // Lệnh ghi đạt và hỏng không còn tham số chờ, tạm dừng, treo (công cụ lấy từ tệp số đo); lệnh ghi dở dang cũng không có.
  for (const c of ghiCalls(TEXT)) {
    for (const f of ['--tg-cho', '--tg-tam-dung', '--treo']) assert.ok(!c.flags.includes(f), `lệnh ghi ${c.status} còn ${f}`);
  }
  // Công cụ tự lấy chờ, tạm dừng, sự cố treo, gián đoạn từ tệp số đo ở lần ghi cuối.
  assert.match(section(TEXT, 'Đo thời gian và loại lý do trượt'), /công cụ tự lấy số giây các chặng, thời gian chờ, tạm dừng, sự cố treo, gián đoạn và các lần trượt kèm lý do từ tệp số đo/);
});

/** Mọi dòng lệnh `node "${CLAUDE_PLUGIN_ROOT}/…"` của một phần văn bản (khối ``` hay giữa dòng giữa hai dấu backtick), không trùng. */
function commandsOf(text) {
  const all = [...text.matchAll(/(?:```[^\n]*\n([\s\S]*?)```|`(node "\$\{CLAUDE_PLUGIN_ROOT\}[^`]*)`)/g)].flatMap((m) => (m[1] ?? m[2]).split('\n')).map((l) => l.trim());
  return [...new Set(all.filter((l) => l.startsWith('node "${CLAUDE_PLUGIN_ROOT}')))];
}

/** Đúng một lệnh của phần văn bản khớp mẫu. */
function commandOf(text, re) {
  const found = commandsOf(text).filter((l) => re.test(l));
  assert.equal(found.length, 1, `mong đúng một lệnh khớp ${re}, được ${found.length}`);
  return found[0];
}

test('các lệnh mốc lô, chờ, tạm dừng, treo và lệnh ghi của tài liệu chạy thật với giờ cố định: số đo ghi đúng và không vào tổng làm (chạy CLI trên lô tạm)', (t) => {
  const { dir, issues, file } = lot(t);
  const base = { '<lô>': issues, '<NN>': '01', '<gốc>': dir, '<mã-commit>': 'abc1234', '<số,số>': '1' };
  const measuring = section(TEXT, 'Đo thời gian và loại lý do trượt');
  /** Chạy lệnh của văn bản (đã điền chỗ giữ chỗ) với giờ cố định `gio`. */
  const ok = (cmd, gio) => {
    const full = `${fill(cmd, base)}${gio === undefined ? '' : ` --gio ${gio}`}`;
    const r = run(full, dir);
    assert.equal(r.status, 0, `${full}\n${r.out}`);
    return r;
  };
  const startSession = commandOf(MEASURE, /bat-dau-phien "<lô>"/);
  const lastMerge = commandOf(MEASURE, /gop-cuoi "<lô>"/);
  const startCheck = commandOf(MEASURE, /bat-dau-kiem "<lô>"/);
  const endCheck = commandOf(MEASURE, /ket-thuc-kiem "<lô>"/);
  const openWait = commandOf(MEASURE, / mo-cho "<lô>"/);
  const closeWait = commandOf(MEASURE, / dong-cho "<lô>"/);
  const hang = commandOf(MEASURE, /ghi-treo "<lô>"/).replace('<silentSeconds>', '700');
  const pause = commandOf(MEASURE, / tam-dung "<lô>"/);
  const resume = commandOf(MEASURE, / chay-tiep "<lô>"/);
  const openPhase = (chang) => commandOf(measuring, / mo-chang "<lô>"/).replace('<chặng>', chang);
  const closePhase = (chang) => commandOf(measuring, / dong-chang "<lô>"/).replace('<chặng>', chang);

  // Bắt đầu phiên ghi mốc bắt đầu lô (1000); gọi lại thì giữ mốc cũ.
  ok(startSession, 1000);
  ok(startSession, 1005);
  assert.equal(JSON.parse(fs.readFileSync(path.join(issues, 'moc-lo.json'), 'utf8')).startedAt, 1000);
  // Chặng thực hiện 1000 -> 1100, tạm dừng 1100 -> 1160 (đóng chặng khi tạm dừng, mở lại khi chạy tiếp), tiếp tục tới 1560.
  ok(openPhase('thuc-hien'), 1000);
  ok(pause, 1100);
  ok(closePhase('thuc-hien'), 1100);
  ok(resume, 1160);
  ok(openPhase('thuc-hien'), 1160);
  ok(closePhase('thuc-hien'), 1560);
  // Chờ review 1560 -> 1650, review 1650 -> 1670, một sự cố treo 700 giây, gộp 1670 -> 1675.
  ok(openWait, 1560);
  ok(closeWait, 1650);
  ok(openPhase('review'), 1650);
  ok(closePhase('review'), 1670);
  ok(hang);
  ok(openPhase('gop'), 1670);
  ok(closePhase('gop'), 1675);
  ok(lastMerge, 1675);
  // Hai lượt kiểm đầy đủ: một đỏ (120 giây), một xanh (95 giây).
  ok(startCheck, 1675);
  ok(endCheck.replace('<xanh|do>', 'do'), 1795);
  ok(startCheck, 1800);
  ok(endCheck.replace('<xanh|do>', 'xanh'), 1895);

  // Lệnh ghi đạt của tài liệu: không truyền số đo nào, công cụ lấy hết từ tệp số đo.
  const dat = ghiCalls(TEXT).find((c) => c.status === 'dat').line.replace('<số lần đã sửa>', '0').replace(/<[^>]+>/g, 'x');
  const args = [...dat.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
  args[0] = file;
  // Tổng làm 525 dưới mục tiêu mặc định mới (600): đặt mục tiêu 420 để kiểm dòng vượt mục tiêu.
  args.push('--muc-tieu', '420');
  const r = spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs'), 'ghi', ...args], { encoding: 'utf8', env: cleanEnv() });
  assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
  const written = fs.readFileSync(file, 'utf8');
  const extra = readExtraMetrics(written);
  assert.equal(extra.waitSeconds, 90);
  assert.equal(extra.pausedSeconds, 60);
  assert.deepEqual(extra.hangs, { count: 1, seconds: 700 });
  // Tổng làm chỉ là các chặng (100 + 400 + 20 + 5 = 525), không cộng chờ, tạm dừng, treo.
  const m = readMetrics(written);
  assert.equal(m.timing?.implement, 500);
  assert.equal(m.timing?.review, 20);
  assert.equal(m.timing?.merge, 5);
  assert.equal(m.timing?.total, 525);
  // Vượt mục tiêu (420 giây, truyền ở trên) do công cụ tự ghi, kèm chặng dài nhất.
  assert.equal(extra.overTarget?.phase, 'implement');

  // Tổng hợp lô thấy mốc (1675 - 1000), hai lượt kiểm đầy đủ (215 giây, tách khỏi phần làm), chờ và tạm dừng của ticket.
  const th = run(fill('node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" tong-hop "<lô>" --json', base), dir);
  assert.equal(th.status, 0, th.out);
  const { batch } = JSON.parse(th.stdout);
  assert.equal(batch.batchSeconds, 675);
  assert.equal(batch.fullCheckSeconds, 215);
  assert.equal(batch.workSeconds, 525);
  assert.equal(batch.waitSeconds, 90);
  assert.equal(batch.pausedSeconds, 60);
});

// ---------- Tiêu chí 2: vòng kiểm treo ----------

const HANG_LOOP = [
  { label: 'chu kỳ bằng ngưỡng im lặng silenceThresholdSeconds', tests: [/Chu kỳ: bằng ngưỡng im lặng `silenceThresholdSeconds` của cấu hình \(mặc định 600 giây\)/, /ít nhất mỗi `silenceThresholdSeconds` giây khi còn agent chạy/, /mỗi khi nhận thông báo từ agent, mỗi lần tỉnh dậy/] },
  { label: 'nguồn hoạt động gần nhất: lượt mới của agent hoặc đầu ra mới của lệnh nó đang chạy (mtime tệp đầu ra nền)', tests: [/lượt mới của agent/, /lệnh nó đang chạy sinh đầu ra mới/, /tệp ghi đầu ra nền của agent đổi `mtime`/, /lấy thời điểm muộn hơn của hai nguồn/] },
  { label: 'hỏi công cụ đọc lô bằng tf-lo treo với --bay-gio và --agent', tests: [/tf-lo\.mjs" treo "<lô>" --bay-gio <epoch-bây-giờ> --agent "<tên>=<hoạt-động-gần-nhất>\[,<đã-hỏi-lúc>\]"/, /khoá `ask`/, /thoát 0 kể cả khi không agent nào cần hỏi/i] },
  { label: 'gửi agent đó MỘT tin hỏi tình trạng bằng công cụ nhắn tin và ghi thời điểm hỏi', tests: [/MỘT tin hỏi tình trạng bằng công cụ nhắn tin \(SendMessage/, /ghi thời điểm gửi làm `<đã-hỏi-lúc>`/] },
  { label: 'hỏi lại đúng một lần cho mỗi lần im lặng; hoạt động mới rồi lại im lặng thì hỏi lại', tests: [/Hỏi lại đúng một lần cho mỗi lần im lặng/, /công cụ không đưa agent vào `ask` nữa, nên không hỏi lần hai/, /có hoạt động mới rồi lại im lặng quá ngưỡng thì là một lần im lặng mới và hỏi lại/] },
  { label: 'không dừng và không thay agent vì treo', tests: [/KHÔNG dừng và KHÔNG thay agent vì treo/, /người điều phối không tự dừng hay giao agent khác/] },
  { label: 'ghi sự cố treo vào ticket của agent', tests: [/Ghi sự cố treo vào ticket của agent đó/, /ghi MỘT sự cố, kèm `silentSeconds`/] },
  { label: 'agent chờ lệnh dài còn sinh đầu ra không bị coi là treo', tests: [/lệnh còn sinh đầu ra thì không bị coi là treo/] },
  { label: 'không kiểm treo trong lúc tạm dừng', tests: [/Không kiểm treo trong lúc tạm dừng/] },
];

test('lệnh mô tả vòng kiểm treo: chu kỳ, nguồn thời điểm hoạt động gần nhất, hỏi công cụ đọc lô, hỏi lại đúng một lần mỗi lần im lặng, không dừng và không thay agent', () => {
  const s = section(TREO_TAM_DUNG, 'Vòng kiểm treo');
  assertDetects(s, HANG_LOOP, [
    ['chu kỳ bằng ngưỡng im lặng silenceThresholdSeconds', 'ít nhất mỗi `silenceThresholdSeconds` giây', 'ít nhất mỗi giờ'],
    ['nguồn hoạt động gần nhất: lượt mới của agent hoặc đầu ra mới của lệnh nó đang chạy (mtime tệp đầu ra nền)', 'tệp ghi đầu ra nền của agent đổi `mtime`', 'tệp nhật ký'],
    ['hỏi công cụ đọc lô bằng tf-lo treo với --bay-gio và --agent', '--bay-gio <epoch-bây-giờ>', ''],
    ['gửi agent đó MỘT tin hỏi tình trạng bằng công cụ nhắn tin và ghi thời điểm hỏi', 'MỘT tin hỏi tình trạng', 'tin hỏi tình trạng'],
    ['hỏi lại đúng một lần cho mỗi lần im lặng; hoạt động mới rồi lại im lặng thì hỏi lại', 'Hỏi lại đúng một lần cho mỗi lần im lặng', 'Hỏi lại mỗi chu kỳ'],
    ['không dừng và không thay agent vì treo', 'KHÔNG dừng và KHÔNG thay agent vì treo', 'dừng agent vì treo'],
    ['ghi sự cố treo vào ticket của agent', 'ghi MỘT sự cố, kèm `silentSeconds`', 'ghi gì đó'],
    ['không kiểm treo trong lúc tạm dừng', 'Không kiểm treo trong lúc tạm dừng', ''],
  ]);
  // Vòng điều phối (bước 3 mục 7) gọi vòng kiểm treo và nhắc không dừng, không thay agent.
  const loop = item(section(TEXT, 'Bước 3'), 7);
  assert.match(loop, /vòng kiểm treo theo chu kỳ bằng ngưỡng im lặng/);
  assert.match(loop, /hỏi công cụ đọc lô agent nào cần hỏi lại/);
  assert.match(loop, /không dừng và không thay agent/);
});

test('lệnh treo của tài liệu chạy thật: chỉ agent im lặng quá ngưỡng chưa được hỏi trong lần im lặng này mới vào ask (chạy CLI trên lô tạm)', (t) => {
  const { dir, issues } = lot(t);
  const cmd = fencedCommand(section(TREO_TAM_DUNG, 'Vòng kiểm treo'), /tf-lo\.mjs" treo "<lô>"/);
  // Phần trước --agent là phần cố định của lệnh; các --agent ghép theo dữ liệu mẫu (không dùng tên giữ chỗ).
  const head = cmd.slice(0, cmd.indexOf(' --agent'));
  assert.match(head, /--bay-gio <epoch-bây-giờ>$/);
  assert.ok(cmd.includes('--json'));
  const agents = [
    'ticket-01=1000', // im lặng 1300 > 600, chưa hỏi: hỏi
    'ticket-02=1900', // im lặng 400: chưa quá ngưỡng
    'ticket-03=1000,1100', // đã hỏi sau hoạt động gần nhất: không hỏi lần hai
    'ticket-04=1600,1100', // có hoạt động mới sau lần hỏi, rồi im lặng 700 > 600: hỏi lại
    'review-05=1700', // im lặng đúng 600: không quá ngưỡng
  ];
  const full = `${fill(head, { '<lô>': issues, '<epoch-bây-giờ>': '2300' })} ${agents.map((a) => `--agent "${a}"`).join(' ')} --json`;
  const r = run(full, dir);
  assert.equal(r.status, 0, r.out);
  const res = JSON.parse(r.stdout);
  assert.equal(res.thresholdSeconds, 600);
  assert.deepEqual(res.ask.map((a) => [a.name, a.silentSeconds]), [['ticket-01', 1300], ['ticket-04', 700]]);
  // Không agent nào cần hỏi vẫn thoát 0 (như tài liệu nói).
  const none = run(`${fill(head, { '<lô>': issues, '<epoch-bây-giờ>': '1100' })} --agent "ticket-01=1000" --json`, dir);
  assert.equal(none.status, 0, none.out);
  assert.deepEqual(JSON.parse(none.stdout).ask, []);
});

// ---------- Tiêu chí 3: tạm dừng và chạy tiếp ----------

const PAUSE = [
  { label: 'bảo tạm dừng: công cụ ghi mốc tạm dừng', tests: [/Người dùng bảo tạm dừng: chạy `node "\$\{CLAUDE_PLUGIN_ROOT\}\/bin\/tf-lo\.mjs" tam-dung "<lô>"` để công cụ ghi mốc tạm dừng/] },
  { label: 'cho chạy tiếp: công cụ ghi mốc tiếp tục, khoảng = tiếp tục trừ tạm dừng', tests: [/Người dùng cho chạy tiếp: chạy `node "\$\{CLAUDE_PLUGIN_ROOT\}\/bin\/tf-lo\.mjs" chay-tiep "<lô>"`/, /từ mốc tạm dừng tới mốc chạy tiếp, do công cụ tính/] },
  { label: 'công cụ cộng khoảng vào thời gian tạm dừng của MỌI ticket đang chạy lúc đó, không cộng ticket đã xong hay chưa giao', tests: [/thời gian tạm dừng của MỌI ticket đang chạy lúc tạm dừng/, /không cộng cho ticket đã `dat`, `hong`, `bi-chan` hay chưa giao/] },
  { label: 'tổng tạm dừng cộng dồn do công cụ cộng, không truyền tham số', tests: [/Cộng dồn nếu tạm dừng nhiều lần; công cụ cộng/] },
  { label: 'khoảng tạm dừng không vào thời gian làm: đóng chặng đang mở rồi mở lại', tests: [/Khoảng đó KHÔNG vào thời gian làm/, /đóng chặng đang mở của từng ticket trong danh sách đó bằng `dong-chang`/, /mở lại các chặng đó bằng `mo-chang`/] },
  { label: 'chạy tiếp thì đặt lại hoạt động gần nhất của agent để không hỏi lại nhầm', tests: [/đặt lại thời điểm hoạt động gần nhất của mọi agent đang chạy bằng giờ lúc chạy tiếp/, /không bị đo thành im lặng/] },
  { label: 'trong lúc tạm dừng không giao ticket mới, không tự dừng agent', tests: [/không nhận ticket mới \(không chạy lệnh nhận ticket\) và không chạy vòng kiểm treo/, /agent đang chạy không bị gói tự dừng/] },
];

test('lệnh mô tả cách xử lý khi người dùng tạm dừng và cho chạy tiếp, và khoảng đó không vào thời gian làm của ticket', () => {
  const s = section(TREO_TAM_DUNG, 'Tạm dừng theo yêu cầu');
  assertDetects(s, PAUSE, [
    ['bảo tạm dừng: công cụ ghi mốc tạm dừng', 'để công cụ ghi mốc tạm dừng', 'nhớ lời người dùng'],
    ['cho chạy tiếp: công cụ ghi mốc tiếp tục, khoảng = tiếp tục trừ tạm dừng', 'từ mốc tạm dừng tới mốc chạy tiếp, do công cụ tính', 'mốc tạm dừng'],
    ['công cụ cộng khoảng vào thời gian tạm dừng của MỌI ticket đang chạy lúc đó, không cộng ticket đã xong hay chưa giao', 'MỌI ticket đang chạy lúc tạm dừng', 'ticket đầu tiên'],
    ['tổng tạm dừng cộng dồn do công cụ cộng, không truyền tham số', 'công cụ cộng.', 'người điều phối cộng.'],
    ['khoảng tạm dừng không vào thời gian làm: đóng chặng đang mở rồi mở lại', 'mở lại các chặng đó bằng `mo-chang`', 'để các chặng chạy tiếp'],
    ['chạy tiếp thì đặt lại hoạt động gần nhất của agent để không hỏi lại nhầm', 'đặt lại thời điểm hoạt động gần nhất của mọi agent đang chạy', 'giữ thời điểm hoạt động cũ'],
    ['trong lúc tạm dừng không giao ticket mới, không tự dừng agent', 'agent đang chạy không bị gói tự dừng', 'agent đang chạy bị dừng'],
  ]);
  // Bước 3 mục 7 chuyển tới xử lý tạm dừng; khoảng tạm dừng không vào chờ của chặng khác (mỗi giây một loại).
  assert.match(item(section(TEXT, 'Bước 3'), 7), /Người dùng bảo tạm dừng hay cho chạy tiếp thì xử lý như mục "Tạm dừng theo yêu cầu"/);
  assert.match(s, /mỗi giây chỉ được tính vào một loại/);
});

// ---------- Tiêu chí 4: nhắc giữ máy thức, không dừng agent vì vượt mục tiêu, tổng kết ----------

const KEEP_AWAKE = [
  { label: 'in đúng một dòng nhắc giữ máy thức', tests: [/In đúng MỘT dòng: "Lô có thể chạy lâu: hãy giữ máy thức/] },
  { label: 'gói không tự đổi cài đặt máy', tests: [/ticket-flow không tự đổi cài đặt máy/, /Gói không tự đổi cài đặt nguồn hay giấc ngủ của máy/] },
];

const OVER_TARGET = [
  { label: 'không agent nào bị dừng vì vượt mục tiêu', tests: [/\*\*Không agent nào bị dừng vì vượt mục tiêu\.\*\*/, /không dừng, không hối, không thay agent vì vượt mục tiêu/] },
  { label: 'dòng vượt mục tiêu do công cụ tự ghi', tests: [/dòng "vượt mục tiêu" do `tf-lo ghi` tự ghi/, /Người điều phối không tự tính và không tự ghi dòng đó/] },
];

const SUMMARY = [
  { label: 'đọc phần tổng hợp lô bằng tong-hop --json (khoá batch, marks)', tests: [/tf-lo\.mjs" tong-hop "<lô>" --json/, /khoá `batch`/, /`marks`/] },
  { label: 'nêu tổng thời gian lô, phần làm, chờ, tạm dừng', tests: [/tổng thời gian lô \(`batchSeconds`/, /phần làm \(`workSeconds`\)/, /phần chờ \(`waitSeconds`\)/, /phần tạm dừng \(`pausedSeconds`\)/] },
  { label: 'nêu thời gian lượt kiểm đầy đủ tách riêng', tests: [/thời gian các lượt kiểm đầy đủ \(`fullCheckSeconds`, tách riêng, không vào ticket nào\)/] },
  { label: 'nêu các ticket vượt mục tiêu kèm chặng dài nhất', tests: [/`overTargetCount` và từng mục của `overTarget`/, /chặng dài nhất `phase` và `seconds`/] },
  { label: 'null ghi "không có", không đọc thành 0; không đọc được thì nhờ /ticket-flow:review', tests: [/`null` ghi "không có", không đọc thành 0/, /chạy `\/ticket-flow:review <thư mục lô>`, không đoán số/] },
  { label: 'nói rõ vượt mục tiêu chỉ là dữ liệu soi', tests: [/vượt mục tiêu chỉ là dữ liệu để soi, không agent nào bị dừng vì nó/] },
];

test('lệnh có dòng nhắc giữ máy thức ở bước đầu và nói gói không tự đổi cài đặt máy', () => {
  const s1 = item(section(TEXT, 'Bước 1'), 7);
  assertDetects(s1, KEEP_AWAKE, [
    ['in đúng một dòng nhắc giữ máy thức', 'In đúng MỘT dòng: "Lô có thể chạy lâu: hãy giữ máy thức', 'Nói: "Lô có thể chạy lâu'],
    ['gói không tự đổi cài đặt máy', 'ticket-flow không tự đổi cài đặt máy', 'ticket-flow đổi cài đặt máy'],
  ]);
  // Dòng nhắc đứng trong bước đầu (bước 1) và đứng trước khi giao ticket đầu tiên (bước 3).
  assert.ok(TEXT.indexOf('hãy giữ máy thức') < TEXT.indexOf('## Bước 2:'), 'dòng nhắc phải ở bước 1');
});

test('lệnh nói rõ không dừng agent vì vượt mục tiêu: dòng vượt mục tiêu do công cụ tự ghi, chỉ là dữ liệu soi', (t) => {
  assertDetects(MEASURE, OVER_TARGET, [
    ['không agent nào bị dừng vì vượt mục tiêu', 'không dừng, không hối, không thay agent vì vượt mục tiêu', 'dừng agent vượt mục tiêu'],
    ['dòng vượt mục tiêu do công cụ tự ghi', 'Người điều phối không tự tính và không tự ghi dòng đó', 'Người điều phối ghi dòng đó'],
  ]);
  // Không lệnh ghi nào của tài liệu truyền cờ mục tiêu: công cụ tự lấy mục tiêu từ cấu hình.
  for (const c of ghiCalls(TEXT)) assert.ok(!c.flags.includes('--muc-tieu'), `lệnh ghi ${c.status} không được tự truyền --muc-tieu`);
  // Công cụ tự ghi dòng vượt mục tiêu khi tổng làm lớn hơn mục tiêu mặc định (600).
  const { dir, issues, file } = lot(t);
  const cli = `node "${path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs')}"`;
  for (const [cmd, gio] of [['mo-chang', 1000], ['dong-chang', 1700]]) {
    const w = run(`${cli} ${cmd} "${issues}" --ticket 1 --chang thuc-hien --gio ${gio}`, dir);
    assert.equal(w.status, 0, w.out);
  }
  const r = run(`${cli} ghi "${file}" --trang-thai dat --tich-het`, dir);
  assert.equal(r.status, 0, r.out);
  assert.equal(readExtraMetrics(fs.readFileSync(file, 'utf8')).overTarget?.seconds, 700);
});

test('phần tổng kết lô nêu tổng thời gian lô, phần làm, chờ, tạm dừng và các ticket vượt mục tiêu; các khoá nêu tên có thật trong đầu ra của công cụ', (t) => {
  const s8 = item(section(TEXT, 'Bước 8'), 3);
  assertDetects(s8, SUMMARY, [
    ['đọc phần tổng hợp lô bằng tong-hop --json (khoá batch, marks)', 'khoá `batch`', 'khoá `lo`'],
    ['nêu tổng thời gian lô, phần làm, chờ, tạm dừng', 'phần tạm dừng (`pausedSeconds`)', ''],
    ['nêu thời gian lượt kiểm đầy đủ tách riêng', 'tách riêng, không vào ticket nào', ''],
    ['nêu các ticket vượt mục tiêu kèm chặng dài nhất', 'chặng dài nhất `phase` và `seconds`', ''],
    ['null ghi "không có", không đọc thành 0; không đọc được thì nhờ /ticket-flow:review', '`null` ghi "không có", không đọc thành 0', '`null` ghi 0'],
    ['nói rõ vượt mục tiêu chỉ là dữ liệu soi', 'không agent nào bị dừng vì nó', ''],
  ]);
  // Bước 8 vẫn kết bằng dòng bước tiếp theo.
  assert.match(section(TEXT, 'Bước 8'), /6\. Dòng cuối: `Bước tiếp theo: \/ticket-flow:review <thư mục lô>`/);

  // Mọi khoá viết trong mục này có thật trong đầu ra của `tong-hop --json` (kể cả khoá của từng ticket vượt mục tiêu).
  const { dir, issues, file } = lot(t);
  const cli = `node "${path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs')}"`;
  // Chặng thực hiện 1000 -> 1100 và 1110 -> 1610 (tạm dừng 10 giây ở giữa), chờ 30 giây, kiểm đầy đủ 40 giây xanh.
  for (const step of [
    'mo-chang "<lô>" --ticket 1 --chang thuc-hien --gio 1000',
    'tam-dung "<lô>" --gio 1100',
    'dong-chang "<lô>" --ticket 1 --chang thuc-hien --gio 1100',
    'chay-tiep "<lô>" --gio 1110',
    'mo-chang "<lô>" --ticket 1 --chang thuc-hien --gio 1110',
    'dong-chang "<lô>" --ticket 1 --chang thuc-hien --gio 1710',
    'mo-cho "<lô>" --ticket 1 --gio 1710',
    'dong-cho "<lô>" --ticket 1 --gio 1740',
    'bat-dau-lo "<lô>" --gio 1000',
    'gop-cuoi "<lô>" --gio 1800',
    'bat-dau-kiem "<lô>" --gio 1750',
    'ket-thuc-kiem "<lô>" --ket-qua xanh --gio 1790',
  ]) {
    const w = run(`${cli} ${step.replace('<lô>', issues)}`, dir);
    assert.equal(w.status, 0, `${step}\n${w.out}`);
  }
  const w = run(`${cli} ghi "${file}" --trang-thai dat --tich-het`, dir);
  assert.equal(w.status, 0, w.out);
  const r = run(fill('node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" tong-hop "<lô>" --json', { '<lô>': issues }), dir);
  assert.equal(r.status, 0, r.out);
  const out = JSON.parse(r.stdout);
  const mentioned = [...s8.matchAll(/`([A-Za-z]+Seconds|overTargetCount|overTarget)`/g)].map((m) => m[1]);
  assert.ok(mentioned.length >= 6, `mong nêu đủ các khoá, được ${mentioned.join(',')}`);
  for (const k of new Set(mentioned)) assert.ok(k in out.batch, `khoá ${k} không có trong batch`);
  assert.ok('marks' in out, 'thiếu khoá marks');
  assert.equal(out.batch.batchSeconds, 800);
  assert.equal(out.batch.workSeconds, 700);
  assert.equal(out.batch.waitSeconds, 30);
  assert.equal(out.batch.pausedSeconds, 10);
  assert.equal(out.batch.fullCheckSeconds, 40);
  assert.equal(out.batch.overTargetCount, 1);
  for (const k of ['phase', 'seconds', 'total', 'target', 'number']) assert.ok(k in out.batch.overTarget[0], `mục overTarget thiếu ${k}`);
});

// ---------- Chạy lại sau khi bị ngắt, và giữ nguyên bố cục ----------

const RERUN = [
  { label: 'số đo nằm trong tệp số đo trên đĩa nên còn nguyên khi bị ngắt', tests: [/Số đo nằm trong tệp số đo trên đĩa, không nằm trong bộ nhớ của phiên, nên còn nguyên khi lô bị ngắt/] },
  { label: 'ticket không có sự kiện nào trong tệp số đo hiện "chưa có"; không bịa, không ghi 0', tests: [/Ticket không có sự kiện nào trong tệp số đo/, /hiện "chưa có"/, /không bịa, không ghi `0` thay cho "không biết"/] },
  { label: 'chế độ cuối lô: danh sách tài liệu đọc từ tệp số đo; chưa ghi thì nhờ người dùng hoặc hỏi lại agent, không đoán', tests: [/đọc lại từ tệp số đo/, /khoá `docs` là null/, /nhờ người dùng nêu, hoặc hỏi lại agent của ticket đã gộp/, /không đoán danh sách/] },
  { label: 'bắt đầu phiên đóng chặng dở và ghi gián đoạn; mốc bắt đầu lô đã có thì giữ', tests: [/`bat-dau-phien` ở bước 1 đóng các chặng, khoảng chờ, khoảng tạm dừng còn mở từ phiên trước/, /ghi khoảng bị ngắt là gián đoạn \(không tính vào chặng nào\)/, /mốc bắt đầu lô đã có thì giữ/] },
  { label: 'lần trượt của phiên trước không rõ lý do ghi lý do "không rõ (phiên trước bị ngắt)"', tests: [/ghi bằng `ghi-truot`/, /"không rõ \(phiên trước bị ngắt\)"/, /không bịa lý do/] },
];

test('lệnh nói rõ khi chạy lại lô sau bị ngắt: số đo còn nguyên, bắt đầu phiên đóng chặng dở và ghi gián đoạn, tài liệu cần cập nhật đọc lại từ tệp số đo, lần trượt không rõ lý do', () => {
  const s = CHAY_LAI;
  assertDetects(s, RERUN, [
    ['số đo nằm trong tệp số đo trên đĩa nên còn nguyên khi bị ngắt', 'nằm trong tệp số đo trên đĩa', 'nằm trong bộ nhớ'],
    ['ticket không có sự kiện nào trong tệp số đo hiện "chưa có"; không bịa, không ghi 0', 'không bịa, không ghi `0`', 'ghi `0`'],
    ['chế độ cuối lô: danh sách tài liệu đọc từ tệp số đo; chưa ghi thì nhờ người dùng hoặc hỏi lại agent, không đoán', 'không đoán danh sách', 'tự đoán danh sách'],
    ['bắt đầu phiên đóng chặng dở và ghi gián đoạn; mốc bắt đầu lô đã có thì giữ', 'ghi khoảng bị ngắt là gián đoạn', 'bỏ qua khoảng bị ngắt'],
    ['lần trượt của phiên trước không rõ lý do ghi lý do "không rõ (phiên trước bị ngắt)"', '"không rõ (phiên trước bị ngắt)"', '"không có lý do"'],
  ]);
  // Bước 3 mục 4 (ghi dat cho ticket đã gộp ở lần chạy bị ngắt) không có tham số thời gian: số đo là phần đã ghi trên đĩa, không ghi 0.
  const s3 = item(section(TEXT, 'Bước 3'), 4);
  assert.match(s3, /không có tham số thời gian/);
  assert.match(s3, /`--sua` bằng số lần trượt đã ghi/);
  assert.match(s3, /không bịa/);
  for (const f of ['`--tg-cho`', '`--tg-tam-dung`', '`--treo`', '`--truot`']) assert.ok(!s3.includes(f), `bước 3 mục 4 còn ${f}`);
});

test('bố cục lệnh giữ nguyên: tám bước đánh số liên tục, mục số đo mới đứng trước các bước và sau mục đo thời gian', () => {
  const heads = [...TEXT.matchAll(/^## (Bước \d+):/gm)].map((m) => m[1]);
  assert.deepEqual(heads, ['Bước 1', 'Bước 2', 'Bước 3', 'Bước 4', 'Bước 5', 'Bước 6', 'Bước 7', 'Bước 8']);
  const at = (h) => TEXT.indexOf(`## ${h}`);
  assert.ok(at('Đo thời gian và loại lý do trượt') < at(MEASURE_HEADING));
  assert.ok(at(MEASURE_HEADING) < at('Bước 1:'));
  // Hai tên công cụ của gói không đổi.
  assert.ok(TEXT.includes('node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs"'));
});
