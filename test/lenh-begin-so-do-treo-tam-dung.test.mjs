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

const ctx = createContext(PACKAGE_ROOT);
const fm = parseFrontmatter(ctx.read('commands/begin.md'));
assert.ok(fm.ok, fm.error);
const TEXT = fm.body;
const MEASURE_HEADING = 'Số đo của lô, chờ, tạm dừng và phát hiện treo';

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
  return [...text.matchAll(/tf-lo\.mjs"\s+ghi([^`\n]*)/g)].map((m) => ({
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

const MEASURE = section(TEXT, MEASURE_HEADING);

// ---------- Tiêu chí 1: mốc lô, thời gian lượt kiểm đầy đủ, chờ, tạm dừng và treo của ticket ----------

const BATCH_MARKS = [
  { label: 'mốc bắt đầu lô ghi ở cuối bước 1 bằng moc-lo --bat-dau', tests: [/Mốc bắt đầu lô: ghi ở cuối bước 1 \(mục 7\)/, /moc-lo "<lô>" --bat-dau <epoch-bắt-đầu>/] },
  { label: 'chạy lại lô đã có mốc bắt đầu thì giữ mốc cũ, đọc từ marks.startedAt', tests: [/`marks\.startedAt`/, /GIỮ mốc cũ, không ghi lại/, /gồm cả khoảng lô bị ngắt/] },
  { label: 'mốc gộp ticket cuối ghi sau mỗi lần gộp bằng --ket-thuc, thay mốc cũ', tests: [/Mốc gộp ticket cuối: mỗi lần một ticket gộp vào nhánh lô xong/, /moc-lo "<lô>" --ket-thuc <epoch-gộp-xong>/, /mỗi lần thay mốc cũ/] },
  { label: 'thời gian từng lượt kiểm đầy đủ ghi bằng --kiem-day-du, kể cả lượt đỏ', tests: [/Thời gian từng lượt kiểm đầy đủ/, /moc-lo "<lô>" --kiem-day-du "<giây>,<xanh\|do>"/, /kể cả lượt đỏ/] },
  { label: 'thời gian lượt kiểm đầy đủ không vào ticket nào', tests: [/không vào thời gian làm của ticket nào/] },
];

const TICKET_MEASURES = [
  { label: 'chờ và tạm dừng ghi riêng, không cộng vào thời gian làm', tests: [/ghi RIÊNG, KHÔNG cộng vào thời gian làm/] },
  { label: 'thời gian chờ gồm chờ review, chờ gộp vì lượt kiểm đang chạy hoặc nhánh lô đỏ, và khoảng treo', tests: [/Chờ review: từ lúc agent thực hiện/, /Chờ gộp: từ lúc review ĐẠT/, /đang có lượt kiểm đầy đủ chạy hoặc nhánh lô đang đỏ/, /Khoảng treo đã phát hiện/] },
  { label: 'khoảng chờ không tính vào chặng nào và không đếm hai lần', tests: [/không được tính vào chặng nào của `--tg-\*`/, /không bị đếm hai lần/] },
  { label: 'chờ ghi bằng --tg-cho', tests: [/`--tg-cho` là tổng các khoảng sau/] },
  { label: 'sự cố treo cộng 1 lần và silentSeconds vào --treo', tests: [/cộng `1` lần và `silentSeconds` vào ô treo/, /`--treo "<số-lần-treo>,<tổng-giây-treo>"`/, /`"0,0"` khi không treo lần nào/] },
  { label: 'bảng ghi chú theo ticket có cột chờ, tạm dừng, treo', tests: [/ba cột: chờ \(giây\), tạm dừng \(giây\) và treo/] },
];

test('lệnh mô tả ghi mốc bắt đầu, mốc gộp ticket cuối và thời gian từng lượt kiểm đầy đủ bằng công cụ đọc lô', () => {
  assertDetects(MEASURE, BATCH_MARKS, [
    ['mốc bắt đầu lô ghi ở cuối bước 1 bằng moc-lo --bat-dau', '--bat-dau <epoch-bắt-đầu>', ''],
    ['chạy lại lô đã có mốc bắt đầu thì giữ mốc cũ, đọc từ marks.startedAt', 'GIỮ mốc cũ, không ghi lại', 'ghi lại mốc'],
    ['mốc gộp ticket cuối ghi sau mỗi lần gộp bằng --ket-thuc, thay mốc cũ', '--ket-thuc <epoch-gộp-xong>', ''],
    ['thời gian từng lượt kiểm đầy đủ ghi bằng --kiem-day-du, kể cả lượt đỏ', 'kể cả lượt đỏ', ''],
    ['thời gian lượt kiểm đầy đủ không vào ticket nào', 'không vào thời gian làm của ticket nào', 'vào thời gian làm của ticket'],
  ]);
  // Bước 5 mục 4 và 5 và bước 1 nhắc đúng việc ghi mốc ở đúng chỗ.
  assert.match(item(section(TEXT, 'Bước 5'), 4), /moc-lo --ket-thuc/);
  assert.match(item(section(TEXT, 'Bước 5'), 5), /moc-lo --kiem-day-du "<giây>,<xanh\|do>"/);
  assert.match(item(section(TEXT, 'Bước 1'), 7), /ghi mốc bắt đầu lô bằng công cụ đọc lô/);
});

test('lệnh mô tả ghi thời gian chờ, thời gian tạm dừng và sự cố treo của ticket, riêng khỏi thời gian làm', () => {
  assertDetects(MEASURE, TICKET_MEASURES, [
    ['chờ và tạm dừng ghi riêng, không cộng vào thời gian làm', 'ghi RIÊNG, KHÔNG cộng vào thời gian làm', 'cộng vào thời gian làm'],
    ['thời gian chờ gồm chờ review, chờ gộp vì lượt kiểm đang chạy hoặc nhánh lô đỏ, và khoảng treo', 'Khoảng treo đã phát hiện', 'Khoảng khác'],
    ['khoảng chờ không tính vào chặng nào và không đếm hai lần', 'không bị đếm hai lần', 'có thể đếm hai lần'],
    ['chờ ghi bằng --tg-cho', '`--tg-cho` là tổng các khoảng sau', '`--tg-cho` là khoảng sau'],
    ['sự cố treo cộng 1 lần và silentSeconds vào --treo', 'cộng `1` lần và `silentSeconds`', 'cộng `silentSeconds`'],
    ['bảng ghi chú theo ticket có cột chờ, tạm dừng, treo', 'chờ (giây), tạm dừng (giây) và treo', 'chờ (giây)'],
  ]);
  // Lệnh ghi đạt và hỏng truyền đủ chờ, tạm dừng, treo; lệnh ghi dở dang thì không bị ép.
  const calls = ghiCalls(TEXT);
  for (const status of ['dat', 'hong']) {
    const c = calls.find((x) => x.status === status);
    assert.ok(c, `không có lệnh ghi ${status}`);
    for (const f of ['--tg-cho', '--tg-tam-dung', '--treo']) assert.ok(c.flags.includes(f), `lệnh ghi ${status} thiếu ${f}`);
    assert.match(c.line, /--treo "[^"]+"/, `${status}: --treo phải có giá trị trong dấu nháy`);
  }
  for (const c of calls.filter((x) => x.status === 'dang-chay' || x.status === 'bi-chan')) {
    assert.ok(!c.flags.some((f) => ['--tg-cho', '--tg-tam-dung', '--treo'].includes(f)), `${c.status} không cần số đo chờ`);
  }
  // Hàm kiểm đỏ khi lệnh ghi bỏ --tg-cho.
  assert.ok(!ghiCalls(TEXT.replaceAll(' --tg-cho <s-chờ>', '')).find((x) => x.status === 'dat').flags.includes('--tg-cho'));
  // Lần ghi cuối truyền đủ cả chờ, tạm dừng, treo và kiểm-bằng (không có thì 0).
  assert.match(section(TEXT, 'Đo thời gian và loại lý do trượt'), /`--tg-cho`, `--tg-tam-dung`, `--treo` và `--kiem-bang`: lần ghi cuối truyền đủ cả bốn/);
});

test('các lệnh mốc lô và lệnh ghi của tài liệu chạy thật: mốc, lượt kiểm đầy đủ, chờ, tạm dừng, treo ghi đúng và không vào tổng làm (chạy CLI trên lô tạm)', (t) => {
  const { dir, issues, file } = lot(t);
  const startCmd = fencedCommand(MEASURE, /moc-lo "<lô>" --bat-dau/);
  const endCmd = fencedCommand(MEASURE, /moc-lo "<lô>" --ket-thuc/);
  const checkCmd = fencedCommand(MEASURE, /moc-lo "<lô>" --kiem-day-du/);
  const base = { '<lô>': issues };
  const ok = (cmd) => {
    const r = run(cmd, dir);
    assert.equal(r.status, 0, `${cmd}\n${r.out}`);
    return r;
  };
  ok(fill(startCmd, { ...base, '<epoch-bắt-đầu>': '1000' }));
  ok(fill(checkCmd, { ...base, '<giây>,<xanh|do>': '120,do' }));
  ok(fill(checkCmd, { ...base, '<giây>,<xanh|do>': '95,xanh' }));
  ok(fill(endCmd, { ...base, '<epoch-gộp-xong>': '1900' }));
  // Mốc kết thúc ghi lại thì thay mốc cũ (ticket gộp cuối là ticket vừa gộp).
  ok(fill(endCmd, { ...base, '<epoch-gộp-xong>': '2200' }));
  // Mốc bắt đầu muộn hơn mốc kết thúc đã ghi bị công cụ từ chối: vì vậy chạy lại lô phải giữ mốc cũ.
  const late = run(fill(startCmd, { ...base, '<epoch-bắt-đầu>': '5000' }), dir);
  assert.equal(late.status, 2, late.out);

  // Lệnh ghi đạt: điền số đo (chờ 90, tạm dừng 60, treo 1 lần 700 giây) và đọc lại.
  const dat = ghiCalls(TEXT).find((c) => c.status === 'dat').line;
  const values = {
    '<số lần đã sửa>': '0',
    '<s-thực-hiện>': '500',
    '<s-test>': '10',
    '<s-review>': '20',
    '<s-gộp>': '5',
    '<s-sửa-lại>': '0',
    '<s-chờ>': '90',
    '<s-tạm-dừng>': '60',
    '<số-lần-treo>,<tổng-giây-treo>': '1,700',
    '<loại-lý-do-các-lần-trượt>': '',
  };
  let line = dat;
  for (const [k, v] of Object.entries(values)) line = line.replaceAll(k, v);
  line = line.replace(/<[^>]+>/g, 'x');
  const args = [...line.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
  args[0] = file;
  const r = spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs'), 'ghi', ...args], { encoding: 'utf8', env: cleanEnv() });
  assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
  const written = fs.readFileSync(file, 'utf8');
  const extra = readExtraMetrics(written);
  assert.equal(extra.waitSeconds, 90);
  assert.equal(extra.pausedSeconds, 60);
  assert.deepEqual(extra.hangs, { count: 1, seconds: 700 });
  // Tổng làm chỉ là năm chặng (535), không cộng chờ và tạm dừng.
  assert.equal(readMetrics(written).timing?.total, 535);
  // Vượt mục tiêu mặc định 420 giây do công cụ tự ghi, kèm chặng dài nhất; người điều phối không truyền gì.
  assert.equal(extra.overTarget?.phase, 'implement');

  // Tổng hợp lô thấy mốc (2200 - 1000), hai lượt kiểm đầy đủ (215 giây, tách khỏi phần làm), chờ và tạm dừng của ticket.
  const th = run(fill('node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" tong-hop "<lô>" --json', base), dir);
  assert.equal(th.status, 0, th.out);
  const { batch } = JSON.parse(th.stdout);
  assert.equal(batch.batchSeconds, 1200);
  assert.equal(batch.fullCheckSeconds, 215);
  assert.equal(batch.workSeconds, 535);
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
  { label: 'ghi sự cố treo vào ticket của agent', tests: [/Ghi sự cố treo vào ticket của agent đó/, /cộng `1` lần và `silentSeconds`/] },
  { label: 'agent chờ lệnh dài còn sinh đầu ra không bị coi là treo', tests: [/lệnh còn sinh đầu ra thì không bị coi là treo/] },
  { label: 'không kiểm treo trong lúc tạm dừng', tests: [/Không kiểm treo trong lúc tạm dừng/] },
];

test('lệnh mô tả vòng kiểm treo: chu kỳ, nguồn thời điểm hoạt động gần nhất, hỏi công cụ đọc lô, hỏi lại đúng một lần mỗi lần im lặng, không dừng và không thay agent', () => {
  const s = subsection(MEASURE, 'Vòng kiểm treo');
  assertDetects(s, HANG_LOOP, [
    ['chu kỳ bằng ngưỡng im lặng silenceThresholdSeconds', 'ít nhất mỗi `silenceThresholdSeconds` giây', 'ít nhất mỗi giờ'],
    ['nguồn hoạt động gần nhất: lượt mới của agent hoặc đầu ra mới của lệnh nó đang chạy (mtime tệp đầu ra nền)', 'tệp ghi đầu ra nền của agent đổi `mtime`', 'tệp nhật ký'],
    ['hỏi công cụ đọc lô bằng tf-lo treo với --bay-gio và --agent', '--bay-gio <epoch-bây-giờ>', ''],
    ['gửi agent đó MỘT tin hỏi tình trạng bằng công cụ nhắn tin và ghi thời điểm hỏi', 'MỘT tin hỏi tình trạng', 'tin hỏi tình trạng'],
    ['hỏi lại đúng một lần cho mỗi lần im lặng; hoạt động mới rồi lại im lặng thì hỏi lại', 'Hỏi lại đúng một lần cho mỗi lần im lặng', 'Hỏi lại mỗi chu kỳ'],
    ['không dừng và không thay agent vì treo', 'KHÔNG dừng và KHÔNG thay agent vì treo', 'dừng agent vì treo'],
    ['ghi sự cố treo vào ticket của agent', 'cộng `1` lần và `silentSeconds`', 'ghi gì đó'],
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
  const cmd = fencedCommand(subsection(MEASURE, 'Vòng kiểm treo'), /tf-lo\.mjs" treo "<lô>"/);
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
  { label: 'bảo tạm dừng: ghi mốc tạm dừng', tests: [/Người dùng bảo tạm dừng: chạy `date \+%s` ghi mốc tạm dừng/] },
  { label: 'cho chạy tiếp: ghi mốc tiếp tục, khoảng = tiếp tục trừ tạm dừng', tests: [/Người dùng cho chạy tiếp: ghi mốc tiếp tục/, /mốc tiếp tục trừ mốc tạm dừng/] },
  { label: 'cộng khoảng vào thời gian tạm dừng của MỌI ticket đang chạy lúc đó, không cộng ticket đã xong hay chưa giao', tests: [/thời gian tạm dừng của MỌI ticket đang chạy lúc đó/, /không cộng cho ticket đã `dat`, `hong`, `bi-chan` hay chưa giao/] },
  { label: 'tổng tạm dừng truyền ở --tg-tam-dung', tests: [/truyền tổng ở `--tg-tam-dung`/] },
  { label: 'khoảng tạm dừng không vào thời gian làm: trừ khỏi chặng đang đo', tests: [/Khoảng đó KHÔNG vào thời gian làm/, /trừ khoảng tạm dừng ra khỏi chặng \(hoặc khoảng chờ\) đang đo/] },
  { label: 'chạy tiếp thì đặt lại hoạt động gần nhất của agent để không hỏi lại nhầm', tests: [/đặt lại thời điểm hoạt động gần nhất của mọi agent đang chạy bằng mốc tiếp tục/, /không bị đo thành im lặng/] },
  { label: 'trong lúc tạm dừng không giao ticket mới, không tự dừng agent', tests: [/không giao ticket mới và không chạy vòng kiểm treo/, /agent đang chạy không bị gói tự dừng/] },
];

test('lệnh mô tả cách xử lý khi người dùng tạm dừng và cho chạy tiếp, và khoảng đó không vào thời gian làm của ticket', () => {
  const s = subsection(MEASURE, 'Tạm dừng theo yêu cầu');
  assertDetects(s, PAUSE, [
    ['bảo tạm dừng: ghi mốc tạm dừng', 'ghi mốc tạm dừng', 'nhớ lời người dùng'],
    ['cho chạy tiếp: ghi mốc tiếp tục, khoảng = tiếp tục trừ tạm dừng', 'mốc tiếp tục trừ mốc tạm dừng', 'mốc tạm dừng'],
    ['cộng khoảng vào thời gian tạm dừng của MỌI ticket đang chạy lúc đó, không cộng ticket đã xong hay chưa giao', 'MỌI ticket đang chạy lúc đó', 'ticket đầu tiên'],
    ['tổng tạm dừng truyền ở --tg-tam-dung', '`--tg-tam-dung`', '`--tg-cho`'],
    ['khoảng tạm dừng không vào thời gian làm: trừ khỏi chặng đang đo', 'Khoảng đó KHÔNG vào thời gian làm', 'Khoảng đó vào thời gian làm'],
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
  // Công cụ tự ghi dòng vượt mục tiêu khi tổng làm lớn hơn mục tiêu mặc định (420).
  const { dir, file } = lot(t);
  const r = run(`node "${path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs')}" ghi "${file}" --trang-thai dat --tg-thuc-hien 600 --tg-test 0 --tg-review 0 --tg-gop 0 --tg-sua-lai 0 --truot "" --tich-het`, dir);
  assert.equal(r.status, 0, r.out);
  assert.equal(readExtraMetrics(fs.readFileSync(file, 'utf8')).overTarget?.seconds, 600);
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
  run(`node "${path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs')}" ghi "${file}" --trang-thai dat --tg-thuc-hien 600 --tg-test 0 --tg-review 0 --tg-gop 0 --tg-sua-lai 0 --tg-cho 30 --tg-tam-dung 10 --treo "0,0" --truot "" --tich-het`, dir);
  run(`node "${path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs')}" moc-lo "${issues}" --bat-dau 1000 --ket-thuc 1700 --kiem-day-du "40,xanh"`, dir);
  const r = run(fill('node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" tong-hop "<lô>" --json', { '<lô>': issues }), dir);
  assert.equal(r.status, 0, r.out);
  const out = JSON.parse(r.stdout);
  const mentioned = [...s8.matchAll(/`([A-Za-z]+Seconds|overTargetCount|overTarget)`/g)].map((m) => m[1]);
  assert.ok(mentioned.length >= 6, `mong nêu đủ các khoá, được ${mentioned.join(',')}`);
  for (const k of new Set(mentioned)) assert.ok(k in out.batch, `khoá ${k} không có trong batch`);
  assert.ok('marks' in out, 'thiếu khoá marks');
  assert.equal(out.batch.batchSeconds, 700);
  assert.equal(out.batch.workSeconds, 600);
  assert.equal(out.batch.waitSeconds, 30);
  assert.equal(out.batch.pausedSeconds, 10);
  assert.equal(out.batch.fullCheckSeconds, 40);
  assert.equal(out.batch.overTargetCount, 1);
  for (const k of ['phase', 'seconds', 'total', 'target', 'number']) assert.ok(k in out.batch.overTarget[0], `mục overTarget thiếu ${k}`);
});

// ---------- Chạy lại sau khi bị ngắt, và giữ nguyên bố cục ----------

const RERUN = [
  { label: 'bảng ghi chú nằm trong bộ nhớ phiên nên mất khi bị ngắt', tests: [/nằm trong bộ nhớ của phiên, nên mất khi lô bị ngắt/] },
  { label: 'ticket đã dat ở phiên trước không có số đo chờ, tạm dừng, treo; không bịa', tests: [/ticket đã `dat` ở phiên trước không có số đo chờ, tạm dừng và treo; không bịa/, /ticket hiện "chưa có"/] },
  { label: 'chế độ cuối lô: nhờ người dùng hoặc hỏi lại agent ticket đã gộp để có danh sách tài liệu', tests: [/nhờ người dùng nêu, hoặc hỏi lại agent của ticket đã gộp/, /không đoán danh sách/] },
];

test('lệnh nói rõ khi chạy lại lô sau bị ngắt: ticket đã đạt ở phiên trước hiện "chưa có" số đo chờ và tạm dừng, danh sách tài liệu cuối lô phải hỏi lại', () => {
  const s = subsection(MEASURE, 'Chạy lại lô sau khi bị ngắt');
  assertDetects(s, RERUN, [
    ['bảng ghi chú nằm trong bộ nhớ phiên nên mất khi bị ngắt', 'nằm trong bộ nhớ của phiên', 'nằm trong tệp'],
    ['ticket đã dat ở phiên trước không có số đo chờ, tạm dừng, treo; không bịa', 'không bịa', 'ghi 0'],
    ['chế độ cuối lô: nhờ người dùng hoặc hỏi lại agent ticket đã gộp để có danh sách tài liệu', 'không đoán danh sách', 'tự đoán danh sách'],
  ]);
  // Bước 3 mục 4 (ghi dat cho ticket đã gộp ở lần chạy bị ngắt) bỏ cả các số đo mới, không ghi 0.
  const s3 = item(section(TEXT, 'Bước 3'), 4);
  for (const f of ['`--tg-cho`', '`--tg-tam-dung`', '`--treo`']) assert.ok(s3.includes(f), `bước 3 mục 4 thiếu ${f}`);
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
