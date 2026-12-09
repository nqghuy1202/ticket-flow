// Kiểm lượt kiểm đầy đủ duy nhất ở cuối lô của lệnh /begin (commands/begin.md): không còn hai chế độ `moi-dot` và `cuoi-lo`,
// lượt đỏ dò trên mọi điểm gộp của lô, nhánh ticket giữ tới khi lượt phủ xanh; "được kiểm bằng", tổng kết và vòng tự thử nói đúng.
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

/** Repo git tạm tách khỏi cấu hình git của máy; nhánh lô `lo/feat` có worktree riêng; ticket có worktree riêng rồi gộp vào nhánh lô. */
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
  /** Nhánh ticket cắt từ đầu nhánh lô, một commit; gộp vào nhánh lô bằng commit gộp (lô cũ); trả { điểm gộp, đầu nhánh ticket }. */
  const mergedTicket = (nn) => {
    const wt = path.join(dir, 'repo-worktrees', 'feat', nn);
    ok(`git worktree add -q -b ticket/feat/${nn} "${wt}" lo/feat`);
    ok(`echo ${nn} > f${nn}.txt && git add f${nn}.txt && git commit -q -m t${nn}`, wt);
    ok(`git -C "${lot}" merge -q --no-ff "ticket/feat/${nn}" -m "merge: ticket ${nn}"`);
    return { merge: ok(`git -C "${lot}" rev-parse HEAD`), head: ok(`git rev-parse ticket/feat/${nn}`, wt) };
  };
  /** Luồng nhiều worktree: worktree riêng của ticket, một commit, gộp tua nhanh vào nhánh lô (việc của lệnh nộp ticket); trả { gop, truoc }. */
  const mergedFf = (nn) => {
    const truoc = ok(`git -C "${lot}" rev-parse HEAD`);
    const wt = path.join(dir, 'repo-worktrees', 'feat', nn);
    ok(`git worktree add -q -b ticket/feat/${nn} "${wt}" lo/feat`);
    ok(`echo ${nn} > f${nn}.txt && git add f${nn}.txt && git commit -q -m t${nn}`, wt);
    ok(`git -C "${lot}" merge -q --ff-only ticket/feat/${nn}`);
    return { gop: ok(`git -C "${lot}" rev-parse HEAD`), truoc };
  };
  const fill = (cmd) => cmd.replaceAll('<worktree-lô>', lot).replaceAll('<đích>', 'main').replaceAll('<f>', 'feat');
  return { sh, ok, mergedTicket, mergedFf, fill, lot, dir };
}

// ---------- Tiêu chí 1: mục thời điểm nói đúng một lượt ở cuối lô ----------

const MODE_POINTS = [
  { label: 'chỉ còn một lượt kiểm đầy đủ, ở cuối lô, khi mọi ticket đã gộp', tests: [/Chỉ còn MỘT lượt kiểm đầy đủ, ở cuối lô, khi mọi ticket đã gộp/] },
  { label: 'không kiểm nhánh đích trước khi giao ticket và không kiểm sau mỗi đợt gộp', tests: [/Không có lượt kiểm nhánh đích trước khi giao ticket \(bước 2 mục 4\) và không có lượt kiểm sau mỗi đợt gộp/] },
  { label: 'fullCheckTiming không còn tác dụng', tests: [/`fullCheckTiming` của cấu hình không còn tác dụng/] },
  { label: 'lượt chạy qua hàng đợi lệnh nặng của máy', tests: [/Lượt chạy qua hàng đợi lệnh nặng của máy/] },
  { label: 'một lượt khi mọi ticket đã gộp, sau bước tài liệu ghép cuối lô', tests: [/Lúc chạy: frontier có cờ `done`/, /không còn ticket nào chờ nộp/, /làm bước đó trước \(bước 5 mục 6\)/] },
  { label: 'lượt đỏ dò trên mọi điểm gộp của lô, không ticket nào khớp thì chạy bộ kiểm ở đầu nhánh đích', tests: [/dò theo điểm gộp trên MỌI điểm gộp của lô theo thứ tự gộp/, /không ticket nào khớp thì chạy bộ kiểm ở đầu nhánh đích để tách lỗi có sẵn/] },
  { label: 'ticket gây lỗi sửa lại loại kiem-dot-gop, gộp bản sửa rồi chạy lại lượt, chỉ review lại phần sửa', tests: [/vào luồng sửa lại với loại trượt `kiem-dot-gop`/, /gộp bản sửa rồi chạy lại lượt kiểm đầy đủ, và chỉ review lại phần sửa/] },
  { label: 'giữ nhánh và worktree ticket tới khi lượt phủ xanh', tests: [/Nhánh và worktree của ticket chỉ dọn sau khi lượt kiểm phủ chúng xanh[^\n]*giữ tới cuối lô/] },
];

test('mục thời điểm: chỉ một lượt kiểm đầy đủ cuối lô qua hàng đợi, lượt đỏ dò mọi điểm gộp và tách lỗi có sẵn ở đầu nhánh đích, giữ nhánh ticket tới khi xanh', () => {
  const s = section(TEXT, MODE_SECTION);
  assertDetects(s, MODE_POINTS, [
    ['chỉ còn một lượt kiểm đầy đủ, ở cuối lô, khi mọi ticket đã gộp', 'Chỉ còn MỘT lượt kiểm đầy đủ, ở cuối lô', 'Có hai lượt kiểm đầy đủ'],
    ['không kiểm nhánh đích trước khi giao ticket và không kiểm sau mỗi đợt gộp', 'Không có lượt kiểm nhánh đích trước khi giao ticket', 'Có lượt kiểm nhánh đích trước khi giao ticket'],
    ['fullCheckTiming không còn tác dụng', 'không còn tác dụng', 'chọn lúc chạy'],
    ['lượt chạy qua hàng đợi lệnh nặng của máy', 'qua hàng đợi lệnh nặng của máy', 'trực tiếp'],
    ['một lượt khi mọi ticket đã gộp, sau bước tài liệu ghép cuối lô', 'không còn ticket nào chờ nộp', 'còn ticket chờ'],
    ['lượt đỏ dò trên mọi điểm gộp của lô, không ticket nào khớp thì chạy bộ kiểm ở đầu nhánh đích', 'trên MỌI điểm gộp của lô', 'trên điểm gộp cuối'],
    ['ticket gây lỗi sửa lại loại kiem-dot-gop, gộp bản sửa rồi chạy lại lượt, chỉ review lại phần sửa', 'và chỉ review lại phần sửa', ''],
    ['giữ nhánh và worktree ticket tới khi lượt phủ xanh', 'chỉ dọn sau khi lượt kiểm phủ chúng xanh', 'dọn ngay sau khi gộp'],
  ]);
  // Hai chế độ cũ không còn là cách làm: không có lệnh hay dòng nào bảo chạy lượt kiểm theo `moi-dot` hay `cuoi-lo` của `fullCheckTiming`.
  assert.doesNotMatch(TEXT, /`moi-dot`|Đọc khoá `fullCheckTiming`|Chế độ `cuoi-lo` \(mục "Thời điểm lượt kiểm đầy đủ"\)/);
});

// Các bước dưới nói đúng lượt duy nhất ở cuối lô (không còn chỗ nào theo đợt hay theo chế độ).
const STEP_POINTS = [
  { label: 'bước 5 mục 3: đúng một lượt khi mọi ticket đã gộp, qua xep-hang', tests: [/Lượt kiểm đầy đủ cuối lô: đúng MỘT lượt, khi mọi ticket đã gộp/, /qua lệnh hàng đợi `xep-hang`/] },
  { label: 'bước 5 mục 4: đợt là cả lô, dò trên mọi điểm gộp', tests: [/đợt là cả lô, nên bước 2 dò trên mọi điểm gộp của lô/] },
  { label: 'bước 5 mục 7: giữ nhánh và worktree ticket tới khi lượt phủ xanh', tests: [/Dọn nhánh và worktree của ticket khi lượt kiểm đầy đủ phủ ticket xanh/, /Chưa dọn trước đó vì ticket bị chỉ ra gây lỗi còn cần nhánh và worktree để sửa/] },
  { label: 'bước 5 mục 6: tài liệu ghép cuối lô làm sau khi mọi ticket đã gộp và trước lượt kiểm', tests: [/Bước này làm sau khi MỌI ticket đã gộp và TRƯỚC lượt kiểm đầy đủ cuối cùng/] },
];

test('các bước 5 và 3 nói đúng một lượt kiểm đầy đủ ở cuối lô, không còn nhánh theo chế độ hay theo đợt', () => {
  const s5 = section(TEXT, 'Bước 5');
  assertDetects(s5, STEP_POINTS, [
    ['bước 5 mục 3: đúng một lượt khi mọi ticket đã gộp, qua xep-hang', 'đúng MỘT lượt, khi mọi ticket đã gộp', 'sau mỗi lần gộp'],
    ['bước 5 mục 4: đợt là cả lô, dò trên mọi điểm gộp', 'đợt là cả lô, nên bước 2 dò trên mọi điểm gộp của lô', 'đợt như cũ'],
    ['bước 5 mục 7: giữ nhánh và worktree ticket tới khi lượt phủ xanh', 'Chưa dọn trước đó', 'Dọn ngay'],
    ['bước 5 mục 6: tài liệu ghép cuối lô làm sau khi mọi ticket đã gộp và trước lượt kiểm', 'TRƯỚC lượt kiểm đầy đủ cuối cùng', 'sau lượt kiểm'],
  ]);
  // Mỗi chỗ nằm đúng mục của nó.
  assert.match(item(s5, 3), /Lượt kiểm đầy đủ cuối lô/);
  assert.match(item(s5, 4), /đợt là cả lô/);
  assert.match(item(s5, 6), /Cập nhật tài liệu ghép cuối lô/);
  assert.match(item(s5, 7), /Dọn nhánh và worktree của ticket/);
  // Vòng điều phối: nhánh lô đỏ chặn việc nhận ticket mới; khi cờ done lên mà chưa có lượt xanh thì làm phần cuối lô.
  const s3 = section(TEXT, 'Bước 3');
  assert.match(item(s3, 5), /nhánh lô đang đỏ[^\n]*KHÔNG nhận ticket mới/);
  assert.match(item(s3, 3), /Khi cờ `done` lên mà phiên này chưa có lượt kiểm đầy đủ xanh sau ticket gộp cuối, làm phần cuối lô \(bước 5 mục 2 đến 6\)/);
  assert.match(item(s3, 4), /Ticket chờ lượt kiểm đầy đủ cuối lô cùng mọi ticket đã gộp/);
});

test('lệnh git dò điểm gộp của lượt đỏ chạy thật trên lô cũ gộp bằng commit gộp (tệp chạy lại): in đủ mọi điểm gộp, đọc từ dòng cuối lên đúng thứ tự gộp, cha thứ hai là đầu nhánh ticket', (t) => {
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

test('điểm gộp của lô nhiều worktree (gộp tua nhanh) đọc lại được từ git: đầu nhánh ticket và điểm cắt theo reflog, mỗi ticket một khoảng nối tiếp nhau', (t) => {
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
  g.ok(`git worktree add -q -b ticket/feat/04 "${path.join(g.dir, 'repo-worktrees', 'feat', '04')}" lo/feat`);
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

test('lệnh đọc cấu hình của bước 1 chạy thật và trả các trường bước 1 nói tới: parallel, batchTargetSeconds, batchReviewThreshold', (t) => {
  const r = runShowConfig(configRepo(t, { targetBranch: 'main', parallel: 2, batchTargetSeconds: 480, batchReviewThreshold: 4 }));
  assert.equal(r.status, 0, r.stderr);
  const cfg = JSON.parse(r.stdout);
  assert.equal(cfg.parallel, 2);
  assert.equal(cfg.batchTargetSeconds, 480);
  assert.equal(cfg.batchReviewThreshold, 4);
  // Cấu hình thiếu các trường đó thì lệnh in giá trị mặc định, nên bước 1 không phải đoán.
  const def = JSON.parse(runShowConfig(configRepo(t, { targetBranch: 'main' })).stdout);
  assert.equal(def.parallel, 1);
  assert.equal(def.batchTargetSeconds, 600);
  assert.equal(def.batchReviewThreshold, 3);
  // Giá trị lạ làm lệnh thoát 2 nên bước 1 dừng theo nhánh "cấu hình hỏng", không chạy lô với giá trị đoán.
  const bad = runShowConfig(configRepo(t, { targetBranch: 'main', fullCheckTiming: 'sau-moi-ticket' }));
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /fullCheckTiming/);
});

test('bước 1 nói đọc parallel, đích thời gian lô và ngưỡng review; lượt kiểm đầy đủ luôn một lần cuối lô, không đọc fullCheckTiming', () => {
  const s1 = item(section(TEXT, 'Bước 1'), 3);
  const points = [
    { label: 'đọc parallel, batchTargetSeconds và batchReviewThreshold', tests: [/Đọc `parallel` \(số chỗ chạy cùng lúc\), `batchTargetSeconds` \(đích thời gian lô\) và `batchReviewThreshold` \(ngưỡng review cả lô\)/] },
    { label: 'lượt kiểm đầy đủ luôn chạy một lần cuối lô', tests: [/Lượt kiểm đầy đủ luôn chạy một lần cuối lô/] },
  ];
  assertDetects(s1, points, [
    ['đọc parallel, batchTargetSeconds và batchReviewThreshold', '`batchTargetSeconds` (đích thời gian lô)', '`maxFixAttempts`'],
    ['lượt kiểm đầy đủ luôn chạy một lần cuối lô', 'luôn chạy một lần cuối lô', 'chạy theo chế độ'],
  ]);
  assert.doesNotMatch(s1, /Đọc khoá `fullCheckTiming`/);
});

// ---------- Tiêu chí 3: "được kiểm bằng", tổng kết và vòng tự thử ----------

const REPORT_POINTS = [
  { label: 'dòng được kiểm bằng nói lượt kiểm sẽ chạy cuối lô (bước 5 mục 1)', tests: [/"lượt kiểm đầy đủ sẽ chạy cuối lô, sau khi mọi ticket đã gộp"/, /không nói nó đã chạy/] },
  { label: 'dòng được kiểm bằng ở phần đo cũng nêu lượt kiểm cuối lô', tests: [/và lượt kiểm đầy đủ sẽ chạy cuối lô; xem/] },
  { label: 'tổng kết nói lượt kiểm chạy MỘT lần cuối lô qua hàng đợi và lượt cuối phủ ticket nào', tests: [/lượt kiểm đầy đủ chạy MỘT lần cuối lô qua hàng đợi lệnh nặng/, /nêu lượt cuối đã phủ những ticket nào/] },
  { label: 'tổng kết nêu cách review đã dùng', tests: [/Nêu cách review đã dùng \(`ca-lo` hay `tung-ticket`\)/] },
];

test('dòng "được kiểm bằng" và tổng kết cuối lô nói đúng: lượt kiểm sẽ chạy cuối lô, lượt cuối phủ ticket nào, cách review đã dùng', () => {
  const doc = [item(section(TEXT, 'Bước 5'), 1), section(TEXT, 'Đo thời gian và loại lý do trượt'), item(section(TEXT, 'Bước 8'), 2)].join('\n');
  assertDetects(doc, REPORT_POINTS, [
    ['dòng được kiểm bằng nói lượt kiểm sẽ chạy cuối lô (bước 5 mục 1)', '"lượt kiểm đầy đủ sẽ chạy cuối lô, sau khi mọi ticket đã gộp"', '"lượt kiểm đầy đủ đã chạy"'],
    ['dòng được kiểm bằng ở phần đo cũng nêu lượt kiểm cuối lô', 'lượt kiểm đầy đủ sẽ chạy cuối lô; xem', 'lượt kiểm; xem'],
    ['tổng kết nói lượt kiểm chạy MỘT lần cuối lô qua hàng đợi và lượt cuối phủ ticket nào', 'nêu lượt cuối đã phủ những ticket nào', 'nêu lượt cuối'],
    ['tổng kết nêu cách review đã dùng', 'Nêu cách review đã dùng', 'Nêu review'],
  ]);
  // Vị trí đúng: dòng "được kiểm bằng" nằm ở bước 5 mục 1 (ghi đạt) và tổng kết nằm ở bước 8 mục 2.
  assert.match(item(section(TEXT, 'Bước 5'), 1), /không nói nó đã chạy/);
  assert.match(item(section(TEXT, 'Bước 8'), 2), /nêu lượt cuối đã phủ những ticket nào/);
});

const SELF_TEST_POINTS = [
  { label: 'mục thời điểm: vòng tự thử chỉ bắt đầu khi lượt gần nhất xanh', tests: [/Vòng tự thử chỉ bắt đầu khi lượt kiểm đầy đủ gần nhất xanh \(bước 3 mục 3\)/, /chưa chạy lượt đó thì chưa vào vòng/] },
];

test('vòng tự thử chỉ bắt đầu sau lượt kiểm đầy đủ cuối lô xanh', () => {
  assertDetects(section(TEXT, MODE_SECTION), SELF_TEST_POINTS, [
    ['mục thời điểm: vòng tự thử chỉ bắt đầu khi lượt gần nhất xanh', '(bước 3 mục 3)', ''],
  ]);
  const cond = section(SPLIT.vongTuThu, 'Điều kiện bắt đầu');
  assert.match(cond, /lượt kiểm đầy đủ gần nhất xanh \(hoặc lô không có lệnh nào để kiểm\)\. Lô chỉ có một lượt kiểm đầy đủ, ở cuối lô/);
  const done = item(section(TEXT, 'Bước 3'), 3);
  assert.match(done, /lượt kiểm đầy đủ cuối cùng xanh cùng review cả lô hay review từng ticket đã đạt \(hoặc lô không có lệnh nào để kiểm, bước 1 mục 6\): làm vòng tự thử cuối lô/);
  assert.ok(done.indexOf('lượt kiểm đầy đủ cuối cùng xanh') < done.indexOf('làm vòng tự thử cuối lô'));
  // Lô không có lệnh kiểm: không có lượt kiểm đầy đủ, review vẫn chạy.
  assert.match(section(TEXT, MODE_SECTION), /Lô không có lệnh nào để kiểm \(bước 1 mục 6\): không có lượt kiểm đầy đủ; review vẫn chạy như thường/);
});
