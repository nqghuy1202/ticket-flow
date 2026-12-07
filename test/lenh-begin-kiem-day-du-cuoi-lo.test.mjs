// Kiểm nhánh `cuoi-lo` của lệnh /begin (commands/begin.md): lượt kiểm đầy đủ hoãn tới khi mọi ticket đã gộp, lượt đỏ dò trên mọi
// điểm gộp của lô, worktree giữ tới khi lượt phủ xanh; `moi-dot` không đổi; "được kiểm bằng", tổng kết và vòng tự thử nói đúng chế độ.
// Mỗi điểm có hàm kiểm trả danh sách thiếu sót: chạy trên tệp thật (phải rỗng) và trên bản đã bị phá một ý (phải đỏ đúng chỗ).
// Lệnh đọc cấu hình và lệnh git dò điểm gộp được lấy từ chính văn bản lệnh và chạy thật trên thư mục tạm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { readSplit } from '../lib/check/tep-tach.mjs';

const ctx = createContext(PACKAGE_ROOT);
const fm = parseFrontmatter(ctx.read('commands/begin.md'));
assert.ok(fm.ok, fm.error);
const TEXT = fm.body;
// Tài liệu ghép cuối lô và vòng tự thử nằm ở tệp tách (lời chính chỉ giữ câu dẫn).
const SPLIT = readSplit(ctx);
const MODE_SECTION = 'Thời điểm lượt kiểm đầy đủ';

/** Phần thân từ tiêu đề `## <đầu>` tới tiêu đề `## ` kế tiếp. */
function section(text, heading) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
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

/** Lệnh nằm trong dấu backtick của văn bản (bỏ khối ``` ra trước), khớp mẫu; phải có đúng một lệnh khác nhau. */
function inlineCommand(text, re) {
  const outside = text.replace(/```[\s\S]*?```/g, '');
  const found = [...new Set([...outside.matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((c) => re.test(c)))];
  assert.equal(found.length, 1, `mong đúng một lệnh khớp ${re}, được: ${found.join(' | ')}`);
  return found[0];
}

const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

/** Repo git tạm tách khỏi cấu hình git của máy; nhánh lô `lo/feat` có worktree riêng; gộp ticket như bước 5 mục 2. */
function gitSandbox(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-cuoi-lo-'));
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
  /** Nhánh ticket cắt từ đầu nhánh lô, một commit; gộp vào nhánh lô; trả { điểm gộp, đầu nhánh ticket }. */
  const mergedTicket = (nn) => {
    const wt = path.join(dir, 'repo-worktrees', 'feat', nn);
    ok(`git worktree add -q -b ticket/feat/${nn} "${wt}" lo/feat`);
    ok(`echo ${nn} > f${nn}.txt && git add f${nn}.txt && git commit -q -m t${nn}`, wt);
    ok(`git -C "${lot}" merge -q --no-ff "ticket/feat/${nn}" -m "merge: ticket ${nn}"`);
    return { merge: ok(`git -C "${lot}" rev-parse HEAD`), head: ok(`git rev-parse ticket/feat/${nn}`, wt) };
  };
  /** Luồng một thư mục: nhánh ticket cắt ngay trong thư mục lô, một commit, về nhánh lô rồi tua nhanh; trả { gop, truoc }. */
  const mergedFf = (nn) => {
    const truoc = ok(`git -C "${lot}" rev-parse HEAD`);
    ok(`git -C "${lot}" checkout -q -b ticket/feat/${nn} lo/feat`);
    ok(`echo ${nn} > f${nn}.txt && git add f${nn}.txt && git commit -q -m t${nn}`, lot);
    ok(`git -C "${lot}" checkout -q lo/feat && git -C "${lot}" merge -q --ff-only ticket/feat/${nn}`);
    return { gop: ok(`git -C "${lot}" rev-parse HEAD`), truoc };
  };
  const fill = (cmd) => cmd.replaceAll('<worktree-lô>', lot).replaceAll('<đích>', 'main').replaceAll('<f>', 'feat');
  return { sh, ok, mergedTicket, mergedFf, fill, lot };
}

// ---------- Tiêu chí 1: nhánh cuoi-lo có đủ các ý ----------

const MODE_POINTS = [
  { label: 'có nhánh cuoi-lo: kiểm một lần khi mọi ticket đã gộp', tests: [/- `cuoi-lo`: kiểm một lần khi mọi ticket đã gộp/] },
  { label: 'không kiểm giữa lô', tests: [/Không chạy lượt kiểm đầy đủ giữa lô/] },
  { label: 'ticket qua cổng thì gộp ngay, không chờ lượt kiểm', tests: [/Ticket qua cổng kiểm thì gộp ngay[^\n]*không chờ lượt kiểm/] },
  { label: 'nhánh lô không đỏ giữa lô nên không chặn chuyển sang nhánh ticket mới', tests: [/Nhánh lô không ở trạng thái đỏ giữa lô nên không chặn việc chuyển sang nhánh ticket mới/] },
  { label: 'một lượt duy nhất khi mọi ticket đã gộp', tests: [/Một lượt duy nhất khi mọi ticket đã gộp/, /không còn ticket nào chờ gộp/] },
  { label: 'lượt cuối sau bước tài liệu ghép cuối lô', tests: [/làm bước đó trước \(bước 5 mục 8\)/] },
  { label: 'lượt đỏ dò trên mọi điểm gộp của lô theo thủ tục hiện có', tests: [/Lượt đỏ thì theo thủ tục hiện có \(bước 5 mục 6\)/, /dò theo điểm gộp trên MỌI điểm gộp của lô theo thứ tự gộp/] },
  { label: 'ticket gây lỗi sửa lại loại kiem-dot-gop, gộp bản sửa rồi chạy lại lượt', tests: [/vào luồng sửa lại với loại trượt `kiem-dot-gop`/, /gộp bản sửa rồi chạy lại lượt kiểm đầy đủ/] },
  { label: 'giữ nhánh ticket tới khi lượt phủ xanh', tests: [/Nhánh của ticket chỉ xoá sau khi lượt kiểm phủ chúng xanh[^\n]*giữ tới cuối lô/] },
];

test('lời lệnh có nhánh cuoi-lo: không kiểm giữa lô, gộp ngay, một lượt khi mọi ticket đã gộp, lượt đỏ dò mọi điểm gộp và sửa lại như cũ, giữ nhánh ticket tới khi xanh', () => {
  const s = section(TEXT, MODE_SECTION);
  assertDetects(s, MODE_POINTS, [
    ['có nhánh cuoi-lo: kiểm một lần khi mọi ticket đã gộp', '- `cuoi-lo`: kiểm một lần khi mọi ticket đã gộp', '- `cuoi-lo`: kiểm sau mỗi đợt'],
    ['không kiểm giữa lô', 'Không chạy lượt kiểm đầy đủ giữa lô', 'Chạy lượt kiểm đầy đủ giữa lô'],
    ['ticket qua cổng thì gộp ngay, không chờ lượt kiểm', 'không chờ lượt kiểm vì', 'chờ lượt kiểm vì'],
    ['nhánh lô không đỏ giữa lô nên không chặn chuyển sang nhánh ticket mới', 'không chặn việc chuyển sang nhánh ticket mới', 'chặn việc chuyển sang nhánh ticket mới'],
    ['một lượt duy nhất khi mọi ticket đã gộp', 'Một lượt duy nhất khi mọi ticket đã gộp', 'Một lượt sau mỗi đợt'],
    ['lượt cuối sau bước tài liệu ghép cuối lô', 'làm bước đó trước (bước 5 mục 8)', 'bỏ qua'],
    ['lượt đỏ dò trên mọi điểm gộp của lô theo thủ tục hiện có', 'trên MỌI điểm gộp của lô', 'trên điểm gộp cuối'],
    ['ticket gây lỗi sửa lại loại kiem-dot-gop, gộp bản sửa rồi chạy lại lượt', 'gộp bản sửa rồi chạy lại lượt kiểm đầy đủ', 'bỏ ticket đó'],
    ['giữ nhánh ticket tới khi lượt phủ xanh', 'chỉ xoá sau khi lượt kiểm phủ chúng xanh', 'xoá ngay sau khi gộp'],
  ]);
});

// Các bước dưới nhắc đúng nhánh cuoi-lo ở chỗ mình (giữa lô không chờ lượt kiểm, một lượt cuối lô, đợt là cả lô, giữ nhánh ticket).
const STEP_POINTS = [
  { label: 'bước 5 mục 1: cuoi-lo gộp ngay, không điều kiện chờ lượt kiểm', tests: [/Chế độ `cuoi-lo`: gộp ngay, không chờ lượt kiểm/] },
  { label: 'bước 5 mục 5: cuoi-lo chỉ một lượt khi mọi ticket đã gộp', tests: [/Chế độ `cuoi-lo`: không chạy sau mỗi đợt; chỉ chạy MỘT lượt khi mọi ticket đã gộp/] },
  { label: 'bước 5 mục 5: moi-dot vẫn chạy sau mỗi đợt', tests: [/Chế độ `moi-dot`: khi đã gộp xong, người điều phối chạy MỘT lượt/] },
  { label: 'bước 5 mục 6: cuoi-lo đợt là cả lô, dò trên mọi điểm gộp', tests: [/chế độ `cuoi-lo`: đợt là cả lô, nên bước 2 dò trên mọi điểm gộp của lô/] },
  { label: 'bước 5 mục 7: cuoi-lo giữ nhánh ticket tới khi lượt phủ xanh', tests: [/Chế độ `cuoi-lo`: lượt kiểm duy nhất chạy cuối lô nên nhánh của mọi ticket giữ tới đó; chỉ xoá khi lượt phủ chúng xanh/] },
  { label: 'bước 5 mục 8: cuoi-lo không có đợt nào ngoài đợt cuối', tests: [/chế độ `cuoi-lo` không có đợt nào ngoài đợt cuối/] },
];

test('các bước 5 nhắc đúng nhánh cuoi-lo ở chỗ mình và vẫn giữ nguyên cách của moi-dot', () => {
  const s5 = section(TEXT, 'Bước 5');
  // Mục 8 của bước 5 (tài liệu ghép cuối lô) nằm ở tệp tách; ý của nó vẫn được canh ở đó.
  assertDetects([s5, SPLIT.taiLieuGhep].join('\n'), STEP_POINTS, [
    ['bước 5 mục 1: cuoi-lo gộp ngay, không điều kiện chờ lượt kiểm', 'Chế độ `cuoi-lo`: gộp ngay, không chờ lượt kiểm', 'Chế độ `cuoi-lo`: vẫn chờ lượt kiểm'],
    ['bước 5 mục 5: cuoi-lo chỉ một lượt khi mọi ticket đã gộp', 'chỉ chạy MỘT lượt khi mọi ticket đã gộp', 'chạy sau mỗi đợt'],
    ['bước 5 mục 5: moi-dot vẫn chạy sau mỗi đợt', 'Chế độ `moi-dot`: khi đã gộp xong', 'Khi đã gộp xong'],
    ['bước 5 mục 6: cuoi-lo đợt là cả lô, dò trên mọi điểm gộp', 'đợt là cả lô, nên bước 2 dò trên mọi điểm gộp của lô', 'đợt như cũ'],
    ['bước 5 mục 7: cuoi-lo giữ nhánh ticket tới khi lượt phủ xanh', 'nhánh của mọi ticket giữ tới đó', 'nhánh dọn ngay'],
    ['bước 5 mục 8: cuoi-lo không có đợt nào ngoài đợt cuối', 'không có đợt nào ngoài đợt cuối', 'có nhiều đợt'],
  ]);
  // Mỗi chỗ nằm đúng mục của nó.
  assert.match(item(s5, 1), /Chế độ `cuoi-lo`: gộp ngay/);
  assert.match(item(s5, 5), /Chế độ `cuoi-lo`: không chạy sau mỗi đợt/);
  assert.match(item(s5, 6), /chế độ `cuoi-lo`: đợt là cả lô/);
  assert.match(item(s5, 7), /Chế độ `cuoi-lo`: lượt kiểm duy nhất chạy cuối lô/);
  // Cách của moi-dot còn nguyên: chỉ gộp khi nhánh lô không đỏ; xoá nhánh khi lượt phủ ticket xanh.
  assert.match(item(s5, 1), /Chỉ gộp khi nhánh lô không đỏ \(mục 6\)/);
  assert.match(item(s5, 7), /Xoá nhánh ticket khi lượt kiểm đầy đủ phủ ticket xanh/);
  // Vòng điều phối: nhánh lô đỏ chặn nhánh ticket mới ở moi-dot, và cuoi-lo chạy lượt cuối khi cờ done lên.
  const s3 = section(TEXT, 'Bước 3');
  assert.match(item(s3, 5), /nhánh lô đang đỏ[^\n]*KHÔNG chuyển sang nhánh ticket mới[^\n]*chế độ `cuoi-lo` không có lượt kiểm giữa lô nên nhánh lô không đỏ giữa lô/);
  assert.match(item(s3, 3), /Chế độ `cuoi-lo` [^\n]*khi cờ `done` lên mà phiên này chưa có lượt kiểm đầy đủ xanh sau ticket gộp cuối, chạy lượt kiểm đầy đủ cuối lô/);
  assert.match(item(s3, 4), /Chế độ `cuoi-lo`: chưa chạy lượt nào, ticket chờ lượt cuối lô/);
});

test('lệnh git dò điểm gộp của lượt đỏ cuoi-lo chạy thật trên lô cũ gộp bằng commit gộp (tệp chạy lại): in đủ mọi điểm gộp, đọc từ dòng cuối lên đúng thứ tự gộp, cha thứ hai là đầu nhánh ticket', (t) => {
  const cmd = inlineCommand(SPLIT.chayLai, /log --merges/);
  const g = gitSandbox(t);
  const tickets = ['01', '02', '03'].map((nn) => g.mergedTicket(nn));
  const lines = g.ok(g.fill(cmd)).split('\n');
  assert.equal(lines.length, 3, 'một dòng cho mỗi điểm gộp của lô');
  const fromBottom = lines.reverse().map((l) => l.split(' '));
  assert.deepEqual(
    fromBottom.map((c) => c[0]),
    tickets.map((x) => x.merge),
    'từ dòng cuối lên là thứ tự gộp'
  );
  assert.deepEqual(
    fromBottom.map((c) => c[2]),
    tickets.map((x) => x.head),
    'cột thứ ba là đầu nhánh ticket của điểm gộp đó'
  );
});

test('điểm gộp của lô một thư mục (gộp tua nhanh) đọc lại được từ git: đầu nhánh ticket và điểm cắt theo reflog, mỗi ticket một khoảng nối tiếp nhau', (t) => {
  const doc = SPLIT.chayLai;
  const headCmd = inlineCommand(doc, /^git -C "<worktree-lô>" rev-parse "ticket\/<f>\/<NN>"$/);
  const reflogCmd = inlineCommand(doc, /reflog show --format=%H/);
  const g = gitSandbox(t);
  const tickets = ['01', '02', '03'].map((nn) => g.mergedFf(nn));
  tickets.forEach((x, i) => {
    const sub = { '<NN>': ['01', '02', '03'][i] };
    const fillNn = (c) => Object.entries(sub).reduce((s, [k, v]) => s.replaceAll(k, v), g.fill(c));
    assert.equal(g.ok(fillNn(headCmd)), x.gop, 'điểm gộp là đầu nhánh ticket');
    const cut = g.ok(`${fillNn(reflogCmd)} | tail -n 1`);
    assert.equal(cut, x.truoc, 'dòng cuối reflog là điểm cắt = điểm trước điểm gộp');
    assert.equal(g.ok(`git -C "${g.lot}" rev-list --count "${cut}..ticket/feat/${sub['<NN>']}"`), '1', 'ticket có một commit riêng');
  });
  assert.equal(tickets[1].truoc, tickets[0].gop);
  assert.equal(tickets[2].truoc, tickets[1].gop);
  // Nhánh ticket vừa cắt, chưa commit: không có commit riêng nên không được coi là đã gộp.
  g.ok(`git -C "${g.lot}" checkout -q -b ticket/feat/04 lo/feat`);
  const cut4 = g.ok(`git -C "${g.lot}" reflog show --format=%H ticket/feat/04 | tail -n 1`);
  assert.equal(g.ok(`git -C "${g.lot}" rev-list --count "${cut4}..ticket/feat/04"`), '0');
});

// ---------- Tiêu chí 2: lệnh đọc cấu hình ghi trong lời lệnh chạy thật trên repo tạm ----------

function configRepo(t, config) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-cuoi-lo-cfg-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.claude'));
  fs.writeFileSync(path.join(root, '.claude', 'ticket-flow.json'), JSON.stringify(config));
  return root;
}

/** Lệnh đọc cấu hình của bước 1, thay `${CLAUDE_PLUGIN_ROOT}` bằng gốc gói, chạy ở gốc repo tạm. */
function runShowConfig(root) {
  const cmd = inlineOrBlockShow();
  const r = spawnSync('sh', ['-c', cmd.replaceAll('${CLAUDE_PLUGIN_ROOT}', PACKAGE_ROOT)], { cwd: root, encoding: 'utf8', env: cleanEnv() });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

function inlineOrBlockShow() {
  const found = [...new Set([...section(TEXT, 'Bước 1').matchAll(/node "\$\{CLAUDE_PLUGIN_ROOT\}\/bin\/tf-config\.mjs" show --json/g)].map((m) => m[0]))];
  assert.equal(found.length, 1, 'bước 1 có đúng một lệnh đọc cấu hình');
  return found[0];
}

test('lệnh đọc cấu hình của bước 1 chạy thật và trả đúng fullCheckTiming: moi-dot, cuoi-lo, cấu hình cũ thiếu trường', (t) => {
  for (const [config, want] of [
    [{ targetBranch: 'main', fullCheckTiming: 'moi-dot' }, 'moi-dot'],
    [{ targetBranch: 'main', fullCheckTiming: 'cuoi-lo' }, 'cuoi-lo'],
    [{ targetBranch: 'main' }, 'moi-dot'],
  ]) {
    const r = runShowConfig(configRepo(t, config));
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).fullCheckTiming, want, JSON.stringify(config));
  }
  // Giá trị lạ làm lệnh thoát 2 nên bước 1 dừng theo nhánh "cấu hình hỏng", không chạy lô với chế độ đoán.
  const bad = runShowConfig(configRepo(t, { targetBranch: 'main', fullCheckTiming: 'sau-moi-ticket' }));
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /fullCheckTiming/);
});

test('bước 1 nói đọc khoá fullCheckTiming của đầu ra, thiếu trường thì moi-dot, và theo mục thời điểm cho cả lô', () => {
  const s1 = item(section(TEXT, 'Bước 1'), 3);
  const points = [
    { label: 'đọc khoá fullCheckTiming', tests: [/Đọc khoá `fullCheckTiming` của đầu ra: `moi-dot` hay `cuoi-lo`/] },
    { label: 'thiếu trường thì moi-dot', tests: [/cấu hình cũ thiếu trường thì lệnh in `moi-dot`/] },
    { label: 'theo mục thời điểm cho cả lô', tests: [new RegExp(`theo mục "${MODE_SECTION}" cho cả lô`)] },
  ];
  assertDetects(s1, points, [
    ['đọc khoá fullCheckTiming', 'Đọc khoá `fullCheckTiming`', 'Đọc khoá `parallel`'],
    ['thiếu trường thì moi-dot', 'thiếu trường thì lệnh in `moi-dot`', 'thiếu trường thì dừng'],
    ['theo mục thời điểm cho cả lô', 'cho cả lô', ''],
  ]);
});

// ---------- Tiêu chí 3: moi-dot giữ nguyên ----------

test('chế độ moi-dot giữ nguyên: mục thời điểm nói cách đã mô tả không đổi và các ý cũ của cổng kiểm hai tầng còn nguyên trong bước 5', () => {
  const s = section(TEXT, MODE_SECTION);
  assert.match(s, /- `moi-dot` \(mặc định\): cách làm đã mô tả ở các bước dưới, không đổi/);
  const s5 = section(TEXT, 'Bước 5');
  for (const re of [
    /một lô chỉ có một lượt chạy tại một thời điểm/,
    /Đợt là ticket vừa gộp/,
    /Lô chỉ xong khi lượt kiểm đầy đủ cuối cùng xanh/,
    /dừng ở điểm ĐẦU TIÊN đỏ/,
  ]) assert.match(s5, re, `bước 5 mất ý của moi-dot: ${re}`);
  // Hàm kiểm đỏ khi mục thời điểm đổi lời hứa của moi-dot.
  assert.doesNotMatch(broken(s, 'cách làm đã mô tả ở các bước dưới, không đổi', 'chạy một lần cuối lô'), /cách làm đã mô tả ở các bước dưới, không đổi/);
});

// ---------- Tiêu chí 4: "được kiểm bằng", tổng kết và vòng tự thử ----------

const REPORT_POINTS = [
  { label: 'dòng được kiểm bằng nói lượt kiểm sẽ chạy cuối lô (bước 5 mục 4)', tests: [/Chế độ `cuoi-lo`: lượt kiểm đầy đủ chưa chạy lúc ghi đạt/, /"lượt kiểm đầy đủ sẽ chạy cuối lô, sau khi mọi ticket đã gộp"/, /không nói nó đã chạy/] },
  { label: 'dòng được kiểm bằng ở phần đo cũng nêu cuoi-lo', tests: [/ở chế độ `cuoi-lo` lượt kiểm đầy đủ sẽ chạy cuối lô/] },
  { label: 'tổng kết nói đúng chế độ đã dùng và lượt cuối phủ ticket nào', tests: [/Nói đúng chế độ đã dùng \(`fullCheckTiming`\)/, /nêu lượt cuối đã phủ những ticket nào/] },
  { label: 'tổng kết phân biệt moi-dot sau mỗi đợt và cuoi-lo một lần cuối lô', tests: [/`moi-dot` thì lượt kiểm đầy đủ chạy sau mỗi đợt gộp/, /`cuoi-lo` thì lượt kiểm đầy đủ chạy MỘT lần cuối lô/] },
];

test('dòng "được kiểm bằng" và tổng kết cuối lô nói đúng chế độ: cuoi-lo nói lượt kiểm sẽ chạy cuối lô và lượt cuối phủ ticket nào', () => {
  const doc = [item(section(TEXT, 'Bước 5'), 4), section(TEXT, 'Đo thời gian và loại lý do trượt'), item(section(TEXT, 'Bước 8'), 2)].join('\n');
  assertDetects(doc, REPORT_POINTS, [
    ['dòng được kiểm bằng nói lượt kiểm sẽ chạy cuối lô (bước 5 mục 4)', '"lượt kiểm đầy đủ sẽ chạy cuối lô, sau khi mọi ticket đã gộp"', '"lượt kiểm đầy đủ đã chạy"'],
    ['dòng được kiểm bằng ở phần đo cũng nêu cuoi-lo', 'lượt kiểm đầy đủ sẽ chạy cuối lô; xem', 'lượt kiểm; xem'],
    ['tổng kết nói đúng chế độ đã dùng và lượt cuối phủ ticket nào', 'nêu lượt cuối đã phủ những ticket nào', 'nêu lượt cuối'],
    ['tổng kết phân biệt moi-dot sau mỗi đợt và cuoi-lo một lần cuối lô', '`cuoi-lo` thì lượt kiểm đầy đủ chạy MỘT lần cuối lô', '`cuoi-lo` thì như `moi-dot`'],
  ]);
  // Vị trí đúng: dòng "được kiểm bằng" nằm ở bước 5 mục 4 (ghi đạt) và tổng kết nằm ở bước 8 mục 2.
  assert.match(item(section(TEXT, 'Bước 5'), 4), /Chế độ `cuoi-lo`: lượt kiểm đầy đủ chưa chạy lúc ghi đạt/);
  assert.match(item(section(TEXT, 'Bước 8'), 2), /nêu lượt cuối đã phủ những ticket nào/);
});

const SELF_TEST_POINTS = [
  { label: 'mục thời điểm: vòng tự thử chỉ bắt đầu khi lượt gần nhất xanh ở cả hai chế độ', tests: [/Vòng tự thử chỉ bắt đầu khi lượt kiểm đầy đủ gần nhất xanh, ở cả hai chế độ/, /chưa chạy lượt đó thì chưa vào vòng/] },
];

test('vòng tự thử chỉ bắt đầu sau lượt kiểm đầy đủ xanh ở cả hai chế độ', () => {
  assertDetects(section(TEXT, MODE_SECTION), SELF_TEST_POINTS, [
    ['mục thời điểm: vòng tự thử chỉ bắt đầu khi lượt gần nhất xanh ở cả hai chế độ', 'ở cả hai chế độ (bước 3 mục 3)', '(bước 3 mục 3)'],
  ]);
  const cond = section(SPLIT.vongTuThu, 'Điều kiện bắt đầu');
  assert.match(cond, /lượt kiểm đầy đủ gần nhất xanh \(hoặc lô không có lệnh nào để kiểm\)\. Điều kiện này giống nhau ở cả hai chế độ `fullCheckTiming`; ở `cuoi-lo` lượt gần nhất là lượt cuối lô, chưa chạy lượt đó thì chưa vào vòng/);
  const done = item(section(TEXT, 'Bước 3'), 3);
  assert.match(done, /lượt kiểm đầy đủ cuối cùng xanh \(hoặc lô không có lệnh nào để kiểm, bước 1 mục 6\): làm vòng tự thử cuối lô/);
  assert.ok(done.indexOf('lượt kiểm đầy đủ cuối cùng xanh') < done.indexOf('làm vòng tự thử cuối lô'));
  // Lô không có lệnh kiểm cư xử như hiện nay ở cả hai chế độ.
  assert.match(section(TEXT, MODE_SECTION), /Lô không có lệnh nào để kiểm \(bước 1 mục 6\) cư xử như `moi-dot` ở cả hai chế độ/);
});
