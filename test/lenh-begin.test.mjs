// Kiểm cấu trúc lệnh /begin (commands/begin.md) và hai agent của gói (agents/implementer.md, agents/reviewer.md).
// Phần điều phối bằng lời nhắc không chạy được trong test; ở đây kiểm lời nhắc nêu đủ trình tự, giới hạn cứng,
// và mọi lệnh-con, tên agent nó nhắc tới có thật trong gói.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { readMainWithSplits } from '../lib/check/tep-tach.mjs';
import { DEFAULTS } from '../lib/config/index.mjs';
import { TICKET_STATUSES } from '../lib/tickets/index.mjs';
import { RESULT_FIELDS } from '../lib/tickets/write.mjs';

const ctx = createContext(PACKAGE_ROOT);
const FILE = 'commands/begin.md';
const PREFIX = 'ticket-flow:';
/** Công cụ chỉ đọc mà agent review được phép có. */
const READ_TOOLS = new Set(['Read', 'Grep', 'Glob', 'Bash']);
/** Công cụ sửa tệp: agent review không được có. */
const EDIT_TOOLS = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'];

const frontmatter = (file) => {
  const fm = parseFrontmatter(ctx.read(file));
  assert.ok(fm.ok, `${file}: ${fm.error}`);
  return fm;
};
/** Lời chính mở rộng bằng các tệp tách của phần dài (văn bản đầy đủ của từng bước). */
const body = () => readMainWithSplits(ctx);

/** Phần thân từ tiêu đề `## <đầu>` tới tiêu đề `## ` kế tiếp. */
function section(text, heading) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Tên agent khai trong gói: `name` ở phần đầu mỗi tệp agents/*.md. */
function packageAgents() {
  const out = new Map();
  for (const f of ctx.files.filter((x) => /^agents\/[^/]+\.md$/.test(x))) {
    const fm = parseFrontmatter(ctx.read(f));
    if (fm.ok && fm.data.name) out.set(fm.data.name, f);
  }
  return out;
}

/** Danh sách công cụ của trường `tools` (chuỗi phân cách bằng dấu phẩy); không khai thì null. */
const parseTools = (raw) => (raw === undefined ? null : raw.split(',').map((t) => t.trim()).filter(Boolean));

/** Vấn đề của trường `tools` với yêu cầu "chỉ đọc": thiếu trường (= mọi công cụ), có công cụ sửa tệp, hay công cụ ngoài danh sách đọc. */
function readOnlyProblems(rawTools) {
  const tools = parseTools(rawTools);
  if (tools === null || tools.length === 0) return ['không khai tools (agent sẽ có mọi công cụ, kể cả sửa tệp)'];
  const problems = [];
  for (const t of tools) {
    if (EDIT_TOOLS.includes(t)) problems.push(`có công cụ sửa tệp: ${t}`);
    else if (!READ_TOOLS.has(t)) problems.push(`có công cụ ngoài danh sách đọc: ${t}`);
  }
  return problems;
}

/** Tên agent được giao việc trong lời nhắc: `ticket-flow:<tên>` không đứng sau dấu `/` (dấu `/` là gọi lệnh). */
const agentRefs = (text) => [...new Set([...text.matchAll(/(?<![/\w-])ticket-flow:([a-z0-9-]+)/g)].map((m) => m[1]))];
/** Lệnh của gói được nhắc: `/ticket-flow:<tên>`. */
const commandRefs = (text) => [...new Set([...text.matchAll(/\/ticket-flow:([a-z0-9-]+)/g)].map((m) => m[1]))];

/** Vấn đề: tên agent được nhắc mà gói không có agent nào mang tên đó. */
const agentNameProblems = (text, agents) => agentRefs(text).filter((n) => !agents.has(n)).map((n) => `${PREFIX}${n} không có trong gói`);

// ---------- Lệnh dòng lệnh thật của gói ----------

const BIN = (name) => path.join(PACKAGE_ROOT, 'bin', name);
const env = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
const runCli = (name, args, cwd) => spawnSync(process.execPath, [BIN(name), ...args], { cwd, env: env(), encoding: 'utf8' });

/** Lệnh-con của tf-lo và các tuỳ chọn mỗi lệnh-con nhận, đọc từ chính trợ giúp của CLI. */
function tfLoCommands() {
  const r = runCli('tf-lo.mjs', ['--help'], os.tmpdir());
  assert.equal(r.status, 0, r.stderr);
  const map = new Map();
  for (const line of r.stdout.split('\n')) {
    const m = /^ {2}([a-z][a-z-]*) (.*)$/.exec(line);
    if (m) map.set(m[1], new Set([...m[2].matchAll(/--[a-z][a-z-]*/g)].map((x) => x[0])));
  }
  assert.ok(map.size > 0, `không đọc được lệnh-con từ trợ giúp:\n${r.stdout}`);
  return map;
}

/** Lệnh-con của tf-config, đọc từ thông báo lỗi khi gọi lệnh-con lạ. */
function tfConfigCommands() {
  const r = runCli('tf-config.mjs', ['khong-co-lenh-nay'], os.tmpdir());
  assert.equal(r.status, 2);
  const m = /Dùng: ([^\n]+?)\.?\s*$/m.exec(r.stderr);
  assert.ok(m, `không đọc được danh sách lệnh-con:\n${r.stderr}`);
  return new Set(m[1].split('|').map((s) => s.trim()));
}

const COMMON_FLAGS = new Set(['--json', '--help']);

/** Các lần gọi `<bin>.mjs" <lệnh-con> …` trong văn bản (tới hết dòng hoặc dấu backtick). */
const invocations = (text, bin) =>
  [...text.matchAll(new RegExp(`${bin.replace('.', '\\.')}"\\s+([a-z][a-z-]*)([^\`\\n]*)`, 'g'))].map((m) => ({
    sub: m[1],
    flags: [...m[2].matchAll(/(?<![\w-])--[a-z][a-z-]*/g)].map((x) => x[0]),
    statuses: [...m[2].matchAll(/--trang-thai\s+([a-z-]+)/g)].map((x) => x[1]),
  }));

/** Vấn đề: lệnh-con, tuỳ chọn hay trạng thái được nhắc mà CLI thật không có. */
function cliProblems(text, { tfLo, tfConfig }) {
  const problems = [];
  for (const { sub, flags, statuses } of invocations(text, 'tf-lo.mjs')) {
    if (!tfLo.has(sub)) {
      problems.push(`tf-lo không có lệnh-con "${sub}"`);
      continue;
    }
    for (const f of flags) if (!tfLo.get(sub).has(f) && !COMMON_FLAGS.has(f)) problems.push(`tf-lo ${sub} không nhận ${f}`);
    for (const s of statuses) if (!TICKET_STATUSES.includes(s)) problems.push(`trạng thái không hợp lệ: ${s}`);
  }
  for (const { sub } of invocations(text, 'tf-config.mjs')) {
    if (!tfConfig.has(sub)) problems.push(`tf-config không có lệnh-con "${sub}"`);
  }
  return problems;
}

// ---------- Tiêu chí 1: hai agent ----------

test('hai agent tồn tại, đủ phần đầu tệp, khai model và mức suy luận đúng mặc định của chặng (đọc từ DEFAULTS)', () => {
  for (const [file, stage] of [
    ['agents/implementer.md', 'implementer'],
    ['agents/reviewer.md', 'reviewer'],
  ]) {
    assert.ok(ctx.files.includes(file), `thiếu ${file}`);
    const { data } = frontmatter(file);
    assert.equal(data.name, stage, `${file}: name`);
    assert.ok(data.description?.trim(), `${file}: thiếu description`);
    assert.equal(data.model, DEFAULTS.stages[stage].model, `${file}: model`);
    assert.equal(data.effort, DEFAULTS.stages[stage].effort, `${file}: effort`);
  }
  // Spec chốt: hai agent cùng Sonnet 5.5; agent thực hiện mức medium, agent review mức high.
  assert.match(DEFAULTS.stages.implementer.model, /sonnet/);
  assert.equal(DEFAULTS.stages.implementer.effort, 'medium');
});

test('agent review chỉ có công cụ đọc, không có công cụ sửa tệp', () => {
  const { data } = frontmatter('agents/reviewer.md');
  assert.deepEqual(readOnlyProblems(data.tools), []);
  // Kiểm chính hàm kiểm: đỏ khi thiếu tools hoặc có công cụ sửa tệp.
  assert.ok(readOnlyProblems(undefined).length);
  assert.ok(readOnlyProblems('Read, Edit').some((p) => p.includes('Edit')));
  assert.ok(readOnlyProblems('Read, Write, Bash').some((p) => p.includes('Write')));
});

test('agent thực hiện có ràng buộc cứng: chỉ sửa trong worktree, không đụng hook, ghép tài liệu, dựng phụ thuộc không đổi tệp khoá', () => {
  const { data, body: text } = frontmatter('agents/implementer.md');
  const tools = parseTools(data.tools);
  if (tools) for (const t of ['Edit', 'Write']) assert.ok(tools.includes(t), `agent thực hiện cần ${t}`);
  for (const [what, re] of [
    ['chỉ sửa trong worktree riêng của ticket', /Chỉ sửa tệp bên trong worktree riêng của ticket được giao/],
    ['không push, không đổi nhánh', /không đổi nhánh.*không push/],
    ['không sửa, không bỏ qua hook', /Không sửa hook commit, không bỏ qua hook \(không `--no-verify`/],
    ['ghép tài liệu theo cấu hình', /`repo\.docCoupling`.*với mỗi tệp code đã sửa, tìm tài liệu ghép/],
    ['thư mục phụ thuộc là liên kết dựng sẵn, không cài hay sao chép', /không cài, không sao chép, không xoá nó/],
    ['không đổi tệp khoá', /không đổi tệp khoá/],
    ['commit mới khi sửa', /tạo commit MỚI/],
    ['mỗi tiêu chí có test', /Mỗi tiêu chí `- \[ \]` phải có ít nhất một test/],
  ]) assert.match(text, re, `agent thực hiện thiếu: ${what}`);
});

test('agent review chỉ đọc, không thấy hội thoại của agent thực hiện, xem diff ba chấm, trả đúng định dạng kết luận', () => {
  const text = frontmatter('agents/reviewer.md').body;
  assert.match(text, /không thấy hội thoại hay báo cáo của agent thực hiện/);
  assert.match(text, /Chỉ đọc\. Không sửa/);
  assert.match(text, /diff <nhánh-lô>\.\.\.<nhánh-ticket>/);
  assert.match(text, /ngay trong thư mục lô/);
  for (const line of ['KẾT LUẬN: ĐẠT | TRƯỢT', 'Tiêu chí:', 'Lỗi phải sửa:', 'Ghi chú không chặn:']) {
    assert.ok(text.includes(line), `định dạng trả lời thiếu: ${line}`);
  }
});

// ---------- Tiêu chí 2: lệnh tồn tại, phần đầu tệp, gọi CLI của gói ----------

test('lệnh /begin tồn tại, có description, argument-hint một tham số tuỳ chọn (không còn số song song), không đặt model', () => {
  assert.ok(ctx.files.includes(FILE), `thiếu ${FILE}`);
  const { data } = frontmatter(FILE);
  assert.ok(data.description?.trim(), 'thiếu description');
  assert.equal(data['argument-hint'], '[thư mục lô]');
  assert.equal(data.model, undefined, 'người điều phối chạy theo model phiên; không đặt model');
  assert.match(body(), /\$ARGUMENTS/);
});

test('lệnh gọi CLI của gói qua CLAUDE_PLUGIN_ROOT cho cấu hình, kiểm lô, frontier và ghi kết quả', () => {
  const text = body();
  const plugin = (bin, rest) => `node "\${CLAUDE_PLUGIN_ROOT}/bin/${bin}" ${rest}`;
  assert.ok(text.includes(plugin('tf-config.mjs', 'show --json')), 'phải đọc cấu hình bằng tf-config show --json');
  assert.ok(text.includes(plugin('tf-lo.mjs', 'kiem "<lô>"')), 'phải kiểm lô bằng tf-lo kiem');
  assert.ok(text.includes(plugin('tf-lo.mjs', 'frontier "<lô>" --json')), 'phải hỏi frontier bằng tf-lo frontier');
  const ghi = invocations(text, 'tf-lo.mjs').filter((i) => i.sub === 'ghi');
  const written = new Set(ghi.flatMap((i) => i.statuses));
  // `dang-chay` do lệnh nhận ticket ghi, người điều phối không còn lệnh ghi riêng cho nó.
  for (const s of ['dat', 'hong', 'bi-chan']) assert.ok(written.has(s), `thiếu lệnh ghi trạng thái ${s}`);
  assert.ok(!written.has('dang-chay') || invocations(text, 'tf-lo.mjs').some((i) => i.sub === 'nhan-ticket'), 'có nhận ticket thì không ghi tay dang-chay');
  // Mỗi kết quả cuối (đạt, hỏng) ghi model đã dùng.
  for (const i of ghi.filter((x) => x.statuses.some((s) => s === 'dat' || s === 'hong'))) {
    assert.ok(i.flags.includes('--model'), `lệnh ghi ${i.statuses} thiếu --model`);
  }
  assert.ok(ghi.some((i) => i.statuses.includes('dat') && i.flags.includes('--tich-het')), 'đạt thì tích tiêu chí');
});

test('mọi lệnh-con, tuỳ chọn và trạng thái của tf-lo, tf-config nhắc trong lệnh có trong CLI thật', () => {
  const clis = { tfLo: tfLoCommands(), tfConfig: tfConfigCommands() };
  assert.deepEqual(cliProblems(body(), clis), []);
  // Hàm kiểm đỏ khi lời nhắc gọi lệnh-con, tuỳ chọn hay trạng thái không có.
  const bad = [
    'node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" chay "<lô>"',
    'node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi "<tệp>" --trang-thai xong --khong-co',
    'node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" doc --json',
  ].join('\n');
  const problems = cliProblems(bad, clis);
  for (const re of [/"chay"/, /--khong-co/, /xong/, /"doc"/]) assert.ok(problems.some((p) => re.test(p)), `${re}: ${problems}`);
});

test('tuỳ chọn của tf-config nhắc trong lệnh được CLI nhận (chạy thật trên repo tạm chưa có cấu hình)', (t) => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-begin-'));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  const calls = [...body().matchAll(/tf-config\.mjs" (show[^`\n]*)/g)].map((m) => m[1].trim().split(/\s+/));
  assert.ok(calls.length > 0);
  for (const args of calls) {
    const r = runCli('tf-config.mjs', [...args, '--repo', repo], repo);
    assert.equal(r.status, 1, `${args.join(' ')}: mong mã 1 (chưa có cấu hình), được ${r.status}: ${r.stderr}`);
    assert.match(r.stderr, /\/ticket-flow:setup/);
  }
});

test('lệnh dừng sớm khi không phải repo git, nhánh đích không có, lô lỗi, thiếu cấu hình; không có lệnh nào để kiểm thì không có lượt kiểm đầy đủ', () => {
  const s1 = section(body(), 'Bước 1');
  assert.match(s1, /git rev-parse --show-toplevel`\. Lỗi thì nói thư mục này không phải repo git rồi dừng/);
  assert.match(s1, /refs\/heads\/<đích>.*Không có thì nói nhánh đích không tồn tại.*rồi dừng/);
  assert.match(s1, /Mã thoát 1: lô có lỗi.*rồi dừng, không chạy ticket nào/);
  const missing = s1.split('\n').find((l) => l.includes('Mã thoát 1: repo chưa có cấu hình'));
  assert.ok(missing, 'thiếu nhánh chưa có cấu hình');
  assert.match(missing, /`\/ticket-flow:setup`.*dừng/);
  assert.match(s1, /Lệnh của lượt kiểm đầy đủ trống.*không có lượt kiểm đầy đủ cuối lô, lô chỉ qua cổng commit và review/);
  assert.doesNotMatch(s1, /`<N>`|số song song|--song-song/, 'bước 1 không còn tham số số song song ở dòng lệnh');
  assert.match(s1, /lô mới nhất/);
});

// ---------- Tiêu chí 3: trình tự điều phối ----------

test('các bước đánh số liên tục 1..8 và kết bằng dòng "Bước tiếp theo" là review', () => {
  const text = body();
  const steps = [...text.matchAll(/^## Bước (\d+):/gm)].map((m) => Number(m[1]));
  assert.deepEqual(steps, [1, 2, 3, 4, 5, 6, 7, 8]);
  const last = section(text, 'Bước 8');
  assert.match(last, /`Bước tiếp theo: \/ticket-flow:review <thư mục lô>`/);
  assert.match(last, /nhánh ticket giữ lại của ticket hỏng/);
});

test('nhánh lô cắt từ nhánh đích (dùng tiếp khi chạy lại); mỗi ticket một worktree riêng do lệnh nhận ticket dựng, nhánh cắt từ đầu nhánh lô, dựng phụ thuộc bằng lệnh của công cụ', () => {
  const text = body();
  const s2 = section(text, 'Bước 2');
  assert.match(s2, /git branch "lo\/<f>" "<đích>"/);
  assert.match(s2, /Đã có \(chạy lại sau khi ngắt\) thì dùng tiếp/);
  assert.match(s2, /KHÔNG làm trên checkout chính/);
  assert.match(s2, /dung-thu-muc-lo "<worktree-lô>" --checkout-chinh "<gốc>"/);
  const s3 = section(text, 'Bước 3');
  assert.match(s3, /nhan-ticket "<lô>" --ticket <NN> --checkout-chinh "<gốc>" --thu-muc-lo "<worktree-lô>"/);
  assert.match(s3, /worktree `<worktree>` và nhánh `ticket\/<f>\/<NN>` cắt từ đầu nhánh lô, dựng phụ thuộc, ghi `dang-chay`, mở chặng `thuc-hien`/);
  assert.match(s3, /Người điều phối không tự tạo worktree, không tự `git checkout -b`/);
  // Không còn chuỗi lệnh rời của luồng một thư mục, không còn chép phụ thuộc thủ công hay `npm ci`.
  assert.doesNotMatch(text, /git worktree add -b|checkout -b "ticket/);
  assert.doesNotMatch(text, /`<N>`|số song song ở|tối đa .{0,5}agent thực hiện cùng lúc/);
  assert.doesNotMatch(text, /nhân bản sang|npm ci/);
  // Nhận ticket (đã ghi đang chạy) trước khi giao agent: lời giao việc là đầu ra của lệnh nhận ticket.
  assert.ok(s3.indexOf('nhan-ticket "<lô>"') < s3.indexOf('`ticket-flow:implementer`'));
});

// Lời giao việc không còn do người điều phối tự soạn mà do công cụ sinh (`tf-lo giao-viec`). Văn bản lệnh nêu công cụ đưa gì vào
// đầu ra; nội dung thật của đầu ra (worktree tuyệt đối, ticket, ticket song song, lệnh test, ngôn ngữ, hook, ghép tài liệu,
// commit trên nhánh ticket, diff ba chấm của lời giao review) được canh ở lenh-begin-giao-viec-do-cong-cu-sinh.test.mjs
// bằng cách chạy thật các lệnh lấy từ văn bản.
test('lời giao việc do công cụ sinh: văn bản lệnh nêu đầu ra có đường dẫn tuyệt đối của thư mục lô, ticket, lệnh test, ngôn ngữ, hook, ghép tài liệu, chỉ dẫn của dạng; người điều phối ghi ra tệp rồi giao bằng lời ngắn cố định', () => {
  const s = section(body(), 'Lời giao việc do công cụ sinh');
  assert.doesNotMatch(s, /ticket đang chạy song song/);
  for (const [what, re] of [
    ['thư mục lô tuyệt đối', /đường dẫn tuyệt đối của tệp ticket, spec, thư mục lô và hai nhánh/],
    ['nội dung ticket', /nguyên văn tệp ticket/],
    ['lệnh test, ngôn ngữ, hook', /cấu hình liên quan \(lệnh test, ngôn ngữ, hook commit và lệnh kiểm của hook/],
    ['ghép tài liệu', /`repo\.docCoupling` bật/],
    ['chỉ dẫn cố định của từng dạng', /chỉ dẫn cố định của từng dạng/],
    ['ghi lời giao ra tệp, gọi agent bằng lời ngắn cố định', /tuỳ chọn `--ra-tep`[\s\S]*lời ngắn cố định|MỘT lời ngắn cố định/],
  ]) assert.match(s, re, `lời giao việc thiếu: ${what}`);
});

test('cổng kiểm của ticket: review độc lập không kèm hội thoại agent thực hiện, lời giao review do công cụ sinh, kết luận đủ các tiêu đề của agent review (người điều phối không chạy test từng ticket, xem lenh-begin-cong-kiem-hai-tang.test.mjs)', () => {
  const s4 = section(body(), 'Bước 5');
  assert.match(s4, /`ticket-flow:reviewer`/);
  assert.match(s4, /KHÔNG đưa hội thoại hay báo cáo của agent thực hiện/);
  assert.match(s4, /lời giao `review` do công cụ sinh/);
  // So từng ký tự với tệp agent review nằm ở lenh-begin-giao-viec-do-cong-cu-sinh.test.mjs; ở đây kiểm đủ tiêu đề.
  for (const line of ['KẾT LUẬN: ĐẠT | TRƯỢT', 'Tiêu chí:', 'Đối chiếu sự kiện:', 'Danh mục kiểm:', 'Lỗi phải sửa:', 'Ghi chú không chặn:']) {
    assert.ok(s4.split('\n').includes(line), `định dạng kết luận của lệnh thiếu: ${line}`);
  }
});

test('nộp ticket bằng một lệnh (công cụ tự gộp, tự ghi trượt), ghi đạt, rồi lượt kiểm đầy đủ sau gộp và dọn nhánh, worktree ticket; gộp hỏng là một lần trượt do công cụ ghi', () => {
  const s4 = section(body(), 'Bước 4');
  const s5 = section(body(), 'Bước 5');
  assert.match(s4, /nop-ticket "<lô>" --ticket <NN> --checkout-chinh "<gốc>" --thu-muc-lo "<worktree-lô>"/);
  assert.doesNotMatch(`${s4}\n${s5}`, /merge --ff-only "ticket|merge --no-ff|reset --hard/, 'gộp là việc của lệnh nộp ticket, không còn lệnh git gộp rời');
  assert.match(s4, /công cụ đã tự ghi lần trượt cho các kết quả không phải `da-gop`/);
  assert.match(s5, /Lượt kiểm đầy đủ: theo thời điểm của cấu hình/);
  assert.match(s5, /Ghi chú không chặn/);
  assert.match(s5, /git -C "<worktree-lô>" worktree remove "<worktree>"/);
  assert.match(s5, /git -C "<worktree-lô>" branch -d "ticket\/<f>\/<NN>"/);
  assert.ok(s5.indexOf('--trang-thai dat') < s5.indexOf('branch -d'), 'ghi kết quả trước khi xoá nhánh');
});

test('trượt thì trả lại chính agent thực hiện kèm lý do cụ thể, tối đa maxFixAttempts lần; hết lượt ghi hỏng, giữ nhánh ticket và chuyển về nhánh lô', () => {
  const s6 = section(body(), 'Bước 6');
  assert.match(s6, new RegExp(`\`maxFixAttempts\` của cấu hình \\(mặc định ${DEFAULTS.maxFixAttempts}\\)`));
  assert.match(s6, /CHÍNH agent thực hiện của ticket đó, làm việc trong `<worktree>` của ticket \(tiếp tục agent cũ bằng công cụ nhắn tin/);
  assert.match(s6, /commit MỚI/);
  assert.match(s6, /dạng `review-lai`[^\n]*kiểm lại đúng các ca/);
  assert.match(s6, /Review lại chỉ phần sửa/);
  // Lời dặn "gộp `lo/<f>` vào nhánh ticket, giải xung đột…" không còn do người điều phối viết: nằm trong đầu ra dạng sua-lai,
  // canh bằng đầu ra thật ở lenh-begin-giao-viec-do-cong-cu-sinh.test.mjs. Ở văn bản chỉ còn lý do truyền cho từng loại trượt.
  assert.match(s6, /Xung đột khi gộp: `--ly-do-truot` là danh sách tệp xung đột/);
  assert.match(s6, /chỉ dẫn của dạng `sua-lai` do công cụ sinh/);
  assert.match(s6, /ghi hỏng kèm lý do, GIỮ nhánh và worktree của ticket để người dùng xem lại \(bước 3 mục 6; thư mục lô sạch, đứng ở nhánh lô\)/);
  assert.match(s6, /--trang-thai hong --sua <số lần đã sửa> --ly-do/);
});

test('ticket bị chặn bởi ticket hỏng ghi bi-chan kèm lý do trước khi tin cờ done; ticket không phụ thuộc chạy tiếp', () => {
  const text = body();
  const s3 = section(text, 'Bước 3');
  assert.match(s3, /`markBlocked`/);
  assert.match(s3, /--trang-thai bi-chan --ly-do "<reason>"/);
  assert.match(s3, /TRƯỚC khi tin cờ `done`/);
  assert.match(s3, /Ticket không phụ thuộc ticket hỏng vẫn chạy tiếp/);
  const s7 = section(text, 'Bước 7');
  assert.match(s7, /ticket hỏng/);
  assert.match(s7, /lô không dừng vì một ticket hỏng/);
});

// ---------- Tiêu chí 4: giới hạn cứng ----------

test('lệnh có giới hạn cứng: không đụng nhánh đích, không push, không bỏ qua hook, không sửa thư mục làm việc chính', () => {
  const text = body();
  const g = section(text, 'Giới hạn cứng');
  assert.match(g, /Không đụng nhánh đích: không checkout, không commit, không gộp, không reset nhánh đích/);
  assert.match(g, /Không push/);
  assert.match(g, /Không bỏ qua hook \(`--no-verify`/);
  assert.match(g, /Không sửa tệp trong thư mục làm việc chính/);
  assert.ok(text.indexOf('## Giới hạn cứng') < text.indexOf('## Bước 1:'), 'giới hạn cứng đứng trước các bước');
  // Không lệnh nào trong lời nhắc push hay ghi vào nhánh đích.
  assert.doesNotMatch(text, /git push/);
  for (const line of text.split('\n').filter((l) => /git .*<đích>/.test(l))) {
    // Chỉ sáu cách dùng nhánh đích, đều chỉ đọc nhánh đích và chỉ ghi vào nhánh lô: kiểm tồn tại, cắt nhánh lô,
    // đọc commit của riêng nhánh lô, đưa nhánh lô lên đầu nhánh đích bằng tiến thẳng trong thư mục lô, gộp nhánh đích
    // vào nhánh lô (chỉ khi chủ dự án đồng ý, trong thư mục lô), và đọc mã commit đầu nhánh đích để tách HEAD của
    // thư mục lô ra đó (không checkout nhánh đích).
    assert.match(
      line,
      /git rev-parse --verify --quiet "refs\/heads\/<đích>"|git branch "lo\/<f>" "<đích>"|git -C "<worktree-lô>" log --oneline "<đích>\.\.lo\/<f>"|git -C "<worktree-lô>" merge --ff-only "<đích>"|git -C "<worktree-lô>" merge --no-edit "<đích>"|git -C "<worktree-lô>" rev-parse "<đích>"/,
      `lệnh git đụng nhánh đích: ${line}`,
    );
  }
  for (const line of text.split('\n').filter((l) => l.includes('--no-verify'))) assert.match(line, /[Kk]hông bỏ qua hook/);
  // Gộp vào nhánh lô chỉ làm trong worktree lô; việc kéo nhánh lô vào nhánh ticket (nhánh lô chỉ được đọc) làm trong worktree riêng của ticket.
  for (const line of text.split('\n').filter((l) => /git .*merge /.test(l))) {
    assert.match(line, /git -C "<worktree-lô>" merge |git -C "<worktree>" merge (--no-edit "lo\/<f>"|--abort)/);
  }
});

// ---------- Tiêu chí 5: tên agent khớp gói ----------

test('tên agent mà lệnh giao việc khớp name của tệp agent trong gói', () => {
  const agents = packageAgents();
  const refs = agentRefs(body());
  assert.deepEqual([...refs].sort(), ['implementer', 'reviewer']);
  assert.deepEqual(agentNameProblems(body(), agents), []);
  for (const name of refs) assert.equal(agents.get(name), `agents/${name}.md`);
  // Hàm kiểm đỏ khi lời nhắc giao cho agent không có trong gói.
  assert.deepEqual(agentNameProblems('giao cho `ticket-flow:coder`', agents), [`${PREFIX}coder không có trong gói`]);
  // Gọi lệnh `/ticket-flow:x` không bị tính là tên agent.
  assert.deepEqual(agentRefs('`/ticket-flow:setup`'), []);
});

test('mọi lệnh /ticket-flow:<tên> nhắc trong lệnh có trong gói', () => {
  const exists = (n) => ctx.files.includes(`commands/${n}.md`) || ctx.files.includes(`skills/${n}/SKILL.md`);
  for (const name of commandRefs(body())) assert.ok(exists(name), `/${PREFIX}${name} không có trong gói`);
});

// ---------- Dọn nợ sau review các ticket trước ----------

/** Các đoạn code trong dòng bắt đầu bằng `git -C "<worktree-lô>"` của lệnh. */
const lotCommands = (text) => [
  ...[...text.matchAll(/`(git -C "<worktree-lô>" [^`\n]+)`/g)].map((m) => m[1]),
  // Lệnh đứng riêng một dòng trong khối ```.
  ...[...text.matchAll(/^\s+(git -C "<worktree-lô>" .+)$/gm)].map((m) => m[1].trim()),
];

/** Lệnh git của lời chính cộng tệp chạy lại sau khi bị ngắt (nơi nằm phần kiểm đã gộp và gộp của lô cũ). */
const RESUME = ctx.read('docs/begin/chay-lai-sau-khi-bi-ngat.md');

/** Lấy đúng một lệnh git của worktree lô khớp mẫu. */
function lotCommand(re) {
  const found = [...new Set(lotCommands(`${body()}\n${RESUME}`).filter((c) => re.test(c)))];
  assert.equal(found.length, 1, `mong đúng một lệnh khớp ${re}, được: ${found.join(' | ')}`);
  return found[0];
}

/** Repo git tạm, tách khỏi cấu hình git của máy (không hook toàn cục, không cấu hình người dùng). */
function gitSandbox(t, { previousBatch = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-gop-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const gitEnv = {
    ...env(),
    GIT_CONFIG_GLOBAL: path.join(dir, 'khong-co-gitconfig'),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Kiem',
    GIT_AUTHOR_EMAIL: 'kiem@example.invalid',
    GIT_COMMITTER_NAME: 'Kiem',
    GIT_COMMITTER_EMAIL: 'kiem@example.invalid',
  };
  const repo = path.join(dir, 'repo');
  const lot = path.join(dir, 'repo-worktrees', 'feat', 'lo');
  /** Chạy một dòng lệnh shell ở checkout chính; trả { status, out }. */
  const sh = (cmd, cwd = repo) => {
    const r = spawnSync('sh', ['-c', cmd], { cwd, env: gitEnv, encoding: 'utf8' });
    return { status: r.status, out: `${r.stdout}${r.stderr}` };
  };
  const ok = (cmd, cwd) => {
    const r = sh(cmd, cwd);
    assert.equal(r.status, 0, `${cmd}\n${r.out}`);
    return r.out.trim();
  };
  fs.mkdirSync(repo);
  ok('git init -q -b main . && echo a > a.txt && git add a.txt && git commit -q -m init');
  if (previousBatch) {
    // Lô cũ đã chạy xong và người dùng đã tự gộp vào nhánh đích (mục 7 của hướng dẫn):
    // lịch sử nhánh đích giờ có commit "merge: ticket 01 …" của lô cũ.
    ok('git switch -q -c ticket/cu/01 main && echo cu > cu.txt && git add cu.txt && git commit -q -m cu');
    ok('git switch -q -c lo/cu main && git merge -q --no-ff ticket/cu/01 -m "merge: ticket 01 Lô cũ"');
    ok('git switch -q main && git merge -q --no-ff lo/cu -m "gộp lô cũ" && git branch -D ticket/cu/01 lo/cu');
  }
  ok(`git branch lo/feat main && git worktree add -q "${lot}" lo/feat`);
  /** Thay chỗ giữ chỗ của lệnh bằng giá trị thật của repo tạm (mặc định ticket 01). */
  const fill = (cmd, nn = '01') =>
    cmd
      .replaceAll('<worktree-lô>', lot)
      .replaceAll('<đích>', 'main')
      .replaceAll('<f>', 'feat')
      .replaceAll('<NN>', nn)
      .replaceAll('<tiêu đề>', 'Tiêu đề mẫu');
  /** Lô cũ: tạo nhánh ticket từ đầu nhánh lô trong worktree riêng, commit `n` lần rồi dọn worktree. */
  const ticketBranch = (commits, nn = '01') => {
    const wt = path.join(dir, 'repo-worktrees', 'feat', nn);
    ok(`git worktree add -q -b ticket/feat/${nn} "${wt}" lo/feat`);
    for (let i = 0; i < commits; i++) ok(`echo ${i} > t${nn}-${i}.txt && git add t${nn}-${i}.txt && git commit -q -m t${nn}-${i}`, wt);
    ok(`git worktree remove "${wt}"`);
  };
  /** Luồng nhiều worktree: worktree riêng của ticket (nhánh cắt từ đầu nhánh lô), commit `n` lần; worktree còn nguyên. */
  const ticketInLot = (commits, nn = '01') => {
    const wt = path.join(dir, 'repo-worktrees', 'feat', nn);
    ok(`git worktree add -q -b ticket/feat/${nn} "${wt}" lo/feat`);
    for (let i = 0; i < commits; i++) ok(`echo ${i} > t${nn}-${i}.txt && git add t${nn}-${i}.txt && git commit -q -m t${nn}-${i}`, wt);
    return wt;
  };
  /** Gộp tua nhanh nhánh ticket vào nhánh lô, việc mà lệnh nộp ticket làm (đã có test thật ở lenh-begin-luong-nhieu-worktree.test.mjs). */
  const merge = (nn = '01') => ok(`git -C "${lot}" merge -q --ff-only ticket/feat/${nn}`);
  return { repo, lot, sh, ok, fill, ticketBranch, ticketInLot, merge };
}

test('nợ (a): xoá nhánh ticket sau gộp chạy trong thư mục lô; chạy ở checkout chính thì git từ chối (chạy thật trên repo tạm)', (t) => {
  // Mọi lệnh xoá nhánh ticket trong lệnh đều chạy trong thư mục lô, không dùng -D.
  const deletes = [...body().matchAll(/`([^`]*git [^`]*branch -[dD][^`]*)`/g)].map((m) => m[1]);
  assert.ok(deletes.length > 0);
  for (const d of deletes) assert.match(d, /^git -C "<worktree-lô>" branch -d "ticket\/<f>\/<NN>"$/, `xoá nhánh sai chỗ: ${d}`);

  const g = gitSandbox(t);
  const wt = g.ticketInLot(1);
  g.merge();
  // Checkout chính đứng ở main: nhánh ticket chưa gộp vào main nên `git branch -d` bị từ chối.
  const wrong = g.sh('git branch -d ticket/feat/01');
  assert.notEqual(wrong.status, 0, 'chạy ở checkout chính lẽ ra phải bị từ chối');
  assert.match(wrong.out, /not fully merged|used by worktree/);
  // Lệnh của tài liệu: gỡ worktree riêng của ticket rồi xoá nhánh, cả hai trong thư mục lô.
  const fillWt = (c) => g.fill(c).replaceAll('<worktree>', wt);
  g.ok(fillWt(lotCommand(/ worktree remove "<worktree>"/)));
  assert.equal(fs.existsSync(wt), false, 'worktree của ticket đã gỡ');
  g.ok(fillWt(lotCommand(/ branch -d /)));
  assert.equal(g.sh('git rev-parse --verify --quiet refs/heads/ticket/feat/01').status, 1);
});

/**
 * Điều kiện "đã gộp" khi chạy lại, chạy đúng các lệnh của tài liệu: (1) nhánh ticket nằm trong nhánh lô,
 * (2) một commit gộp trong riêng phần của lô có cha thứ hai là đầu nhánh ticket, (3) nhánh ticket có commit riêng.
 */
function mergedCheck(g) {
  const ancestor = lotCommand(/merge-base --is-ancestor/);
  const merges = lotCommand(/log --merges/);
  const tip = lotCommand(/rev-parse "ticket/);
  const own = lotCommand(/rev-list --count "<m>/);
  return (nn = '01') => {
    if (g.sh(g.fill(ancestor, nn)).status !== 0) return false;
    const head = g.ok(g.fill(tip, nn));
    const line = g.ok(g.fill(merges, nn)).split('\n').find((l) => l.split(' ')[2] === head);
    if (!line) return false;
    return Number(g.ok(g.fill(own, nn).replaceAll('<m>', line.split(' ')[0]))) > 0;
  };
}

/** Điều kiện "đã gộp" của luồng một thư mục (tua nhanh): nhánh ticket nằm trong nhánh lô và có commit riêng tính từ điểm cắt (reflog). */
function mergedCheckFf(g) {
  const ancestor = lotCommand(/merge-base --is-ancestor/);
  const reflog = lotCommand(/reflog show --format=%H/);
  const own = lotCommand(/rev-list --count "<cắt>/);
  return (nn = '01') => {
    if (g.sh(g.fill(ancestor, nn)).status !== 0) return false;
    const cut = g.ok(`${g.fill(reflog, nn)} | tail -n 1`);
    return Number(g.ok(g.fill(own, nn).replaceAll('<cắt>', cut))) > 0;
  };
}

test('nợ (b): chạy lại sau khi ngắt — ticket dang-chay đã nằm trọn trong nhánh lô thì coi là đã gộp, không giao lại, không ghi hong', (t) => {
  const s3 = section(body(), 'Bước 3');
  const item = s3.slice(s3.indexOf('4. Ticket `dang-chay`'), s3.indexOf('5. Với ticket trong'));
  assert.match(item, /mục "Ticket dang-chay còn sót" của tệp chạy lại sau khi bị ngắt/);
  assert.match(item, /KHÔNG giao lại, KHÔNG ghi `hong`/);
  assert.match(item, /không chạy lệnh test riêng cho ticket\. Ghi `dat`.*lượt kiểm đầy đủ cuối lô phủ nó/);
  assert.match(item, /Chưa gộp: nhận lại worktree của ticket dở và giao một agent thực hiện mới/);
  // Điều kiện kiểm nằm ở tệp chạy lại: nhánh ticket nằm trong nhánh lô, có commit riêng; không dựa vào thông điệp commit gộp.
  assert.match(RESUME, /merge-base --is-ancestor/);
  assert.doesNotMatch(`${item}\n${RESUME}`, /--grep/);
  assert.match(RESUME, /"<đích>\.\.lo\/<f>"/, 'lô cũ chỉ xét commit gộp của riêng lô này');
  // Lô của bản 0.6.0 (nhánh ticket đứng trong thư mục lô) vẫn được nhận.
  assert.match(RESUME, /## Lô cũ của bản 0\.6\.0/);

  // Luồng nhiều worktree (gộp tua nhanh), chạy đúng các lệnh của tệp chạy lại.
  const f = gitSandbox(t);
  const mergedFf = mergedCheckFf(f);
  const wt0 = f.ticketInLot(0);
  assert.equal(f.sh(f.fill(lotCommand(/merge-base --is-ancestor/))).status, 0, 'nhánh rỗng nằm trong nhánh lô');
  assert.equal(mergedFf(), false, 'nhánh ticket vừa cắt, chưa commit, chưa gộp');
  f.ok(`git worktree remove --force "${wt0}" && git branch -D ticket/feat/01`);
  f.ticketInLot(2);
  assert.equal(mergedFf(), false, 'có commit nhưng chưa tua nhanh vào nhánh lô');
  f.merge();
  assert.equal(mergedFf(), true, 'đã tua nhanh (bị ngắt trước khi ghi dat) thì coi là đã gộp');
  f.ticketInLot(0, '02');
  assert.equal(mergedFf('02'), false, 'ticket 02 cắt sau khi 01 đã gộp, chưa commit: đầu nhánh của nó là điểm gộp của 01, vẫn chưa gộp');

  const g = gitSandbox(t);
  const merged = mergedCheck(g);
  // Nhánh ticket vừa cắt, chưa commit: nằm trong nhánh lô nhưng KHÔNG được coi là đã gộp.
  g.ticketBranch(0);
  assert.equal(g.sh(g.fill(lotCommand(/merge-base --is-ancestor/))).status, 0, 'nhánh rỗng nằm trong nhánh lô');
  assert.equal(merged(), false);
  // Có commit nhưng chưa gộp.
  g.ok('git branch -D ticket/feat/01');
  g.ticketBranch(2);
  assert.equal(merged(), false);
  // Lô cũ gộp bằng commit gộp (bị ngắt trước khi ghi dat): coi là đã gộp.
  g.ok(g.fill('git -C "<worktree-lô>" merge -q --no-ff "ticket/<f>/<NN>" -m "merge: ticket <NN> <tiêu đề>"'));
  assert.equal(merged(), true);
  // Lô cũ: ticket 02 cắt sau khi 01 đã gộp, chưa commit: đầu nhánh của nó là commit gộp của 01, vẫn "chưa gộp".
  g.ticketBranch(0, '02');
  assert.equal(merged('02'), false);
});

test('nợ (b): từ lô thứ hai — nhánh đích đã có commit "merge: ticket 01" của lô cũ, ticket 01 lô mới chưa commit thì vẫn "chưa gộp"', (t) => {
  const g = gitSandbox(t, { previousBatch: true });
  const merged = mergedCheck(g);
  g.ticketBranch(0);
  // Bẫy của cách kiểm cũ: tìm theo thông điệp trong cả lịch sử nhánh lô thì thấy commit gộp của lô cũ.
  assert.notEqual(g.ok('git log --merges --oneline --grep "^merge: ticket 01 " lo/feat'), '');
  assert.equal(g.sh(g.fill(lotCommand(/merge-base --is-ancestor/))).status, 0);
  assert.equal(merged(), false, 'ticket chưa làm gì không được coi là đã gộp');
  // Ticket 01 của lô mới làm thật và gộp thật: vẫn ra "đã gộp".
  g.ok('git branch -D ticket/feat/01');
  g.ticketBranch(1);
  assert.equal(merged(), false);
  g.ok(g.fill('git -C "<worktree-lô>" merge -q --no-ff "ticket/<f>/<NN>" -m "merge: ticket <NN> <tiêu đề>"'));
  assert.equal(merged(), true);
});

test('nợ (c): gộp hỏng do hook (không xung đột) thì merge --abort, tính một lần trượt, đưa nguyên văn lỗi hook (chạy thật với hook chặn)', (t) => {
  // Gộp thêm ticket của lô cũ vẫn do lệnh nộp ticket làm (tự huỷ gộp, tự ghi trượt); tệp chạy lại nói rõ điều đó.
  assert.match(RESUME, /Gộp thêm ticket của lô cũ vẫn bằng lệnh nộp ticket: lệnh tự huỷ gộp khi xung đột hay hook chặn/);
  assert.match(RESUME, /không bỏ qua hook, không sửa hook để gộp cho qua/);
  const s4 = section(body(), 'Bước 4');
  assert.match(s4, /`hook` \(thoát 7\): gộp bị hook của repo chặn, đã huỷ gộp/);
  assert.match(s4, /lý do là nguyên văn đầu ra lỗi của hook/);
  const s6 = section(body(), 'Bước 6');
  assert.match(s6, /gộp bị hook chặn/);
  assert.match(s6, /nguyên văn đầu ra lỗi của hook/);
  // Hành vi thật của lệnh nộp ticket khi hook chặn (mã thoát 7, nhánh lô về đầu cũ, cây sạch) nằm ở lenh-begin-luong-nhieu-worktree.test.mjs.
  assert.ok(t);
});

test('nợ (d): tổng kết cuối lô đọc kiem --json và mục kết quả để có số lần sửa và model', () => {
  const s8 = section(body(), 'Bước 8');
  assert.ok(s8.includes('node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" kiem "<lô>" --json'), 'tổng kết phải đọc kiem --json');
  assert.match(s8, /`result\.start`, `result\.end`/);
  const labels = Object.fromEntries(RESULT_FIELDS);
  for (const key of ['fixAttempts', 'model']) assert.ok(s8.includes(`\`${labels[key]}\``), `tổng kết phải đọc dòng ${labels[key]}`);
  assert.match(s8, /không đoán/);
});
