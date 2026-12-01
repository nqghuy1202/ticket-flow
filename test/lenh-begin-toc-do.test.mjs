// Kiểm cấu trúc phần "tốc độ" của lệnh /begin (commands/begin.md): kiểm nhánh đích trước khi giao, lời giao việc
// theo cấu hình, cổng kiểm chạy test cùng lúc với review, bỏ lượt test sau gộp, truyền số đo khi ghi kết quả.
// Mỗi điểm có hàm kiểm trả danh sách thiếu sót; test chạy hàm trên tệp thật (phải rỗng) và trên bản đã bị phá
// một ý (phải đỏ đúng chỗ). Các điều kiện dùng lệnh git và lệnh ghi của tài liệu được chạy thật trên thư mục tạm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { DEFAULTS } from '../lib/config/index.mjs';
import { CODES } from '../lib/check/rules/quy-tac-giao-dien.mjs';
import { FAILURE_KIND_NAMES, PHASE_NAMES, readMetrics } from '../lib/tickets/index.mjs';

const ctx = createContext(PACKAGE_ROOT);
const FILE = 'commands/begin.md';

const fm = parseFrontmatter(ctx.read(FILE));
assert.ok(fm.ok, fm.error);
const TEXT = fm.body;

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

// ---------- Hạ tầng git tạm và chạy lệnh CLI ----------

const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

/** Repo git tạm tách khỏi cấu hình git của máy: nhánh lô `lo/feat` có worktree, `ticket` cắt ticket từ đầu nhánh lô. */
function gitSandbox(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-toc-do-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const env = {
    ...cleanEnv(),
    GIT_CONFIG_GLOBAL: path.join(dir, 'khong-co-gitconfig'),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Kiem',
    GIT_AUTHOR_EMAIL: 'kiem@example.invalid',
    GIT_COMMITTER_NAME: 'Kiem',
    GIT_COMMITTER_EMAIL: 'kiem@example.invalid',
  };
  const repo = path.join(dir, 'repo');
  const lot = path.join(dir, 'repo-worktrees', 'feat', 'lo');
  const sh = (cmd, cwd = repo) => {
    const r = spawnSync('sh', ['-c', cmd], { cwd, env, encoding: 'utf8' });
    return { status: r.status, out: `${r.stdout}${r.stderr}`.trim() };
  };
  const ok = (cmd, cwd) => {
    const r = sh(cmd, cwd);
    assert.equal(r.status, 0, `${cmd}\n${r.out}`);
    return r.out;
  };
  fs.mkdirSync(repo);
  ok('git init -q -b main . && echo a > a.txt && git add a.txt && git commit -q -m init');
  ok(`git branch lo/feat main && git worktree add -q "${lot}" lo/feat`);
  /** Tạo nhánh và worktree ticket từ đầu nhánh lô hiện tại (như bước 3), commit một lần; trả đường dẫn worktree. */
  const ticket = (nn) => {
    const wt = path.join(dir, 'repo-worktrees', 'feat', nn);
    ok(`git worktree add -q -b ticket/feat/${nn} "${wt}" lo/feat`);
    ok(`echo ${nn} > t${nn}.txt && git add t${nn}.txt && git commit -q -m t${nn}`, wt);
    return wt;
  };
  /** Gộp ticket vào nhánh lô trong worktree lô, bằng lệnh gộp của tài liệu. */
  const mergeIntoLot = (nn) => ok(`git -C "${lot}" merge -q --no-ff "ticket/feat/${nn}" -m "merge: ticket ${nn}"`);
  /** Thay chỗ giữ chỗ của lệnh trong tài liệu bằng giá trị thật của repo tạm. */
  const fill = (cmd, extra = {}) => {
    let out = cmd.replaceAll('<worktree-lô>', lot).replaceAll('<đích>', 'main').replaceAll('<f>', 'feat');
    for (const [k, v] of Object.entries(extra)) out = out.replaceAll(k, v);
    return out;
  };
  return { repo, lot, sh, ok, ticket, mergeIntoLot, fill };
}

/** Lệnh nằm trong dấu backtick của văn bản, khớp mẫu; phải có đúng một. */
function inlineCommand(text, re) {
  const found = [...new Set([...text.matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((c) => re.test(c)))];
  assert.equal(found.length, 1, `mong đúng một lệnh khớp ${re}, được: ${found.join(' | ')}`);
  return found[0];
}

// ---------- Tiêu chí 1: kiểm nhánh đích trước khi giao ----------

const TARGET_CHECK = [
  { label: 'chạy lệnh test của cấu hình', tests: [/`testCommand` của cấu hình/] },
  { label: 'chạy các lệnh kiểm của hook', tests: [/từng lệnh trong `repo\.hookChecks`/] },
  { label: 'chạy trong worktree của nhánh lô, không checkout nhánh đích', tests: [/chạy trong worktree lô \(không checkout nhánh đích\)/] },
  { label: 'chỉ khi nhánh lô vừa cắt, chưa ticket nào gộp', tests: [/chỉ kiểm khi nhánh lô vừa được cắt/i, /chưa có ticket nào gộp vào/] },
  { label: 'đỏ thì dừng lô, nêu lệnh nào đỏ kèm đầu ra', tests: [/DỪNG LÔ/, /nêu lệnh nào đỏ kèm phần lỗi của đầu ra/] },
  { label: 'đỏ thì không giao ticket nào', tests: [/không giao ticket nào/] },
  { label: 'nhánh lô đã có code ticket thì bỏ qua và nói rõ', tests: [/bỏ qua việc kiểm nhánh đích và nói rõ/] },
];

test('lệnh có bước kiểm nhánh đích (lệnh test và lệnh kiểm của hook) trước khi giao, dừng lô khi đỏ', () => {
  const s2 = section(TEXT, 'Bước 2');
  const start = s2.indexOf('4. Kiểm nhánh đích trước khi giao ticket nào');
  assert.ok(start !== -1, 'Bước 2 thiếu mục kiểm nhánh đích');
  const item = s2.slice(start);
  assertDetects(item, TARGET_CHECK, [
    ['chạy lệnh test của cấu hình', '`testCommand` của cấu hình', 'lệnh test'],
    ['chạy các lệnh kiểm của hook', 'từng lệnh trong `repo.hookChecks`', 'vài lệnh'],
    ['chạy trong worktree của nhánh lô, không checkout nhánh đích', 'không checkout nhánh đích', ''],
    ['đỏ thì dừng lô, nêu lệnh nào đỏ kèm đầu ra', 'DỪNG LÔ', 'đi tiếp'],
    ['đỏ thì không giao ticket nào', 'không giao ticket nào', 'giao như thường'],
    ['nhánh lô đã có code ticket thì bỏ qua và nói rõ', 'bỏ qua việc kiểm nhánh đích và nói rõ', 'kiểm lại'],
  ]);
  // Bước kiểm đứng trong bước 2, trước vòng điều phối giao ticket (bước 3).
  assert.ok(TEXT.indexOf('4. Kiểm nhánh đích trước khi giao ticket nào') < TEXT.indexOf('## Bước 3:'));
  // Không giao việc, không ghi kết quả trước bước kiểm.
  const before = TEXT.slice(0, TEXT.indexOf('4. Kiểm nhánh đích trước khi giao ticket nào'));
  assert.doesNotMatch(before, /--trang-thai dang-chay/);
  // Lệnh thật: dấu hiệu "vừa cắt" là lệnh liệt kê commit gộp của riêng lô, rỗng ở nhánh lô mới cắt.
  assert.match(item, /log --merges --format="%H %P" "<đích>\.\.lo\/<f>"` không in dòng nào/);
});

test('điều kiện "nhánh lô vừa cắt" của bước kiểm nhánh đích: rỗng khi chưa ticket nào gộp, có dòng khi đã gộp (chạy thật trên repo tạm)', (t) => {
  const item = section(TEXT, 'Bước 2');
  const cmd = inlineCommand(item, /log --merges/);
  const g = gitSandbox(t);
  assert.equal(g.ok(g.fill(cmd)), '', 'nhánh lô vừa cắt phải không in dòng nào');
  g.ticket('01');
  assert.equal(g.ok(g.fill(cmd)), '', 'có nhánh ticket nhưng chưa gộp thì vẫn chưa có commit gộp');
  g.mergeIntoLot('01');
  assert.notEqual(g.ok(g.fill(cmd)), '', 'đã có ticket gộp vào nhánh lô thì lệnh phải in dòng (bỏ qua việc kiểm)');
});

// ---------- Tiêu chí 2: lời giao việc theo cấu hình ----------

const ASSIGNMENT = [
  { label: 'lệnh kiểm của hook từ repo.hookChecks', tests: [/`repo\.hookChecks`/, /ngay sau thay đổi đầu tiên và trước mỗi lần commit/, /không có lệnh kiểm của hook/] },
  { label: 'cách tìm tài liệu ghép từ repo.docCouplingRule', tests: [/`repo\.docCouplingRule`/, /không trống/] },
  { label: 'cờ Astryx từ repo.astryx', tests: [/`repo\.astryx`/, /Astryx/, /không thêm thư viện giao diện khác/] },
  { label: 'bộ quy tắc giao diện khi repo.webUi bật', tests: [/`repo\.webUi` bật/, /\$\{CLAUDE_PLUGIN_ROOT\}\/docs\/quy-tac-giao-dien\.md/, /GD-1 đến GD-5/] },
  { label: 'repo.webUi tắt thì không nhắc bộ quy tắc', tests: [/`repo\.webUi` tắt thì không nhắc bộ quy tắc/] },
  { label: 'hướng dẫn repo đích thắng', tests: [/hướng dẫn của repo đích thắng/] },
];

test('lời giao việc nêu cách tìm tài liệu ghép, lệnh kiểm của hook, cờ Astryx và bộ quy tắc giao diện theo cấu hình', () => {
  const s = section(TEXT, 'Lời giao việc cho agent thực hiện');
  assertDetects(s, ASSIGNMENT, [
    ['lệnh kiểm của hook từ repo.hookChecks', '`repo.hookChecks`', 'danh sách'],
    ['cách tìm tài liệu ghép từ repo.docCouplingRule', '`repo.docCouplingRule`', 'cách tìm'],
    ['cờ Astryx từ repo.astryx', '`repo.astryx`', 'cờ'],
    ['bộ quy tắc giao diện khi repo.webUi bật', '`repo.webUi` bật', 'repo có giao diện'],
    ['repo.webUi tắt thì không nhắc bộ quy tắc', '`repo.webUi` tắt thì không nhắc bộ quy tắc', ''],
    ['hướng dẫn repo đích thắng', 'hướng dẫn của repo đích thắng', ''],
  ]);
});

test('mọi trường repo.* nhắc trong lệnh là trường cấu hình có thật; tài liệu quy tắc và mã GD nhắc tới có thật', () => {
  for (const field of new Set([...TEXT.matchAll(/`repo\.([A-Za-z]+)`/g)].map((m) => m[1]))) {
    assert.ok(Object.hasOwn(DEFAULTS.repo, field), `repo.${field} không có trong cấu hình`);
  }
  for (const field of ['hookChecks', 'docCouplingRule', 'astryx', 'webUi']) assert.ok(TEXT.includes(`\`repo.${field}\``), `lệnh không nhắc repo.${field}`);
  const doc = /\$\{CLAUDE_PLUGIN_ROOT\}\/(docs\/quy-tac-giao-dien\.md)/.exec(TEXT);
  assert.ok(doc, 'lệnh không đưa đường dẫn bộ quy tắc');
  assert.ok(ctx.exists(doc[1]), `${doc[1]} không có trong gói`);
  assert.equal(CODES.length, 5);
  const rules = ctx.read(doc[1]);
  for (const code of CODES) assert.ok(rules.includes(code), `tài liệu quy tắc thiếu ${code}`);
  assert.ok(TEXT.includes(`${CODES[0]} đến ${CODES.at(-1)}`), 'lệnh nên nêu dải mã quy tắc');
});

// ---------- Tiêu chí 3: cổng kiểm chạy test cùng lúc với review ----------

const GATE = [
  { label: 'test và review chạy cùng lúc', tests: [/CÙNG LÚC/, /trong cùng một lượt/] },
  { label: 'người điều phối tự chạy lệnh test', tests: [/Người điều phối TỰ chạy lệnh test trong worktree ticket \(không tin báo cáo của agent\)/] },
  { label: 'gọi agent review', tests: [/`ticket-flow:reviewer`/] },
  { label: 'test đỏ thì bỏ kết luận review lần đó', tests: [/Test đỏ: BỎ kết luận của review lần đó/, /trượt loại `test`/] },
  { label: 'test xanh và review ĐẠT thì gộp', tests: [/Test xanh \(hoặc không có lệnh test\) và `KẾT LUẬN: ĐẠT`: sang bước 5/] },
  { label: 'test xanh và review TRƯỢT thì trượt loại review', tests: [/Test xanh và `TRƯỢT`: trượt loại `review`/] },
  { label: 'review không chạy lại đủ bộ test', tests: [/Không chạy lại đủ bộ test/] },
  { label: 'không có lệnh test thì chỉ còn review', tests: [/`testCommand` trống thì bỏ phần test.*chỉ còn review/] },
];

test('cổng kiểm chạy test cùng lúc với review và bỏ kết luận review khi test đỏ', () => {
  const s4 = section(TEXT, 'Bước 4');
  assertDetects(s4, GATE, [
    ['test và review chạy cùng lúc', 'CÙNG LÚC', 'sau đó'],
    ['gọi agent review', '`ticket-flow:reviewer`', 'một agent'],
    ['test đỏ thì bỏ kết luận review lần đó', 'BỎ kết luận của review lần đó', 'ghi nhận kết luận'],
    ['review không chạy lại đủ bộ test', 'Không chạy lại đủ bộ test', 'Chạy đủ bộ test'],
    ['không có lệnh test thì chỉ còn review', 'chỉ còn review', ''],
  ]);
  // Lời giao review không còn bảo agent review chạy đủ bộ test hay đưa lệnh test đầy đủ.
  assert.doesNotMatch(s4, /chỉ đưa[^\n]*lệnh test/);
  assert.doesNotMatch(s4, /Test xanh thì gọi agent/);
  // Review và test đều có trong mục chạy chung; khai báo "test đỏ" đứng trong mục quyết định sau khi cả hai xong.
  assert.ok(s4.indexOf('Đợi cả hai xong') > s4.indexOf('CÙNG LÚC'));
});

// ---------- Tiêu chí 4: bỏ lượt test sau gộp ----------

const POST_MERGE = [
  { label: 'điều kiện: đầu nhánh lô lúc gộp vẫn là điểm đã cắt nhánh ticket', tests: [/đầu nhánh lô lúc gộp vẫn là điểm đã cắt nhánh ticket/] },
  { label: 'điều kiện đúng thì không chạy lại test', tests: [/KHÔNG chạy lại test/] },
  { label: 'điều kiện sai thì chạy như cũ', tests: [/nhánh lô đã có thêm code của ticket khác, nên chạy lại lệnh test trên nhánh lô sau gộp như cũ/] },
  { label: 'test đỏ sau gộp thì quay nhánh lô về đầu cũ', tests: [/reset --hard <đầu-trước-gộp>`, chỉ trên nhánh lô/, /trượt loại `test`/] },
  { label: 'kết quả ghi rõ đã bỏ lượt test', tests: [/bỏ lượt sau gộp/] },
];

test('điều kiện bỏ lượt test sau gộp và trường hợp vẫn phải chạy được nêu rõ', () => {
  const s5 = section(TEXT, 'Bước 5');
  assertDetects(s5, POST_MERGE, [
    ['điều kiện: đầu nhánh lô lúc gộp vẫn là điểm đã cắt nhánh ticket', 'đầu nhánh lô lúc gộp vẫn là điểm đã cắt nhánh ticket', 'nhánh lô đổi'],
    ['điều kiện đúng thì không chạy lại test', 'KHÔNG chạy lại test', 'chạy lại test'],
    ['điều kiện sai thì chạy như cũ', 'chạy lại lệnh test trên nhánh lô sau gộp như cũ', 'bỏ qua test'],
    ['kết quả ghi rõ đã bỏ lượt test', 'bỏ lượt sau gộp', 'xong'],
  ]);
  // Đầu nhánh lô được nhớ TRƯỚC khi gộp (để so và để quay lại).
  assert.ok(s5.indexOf('rev-parse HEAD') < s5.indexOf('merge --no-ff'));
  assert.ok(s5.indexOf('merge --no-ff') < s5.indexOf('merge-base --is-ancestor'));
});

test('lệnh quyết định bỏ test sau gộp: thoát 0 khi nhánh lô chưa đổi từ điểm cắt, khác 0 khi ticket khác đã gộp (chạy thật trên repo tạm)', (t) => {
  const cmd = inlineCommand(section(TEXT, 'Bước 5'), /merge-base --is-ancestor "<đầu-trước-gộp>"/);
  const g = gitSandbox(t);
  const headOfLot = () => g.ok(`git -C "${g.lot}" rev-parse HEAD`);
  const decide = (wt, before) => g.sh(g.fill(cmd, { '<worktree>': wt, '<đầu-trước-gộp>': before })).status;

  // Hai ticket cắt cùng một điểm của nhánh lô.
  const wt1 = g.ticket('01');
  const wt2 = g.ticket('02');
  // Ticket 01 gộp khi đầu nhánh lô vẫn là điểm cắt: được bỏ lượt test.
  const before1 = headOfLot();
  assert.equal(decide(wt1, before1), 0, 'đầu nhánh lô vẫn là điểm cắt thì phải bỏ test');
  g.mergeIntoLot('01');
  // Ticket 02 gộp khi nhánh lô đã có ticket 01: phải chạy lại test.
  const before2 = headOfLot();
  assert.notEqual(before2, before1);
  assert.notEqual(decide(wt2, before2), 0, 'nhánh lô đã đổi thì phải chạy lại test');
  // Sau khi ticket 02 cập nhật theo nhánh lô (như bước 6) thì cây gộp lại giống cây nhánh ticket: bỏ được.
  g.ok(`git merge -q --no-edit lo/feat`, wt2);
  assert.equal(decide(wt2, before2), 0, 'nhánh ticket đã chứa đầu nhánh lô thì bỏ được lượt test');
});

// ---------- Tiêu chí 5: truyền số đo khi ghi kết quả ----------

/** Các lần gọi `tf-lo.mjs" ghi …` (tới hết dòng hoặc dấu backtick) kèm cờ và trạng thái. */
function ghiCalls(text) {
  return [...text.matchAll(/tf-lo\.mjs"\s+ghi([^`\n]*)/g)].map((m) => ({
    line: m[1],
    flags: [...m[1].matchAll(/(?<![\w-])--[a-z][a-z-]*/g)].map((x) => x[0]),
    status: /--trang-thai\s+([a-z-]+)/.exec(m[1])?.[1],
  }));
}

/** Vấn đề: lệnh ghi đạt/hỏng thiếu một tham số số đo, hay dùng tham số đo không có trong CLI (tên sai). */
function metricProblems(text) {
  const known = new Set([...PHASE_NAMES.map((n) => `--tg-${n}`), '--truot']);
  const problems = [];
  for (const { line, flags, status } of ghiCalls(text)) {
    for (const f of flags.filter((x) => x.startsWith('--tg-') || x === '--truot' || x.startsWith('--truot'))) {
      if (!known.has(f)) problems.push(`tham số đo lạ: ${f}`);
    }
    if (status === 'dat' || status === 'hong') {
      for (const f of known) if (!flags.includes(f)) problems.push(`ghi ${status} thiếu ${f}`);
      if (!/--truot "[^"]*"/.test(line)) problems.push(`ghi ${status}: --truot phải có giá trị trong dấu nháy`);
    }
  }
  return problems;
}

test('mọi lệnh ghi đạt và hỏng truyền đủ thời gian từng chặng và loại lý do trượt, đúng tên tham số của CLI lô', () => {
  assert.deepEqual(metricProblems(TEXT), []);
  const calls = ghiCalls(TEXT);
  for (const status of ['dat', 'hong']) assert.ok(calls.some((c) => c.status === status), `không có lệnh ghi ${status}`);
  // Hàm kiểm đỏ khi thiếu hoặc sai tên tham số.
  const dat = calls.find((c) => c.status === 'dat').line;
  const wrongName = `node "x/tf-lo.mjs" ghi${dat.replace('--tg-sua-lai', '--tg-sualai')}`;
  assert.ok(metricProblems(wrongName).some((p) => p.includes('--tg-sualai')), 'tên sai phải bị báo');
  assert.ok(metricProblems(wrongName).some((p) => p.includes('thiếu --tg-sua-lai')));
  const missing = `node "x/tf-lo.mjs" ghi${dat.replace(/ --truot "[^"]*"/, '')}`;
  assert.ok(metricProblems(missing).some((p) => p.includes('thiếu --truot')));
  // Tham số đo có thật trong CLI.
  const help = spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs'), '--help'], { encoding: 'utf8', env: cleanEnv() });
  assert.equal(help.status, 0, help.stderr);
  for (const f of [...PHASE_NAMES.map((n) => `--tg-${n}`), '--truot']) assert.ok(help.stdout.includes(f), `CLI không nhận ${f}`);
});

test('lệnh ghi đạt và hỏng của tài liệu chạy được thật và ghi đúng thời gian, loại lý do trượt (chạy CLI trên ticket tạm)', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-toc-do-ghi-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const values = {
    '<số lần đã sửa>': '2',
    '<s-thực-hiện>': '10',
    '<s-test>': '20',
    '<s-review>': '30',
    '<s-gộp>': '5',
    '<s-sửa-lại>': '40',
    '<loại-lý-do-các-lần-trượt>': 'test,review,test',
  };
  /** Tách chuỗi lệnh thành đối số, giữ nội dung trong dấu nháy kép làm một đối số. */
  const tokenize = (s) => [...s.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
  for (const status of ['dat', 'hong']) {
    const call = ghiCalls(TEXT).find((c) => c.status === status);
    const file = path.join(dir, `${status}.md`);
    fs.writeFileSync(file, '# 01: Mẫu\n\n**What to build:** việc\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n- [ ] tiêu chí một\n');
    let line = call.line;
    for (const [k, v] of Object.entries(values)) line = line.replaceAll(k, v);
    line = line.replace(/<[^>]+>/g, 'x');
    // Đối số đầu của lệnh ghi là đường dẫn tệp ticket: thay bằng tệp tạm thật.
    const args = tokenize(line);
    args[0] = file;
    const r = spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs'), 'ghi', ...args], { encoding: 'utf8', env: cleanEnv() });
    assert.equal(r.status, 0, `${status}: ${r.stdout}${r.stderr}`);
    const m = readMetrics(fs.readFileSync(file, 'utf8'));
    assert.deepEqual(
      { implement: m.timing?.implement, test: m.timing?.test, review: m.timing?.review, merge: m.timing?.merge, fix: m.timing?.fix, total: m.timing?.total },
      { implement: 10, test: 20, review: 30, merge: 5, fix: 40, total: 105 },
      `${status}: thời gian từng chặng ghi sai`,
    );
    assert.deepEqual(m.failures, ['test', 'review', 'test'], `${status}: loại lý do trượt ghi sai`);
  }
});

const MEASURE = [
  { label: 'người điều phối tự ghi mốc bằng giây hệ thống', tests: [/`date \+%s`/, /hiệu hai mốc/] },
  { label: 'phần code của gói không xem đồng hồ', tests: [/Phần code của gói không xem đồng hồ/] },
  { label: 'lần ghi cuối truyền đủ số đo', tests: [/phải truyền ĐỦ năm `--tg-\*` và `--truot`/] },
  { label: 'không trượt lần nào thì --truot rỗng', tests: [/`--truot ""`/] },
  { label: 'thiếu commit → thieu-commit', tests: [/thiếu commit[^\n]*`thieu-commit`/] },
  { label: 'test đỏ → test', tests: [/test đỏ[^\n]*`test`/] },
  { label: 'review TRƯỢT → review', tests: [/review `TRƯỢT`: `review`/] },
  { label: 'xung đột khi gộp → xung-dot', tests: [/xung đột khi gộp: `xung-dot`/] },
  { label: 'gộp bị hook chặn → hook', tests: [/gộp bị hook chặn: `hook`/] },
];

test('lệnh dặn ghi mốc thời gian từng chặng và ánh xạ mỗi kiểu trượt sang loại lý do đúng tên của CLI', () => {
  const s = section(TEXT, 'Đo thời gian và loại lý do trượt');
  assertDetects(s, MEASURE, [
    ['người điều phối tự ghi mốc bằng giây hệ thống', '`date +%s`', 'đồng hồ'],
    ['lần ghi cuối truyền đủ số đo', 'phải truyền ĐỦ', 'có thể truyền'],
    ['không trượt lần nào thì --truot rỗng', '`--truot ""`', '`--truot`'],
    ['thiếu commit → thieu-commit', '`thieu-commit`', '`thieu_commit`'],
    ['xung đột khi gộp → xung-dot', '`xung-dot`', '`xung_dot`'],
  ]);
  // Mọi tên chặng và loại lý do của CLI đều được nhắc; mọi loại nhắc tới đều hợp lệ.
  for (const n of PHASE_NAMES) assert.ok(s.includes(`\`--tg-${n}\``), `thiếu --tg-${n}`);
  // `kiem-dot-gop` do ticket 06 thêm vào công cụ; lệnh nêu nó ở ticket sau (lượt kiểm đợt gộp), nên chưa bắt buộc ở đây.
  for (const k of FAILURE_KIND_NAMES.filter((x) => x !== 'kiem-dot-gop')) assert.ok(s.includes(`\`${k}\``), `thiếu loại lý do ${k}`);
  const kinds = [...new Set([...TEXT.matchAll(/loại `([a-z-]+)`/g)].map((m) => m[1]))];
  assert.ok(kinds.length > 0);
  for (const k of kinds) assert.ok(FAILURE_KIND_NAMES.includes(k), `loại lý do không hợp lệ: ${k}`);
  // Lệnh ghi chạy dở (dang-chay, bi-chan) không bị ép truyền số đo.
  for (const c of ghiCalls(TEXT).filter((x) => x.status === 'dang-chay' || x.status === 'bi-chan')) {
    assert.ok(!c.flags.some((f) => f.startsWith('--tg-')), `${c.status} không cần số đo`);
  }
});
