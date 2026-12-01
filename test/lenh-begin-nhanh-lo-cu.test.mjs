// Kiểm việc chạy lại /begin sau khi bước kiểm nhánh đích báo đỏ không bị kẹt: nhánh lô chưa có ticket gộp được đưa
// lên đầu nhánh đích bằng một lần tiến thẳng (commands/begin.md, Bước 2 mục 4), kèm tài liệu hướng dẫn và README.
// Kiểm cấu trúc có hàm kiểm trả danh sách thiếu sót: chạy trên tệp thật (phải rỗng) và trên bản đã bị phá một ý
// (phải đỏ đúng chỗ). Lệnh git của bước đó được lấy từ chính văn bản lệnh và chạy thật trên repo tạm, tự dọn.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';

const ctx = createContext(PACKAGE_ROOT);
const fm = parseFrontmatter(ctx.read('commands/begin.md'));
assert.ok(fm.ok, fm.error);
const TEXT = fm.body;
const guide = ctx.read('docs/huong-dan.md');
const readme = ctx.read('README.md');

/** Phần thân từ tiêu đề `## <đầu>` tới tiêu đề `## ` kế tiếp. */
function section(text, heading) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

const lacking = (text, points) => points.filter((p) => !p.tests.every((re) => re.test(text))).map((p) => p.label);

function broken(text, from, to = '') {
  assert.ok(text.includes(from), `không có "${from}" để phá`);
  return text.split(from).join(to);
}

function assertDetects(text, points, breaks) {
  assert.deepEqual(lacking(text, points), []);
  for (const [label, from, to] of breaks) assert.ok(lacking(broken(text, from, to), points).includes(label), `phá "${from}" mà không báo thiếu: ${label}`);
}

const HEAD = '4. Kiểm nhánh đích trước khi giao ticket nào.';
const FF_CMD = 'git -C "<worktree-lô>" merge --ff-only "<đích>"';
const MERGES_CMD = 'git -C "<worktree-lô>" log --merges --format="%H %P" "<đích>..lo/<f>"';

/** Mục 4 của Bước 2 (từ tiêu đề mục tới hết Bước 2). */
function item4() {
  const s2 = section(TEXT, 'Bước 2');
  const start = s2.indexOf(HEAD);
  assert.ok(start !== -1, 'Bước 2 thiếu mục kiểm nhánh đích');
  return s2.slice(start);
}

/** Dòng (bullet) của mục 4 chứa `needle`; phải có đúng một. */
function bulletWith(item, needle) {
  const found = item.split('\n').filter((l) => l.includes(needle));
  assert.equal(found.length, 1, `mong đúng một dòng chứa "${needle}", được ${found.length}`);
  return found[0];
}

// ---------- Tiêu chí 1: bước đưa nhánh lô lên đầu nhánh đích ----------

const LIFT = [
  { label: 'dùng gộp chỉ-tiến-thẳng, đúng một lệnh trong worktree lô', tests: [/`git -C "<worktree-lô>" merge --ff-only "<đích>"`/] },
  { label: 'chỉ tiến thẳng, không commit gộp, không ép buộc, không reset', tests: [/Chỉ tiến thẳng/, /không tạo commit gộp, không ép buộc, không reset, không đổi nhánh đích/] },
  { label: 'chỉ làm trong worktree lô', tests: [/chỉ làm trong worktree lô/] },
  { label: 'chỉ khi nhánh lô chưa có ticket nào gộp', tests: [/chưa có ticket nào gộp vào: lệnh `git -C "<worktree-lô>" log --merges/] },
  { label: 'có lý do: nhánh lô cũ đứng ở commit cũ của nhánh đích', tests: [/còn đứng ở commit cũ của nhánh đích/] },
  { label: 'nhánh lô đã có gộp thì giữ nguyên, không đưa lên', tests: [/giữ nguyên nhánh lô, không đưa lên đầu nhánh đích/] },
];

test('lệnh có bước đưa nhánh lô lên đầu nhánh đích: chỉ tiến thẳng, trong worktree lô, khi chưa có ticket gộp, trước bước kiểm nhánh đích', () => {
  const item = item4();
  assertDetects(item, LIFT, [
    ['dùng gộp chỉ-tiến-thẳng, đúng một lệnh trong worktree lô', FF_CMD, 'git merge "<đích>"'],
    ['chỉ tiến thẳng, không commit gộp, không ép buộc, không reset', 'Chỉ tiến thẳng', 'Gộp'],
    ['chỉ làm trong worktree lô', 'chỉ làm trong worktree lô', 'làm ở đâu cũng được'],
    ['chỉ khi nhánh lô chưa có ticket nào gộp', 'chưa có ticket nào gộp vào: lệnh', 'luôn luôn: lệnh'],
    ['có lý do: nhánh lô cũ đứng ở commit cũ của nhánh đích', 'còn đứng ở commit cũ của nhánh đích', 'khác'],
    ['nhánh lô đã có gộp thì giữ nguyên, không đưa lên', 'giữ nguyên nhánh lô, không đưa lên đầu nhánh đích', 'đưa lên đầu nhánh đích'],
  ]);
  // Thứ tự: dấu hiệu "chưa có gộp" < tiến thẳng < chạy testCommand và hookChecks (bước kiểm nhánh đích).
  const iMerges = item.indexOf(MERGES_CMD);
  const iFf = item.indexOf(FF_CMD);
  const iTest = item.indexOf('`testCommand` của cấu hình');
  const iHooks = item.indexOf('`repo.hookChecks`');
  assert.ok(iMerges !== -1 && iMerges < iFf, 'phải kiểm "chưa có gộp" rồi mới tiến thẳng');
  assert.ok(iFf < iTest && iFf < iHooks, 'phải đưa nhánh lô lên trước khi chạy lệnh kiểm nhánh đích');
  // Worktree lô đã có (Bước 2 mục 2) trước khi tiến thẳng trong đó; mọi việc ở Bước 2, trước vòng điều phối.
  const s2 = section(TEXT, 'Bước 2');
  assert.ok(s2.indexOf('git worktree add') !== -1 && s2.indexOf('git worktree add') < s2.indexOf(FF_CMD));
  assert.ok(TEXT.indexOf(FF_CMD) < TEXT.indexOf('## Bước 3:'));
  // Lệnh tiến thẳng chỉ xuất hiện một lần; cả mục 4 không có lệnh reset, xoá hay dời nhánh, ép buộc hay gộp có commit gộp.
  assert.equal(TEXT.split(FF_CMD).length - 1, 1);
  for (const line of item.split('\n')) {
    assert.doesNotMatch(line, /git (?:-C "[^"]*" )?reset\b/, `lệnh reset: ${line}`);
    assert.doesNotMatch(line, /git (?:-C "[^"]*" )?branch\b/, `lệnh động tới nhánh: ${line}`);
    for (const [, cmd] of line.matchAll(/`([^`]+)`/g)) {
      assert.doesNotMatch(cmd, /--force|--hard|--no-ff|checkout|git (?:-C "[^"]*" )?(?:commit|push|worktree remove)\b/, `lệnh ép buộc, gộp có commit hay đổi nhánh: ${cmd}`);
    }
  }
});

// ---------- Tiêu chí 2: chạy thật các lệnh git của bước đó ----------

const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

/** Repo git tạm tách khỏi cấu hình git của máy: `main` đang checkout ở repo chính, nhánh lô `lo/feat` có worktree riêng. */
function gitSandbox(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-nhanh-lo-cu-'));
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
  const fill = (cmd) => cmd.replaceAll('<worktree-lô>', lot).replaceAll('<đích>', 'main').replaceAll('<f>', 'feat');
  const rev = (ref) => ok(`git rev-parse "${ref}"`);
  /** Nhánh đích tiến thêm một commit (làm ở repo chính, nơi `main` đang checkout). */
  const advanceTarget = (name) => ok(`echo ${name} > ${name}.txt && git add ${name}.txt && git commit -q -m ${name}`);
  /** Ticket 01 được gộp vào nhánh lô bằng commit gộp, như bước gộp của lệnh. */
  const mergeTicket = (nn) => {
    const wt = path.join(dir, 'repo-worktrees', 'feat', nn);
    ok(`git worktree add -q -b ticket/feat/${nn} "${wt}" lo/feat`);
    ok(`echo ${nn} > t${nn}.txt && git add t${nn}.txt && git commit -q -m t${nn}`, wt);
    ok(`git -C "${lot}" merge -q --no-ff "ticket/feat/${nn}" -m "merge: ticket ${nn}"`);
  };
  return { repo, lot, sh, ok, fill, rev, advanceTarget, mergeTicket };
}

/** Chạy bước 4 đúng như văn bản lệnh: kiểm "chưa có gộp", chỉ khi rỗng mới tiến thẳng. Trả `{ran, status, out}`. */
function runLiftStep(g) {
  const merges = g.ok(g.fill(MERGES_CMD));
  if (merges !== '') return { ran: false, status: 0, out: '' };
  const r = g.sh(g.fill(FF_CMD));
  return { ran: true, ...r };
}

test('lệnh git của bước đưa nhánh lô lên: chính là hai lệnh ghi trong văn bản lệnh (không khác một ký tự)', () => {
  const item = item4();
  assert.ok(bulletWith(item, FF_CMD).includes(`\`${FF_CMD}\``));
  assert.ok(item.includes(`\`${MERGES_CMD}\``));
});

test('chạy thật: nhánh lô chưa có gộp mà nhánh đích đã tiến thì nhánh lô lên đúng đầu nhánh đích, nhánh đích không đổi, không có commit gộp', (t) => {
  const g = gitSandbox(t);
  g.advanceTarget('b');
  g.advanceTarget('c');
  const targetBefore = g.rev('main');
  assert.notEqual(g.rev('lo/feat'), targetBefore, 'tiền điều kiện: nhánh lô đang đứng sau nhánh đích');
  const r = runLiftStep(g);
  assert.equal(r.ran, true);
  assert.equal(r.status, 0, r.out);
  assert.equal(g.rev('lo/feat'), targetBefore, 'nhánh lô phải lên đúng đầu nhánh đích');
  assert.equal(g.rev('main'), targetBefore, 'nhánh đích không được đổi');
  assert.equal(g.ok('git rev-list --merges --count main'), '0');
  assert.equal(g.ok(`git -C "${g.lot}" rev-list --merges --count lo/feat`), '0', 'không được tạo commit gộp');
  // Worktree lô thấy tệp mới; checkout chính của người dùng không bị động tới (vẫn trên main, sạch).
  assert.ok(fs.existsSync(path.join(g.lot, 'c.txt')));
  assert.equal(g.ok('git status --porcelain'), '');
  assert.equal(g.ok('git branch --show-current'), 'main');
  // Sau khi lên, điều kiện "nhánh lô vừa cắt" vẫn đúng nên bước kiểm nhánh đích chạy trên đầu nhánh đích.
  assert.equal(g.ok(g.fill(MERGES_CMD)), '');
  // Chạy lại lần nữa (nhánh lô đã ở đầu nhánh đích) không đổi gì.
  const again = runLiftStep(g);
  assert.equal(again.status, 0, again.out);
  assert.equal(g.rev('lo/feat'), targetBefore);
  assert.equal(g.rev('main'), targetBefore);
});

test('chạy thật: nhánh đích không tiến thì nhánh lô và nhánh đích đứng nguyên', (t) => {
  const g = gitSandbox(t);
  const lotBefore = g.rev('lo/feat');
  const targetBefore = g.rev('main');
  const r = runLiftStep(g);
  assert.equal(r.status, 0, r.out);
  assert.equal(g.rev('lo/feat'), lotBefore);
  assert.equal(g.rev('main'), targetBefore);
});

test('chạy thật: nhánh lô đã có ticket gộp thì bước không chạy, nhánh lô không bị đổi dù nhánh đích đã tiến; nhánh đích không đổi', (t) => {
  const g = gitSandbox(t);
  g.mergeTicket('01');
  g.advanceTarget('b');
  const lotBefore = g.rev('lo/feat');
  const targetBefore = g.rev('main');
  const r = runLiftStep(g);
  assert.equal(r.ran, false, 'nhánh lô đã có gộp thì không được chạy lệnh đưa lên');
  assert.equal(g.rev('lo/feat'), lotBefore, 'nhánh lô đã có ticket gộp phải giữ nguyên');
  assert.equal(g.rev('main'), targetBefore, 'nhánh đích không được đổi');
  assert.ok(fs.existsSync(path.join(g.lot, 't01.txt')));
  assert.ok(!fs.existsSync(path.join(g.lot, 'b.txt')));
});

test('chạy thật: nhánh lô chưa có gộp nhưng lệch khỏi nhánh đích thì lệnh thoát khác 0 và không đổi gì (để lệnh dừng và báo rõ)', (t) => {
  const g = gitSandbox(t);
  // Nhánh lô có commit riêng (không phải commit gộp) không nằm trong nhánh đích, nhánh đích cũng đã tiến.
  g.ok(`echo riêng > riêng.txt && git add riêng.txt && git commit -q -m riêng`, g.lot);
  g.advanceTarget('b');
  assert.equal(g.ok(g.fill(MERGES_CMD)), '', 'tiền điều kiện: chưa có commit gộp nào của lô');
  const lotBefore = g.rev('lo/feat');
  const targetBefore = g.rev('main');
  const r = runLiftStep(g);
  assert.equal(r.ran, true);
  assert.notEqual(r.status, 0, 'không tiến thẳng được thì lệnh phải thoát khác 0');
  assert.match(r.out, /fast-forward|ff/i, 'đầu ra phải nói lý do để lệnh báo lại cho người dùng');
  assert.equal(g.rev('lo/feat'), lotBefore, 'không tự đổi nhánh lô');
  assert.equal(g.rev('main'), targetBefore, 'không đổi nhánh đích');
  assert.equal(g.ok(`git -C "${g.lot}" status --porcelain`), '', 'không để worktree lô ở giữa chừng một lần gộp');
  assert.equal(g.ok(`git -C "${g.lot}" rev-list --merges --count lo/feat`), '0');
});

// ---------- Tiêu chí 3: không tiến thẳng được thì dừng và báo rõ ----------

const STOP = [
  { label: 'lệnh thoát khác 0 thì dừng lô', tests: [/Lệnh thoát khác 0 \(nhánh lô chưa có ticket gộp nhưng không tiến thẳng được lên nhánh đích\) thì dừng lô và nói rõ/] },
  { label: 'báo nhánh lô, nhánh đích và phần lỗi', tests: [/nêu nhánh lô, nhánh đích và phần lỗi của đầu ra/] },
  { label: 'không giao ticket, không ghi tệp ticket', tests: [/không giao ticket nào, không ghi gì vào tệp ticket, không tự xoá, cắt lại hay reset nhánh lô/] },
  { label: 'để người dùng tự xử lý rồi chạy lại', tests: [/bảo người dùng tự xử lý nhánh lô rồi chạy lại/, /Bước tiếp theo: \/ticket-flow:begin <thư mục lô>/] },
];

test('lệnh dừng và báo rõ khi nhánh lô chưa có gộp mà không tiến thẳng được, không tự xoá hay cắt lại nhánh', () => {
  const item = item4();
  const stop = bulletWith(item, 'Lệnh thoát khác 0');
  assertDetects(stop, STOP, [
    ['lệnh thoát khác 0 thì dừng lô', 'thì dừng lô và nói rõ', 'thì đi tiếp'],
    ['báo nhánh lô, nhánh đích và phần lỗi', 'nêu nhánh lô, nhánh đích và phần lỗi của đầu ra', 'im lặng'],
    ['không giao ticket, không ghi tệp ticket', 'không tự xoá, cắt lại hay reset nhánh lô', 'tự cắt lại nhánh lô'],
    ['để người dùng tự xử lý rồi chạy lại', 'bảo người dùng tự xử lý nhánh lô rồi chạy lại', ''],
  ]);
  // Trước lệnh này lô không giao việc và không ghi gì vào tệp ticket.
  assert.doesNotMatch(TEXT.slice(0, TEXT.indexOf(HEAD)), /--trang-thai dang-chay/);
  // Cả mục 4 không có lệnh nào tự xoá, cắt lại hay reset nhánh (`git branch`, `reset`, `worktree remove`).
  for (const line of item4().split('\n')) {
    assert.doesNotMatch(line, /git (?:-C "[^"]*" )?(?:branch|reset|worktree remove)\b/, `lệnh xoá, cắt lại hay reset: ${line}`);
  }
});

// ---------- Tiêu chí 4: tài liệu và câu mở đầu của trang vào ----------

test('tài liệu hướng dẫn nêu việc nhánh lô được đưa lên đầu nhánh đích khi chạy lại sau lần kiểm đỏ, khớp lệnh begin', () => {
  const s = section(guide, '5. `/ticket-flow:begin` làm gì');
  const para = s.split('\n').find((l) => l.startsWith('**Kiểm nhánh đích trước khi giao.**'));
  assert.ok(para, 'thiếu đoạn "Kiểm nhánh đích trước khi giao"');
  assert.match(para, /\*\*đưa nhánh lô lên đầu nhánh đích\*\*/);
  assert.match(para, /tiến thẳng/);
  assert.match(para, /nhánh đích không bị đụng/);
  assert.match(para, /Sửa nhánh đích rồi chạy lại `\/ticket-flow:begin`.*được đưa lên đầu nhánh đích đã sửa rồi mới kiểm lại/);
  assert.match(para, /không phải xoá nhánh lô hay worktree lô/);
  assert.match(para, /không tiến thẳng được.*dừng và báo rõ.*không tự xoá, cắt lại hay reset nhánh lô/);
  assert.match(para, /đã có ticket gộp thì giữ nguyên nhánh lô/);
  // Không còn câu cũ nói chạy lại chỉ "kiểm lại" mà không nói cơ chế.
  assert.doesNotMatch(para, /nhánh lô chưa có ticket gộp nên lần sau kiểm lại\./);
  // Lệnh thật trong tài liệu khớp lệnh begin: cùng một cách tiến thẳng.
  assert.ok(TEXT.includes('merge --ff-only'), 'begin.md không còn tiến thẳng: cập nhật tài liệu');
  assert.match(para, /`git merge --ff-only`/);
});

test('câu mở đầu của trang vào nói cổng kiểm hai tầng (không còn "test rồi review" hay "test và review chạy cùng lúc); không tài liệu nào còn câu cũ', () => {
  const opening = readme.split('\n').find((l) => /cổng kiểm/.test(l));
  assert.ok(opening, 'README thiếu câu mở đầu nhắc cổng kiểm');
  assert.doesNotMatch(opening, /test rồi review/);
  assert.doesNotMatch(opening, /test và review độc lập chạy cùng lúc/);
  assert.match(opening, /cổng kiểm hai tầng \(từng ticket qua review độc lập; cả đợt gộp qua một lượt kiểm đầy đủ trên nhánh lô\)/);
  for (const f of ctx.files.filter((x) => /^(README|docs\/.+)\.md$/.test(x) || x === 'README.md')) {
    assert.doesNotMatch(ctx.read(f), /test rồi review/, `${f} còn câu "test rồi review"`);
  }
});
