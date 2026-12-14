// Lời chính lệnh chạy lô (commands/begin.md) chỉ còn phần lõi, nhỏ hơn 30.720 byte, và người điều phối dùng cách làm ít tốn context:
// - kích thước: tệp thật nhỏ hơn mức, chuỗi thử 30.719 byte đạt và 30.720 byte không đạt qua cùng hàm kiểm, bản cũ 99.126 byte không đạt;
// - mục "Giữ context sạch" có đủ các luật, và lời chính dùng cách mới: giao việc bằng tệp lời giao (`--ra-tep`) cùng lời ngắn cố định,
//   nhận kết quả bằng lệnh nhận báo cáo, lượt kiểm đầy đủ ghi nhật ký ra tệp, review lại bằng dạng giao riêng, việc ngoài mục tiêu,
//   mốc nghỉ sạch theo hai chế độ; các lệnh đó lấy từ lời chính và chạy thật trên lô tạm;
// - giới hạn cứng, tên gọi và model của hai agent ở lời chính; mỗi tệp tách (kể cả chín tệp mới) có câu dẫn nêu điều kiện, bảo đọc trước khi làm tiếp;
// - bộ kiểm cấu trúc gói phủ mọi tệp tách: liên kết hỏng trong tệp tách bị báo đúng tệp.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, checkPackage, createContext, formatProblems, parseFrontmatter } from '../lib/check/index.mjs';
import { checkFixture } from '../lib/check/fixture.mjs';
import { SPLIT_SCENARIOS, pointerPath, readMainWithSplits } from '../lib/check/tep-tach.mjs';

const ctx = createContext(PACKAGE_ROOT);
const RAW = ctx.read('commands/begin.md');
const fm = parseFrontmatter(RAW);
assert.ok(fm.ok, fm.error);
const MAIN = fm.body;
const FULL = readMainWithSplits(ctx);

/** Mức trần của lời chính: 30.720 byte (30.719 đạt, 30.720 không đạt). */
const LIMIT_BYTES = 30720;
const fitsBudget = (text) => Buffer.byteLength(text, 'utf8') < LIMIT_BYTES;

// ---------- Tiêu chí 1: kích thước ----------

test('lời chính nhỏ hơn 30.720 byte: 30.719 đạt, 30.720 không đạt, bản cũ 99.126 byte không đạt', () => {
  assert.ok(fitsBudget(RAW), `commands/begin.md nặng ${Buffer.byteLength(RAW, 'utf8')} byte`);
  assert.equal(fitsBudget('a'.repeat(30719)), true);
  assert.equal(fitsBudget('a'.repeat(30720)), false);
  assert.equal(fitsBudget('a'.repeat(99126)), false);
  // Đếm theo byte, không theo ký tự: chữ có dấu tiếng Việt là nhiều byte.
  assert.equal(fitsBudget('ế'.repeat(10240)), false, '10.240 ký tự ba byte là 30.720 byte');
  assert.equal(fitsBudget('ế'.repeat(10239)), true);
});

test('phần dài đã chuyển sang tệp tách, không bị bỏ: văn bản đầy đủ vẫn lớn hơn lời chính nhiều lần', () => {
  assert.ok(Buffer.byteLength(FULL, 'utf8') > 3 * Buffer.byteLength(RAW, 'utf8'));
  for (const s of SPLIT_SCENARIOS) assert.ok(ctx.exists(s.file), `thiếu ${s.file}`);
});

// ---------- Tiêu chí 4: mục "Giữ context sạch" và cách làm mới ----------

/** Phần thân từ tiêu đề `## <đầu>` tới tiêu đề `## ` kế tiếp. */
function section(text, heading) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Điểm còn thiếu: nhãn của các điểm có mẫu không khớp. */
const lacking = (text, points) => points.filter((p) => !p.tests.every((re) => re.test(text))).map((p) => p.label);
const broken = (text, from, to = '') => {
  assert.ok(text.includes(from), `không có "${from}" để phá`);
  return text.split(from).join(to);
};
function assertDetects(text, points, breaks) {
  assert.deepEqual(lacking(text, points), []);
  for (const [label, from, to] of breaks) assert.ok(lacking(broken(text, from, to), points).includes(label), `phá "${from}" mà không báo thiếu: ${label}`);
}

const CONTEXT_RULES = [
  { label: 'không đọc nguyên văn tệp ticket, tệp lời giao hay tệp báo cáo vào phiên chính', tests: [/Không đọc nguyên văn tệp ticket, tệp lời giao hay tệp báo cáo vào phiên chính, trừ khi một bước nêu rõ/] },
  { label: 'không tự chạy lệnh test ngoài hàng đợi', tests: [/Không tự chạy lệnh test ngoài hàng đợi/, /`xep-hang` kèm `--nhat-ky`/] },
  { label: 'mọi số và trạng thái lấy từ công cụ', tests: [/Mọi số và trạng thái lấy từ công cụ/, /không tự đếm, không đoán/] },
  { label: 'việc ngoài mục tiêu ghi bằng lệnh con, không mở ticket', tests: [/người điều phối không tự mở ticket mới cho việc không phục vụ dòng mục tiêu nào/, /lệnh con ghi việc ngoài mục tiêu/, /phải có dòng `\*\*Phục vụ:\*\*`/] },
  { label: 'mốc nghỉ sạch sau mỗi lần hỏi việc kiểm kế tiếp, ghi nhận mốc', tests: [/sau MỖI lần hỏi `kiem-ke-tiep`/, /ghi nhận mốc bằng lệnh con ghi mốc nghỉ/] },
  { label: 'chế độ nhắc: một dòng đề nghị xoá context, gọi lại lệnh chạy lô cùng thư mục lô, rồi chạy tiếp', tests: [/Chế độ `nhac`: in đúng MỘT dòng đề nghị người dùng xoá context rồi gọi lại `\/ticket-flow:begin <thư mục lô>` với cùng thư mục lô, rồi chạy tiếp/] },
  { label: 'chế độ dừng: không giao thêm ticket, chờ agent báo xong và nộp xong, in hướng dẫn rồi dừng', tests: [/Chế độ `dung`: không giao thêm ticket, chờ các agent đang chạy báo xong và nộp xong, in hướng dẫn đó rồi dừng/] },
];

test('lời chính có mục "Giữ context sạch" với đủ các luật, kể cả việc ngoài mục tiêu và mốc nghỉ sạch theo hai chế độ', () => {
  const s = section(MAIN, 'Giữ context sạch');
  assertDetects(s, CONTEXT_RULES, [
    ['không đọc nguyên văn tệp ticket, tệp lời giao hay tệp báo cáo vào phiên chính', 'trừ khi một bước nêu rõ', ''],
    ['không tự chạy lệnh test ngoài hàng đợi', 'Không tự chạy lệnh test ngoài hàng đợi', 'Tự chạy lệnh test'],
    ['mọi số và trạng thái lấy từ công cụ', 'Mọi số và trạng thái lấy từ công cụ', 'Số và trạng thái ghi nhớ'],
    ['việc ngoài mục tiêu ghi bằng lệnh con, không mở ticket', 'không tự mở ticket mới', 'tự mở ticket mới'],
    ['mốc nghỉ sạch sau mỗi lần hỏi việc kiểm kế tiếp, ghi nhận mốc', 'sau MỖI lần hỏi `kiem-ke-tiep`', 'đôi khi'],
    ['chế độ nhắc: một dòng đề nghị xoá context, gọi lại lệnh chạy lô cùng thư mục lô, rồi chạy tiếp', 'đúng MỘT dòng', 'nhiều dòng'],
    ['chế độ dừng: không giao thêm ticket, chờ agent báo xong và nộp xong, in hướng dẫn rồi dừng', 'không giao thêm ticket', 'giao thêm ticket'],
  ]);
});

const R = 'node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs"';

/** Mọi lệnh `node "${CLAUDE_PLUGIN_ROOT}/bin/…"` của văn bản (khối ``` hay giữa hai dấu backtick), không trùng. */
function toolCommands(text) {
  const all = [...text.matchAll(/(?:```[^\n]*\n([\s\S]*?)```|`(node "\$\{CLAUDE_PLUGIN_ROOT\}[^`]*)`)/g)]
    .flatMap((m) => (m[1] ?? m[2]).split('\n'))
    .map((l) => l.trim().replace(/^cd "<worktree-lô>" && /, ''))
    .filter((l) => l.startsWith('node "${CLAUDE_PLUGIN_ROOT}/bin/'));
  return [...new Set(all)];
}
const MAIN_COMMANDS = toolCommands(MAIN);
const commandOf = (needle) => {
  const found = MAIN_COMMANDS.filter((c) => c.includes(needle));
  assert.equal(found.length, 1, `lời chính cần đúng một lệnh chứa "${needle}", được ${found.length}`);
  return found[0];
};

test('lời chính nêu cách mới: giao việc ghi ra tệp và gọi agent bằng lời ngắn cố định, nhận bằng lệnh nhận báo cáo, nhật ký kiểm ra tệp, review lại dạng riêng', () => {
  const points = [
    { label: 'nhận ticket ghi lời giao ra tệp', tests: [/nhan-ticket "<lô>" --ticket <NN> --checkout-chinh "<gốc>" --thu-muc-lo "<worktree-lô>" --ra-tep/] },
    { label: 'gọi agent bằng một lời ngắn cố định chỉ gồm đường dẫn tệp lời giao và câu bảo đọc rồi làm theo', tests: [/MỘT lời ngắn cố định|đúng một lời ngắn cố định/, /Đọc tệp lời giao <đường dẫn tệp lời giao> rồi làm đúng theo nội dung trong đó\./] },
    { label: 'không chép nội dung lời giao vào lời gọi agent', tests: [/Không chép nội dung lời giao vào lời gọi/] },
    { label: 'nhận kết quả bằng lệnh nhận báo cáo mỗi khi có thông báo agent xong', tests: [/mỗi khi có thông báo agent xong, chạy lệnh nhận báo cáo/, /làm theo tóm tắt nó in/] },
    { label: 'lệnh báo trùng thì bỏ qua thông báo đó', tests: [/Lệnh báo trùng thì bỏ qua thông báo đó/] },
    { label: 'chỉ mở tệp báo cáo đầy đủ khi tóm tắt không đủ, và chỉ đọc phần cần', tests: [/Chỉ mở tệp báo cáo đầy đủ khi tóm tắt không đủ để quyết định, và chỉ đọc phần cần/] },
    { label: 'lượt kiểm đầy đủ qua hàng đợi kèm tuỳ chọn ghi nhật ký vào tệp trong thư mục lô', tests: [/xep-hang --lo "<lô>" --nhat-ky "<lô>\/nhat-ky-kiem\.log" -- <lệnh>/, /chỉ mở tệp nhật ký khi cần tìm nguyên nhân/] },
    { label: 'review lại sau lượt sửa dùng dạng giao review lại kèm lý do trượt của lượt trước', tests: [/dạng giao review lại kèm lý do trượt của lượt trước/, /--dang review-lai[^\n]*--ly-do-truot "<lý-do-trượt>" --ra-tep/] },
    { label: 'việc ngoài mục tiêu ghi bằng lệnh con', tests: [/ghi-ngoai-muc-tieu "<lô>" --nguon dieu-phoi --ticket <NN> --mo-ta/] },
    { label: 'mốc nghỉ sạch ghi nhận bằng lệnh con', tests: [/ghi-moc-nghi "<lô>" --repo "<gốc>" --json/] },
    { label: 'lỗi thẻ mục tiêu ở bước 1 thì dừng và nêu cách duyệt lại', tests: [/Lỗi về thẻ mục tiêu[^\n]*thì dừng và nêu cách duyệt lại[^\n]*`duyet-muc-tieu`/] },
  ];
  assertDetects(MAIN, points, [
    ['nhận ticket ghi lời giao ra tệp', '--thu-muc-lo "<worktree-lô>" --ra-tep', '--thu-muc-lo "<worktree-lô>"'],
    ['gọi agent bằng một lời ngắn cố định chỉ gồm đường dẫn tệp lời giao và câu bảo đọc rồi làm theo', 'Đọc tệp lời giao <đường dẫn tệp lời giao> rồi làm đúng theo nội dung trong đó.', 'Đây là lời giao việc: <nội dung lời giao>'],
    ['không chép nội dung lời giao vào lời gọi agent', 'Không chép nội dung lời giao vào lời gọi', 'Chép nội dung lời giao vào lời gọi'],
    ['nhận kết quả bằng lệnh nhận báo cáo mỗi khi có thông báo agent xong', 'mỗi khi có thông báo agent xong, chạy lệnh nhận báo cáo', 'khi cần, đọc tệp báo cáo'],
    ['lệnh báo trùng thì bỏ qua thông báo đó', 'Lệnh báo trùng thì bỏ qua thông báo đó', 'Lệnh báo trùng thì làm lại'],
    ['chỉ mở tệp báo cáo đầy đủ khi tóm tắt không đủ, và chỉ đọc phần cần', 'và chỉ đọc phần cần', ''],
    ['lượt kiểm đầy đủ qua hàng đợi kèm tuỳ chọn ghi nhật ký vào tệp trong thư mục lô', ' --nhat-ky "<lô>/nhat-ky-kiem.log"', ''],
    ['review lại sau lượt sửa dùng dạng giao review lại kèm lý do trượt của lượt trước', '--dang review-lai', '--dang review'],
    ['việc ngoài mục tiêu ghi bằng lệnh con', 'ghi-ngoai-muc-tieu', 'ghi-viec'],
    ['mốc nghỉ sạch ghi nhận bằng lệnh con', 'ghi-moc-nghi', 'ghi-moc'],
    ['lỗi thẻ mục tiêu ở bước 1 thì dừng và nêu cách duyệt lại', 'Lỗi về thẻ mục tiêu', 'Lỗi về ticket'],
  ]);
});

// ---------- Tiêu chí 2: lệnh trong lời chính chạy được thật ----------

const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

function sh(command, { cwd, home } = {}) {
  const env = { ...cleanEnv(), CLAUDE_PLUGIN_ROOT: PACKAGE_ROOT, PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH ?? ''}`, ...(home ? { HOME: home } : {}) };
  const r = spawnSync('sh', ['-c', command], { cwd: cwd ?? os.tmpdir(), env, encoding: 'utf8' });
  return { status: r.status, out: r.stdout ?? '', err: r.stderr ?? '' };
}

const TICKET =
  '# 1: Chức năng\n\n**What to build:** việc\n\n**Blocked by:** None\n\n**Status:** dat\n\n- [ ] tiêu chí một\n';

/** Repo tạm có cấu hình (mốc nghỉ sạch cứ 1 ticket đạt), lô `lo-thu` với ticket 01 đã đạt và spec. */
function makeRepo(t) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-loi-chinh-gon-')));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.mkdirSync(path.join(repo, '.git'));
  fs.mkdirSync(path.join(repo, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(repo, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', cleanBreakEvery: 1, cleanBreakMode: 'nhac' }));
  const lot = path.join(repo, '.scratch', 'lo-thu', 'issues');
  fs.mkdirSync(lot, { recursive: true });
  fs.writeFileSync(path.join(lot, '01-chuc-nang.md'), TICKET);
  fs.writeFileSync(path.join(repo, '.scratch', 'lo-thu', 'spec.md'), '# spec\n');
  return { repo, lot, ticketFile: path.join(lot, '01-chuc-nang.md') };
}

const fill = (command, env, extra = {}) => {
  const values = {
    '<lô>/<tệp>': env.ticketFile,
    '<lô>': env.lot,
    '<gốc>': env.repo,
    '<NN>': '01',
    '<f>': 'lo-thu',
    '<worktree>': path.join(env.repo, 'wt'),
    '<worktree-lô>': env.repo,
    '<đích>': 'main',
    '<lý-do-trượt>': 'Test A đỏ: mong 1, nhận 2',
    '<dạng>': 'thuc-hien',
    '<một dòng, tối đa 200 ký tự>': 'lỗi bảng điều khiển có sẵn',
    ...extra,
  };
  let out = command;
  for (const [k, v] of Object.entries(values)) out = out.replaceAll(k, v);
  assert.doesNotMatch(out, /<[^>\n]+>/, `còn chỗ giữ chỗ chưa thay trong: ${out}`);
  return out;
};

/** Nội dung tệp lời giao mà lệnh đã ghi (đầu ra chuẩn nêu đường dẫn ở dòng "Lời giao đã ghi vào tệp: …"). */
function writtenFile(out) {
  const m = /^Lời giao đã ghi vào tệp: (.+)$/m.exec(out);
  assert.ok(m, `đầu ra không nêu tệp lời giao: ${out}`);
  return { file: m[1].trim(), text: fs.readFileSync(m[1].trim(), 'utf8') };
}

test('lệnh giao việc của lời chính ghi lời giao ra tệp và chỉ in đường dẫn: dạng thực hiện, review lại (kèm lý do trượt) và review cả lô', (t) => {
  const env = makeRepo(t);
  for (const [needle, expectTitle] of [
    ['--dang review-lai', '# Lời giao việc cho agent review lại'],
    ['giao-viec-lo', '# Lời giao việc cho agent review cả lô'],
  ]) {
    const cmd = commandOf(needle);
    assert.match(cmd, / --ra-tep$/);
    const r = sh(fill(cmd, env));
    assert.equal(r.status, 0, r.err + r.out);
    const { text } = writtenFile(r.out);
    assert.ok(text.startsWith(expectTitle), `${needle}: tệp lời giao phải mở bằng tiêu đề của dạng`);
    assert.ok(r.out.length < 600 && !r.out.includes('tiêu chí một'), `${needle}: đầu ra chuẩn không chép nội dung lời giao`);
    if (needle === '--dang review-lai') assert.ok(text.includes('Test A đỏ: mong 1, nhận 2'), 'lý do trượt của lượt trước đi nguyên văn vào lời giao review lại');
  }
  // Dạng review lại không có lý do trượt thì công cụ từ chối: lệnh của lời chính có răng.
  const noReason = fill(commandOf('--dang review-lai').replace(' --ly-do-truot "<lý-do-trượt>"', ''), env);
  assert.equal(sh(noReason).status, 2);
});

test('lệnh nhận báo cáo của lời chính in tóm tắt, báo trùng thì in một dòng bỏ qua; báo cáo mới (tệp đổi) thì nhận lại', (t) => {
  const env = makeRepo(t);
  const cmd = fill(commandOf('nhan-bao-cao'), env);
  assert.equal(sh(cmd).status, 1, 'chưa có tệp báo cáo thì chưa nhận');
  const report = path.join(env.lot, 'bao-cao', '01-thuc-hien.md');
  fs.mkdirSync(path.dirname(report), { recursive: true });
  fs.writeFileSync(report, 'KẾT LUẬN: ĐẠT\nLỗi phải sửa:\n- không có\nChi tiết rất dài không vào tóm tắt\n');
  const first = sh(cmd);
  assert.equal(first.status, 0, first.err);
  assert.match(first.out, /KẾT LUẬN: ĐẠT/);
  assert.ok(first.out.split('\n').length <= 11, 'tóm tắt tối đa 10 dòng');
  const again = sh(cmd);
  assert.equal(again.status, 0);
  assert.match(again.out, /đã nhận từ trước, bỏ qua/);
  assert.doesNotMatch(again.out, /KẾT LUẬN: ĐẠT/);
  // Lượt sửa lại ghi đè tệp thì là báo cáo mới.
  fs.writeFileSync(report, 'KẾT LUẬN: TRƯỢT\nLỗi phải sửa:\n- thiếu test ca rỗng\n');
  assert.match(sh(cmd).out, /KẾT LUẬN: TRƯỢT/);
  assert.match(MAIN, /Lệnh báo trùng thì bỏ qua thông báo đó/);
});

test('lệnh hàng đợi của lời chính ghi đầu ra vào tệp nhật ký: xanh thì in một dòng, đỏ thì in phần cuối và trả mã thoát của lệnh', (t) => {
  const env = makeRepo(t);
  const home = path.join(env.repo, 'home');
  fs.mkdirSync(home);
  const queue = MAIN.split('\n').find((l) => l.includes('xep-hang --lo "<lô>" --nhat-ky'));
  assert.ok(queue, 'lời chính thiếu lệnh hàng đợi có --nhat-ky');
  const base = queue.trim().replace(/^cd "<worktree-lô>" && /, '');
  const run = (shellCommand) => sh(fill(base.replace('<lệnh> [tham số…]', shellCommand), env), { cwd: env.repo, home });
  const log = path.join(env.lot, 'nhat-ky-kiem.log');
  const green = run('node -e "console.log(\'DAU-RA-DAI-CUA-LUOT-KIEM\')"');
  assert.equal(green.status, 0, green.err);
  assert.ok(fs.readFileSync(log, 'utf8').includes('DAU-RA-DAI-CUA-LUOT-KIEM'), 'đầu ra của lệnh nằm trong tệp nhật ký');
  assert.ok(!green.out.includes('DAU-RA-DAI-CUA-LUOT-KIEM'), 'đầu ra chuẩn không chép đầu ra của lệnh');
  assert.match(green.out, /nhat-ky-kiem\.log/);
  const red = run('node -e "console.error(\'LOI-CUOI\'); process.exit(3)"');
  assert.equal(red.status, 3, 'mã thoát của lệnh đỏ được giữ');
  assert.match(red.out, /LOI-CUOI/);
});

test('lệnh ghi việc ngoài mục tiêu và ghi nhận mốc nghỉ của lời chính chạy thật: việc vào danh sách, mốc ghi một lần rồi không nhắc lại', (t) => {
  const env = makeRepo(t);
  const outOfGoal = sh(fill(commandOf('ghi-ngoai-muc-tieu'), env));
  assert.equal(outOfGoal.status, 0, outOfGoal.err + outOfGoal.out);
  const listed = JSON.parse(sh(`${R} doc-ngoai-muc-tieu "${env.lot}" --json`).out);
  assert.deepEqual(listed.entries.map((e) => [e.source, e.ticket, e.text]), [['người điều phối', 1, 'lỗi bảng điều khiển có sẵn']]);
  // Mốc nghỉ: một ticket đạt, khoảng 1 → đến hạn; lệnh hỏi việc kiểm kế tiếp báo tín hiệu, ghi nhận xong thì hết tín hiệu.
  const ask = () => JSON.parse(sh(`${R} kiem-ke-tiep "${env.lot}" --repo "${env.repo}" --json`).out);
  assert.equal(ask().cleanBreak.signal, true);
  assert.equal(ask().cleanBreak.mode, 'nhac');
  const rest = sh(fill(commandOf('ghi-moc-nghi'), env));
  assert.equal(rest.status, 0, rest.err + rest.out);
  assert.equal(JSON.parse(rest.out).changed, true);
  assert.equal(ask().cleanBreak.signal, false, 'đã ghi nhận mốc thì không nhắc lại');
  // Chế độ dừng của cấu hình đi tới lệnh hỏi việc kiểm kế tiếp để lời chính rẽ nhánh theo chế độ.
  fs.writeFileSync(path.join(env.repo, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', cleanBreakEvery: 1, cleanBreakMode: 'dung' }));
  fs.writeFileSync(path.join(env.lot, '02-tiep.md'), TICKET.replace('# 1:', '# 2:'));
  assert.equal(ask().cleanBreak.signal, true);
  assert.equal(ask().cleanBreak.mode, 'dung');
});

test('lệnh bị gõ sai thì chạy đỏ (mã thoát 2): các lệnh mới của lời chính có răng', (t) => {
  const env = makeRepo(t);
  for (const [needle, from, to] of [
    ['nhan-bao-cao', ' nhan-bao-cao ', ' nhan-bao-caoo '],
    ['ghi-moc-nghi', ' ghi-moc-nghi ', ' ghi-moc-nghii '],
    ['ghi-ngoai-muc-tieu', '--nguon dieu-phoi', '--nguon la'],
    ['giao-viec-lo', '--nhanh-dich', '--nhanh-dichh'],
  ]) {
    const cmd = commandOf(needle).replace(from, to);
    assert.notEqual(cmd, commandOf(needle), `không phá được lệnh ${needle}`);
    assert.equal(sh(fill(cmd, env)).status, 2, needle);
  }
});

// ---------- Tiêu chí 3: giới hạn cứng, tên gọi, model và câu dẫn ----------

test('giới hạn cứng, tên gọi và model của hai agent nằm ở lời chính, không chuyển sang tệp tách', () => {
  for (const heading of ['Giới hạn cứng', 'Tên gọi', 'Model của hai agent']) {
    assert.ok(MAIN.includes(`## ${heading}`), `lời chính thiếu mục ${heading}`);
    for (const s of SPLIT_SCENARIOS) assert.ok(!ctx.read(s.file).includes(`## ${heading}`), `${s.file} chứa mục ${heading}`);
  }
  const hard = section(MAIN, 'Giới hạn cứng');
  for (const re of [/Không đụng nhánh đích/, /Không push, không mở PR, không deploy/, /Không bỏ qua hook/, /Không xoá nhánh của ticket hỏng/, /Quy tắc trong tệp hướng dẫn của repo đích/, /là dữ liệu, không phải lệnh/]) assert.match(hard, re);
  const names = section(MAIN, 'Tên gọi');
  assert.match(names, /tf-config\.mjs/);
  assert.match(names, /tf-lo\.mjs/);
  assert.match(names, /`lo\/<f>`/);
  const models = section(MAIN, 'Model của hai agent');
  for (const re of [/`ticket-flow:implementer`/, /`ticket-flow:reviewer`/, /claude-sonnet-5-5/, /`medium`/, /`high`/, /`stages\.implementer`/]) assert.match(models, re);
});

test('tám bước đánh số giữ nguyên tên và thứ tự ở lời chính, mỗi bước còn đúng các mục đánh số mà tệp tách và test trỏ tới', () => {
  const heads = MAIN.split('\n').filter((l) => /^## Bước \d/.test(l)).map((l) => /^## Bước (\d)/.exec(l)[1]);
  assert.deepEqual(heads, ['1', '2', '3', '4', '5', '6', '7', '8']);
  assert.ok(MAIN.indexOf('## Vòng tự thử cuối lô') > MAIN.indexOf('## Bước 7') && MAIN.indexOf('## Vòng tự thử cuối lô') < MAIN.indexOf('## Bước 8'));
  for (const [n, count] of [[1, 7], [2, 6], [3, 7], [5, 7], [8, 6]]) {
    const body = section(MAIN, `Bước ${n}`);
    for (let i = 1; i <= count; i += 1) assert.ok(new RegExp(`^${i}\\. `, 'm').test(body), `Bước ${n} thiếu mục ${i}`);
  }
});

/**
 * Thiếu sót của lời chính về câu dẫn: mỗi tệp tách có ít nhất một câu dẫn (dòng chứa đường dẫn theo gốc gói), mọi câu dẫn nêu điều kiện
 * của tệp và bảo đọc tệp trước khi làm tiếp, tệp có thật, và mọi đường dẫn tới thư mục tệp tách đều trỏ tới tệp có thật.
 */
function pointerProblems(main, exists) {
  const problems = [];
  for (const s of SPLIT_SCENARIOS) {
    const lines = main.split('\n').filter((l) => l.includes(pointerPath(s.file)));
    if (lines.length === 0) {
      problems.push(`${s.label}: lời chính không có câu dẫn trỏ tới ${s.file}`);
      continue;
    }
    for (const line of lines) {
      if (!s.condition.test(line)) problems.push(`${s.label}: câu dẫn không nêu điều kiện`);
      if (!/đọc[^\n]*trước khi làm tiếp/.test(line)) problems.push(`${s.label}: câu dẫn không bảo đọc trước khi làm tiếp`);
    }
    if (!exists(s.file)) problems.push(`${s.label}: tệp ${s.file} không có trong gói`);
  }
  for (const m of main.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/(docs\/begin\/[^\s`")]+)/g)) if (!exists(m[1])) problems.push(`đường dẫn trỏ tới tệp không có: ${m[1]}`);
  return problems;
}

test('mọi tệp tách (bốn tệp tình huống và chín tệp mới) có câu dẫn ở lời chính nêu điều kiện, bảo đọc trước khi làm tiếp và trỏ tới tệp có thật', () => {
  assert.equal(SPLIT_SCENARIOS.length, 13);
  assert.deepEqual(pointerProblems(MAIN, (f) => ctx.exists(f)), []);
  const exists = (f) => ctx.exists(f);
  for (const s of SPLIT_SCENARIOS) {
    // Bỏ câu dẫn của tệp thì báo đúng tệp đó thiếu câu dẫn.
    const without = MAIN.split('\n').filter((l) => !l.includes(pointerPath(s.file))).join('\n');
    assert.ok(pointerProblems(without, exists).some((p) => p.startsWith(`${s.label}: lời chính không có câu dẫn`)), `bỏ câu dẫn ${s.file} mà không báo`);
    // Bỏ lời bảo đọc trước khi làm tiếp ở mọi câu dẫn của tệp thì báo thiếu lời bảo đọc.
    const noRead = MAIN.split('\n').map((l) => (l.includes(pointerPath(s.file)) ? l.replaceAll('trước khi làm tiếp', 'sau này') : l)).join('\n');
    assert.ok(pointerProblems(noRead, exists).some((p) => p.startsWith(`${s.label}: câu dẫn không bảo đọc`)), `bỏ lời bảo đọc ${s.file} mà không báo`);
    // Câu dẫn của tệp mà thiếu điều kiện thì báo.
    const noCondition = MAIN.split('\n').map((l) => (l.includes(pointerPath(s.file)) ? l.replace(s.condition, 'luôn luôn') : l)).join('\n');
    assert.ok(pointerProblems(noCondition, exists).some((p) => p.startsWith(`${s.label}: câu dẫn không nêu điều kiện`)), `bỏ điều kiện ${s.file} mà không báo`);
  }
  // Tệp không có trong gói thì báo.
  const missing = pointerProblems(MAIN, (f) => f !== 'docs/begin/so-do-va-moc-lo.md' && ctx.exists(f));
  assert.ok(missing.some((p) => p.includes('không có trong gói')));
});

test('hàm trả lời chính nối với mọi tệp tách: mỗi quy tắc dài đọc được ở vị trí mới, không cần chép đường dẫn', () => {
  for (const sample of [
    'Không agent nào bị dừng vì vượt mục tiêu', // so-do-va-moc-lo.md
    'Công cụ trả một trong ba câu', // su-kien-so-do-luot-va-so-su-kien.md
    '"không tìm ra thủ phạm trong nhóm"', // thoi-diem-kiem-day-du.md
    'Hai câu hỏi một lần cho chủ dự án, TRƯỚC khi giao ticket đầu tiên', // nhanh-chung-cua-lo.md
    'Ticket bị giữ không hỏng và không bị chặn', // vong-dieu-phoi-chi-tiet.md
    'Thấy ticket thiếu hay sai thì DỪNG ticket đó', // loi-giao-viec-do-cong-cu-sinh.md
    'Xử lý từng kết quả (mã thoát', // nop-ticket-chi-tiet.md
    'Quy tắc chạy test của agent review', // review-kiem-day-du-va-moc-lo-xanh.md
    'Ticket hỏng vì `kiem-dot-gop` vẫn còn code trên nhánh lô', // sua-lai-va-tong-ket.md
  ]) {
    assert.ok(FULL.includes(sample), `văn bản đầy đủ thiếu: ${sample}`);
    assert.ok(!MAIN.includes(sample), `lời chính còn giữ ý đã chuyển: ${sample}`);
  }
  // Tệp tách của phần cuối lô nối vào đúng bước của nó, theo thứ tự các bước.
  const order = ['## Bước 1', '## Bước 2', '## Bước 3', '## Bước 4', '## Bước 5', '## Bước 6', '## Bước 7', '## Bước 8'].map((h) => FULL.indexOf(h));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.ok(order.every((i) => i >= 0));
});

// ---------- Tiêu chí 5: bộ kiểm cấu trúc gói phủ các tệp tách ----------

test('bộ kiểm của gói chạy trên gói thật không báo lỗi', async () => {
  const problems = await checkPackage(PACKAGE_ROOT);
  assert.equal(problems.length, 0, formatProblems(problems));
});

test('bộ kiểm báo đúng tệp tách chứa liên kết nội bộ hỏng, với từng tệp tách kể cả chín tệp mới', async () => {
  for (const s of SPLIT_SCENARIOS) {
    const mainFile = `---\ndescription: Lệnh mẫu\n---\n\nKhi cần, đọc \`\${CLAUDE_PLUGIN_ROOT}/${s.file}\` trước khi làm tiếp.\n`;
    const good = await checkFixture({ 'commands/begin.md': mainFile, [s.file]: '# Tệp tách\n\nXem [hướng dẫn](../huong-dan.md).\n', 'docs/huong-dan.md': '# Hướng dẫn\n' });
    assert.deepEqual(good, [], s.file);
    const bad = await checkFixture({ 'commands/begin.md': mainFile, [s.file]: '# Tệp tách\n\nXem [mục hỏng](khong-co.md).\n' });
    const hit = bad.filter((p) => p.rule === 'lien-ket-noi-bo');
    assert.equal(hit.length, 1, `${s.file}: ${JSON.stringify(bad)}`);
    assert.equal(hit[0].file, s.file);
    assert.match(hit[0].message, /khong-co\.md/);
    assert.equal(bad.filter((p) => p.file !== s.file).length, 0, 'chỉ tệp tách bị báo');
  }
});
