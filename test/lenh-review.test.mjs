// Kiểm cấu trúc lệnh /review (commands/review.md): phần đầu tệp, luật chỉ đọc,
// đọc trạng thái lô bằng CLI thật của gói, mục "Đã kiểm / Không kiểm được" và dòng "Bước tiếp theo".
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, checkPackage, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { DEFAULTS } from '../lib/config/index.mjs';
import { RESULT_FIELDS } from '../lib/tickets/write.mjs';

const FILE = 'commands/review.md';
const ctx = createContext(PACKAGE_ROOT);
const THINKING = DEFAULTS.stages.thinking;
const PREFIX = '/ticket-flow:';
const NEXT_HEADING = 'Bước 8';

const frontmatter = () => {
  const fm = parseFrontmatter(ctx.read(FILE));
  assert.ok(fm.ok, `${FILE}: ${fm.error}`);
  return fm;
};
const body = () => frontmatter().body;

/** Phần thân từ tiêu đề `## <đầu>` tới tiêu đề `## ` kế tiếp. */
function section(text, heading) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Phần thân trừ mục dòng "Bước tiếp theo" (phần lệnh tự làm, không phải phần đưa người dùng tự chạy). */
const ownPart = () => body().replace(section(body(), NEXT_HEADING), '');

/** Chạy một CLI của gói ở thư mục tạm (không phải repo git), không mạng. */
function runCli(script, args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  return spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', script), ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
}

/** Lệnh-con thật của tf-lo: đọc từ phần "Lệnh-con:" của `--help`. */
function tfLoSubcommands() {
  const r = runCli('tf-lo.mjs', ['--help']);
  assert.equal(r.status, 0, r.stderr);
  const names = [...r.stdout.matchAll(/^ {2}([a-z][a-z0-9-]*) /gm)].map((m) => m[1]);
  assert.ok(names.length >= 3, `không đọc được lệnh-con tf-lo: ${r.stdout}`);
  return new Set(names);
}

/** Lệnh-con thật của tf-config: đọc từ thông báo khi gọi lệnh-con lạ. */
function tfConfigSubcommands() {
  const r = runCli('tf-config.mjs', ['lenh-con-khong-co']);
  assert.equal(r.status, 2, r.stderr);
  const m = /Dùng: ([a-z |-]+)\./.exec(r.stderr);
  assert.ok(m, `không đọc được lệnh-con tf-config: ${r.stderr}`);
  return new Set(m[1].split('|').map((s) => s.trim()));
}

// Lệnh git chỉ đọc được phép trong phần lệnh tự làm.
const READ_ONLY_GIT = new Set(['log', 'diff', 'show', 'status', 'rev-parse', 'worktree list', 'merge-base']);
// Lệnh git ghi: chỉ được xuất hiện trong phần "Bước tiếp theo" dành cho người dùng tự chạy.
const WRITE_GIT = /\bgit\s+(merge|commit|push|pull|rebase|reset|restore|checkout|switch|cherry-pick|revert|stash|add|rm|mv|tag|clean|am|apply|fetch|branch|worktree\s+(?:add|remove|prune|move))\b/;

/** Mọi lệnh git trong văn bản, dạng "log", "worktree list"… (từ tiếng Việt sau "git" như "git chỉ" không tính). */
const WORD_END = '(?=[\\s`.,;:)]|$)';
const gitCommands = (text) =>
  [...text.matchAll(new RegExp(`\\bgit\\s+([a-z][a-z-]*)${WORD_END}(?:\\s+([a-z][a-z-]*)${WORD_END})?`, 'gm'))].map((m) => (m[1] === 'worktree' ? `worktree ${m[2]}` : m[1]));

// Tiêu chí 1: lệnh tồn tại, đủ phần đầu tệp, có mô tả tham số.
test('lệnh /review tồn tại, có description, argument-hint, model và mức suy luận của chặng suy nghĩ', () => {
  assert.ok(ctx.files.includes(FILE), `thiếu ${FILE}`);
  const { data } = frontmatter();
  assert.ok(data.description?.trim(), 'thiếu description');
  assert.equal(data['argument-hint'], '[thư mục lô | số ticket]');
  assert.equal(data.model, THINKING.model);
  assert.equal(data.effort, THINKING.effort);
  assert.match(body(), /\$ARGUMENTS/);
});

test('bộ kiểm cấu trúc gói không báo vấn đề nào ở lệnh /review', async () => {
  const problems = (await checkPackage(PACKAGE_ROOT)).filter((p) => p.file === FILE);
  assert.deepEqual(problems, []);
});

test('lệnh nêu cách hiểu tham số: thư mục lô, số ticket, bỏ trống là lô gần nhất', () => {
  const s2 = section(body(), 'Bước 2');
  assert.match(s2, /Tham số là thư mục/);
  assert.match(s2, /Tham số là số/);
  assert.match(s2, /Bỏ trống: lô gần nhất/);
  assert.match(s2, /`lo\/<tính-năng>`/);
});

test('lệnh mở đầu bằng dòng nhắc model phiên lấy từ cấu hình, chỉ nhắc mà không khẳng định model', () => {
  const text = body();
  const open = section(text, 'Mở đầu');
  assert.ok(text.indexOf('## Mở đầu') < text.indexOf('## Bước 1:'), 'dòng nhắc phải đứng trước bước 1');
  assert.match(open, /`stages\.thinking`/);
  assert.ok(open.includes(`\`${THINKING.model}\` mức \`${THINKING.effort}\``), 'phải nêu giá trị mặc định của chặng suy nghĩ');
  assert.match(open, /\/model /);
  assert.match(open, /`CLAUDE_EFFORT`/);
  assert.match(open, /chỉ nhắc, không khẳng định/);
});

test('thiếu cấu hình thì bảo chạy /ticket-flow:setup', () => {
  const s1 = section(body(), 'Bước 1');
  assert.ok(s1.includes('node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" show --json'));
  const missing = s1.split('\n').find((l) => l.includes('Mã thoát 1'));
  assert.ok(missing, 'thiếu nhánh mã thoát 1');
  assert.match(missing, /chưa có cấu hình.*`\/ticket-flow:setup`/);
  assert.match(missing, /`Bước tiếp theo: \/ticket-flow:setup`/);
});

// Tiêu chí 2: lệnh nêu rõ chỉ đọc và cấm sửa, commit, gộp, chạy lại.
test('lệnh nêu rõ chỉ đọc và cấm sửa tệp, commit, gộp, push, chạy lại agent', () => {
  const rules = body().slice(0, body().indexOf('## '));
  assert.match(rules, /Lệnh này chỉ đọc/);
  for (const [what, re] of [
    ['sửa tệp', /Không sửa tệp nào/],
    ['commit', /không commit/],
    ['gộp', /không gộp nhánh/],
    ['push', /không push/],
    ['chạy lại', /không chạy lại agent/],
    ['dọn worktree', /không tạo hay dọn worktree/],
    ['chạy test', /Không chạy lệnh test/],
  ]) assert.match(rules, re, `luật chung thiếu: cấm ${what}`);
  assert.match(rules, /trừ luật chỉ đọc/, 'quy tắc của repo không được biến lệnh thành lệnh ghi');
});

test('phần lệnh tự làm chỉ dùng lệnh git đọc; lệnh git ghi chỉ có trong phần người dùng tự chạy', () => {
  const own = ownPart();
  const used = gitCommands(own);
  assert.ok(used.length > 0);
  for (const cmd of used) assert.ok(READ_ONLY_GIT.has(cmd), `phần lệnh tự làm dùng lệnh git không chỉ đọc: git ${cmd}`);
  assert.doesNotMatch(own, WRITE_GIT);
  // Không lệnh-con ghi của CLI gói.
  assert.ok(!body().includes('tf-lo.mjs" ghi'), 'không được gọi tf-lo ghi');
  assert.ok(!body().includes('tf-config.mjs" write'), 'không được gọi tf-config write');
});

test('lệnh git ghi trong phần "Bước tiếp theo" được nói rõ là người dùng tự chạy, lệnh này không chạy', () => {
  const next = section(body(), NEXT_HEADING);
  const lines = next.split('\n');
  const firstWrite = lines.findIndex((l) => WRITE_GIT.test(l));
  assert.ok(firstWrite !== -1, 'phần ổn phải đưa sẵn lệnh git gộp và push');
  const intro = lines.slice(0, firstWrite).join('\n');
  assert.match(intro, /người dùng tự gộp/);
  assert.match(intro, /Lệnh này không chạy các lệnh dưới đây/);
});

test('bộ kiểm lệnh git bắt được lệnh ghi lọt vào phần lệnh tự làm', () => {
  for (const bad of ['git merge lo/x', 'git commit -m x', 'git push origin main', 'git worktree remove ../x', 'git branch -d lo/x']) {
    assert.match(bad, WRITE_GIT, bad);
    assert.ok(!gitCommands(bad).every((c) => READ_ONLY_GIT.has(c)), bad);
  }
  for (const ok of ['git log --oneline a..b', 'git diff a...b', 'git show --stat x', 'git status --short', 'git worktree list']) {
    assert.doesNotMatch(ok, WRITE_GIT, ok);
    assert.ok(gitCommands(ok).every((c) => READ_ONLY_GIT.has(c)), ok);
  }
});

// Tiêu chí 3: lệnh gọi lệnh dòng lệnh của gói để đọc trạng thái ticket.
test('lệnh đọc trạng thái và mục kết quả bằng tf-lo kiem và frontier với --json, không tự suy diễn markdown', () => {
  const s3 = section(body(), 'Bước 3');
  assert.ok(s3.includes('node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" kiem <thư mục lô> --json'));
  assert.ok(s3.includes('node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" frontier <thư mục lô> --json'));
  assert.match(body(), /không tự suy diễn từ markdown/);
  // Mục kết quả đọc đúng vị trí CLI chỉ ra, theo nhãn mà CLI ghi.
  assert.match(s3, /`result\.start`/);
  assert.match(s3, /`result\.end`/);
  for (const [, label] of RESULT_FIELDS) assert.ok(s3.includes(`\`${label}\``), `bước 3 thiếu nhãn mục kết quả: ${label}`);
  for (const key of ['done', 'summary', 'markBlocked']) assert.ok(s3.includes(`\`${key}\``), `bước 3 thiếu khoá frontier: ${key}`);
});

test('khoá JSON lệnh dựa vào có thật trong đầu ra kiem và frontier', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-review-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(
    path.join(dir, '01-a.md'),
    '# 01: A\n\n**What to build:** x\n\n**Blocked by:** None\n\n**Status:** dat\n\n- [x] một\n\n## Kết quả\n\n- Trạng thái: dat\n- Kết quả test: xanh\n',
  );
  const kiem = runCli('tf-lo.mjs', ['kiem', dir, '--json']);
  assert.equal(kiem.status, 0, kiem.stderr);
  const [ticket] = JSON.parse(kiem.stdout).tickets;
  for (const key of ['number', 'title', 'status', 'blockedBy', 'criteria', 'result']) assert.ok(key in ticket, `kiem --json thiếu ${key}`);
  assert.ok(Number.isInteger(ticket.result.start) && Number.isInteger(ticket.result.end));
  const lines = fs.readFileSync(path.join(dir, '01-a.md'), 'utf8').split('\n').slice(ticket.result.start, ticket.result.end);
  assert.ok(lines.includes('- Kết quả test: xanh'), 'dòng result.start..result.end phải chứa mục kết quả');
  const frontier = runCli('tf-lo.mjs', ['frontier', dir, '--json', '--song-song', '1']);
  assert.equal(frontier.status, 0, frontier.stderr);
  const state = JSON.parse(frontier.stdout);
  for (const key of ['done', 'summary', 'markBlocked', 'runnable', 'running', 'waiting']) assert.ok(key in state, `frontier --json thiếu ${key}`);
});

test('mọi lệnh-con tf-lo và tf-config được nhắc trong lệnh có trong CLI thật', () => {
  const text = body();
  const lo = [...text.matchAll(/tf-lo\.mjs"?\s+([a-z][a-z0-9-]*)/g)].map((m) => m[1]);
  const cfg = [...text.matchAll(/tf-config\.mjs"?\s+([a-z][a-z0-9-]*)/g)].map((m) => m[1]);
  assert.ok(lo.length >= 2 && cfg.length >= 1);
  const loReal = tfLoSubcommands();
  const cfgReal = tfConfigSubcommands();
  for (const name of lo) assert.ok(loReal.has(name), `tf-lo không có lệnh-con: ${name}`);
  for (const name of cfg) assert.ok(cfgReal.has(name), `tf-config không có lệnh-con: ${name}`);
});

test('lệnh xem thay đổi thật trên nhánh lô so với nhánh đích bằng ba chấm, từng commit gộp, và git status', () => {
  const s4 = section(body(), 'Bước 4');
  assert.ok(s4.includes('git diff <targetBranch>...lo/<tính-năng>'), 'phải dùng git diff ba chấm');
  assert.match(s4, /git log [^\n]*<targetBranch>\.\.lo\/<tính-năng>/);
  assert.match(s4, /git show/);
  assert.match(s4, /commit gộp/);
  const s6 = section(body(), 'Bước 6');
  assert.match(s6, /git status/);
  assert.match(s6, /thay đổi lạ/);
});

test('lệnh nhận định code thật: đúng phạm vi, test kiểm hành vi thật, thay đổi lạ ngoài phạm vi', () => {
  const s5 = section(body(), 'Bước 5');
  assert.match(s5, /Đúng phạm vi/);
  assert.match(s5, /Test kiểm hành vi thật/);
  assert.match(s5, /Thay đổi lạ ngoài phạm vi/);
});

test('báo cáo có bảng từng ticket đủ cột và mục ghi chú không chặn', () => {
  const s7 = section(body(), 'Bước 7');
  const header = s7.split('\n').find((l) => l.trim().startsWith('| Số |'));
  assert.ok(header, 'thiếu bảng từng ticket');
  for (const col of ['Trạng thái', 'Test', 'Số lần sửa', 'Nhận xét review', 'Model', 'Lý do']) assert.ok(header.includes(col), `bảng thiếu cột ${col}`);
  assert.match(s7, /Ghi chú không chặn/);
});

// Tiêu chí 4: mục "đã kiểm / không kiểm được" và kết bằng dòng "Bước tiếp theo".
test('báo cáo có mục "Đã kiểm / Không kiểm được" với hai danh sách, nêu rõ không chạy lại test', () => {
  const s7 = section(body(), 'Bước 7');
  assert.match(s7, /\*\*Đã kiểm \/ Không kiểm được:\*\*/);
  assert.match(s7, /- Đã kiểm:/);
  assert.match(s7, /- Không kiểm được:/);
  assert.match(s7, /không chạy lại lệnh test/);
  const order = ['**Lô:**', '**Bảng từng ticket**', '**Đã kiểm / Không kiểm được:**', '**Bước tiếp theo**'].map((h) => s7.indexOf(h));
  assert.ok(order.every((i) => i !== -1), `báo cáo thiếu mục: ${order}`);
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'thứ tự mục báo cáo sai');
  assert.match(s7, /dòng cuối cùng của câu trả lời/);
});

test('dòng "Bước tiếp theo": ổn thì người dùng tự gộp nhánh lô rồi push; hỏng thì /ticket-flow:start kèm mô tả việc sửa', () => {
  const next = section(body(), NEXT_HEADING);
  assert.match(next, /đúng một dòng `Bước tiếp theo: …`/);
  const ok = next.slice(next.indexOf('**Ổn**'), next.indexOf('**Hỏng hoặc thiếu**'));
  assert.match(ok, /git merge [^\n]*lo\/<tính-năng>/);
  assert.match(ok, /git push [^\n]*<targetBranch>/);
  assert.match(ok, /git worktree remove/);
  assert.match(ok, /`Bước tiếp theo: tự gộp lo\/<tính-năng> vào <targetBranch> rồi push/);
  const broken = next.split('\n').find((l) => l.includes('**Hỏng hoặc thiếu**'));
  assert.match(broken, /`Bước tiếp theo: \/ticket-flow:start <mô tả việc sửa>`/);
  assert.match(next, /\*\*Thiếu cấu hình:\*\* `Bước tiếp theo: \/ticket-flow:setup`/);
});

const existsInPackage = (name) => ctx.files.includes(`commands/${name}.md`) || ctx.files.includes(`skills/${name}/SKILL.md`);

test('mọi lệnh có tiền tố được nhắc tồn tại trong gói; không nhắc lệnh dạng trần', () => {
  const text = body();
  const all = new Set([...text.matchAll(/\/ticket-flow:([a-z0-9-]+)/g)].map((m) => m[1]));
  for (const name of all) assert.ok(existsInPackage(name), `${PREFIX}${name} không có trong gói`);
  for (const name of ['setup', 'start', 'begin', 'review']) {
    assert.doesNotMatch(text, new RegExp(`(^|[\\s\`])/${name}\\b`), `/${name} phải viết kèm tiền tố ${PREFIX}`);
  }
});


// ---------- Dọn nợ: các trường hợp còn thiếu của dòng "Bước tiếp theo" ----------

test('"Bước tiếp theo": lô xong còn ticket can-nguoi thì nêu ticket nào cần người làm gì, phần đã đạt vẫn gộp được', () => {
  const next = section(body(), NEXT_HEADING);
  const line = next.split('\n').find((l) => l.includes('**Lô xong, còn ticket cần người**'));
  assert.ok(line, 'thiếu trường hợp lô xong còn ticket can-nguoi');
  assert.match(line, /`can-nguoi`/);
  assert.match(line, /nêu từng ticket `can-nguoi`, người phải quyết hay làm gì/);
  assert.match(line, /Phần đã `dat` trên nhánh lô vẫn gộp được/);
  assert.match(line, /`Bước tiếp theo: quyết định cho ticket <NN> \(<cần quyết gì>\).*\/ticket-flow:begin <thư mục lô>; phần đã đạt vẫn tự gộp được/);
});

test('"Bước tiếp theo": có thứ tự ưu tiên; vừa hỏng vừa chưa xong thì hỏng thắng', () => {
  const next = section(body(), NEXT_HEADING);
  const m = /thứ tự ưu tiên: ([^.]+)\./.exec(next);
  assert.ok(m, 'thiếu câu thứ tự ưu tiên');
  const order = m[1].split('→').map((s) => s.trim());
  assert.deepEqual(order, ['thiếu cấu hình', 'gọi sai thư mục lô', 'hỏng hoặc thiếu', 'lô chưa xong', 'lô xong còn ticket cần người', 'ổn']);
  assert.ok(order.indexOf('hỏng hoặc thiếu') < order.indexOf('lô chưa xong'));
  assert.match(next, /vừa có ticket hỏng vừa chưa xong thì hỏng thắng: dòng cuối là `\/ticket-flow:start`/);
  // Mỗi mục trong thứ tự ưu tiên có trường hợp tương ứng (tiêu đề in đậm) trong danh sách.
  const headings = [...next.matchAll(/^- \*\*([^*]+)\*\*/gm)].map((x) => x[1].replace(/:$/, '').toLowerCase().replace(/,/g, ''));
  for (const o of order) assert.ok(headings.some((h) => h.startsWith(o)), `thiếu trường hợp "${o}": ${headings}`);
});

test('"Bước tiếp theo": kiem thoát 2 (gọi sai thư mục lô) vẫn kết bằng dòng Bước tiếp theo', () => {
  const s3 = section(body(), 'Bước 3');
  const exit2 = s3.split('\n').find((l) => l.includes('Mã thoát 2'));
  assert.match(exit2, /vẫn kết bằng dòng "Bước tiếp theo"/);
  const next = section(body(), NEXT_HEADING);
  const line = next.split('\n').find((l) => l.includes('**Gọi sai thư mục lô**'));
  assert.ok(line, 'thiếu trường hợp gọi sai thư mục lô');
  assert.match(line, /`kiem` thoát 2/);
  assert.match(line, /`Bước tiếp theo: \/ticket-flow:review <thư mục lô>`/);
  assert.match(next, /kể cả khi lệnh dừng sớm/);
});
