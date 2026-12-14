// Lệnh chạy lô (commands/begin.md) dùng lệnh ghi mốc và lệnh ghi lần trượt của công cụ đọc lô thay cho việc xem đồng hồ,
// giữ bảng ghi chú thời gian và truyền tham số thời gian ở lần ghi kết quả cuối:
// - các lệnh ghi trong văn bản được lấy ra và chạy thật theo thứ tự của một ticket đạt sau một lần sửa (giờ cố định);
// - văn bản không còn bảo xem đồng hồ để đo, không còn tham số thời gian cũ ở lệnh ghi kết quả, và bảo ghi lý do ngay lúc trượt;
// - mục chạy lại sau khi ngắt: lệnh bắt đầu phiên chạy thật được trên lô tạm có chặng dở.
// Mỗi điểm nội dung có hàm kiểm: chạy trên tệp thật (phải rỗng) và trên bản bị phá một ý (phải đỏ đúng chỗ).
// Dữ liệu cố định, không mạng, không đồng hồ, không git.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { readExtraMetrics, readFailureReasons, readMetrics } from '../lib/tickets/index.mjs';
import { readSplit, readMainWithSplits } from '../lib/check/tep-tach.mjs';

const ctx = createContext(PACKAGE_ROOT);
const fm = parseFrontmatter(ctx.read('commands/begin.md'));
assert.ok(fm.ok, fm.error);
const TEXT = readMainWithSplits(ctx);
// Bốn tình huống ít gặp nằm ở tệp tách; ALL là lời chính cộng bốn tệp đó (để canh lệnh và chữ ở mọi nơi).
const SPLIT = readSplit(ctx);
const ALL = [TEXT, ...Object.values(SPLIT)].join('\n');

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

const TICKET = '# 01: Mẫu\n\n**What to build:** việc\n\n**Blocked by:** None\n\n**Status:** dang-chay\n\n- [ ] tiêu chí một\n';

/** Lô tạm có một ticket 01; trả về thư mục lô và tệp ticket. Không có tệp cấu hình nên mọi ngưỡng là mặc định. */
function lot(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-lenh-ghi-moc-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const issues = path.join(dir, 'issues');
  fs.mkdirSync(issues);
  const file = path.join(issues, '01-mau.md');
  fs.writeFileSync(file, TICKET);
  return { dir, issues, file };
}

const MEASURING = section(TEXT, 'Đo thời gian và loại lý do trượt');
const MEASURE = section(TEXT, 'Số đo của lô, chờ, tạm dừng và phát hiện treo');

// ---------- Tiêu chí 1: các lệnh ghi mốc, ghi lần trượt và ghi kết quả chạy thật theo thứ tự của một ticket ----------

test('lệnh mốc, lệnh ghi lần trượt và lệnh ghi kết quả của văn bản chạy thật theo thứ tự của ticket đạt sau một lần sửa: mục kết quả có đúng số giây và lý do trượt', (t) => {
  const { dir, issues, file } = lot(t);
  const base = { '<lô>': issues, '<NN>': '01' };
  /** Chạy lệnh của văn bản (đã điền chỗ giữ chỗ) với giờ cố định `gio`. */
  const step = (cmd, gio, extra = {}) => {
    const full = `${fill(cmd, { ...base, ...extra })}${gio === undefined ? '' : ` --gio ${gio}`}`;
    const r = run(full, dir);
    assert.equal(r.status, 0, `${full}\n${r.out}`);
    return r;
  };
  const startSession = commandOf(MEASURE, /bat-dau-phien "<lô>"/);
  const lastMerge = commandOf(MEASURE, /gop-cuoi "<lô>"/);
  const open = commandOf(MEASURING, / mo-chang "<lô>"/);
  const close = commandOf(MEASURING, / dong-chang "<lô>"/);
  const failed = commandOf(MEASURING, /ghi-truot "<lô>"/);
  const ghiDat = commandOf(item(section(TEXT, 'Bước 5'), 1), /--trang-thai dat/);

  // Phiên bắt đầu ở 1000; chặng thực hiện 1000-1300; review 1300-1330 trượt; sửa lại 1340-1400; review lại 1400-1420; gộp 1420-1425.
  step(startSession, 1000);
  step(open, 1000, { '<chặng>': 'thuc-hien' });
  step(close, 1300, { '<chặng>': 'thuc-hien' });
  step(open, 1300, { '<chặng>': 'review' });
  step(close, 1330, { '<chặng>': 'review' });
  // Ngay khi trượt: loại và một dòng lý do (lệnh không nhận giờ, công cụ không xem giờ của lần trượt).
  step(failed, undefined, { '<loại>': 'review', '<lý do một dòng, tối đa 200 ký tự>': 'thiếu test ca rỗng' });
  step(open, 1340, { '<chặng>': 'sua-lai' });
  step(close, 1400, { '<chặng>': 'sua-lai' });
  step(open, 1400, { '<chặng>': 'review' });
  step(close, 1420, { '<chặng>': 'review' });
  step(open, 1420, { '<chặng>': 'gop' });
  step(close, 1425, { '<chặng>': 'gop' });
  step(lastMerge, 1425);

  // Lệnh ghi đạt của văn bản, số lần sửa bằng số lần trượt đã ghi (1), không truyền số đo nào.
  const ghi = (sua) => {
    const line = fill(ghiDat, { '<lô>/<tệp>': file, '<số lần đã sửa>': sua }).replace(/<[^>]+>/g, 'x');
    return run(line, dir);
  };
  // Số lần sửa lệch số lần trượt đã ghi thì bị từ chối và tệp ticket không đổi.
  const before = fs.readFileSync(file, 'utf8');
  const refused = ghi('0');
  assert.notEqual(refused.status, 0, 'ghi đạt với số lần sửa 0 khi đã ghi một lần trượt phải bị từ chối');
  assert.equal(fs.readFileSync(file, 'utf8'), before);
  const done = ghi('1');
  assert.equal(done.status, 0, done.out);

  const written = fs.readFileSync(file, 'utf8');
  const m = readMetrics(written);
  assert.equal(m.timing?.implement, 300);
  assert.equal(m.timing?.test, 0);
  assert.equal(m.timing?.review, 50);
  assert.equal(m.timing?.merge, 5);
  assert.equal(m.timing?.fix, 60);
  assert.equal(m.timing?.total, 415);
  assert.deepEqual(readFailureReasons(written), [{ kind: 'review', reason: 'thiếu test ca rỗng' }]);
  assert.equal(readExtraMetrics(written).overTarget?.target, 180, '415 giây vượt mục tiêu mặc định 180');
  assert.ok(/^- Các lần trượt: .*thiếu test ca rỗng/m.test(written), 'mục kết quả nêu lý do trượt');
  // Mốc bắt đầu lô do lệnh bắt đầu phiên ghi, mốc gộp cuối do lệnh mốc gộp ghi.
  const marks = JSON.parse(fs.readFileSync(path.join(issues, 'moc-lo.json'), 'utf8'));
  assert.equal(marks.startedAt, 1000);
  assert.equal(marks.finishedAt, 1425);
});

// ---------- Tiêu chí 2: văn bản không còn bảo xem đồng hồ, tham số thời gian cũ; bảo ghi lý do ngay lúc trượt ----------

/**
 * Vấn đề trong văn bản: dòng bảo xem đồng hồ để đo, tham số thời gian cũ của lệnh ghi, danh sách loại trượt ở lệnh ghi kết quả.
 * Ngoại lệ: `date +%s` chỉ còn ở hai chỗ lấy giờ hiện tại truyền cho lệnh hỏi `treo` (không phải mốc đo).
 */
function clockProblems(text) {
  const problems = [];
  text.split('\n').forEach((line, i) => {
    const at = `dòng ${i + 1}`;
    if (/date \+%s/.test(line) && !/<epoch-bây-giờ>|giờ lúc chạy tiếp/.test(line)) problems.push(`${at}: còn bảo xem đồng hồ bằng date +%s`);
    if (/(?<![\w-])--tg-[a-z-]+/.test(line)) problems.push(`${at}: còn tham số thời gian cũ --tg-*`);
    if (/(?<![\w-])--treo(?![\w-])/.test(line)) problems.push(`${at}: còn tham số --treo`);
    if (/(?<![\w-])--truot(?![\w-])/.test(line)) problems.push(`${at}: còn danh sách loại trượt --truot`);
    if (/hiệu hai mốc|trừ mốc|bảng ghi chú (riêng )?(cho|theo) ticket/.test(line)) problems.push(`${at}: còn tự tính mốc hay giữ bảng ghi chú theo ticket`);
  });
  return problems;
}

const FAILURE_RECORDING = [
  { label: 'ghi loại và một dòng lý do ngay lúc trượt, trước khi gửi sửa lại', tests: [/NGAY khi một ticket trượt \(trước khi gửi sửa lại, bước 6\)/, /ghi-truot "<lô>" --ticket <NN> --loai <loại> --ly-do "<lý do một dòng, tối đa 200 ký tự>"/] },
  { label: 'lý do tối đa 200 ký tự, một dòng, không rỗng', tests: [/không rỗng, không xuống dòng, không quá 200 ký tự/] },
  { label: 'lý do nguyên văn nhiều dòng vẫn đi vào lời giao việc sửa lại', tests: [/Lý do nguyên văn nhiều dòng vẫn đi vào lời giao việc sửa lại như cũ \(`--ly-do-truot`, bước 6 mục 2\)/] },
  { label: 'ghi ngay để lý do không mất khi lô bị ngắt', tests: [/lý do không mất nếu lô bị ngắt trước khi ticket xong/] },
  { label: 'ghi kết quả không còn tham số thời gian và danh sách loại trượt', tests: [/KHÔNG còn tham số thời gian và danh sách loại trượt/, /công cụ tự lấy số giây các chặng/] },
  { label: 'mỗi mốc gọi đúng một lệnh, không xem đồng hồ, không giữ bảng ghi chú', tests: [/Người điều phối không xem đồng hồ, không giữ bảng ghi chú thời gian hay danh sách lý do trượt trong đầu/, /chỉ gọi đúng MỘT lệnh/] },
];

test('lời lệnh không còn bảo xem đồng hồ, không còn tham số thời gian cũ và danh sách loại trượt ở lệnh ghi kết quả, và bảo ghi lý do ngay lúc trượt', () => {
  // Lời chính và cả bốn tệp tách đều phải sạch (các tệp tách cũng chứa lệnh ghi và lệnh hỏi giờ).
  assert.deepEqual(clockProblems(ALL), []);
  // Hàm kiểm đỏ trên bản bị phá một ý.
  const withClock = `${ALL}\n- Mốc: ở đầu và cuối mỗi chặng chạy \`date +%s\` bằng lệnh shell.`;
  assert.ok(clockProblems(withClock).some((p) => p.includes('xem đồng hồ')));
  const withClockInSplit = `${SPLIT.treoTamDung}\n- Mốc: ở đầu và cuối mỗi chặng chạy \`date +%s\` bằng lệnh shell.`;
  assert.ok(clockProblems(withClockInSplit).some((p) => p.includes('xem đồng hồ')));
  const withFlag = broken(ALL, ' --nhanh "ticket/<f>/<NN> → lo/<f>" --tich-het', ' --nhanh "ticket/<f>/<NN> → lo/<f>" --tg-review <s-review> --tich-het');
  assert.ok(clockProblems(withFlag).some((p) => p.includes('--tg-*')));
  const withList = broken(ALL, ' --nhanh "ticket/<f>/<NN> → lo/<f>" --tich-het', ' --nhanh "ticket/<f>/<NN> → lo/<f>" --truot "review" --tich-het');
  assert.ok(clockProblems(withList).some((p) => p.includes('--truot')));
  const withHang = `${ALL}\nGhi ... --treo "0,0".`;
  assert.ok(clockProblems(withHang).some((p) => p.includes('--treo')));
  const withDiff = `${ALL}\nLấy hiệu hai mốc làm số giây.`;
  assert.ok(clockProblems(withDiff).some((p) => p.includes('tự tính mốc')));

  // Phần nói về lần trượt và ghi kết quả có đủ các ý.
  assertDetects(MEASURING, FAILURE_RECORDING, [
    ['ghi loại và một dòng lý do ngay lúc trượt, trước khi gửi sửa lại', 'NGAY khi một ticket trượt', 'Cuối lô, khi một ticket trượt'],
    ['lý do tối đa 200 ký tự, một dòng, không rỗng', 'không quá 200 ký tự', 'dài tuỳ ý'],
    ['lý do nguyên văn nhiều dòng vẫn đi vào lời giao việc sửa lại', '`--ly-do-truot`, bước 6 mục 2', 'bước 6'],
    ['ghi ngay để lý do không mất khi lô bị ngắt', 'lý do không mất nếu lô bị ngắt trước khi ticket xong', 'lý do ghi sau'],
    ['ghi kết quả không còn tham số thời gian và danh sách loại trượt', 'KHÔNG còn tham số thời gian và danh sách loại trượt', 'truyền tham số thời gian và danh sách loại trượt'],
    ['mỗi mốc gọi đúng một lệnh, không xem đồng hồ, không giữ bảng ghi chú', 'Người điều phối không xem đồng hồ', 'Người điều phối xem đồng hồ'],
  ]);

  // Bước 6 bảo ghi lần trượt ngay (mục 1) và lệnh ghi đạt/hỏng không còn tham số thời gian; số lần sửa đọc từ số lần trượt đã ghi.
  const step6 = section(TEXT, 'Bước 6');
  assert.match(item(step6, 1), /Ghi ngay lần trượt vừa xảy ra bằng `ghi-truot`/);
  assert.match(item(step6, 1), /số lần trượt đã ghi của ticket trừ một/);
  assert.match(item(step6, 1), /không đếm trong đầu/);
  assert.ok(lacking(broken(step6, 'Ghi ngay lần trượt vừa xảy ra bằng `ghi-truot`', 'Đếm số lần sửa'), [{ label: 'x', tests: [/Ghi ngay lần trượt vừa xảy ra bằng `ghi-truot`/] }]).includes('x'));
});

// ---------- Tiêu chí 4: chạy lại sau khi ngắt, lệnh bắt đầu phiên chạy thật được trên lô tạm có chặng dở ----------

test('lệnh bắt đầu phiên của văn bản chạy thật trên lô tạm có chặng dở: đóng chặng, ghi gián đoạn, giữ mốc bắt đầu lô và số đo đã ghi; danh sách tài liệu và lần trượt không rõ lý do ghi và đọc lại được', (t) => {
  const { dir, issues, file } = lot(t);
  const base = { '<lô>': issues, '<NN>': '01' };
  const step = (cmd, gio, extra = {}) => {
    const full = `${fill(cmd, { ...base, ...extra })}${gio === undefined ? '' : ` --gio ${gio}`}`;
    const r = run(full, dir);
    assert.equal(r.status, 0, `${full}\n${r.out}`);
    return r;
  };
  const startSession = commandOf(MEASURE, /bat-dau-phien "<lô>"/);
  const open = commandOf(MEASURING, / mo-chang "<lô>"/);
  const close = commandOf(MEASURING, / dong-chang "<lô>"/);
  const failed = commandOf(MEASURING, /ghi-truot "<lô>"/);
  // Lệnh ghi danh sách tài liệu nằm ở tệp tách tài liệu ghép cuối lô, lệnh đọc lại ở tệp tách chạy lại sau khi bị ngắt.
  const docs = commandOf(SPLIT.taiLieuGhep, /ghi-tai-lieu "<lô>"/);
  const readBack = commandOf(SPLIT.chayLai, /giay-chang "<lô>"/);

  // Phiên trước: bắt đầu 1000, chặng thực hiện 1000-1300 đã xong, chặng review mở lúc 1300 rồi bị ngắt; một tài liệu đã ghi.
  step(startSession, 1000);
  step(open, 1000, { '<chặng>': 'thuc-hien' });
  step(close, 1300, { '<chặng>': 'thuc-hien' });
  step(docs.replace('--tai-lieu "<tài liệu>" --tai-lieu "<tài liệu>"', '--tai-lieu "docs/a.md" --tai-lieu "docs/b, c.md"'), undefined);
  step(open, 1300, { '<chặng>': 'review' });

  // Phiên mới ở 4300: mốc bắt đầu lô giữ nguyên, chặng review dở đóng tại mốc cuối trên đĩa (1300), gián đoạn 3000 giây.
  const r = step(startSession, 4300);
  assert.match(r.out, /3000/, 'lệnh nêu số giây gián đoạn');
  assert.equal(JSON.parse(fs.readFileSync(path.join(issues, 'moc-lo.json'), 'utf8')).startedAt, 1000);
  assert.ok(readBack.includes('--json'), 'lệnh đọc lại của văn bản in JSON để lấy khoá docs');
  const json = run(fill(readBack, base), dir);
  assert.equal(json.status, 0, json.out);
  const data = JSON.parse(json.stdout);
  assert.equal(data.phases.implement.seconds, 300, 'số đo đã ghi còn nguyên');
  assert.equal(data.phases.review.seconds, 0, 'chặng dở đóng tại mốc mở, không mất');
  assert.equal(data.interruptions.seconds, 3000);
  assert.deepEqual(data.docs, ['docs/a.md', 'docs/b, c.md'], 'danh sách tài liệu đọc lại từ tệp số đo');

  // Lần trượt của phiên trước không rõ lý do: ghi với lý do đặc biệt, đọc lại đúng.
  step(failed, undefined, { '<loại>': 'review', '<lý do một dòng, tối đa 200 ký tự>': 'không rõ (phiên trước bị ngắt)' });
  const again = JSON.parse(run(fill(readBack, base), dir).stdout);
  assert.deepEqual(again.failures.map((f) => f.reason), ['không rõ (phiên trước bị ngắt)']);
  // Mở lại cùng chặng sau phiên mới là một khoảng mới, cộng dồn: review 1300 (đóng ngay) + 4300-4400.
  step(open, 4300, { '<chặng>': 'review' });
  step(close, 4400, { '<chặng>': 'review' });
  const sum = JSON.parse(run(fill(readBack, base), dir).stdout);
  assert.equal(sum.phases.review.seconds, 100);
  // Ghi đạt ngay sau phiên bị ngắt: số lần sửa phải bằng số lần trượt đã ghi (1), số đo lấy từ tệp.
  const ghiDat = commandOf(item(section(TEXT, 'Bước 5'), 1), /--trang-thai dat/);
  const line = fill(ghiDat, { '<lô>/<tệp>': file, '<số lần đã sửa>': '1' }).replace(/<[^>]+>/g, 'x');
  const done = run(line, dir);
  assert.equal(done.status, 0, done.out);
  assert.equal(readMetrics(fs.readFileSync(file, 'utf8')).timing?.implement, 300);
});
