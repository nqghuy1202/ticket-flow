// Kiểm lời lệnh chạy lô (commands/begin.md và bốn tệp tình huống) theo luồng một thư mục, tuần tự: thư mục lô là worktree của
// nhánh lô, mỗi ticket chuyển sang nhánh ticket cắt từ đầu nhánh lô, đạt thì gộp tua nhanh, hỏng hay dừng thì chuyển về nhánh lô.
// Các lệnh git và lệnh công cụ được lấy từ chính văn bản lời lệnh và chạy thật trên repo tạm (không mạng, không đồng hồ).
// Phần "giữ hiện trạng" chỉ nêu những điều không đổi qua lượt chuyển đổi, nên cũng đúng với lời lệnh trước lượt này.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { SPLIT_SCENARIOS, pointerPath, readSplit } from '../lib/check/tep-tach.mjs';

const ctx = createContext(PACKAGE_ROOT);
const fm = parseFrontmatter(ctx.read('commands/begin.md'));
assert.ok(fm.ok, fm.error);
const TEXT = fm.body;
const SPLIT = readSplit(ctx);
const RESUME = SPLIT.chayLai;

/** Phần thân từ tiêu đề `## <đầu>` tới tiêu đề `## ` kế tiếp. */
function section(text, heading) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Mọi lệnh `git -C "<worktree-lô>" …` trong văn bản: trong dấu backtick hoặc đứng riêng một dòng của khối ```. */
function lotCommands(text) {
  return [
    ...[...text.matchAll(/`(git -C "<worktree-lô>" [^`\n]+)`/g)].map((m) => m[1]),
    ...[...text.matchAll(/^\s+(git -C "<worktree-lô>" .+)$/gm)].map((m) => m[1].trim()),
  ];
}

/** Đúng một lệnh (khác nhau) khớp mẫu, trong văn bản `text`. */
function lotCommand(re, text = `${TEXT}\n${RESUME}`) {
  const found = [...new Set(lotCommands(text).filter((c) => re.test(c)))];
  assert.equal(found.length, 1, `mong đúng một lệnh khớp ${re}, được: ${found.join(' | ')}`);
  return found[0];
}

const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

/** Repo git tạm tách khỏi cấu hình git của máy; thư mục lô là worktree của `lo/feat`; node_modules được git bỏ qua. */
function sandbox(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-mot-thu-muc-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const env = {
    ...cleanEnv(),
    GIT_CONFIG_GLOBAL: path.join(dir, 'khong-co-gitconfig'),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Kiem',
    GIT_AUTHOR_EMAIL: 'kiem@example.invalid',
    GIT_COMMITTER_NAME: 'Kiem',
    GIT_COMMITTER_EMAIL: 'kiem@example.invalid',
    CLAUDE_PLUGIN_ROOT: PACKAGE_ROOT,
    PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH ?? ''}`,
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
  ok('git init -q -b main . && echo node_modules > .gitignore && echo a > a.txt && git add . && git commit -q -m init');
  fs.mkdirSync(path.join(repo, 'node_modules', 'goi'), { recursive: true });
  ok(`git branch lo/feat main && git worktree add -q "${lot}" lo/feat`);
  const fill = (cmd, nn = '01') => cmd.replaceAll('<worktree-lô>', lot).replaceAll('<đích>', 'main').replaceAll('<f>', 'feat').replaceAll('<NN>', nn).replaceAll('<gốc>', repo).replaceAll('<tiêu đề>', 'Tiêu đề mẫu');
  const branch = () => ok(`git -C "${lot}" branch --show-current`);
  const head = (ref = 'HEAD') => ok(`git -C "${lot}" rev-parse ${ref}`);
  return { dir, repo, lot, sh, ok, fill, branch, head };
}

// ---------- Tiêu chí 1: giữ hiện trạng ----------

test('giữ hiện trạng: hai chế độ lượt kiểm đầy đủ, vòng tự thử, giới hạn sửa checkout chính, giao việc bằng đầu ra của công cụ, bốn tệp tình huống được lời chính trỏ tới', () => {
  const mode = section(TEXT, 'Thời điểm lượt kiểm đầy đủ');
  assert.match(mode, /`moi-dot`/);
  assert.match(mode, /`cuoi-lo`/);
  assert.match(TEXT, /## Vòng tự thử cuối lô/);
  assert.ok(RESUME.length > 0 && SPLIT.vongTuThu.length > 0);
  const limits = section(TEXT, 'Giới hạn cứng');
  assert.match(limits, /Không sửa tệp trong thư mục làm việc chính của người dùng/);
  for (const what of ['ban-do-cap-nhat.md', 'báo cáo thử', 'ticket sửa', 'spec.md']) assert.ok(limits.includes(what), `giới hạn cứng thiếu ${what}`);
  assert.match(limits, /Không bỏ qua hook/);
  assert.match(limits, /Không push/);
  const give = section(TEXT, 'Lời giao việc do công cụ sinh');
  assert.match(give, /Người điều phối KHÔNG tự soạn lời giao việc/);
  assert.match(give, /đưa NGUYÊN đầu ra cho agent/);
  for (const s of SPLIT_SCENARIOS) {
    assert.ok(TEXT.includes(pointerPath(s.file)), `lời chính không trỏ tới ${s.file}`);
    assert.ok(ctx.exists(s.file), `thiếu ${s.file}`);
  }
});

test('giữ hiện trạng: mọi lệnh-con tf-lo và tf-config trong lời chính và bốn tệp tình huống tồn tại thật trong công cụ', () => {
  const help = (bin, args) => spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', bin), ...args], { encoding: 'utf8', env: cleanEnv() });
  const loHelp = help('tf-lo.mjs', ['--help']).stdout;
  const subs = new Set([...loHelp.matchAll(/^ {2}([a-z][a-z-]*) /gm)].map((m) => m[1]));
  assert.ok(subs.size > 10);
  const texts = [TEXT, ...Object.values(SPLIT)];
  const used = new Set();
  for (const text of texts) for (const m of text.matchAll(/tf-lo\.mjs"\s+([a-z][a-z-]*)/g)) used.add(m[1]);
  assert.ok(used.size > 10);
  for (const s of used) assert.ok(subs.has(s), `tf-lo không có lệnh-con "${s}" mà lời lệnh gọi`);
  const cfg = help('tf-config.mjs', ['khong-co-lenh-nay']).stderr;
  for (const text of texts) for (const m of text.matchAll(/tf-config\.mjs"\s+([a-z][a-z-]*)/g)) assert.match(cfg, new RegExp(`\\b${m[1]}\\b`), `tf-config không có "${m[1]}"`);
});

// ---------- Tiêu chí 2: không worktree theo ticket, không số song song; chuyển nhánh, gộp tua nhanh, về nhánh lô ----------

test('lời lệnh không còn tạo worktree theo từng ticket và không còn số song song', () => {
  const all = [TEXT, ...Object.values(SPLIT)].join('\n');
  assert.doesNotMatch(TEXT, /git worktree add[^\n]*<NN>|git worktree add -b/, 'còn tạo worktree theo ticket');
  assert.doesNotMatch(TEXT, /`<N>`|số song song|`parallel`|\[số song song\]/, 'còn số song song');
  assert.doesNotMatch(fm.data['argument-hint'] ?? '', /song song/);
  assert.doesNotMatch(TEXT, /Luôn giữ tối đa|không đợi cả đợt xong/);
  assert.match(all, /git -C "<worktree-lô>" checkout -b "ticket\/<f>\/<NN>" "lo\/<f>"/);
});

test('chạy thật: chuyển sang nhánh ticket cắt từ đầu nhánh lô, đạt thì gộp tua nhanh về nhánh lô, thư mục lô đứng ở nhánh lô và sạch', (t) => {
  const g = sandbox(t);
  const cut = lotCommand(/checkout -b "ticket\/<f>\/<NN>" "lo\/<f>"/);
  const back = lotCommand(/^git -C "<worktree-lô>" checkout "lo\/<f>"$/);
  const ff = lotCommand(/merge --ff-only "ticket\/<f>\/<NN>"/);
  const lotBefore = g.head('lo/feat');
  g.ok(g.fill(cut));
  assert.equal(g.branch(), 'ticket/feat/01');
  assert.equal(g.head(), lotBefore, 'nhánh ticket cắt từ đầu nhánh lô hiện tại');
  g.ok('echo x > t.txt && git add t.txt && git commit -q -m t01', g.lot);
  // Review chạy ngay trong thư mục lô trên nhánh ticket: có commit mới so với nhánh lô (lệnh của bước 4 mục 1).
  assert.notEqual(g.ok(`git -C "${g.lot}" log --oneline "lo/feat..ticket/feat/01"`), '');
  g.ok(g.fill(back));
  g.ok(g.fill(ff));
  assert.equal(g.branch(), 'lo/feat');
  assert.equal(g.head('lo/feat'), g.head('ticket/feat/01'), 'nhánh lô tiến tới đầu nhánh ticket');
  assert.equal(g.ok(`git -C "${g.lot}" rev-list --merges --count lo/feat`), '0', 'tua nhanh không tạo commit gộp');
  assert.equal(g.ok(`git -C "${g.lot}" status --porcelain`), '');
  // Ticket kế cắt từ đầu mới của nhánh lô, thấy code ticket trước.
  g.ok(g.fill(cut, '02'));
  assert.ok(fs.existsSync(path.join(g.lot, 't.txt')));
});

test('chạy thật: ticket hỏng hay dừng thì thư mục lô sạch rồi chuyển về nhánh lô, nhánh ticket giữ nguyên, việc dở được cất; tua nhanh hỏng không đổi nhánh lô', (t) => {
  const g = sandbox(t);
  const cut = lotCommand(/checkout -b "ticket\/<f>\/<NN>" "lo\/<f>"/);
  const stash = lotCommand(/stash push --include-untracked -m "ticket\/<f>\/<NN>"/);
  const back = lotCommand(/^git -C "<worktree-lô>" checkout "lo\/<f>"$/);
  const ff = lotCommand(/merge --ff-only "ticket\/<f>\/<NN>"/);
  g.ok(g.fill(cut));
  g.ok('echo c > c.txt && git add c.txt && git commit -q -m c01', g.lot);
  const ticketHead = g.head();
  g.ok('echo dở > do-dang.txt', g.lot); // việc chưa commit của agent
  assert.notEqual(g.ok(`git -C "${g.lot}" status --porcelain`), '');
  g.ok(g.fill(stash));
  g.ok(g.fill(back));
  assert.equal(g.branch(), 'lo/feat');
  assert.equal(g.ok(`git -C "${g.lot}" status --porcelain`), '', 'thư mục lô sạch');
  assert.equal(g.head('ticket/feat/01'), ticketHead, 'nhánh ticket được giữ nguyên');
  assert.match(g.ok(`git -C "${g.lot}" stash list`), /ticket\/feat\/01/, 'việc dở nằm trong stash mang tên nhánh ticket');
  // Nhánh lô đã đi tiếp so với nhánh ticket (không cùng dòng lịch sử): tua nhanh hỏng, nhánh lô và thư mục lô đứng nguyên.
  g.ok('echo l > l.txt && git add l.txt && git commit -q -m lo-di-tiep', g.lot);
  const lotHead = g.head('lo/feat');
  const r = g.sh(g.fill(ff));
  assert.notEqual(r.status, 0);
  assert.equal(g.head('lo/feat'), lotHead);
  assert.equal(g.branch(), 'lo/feat');
  assert.equal(g.ok(`git -C "${g.lot}" status --porcelain`), '');
  // Nhánh ticket được dùng lại sau đó: lời lệnh nhận nhánh sẵn có, việc cất lấy lại được (chạy lại sau khi bị ngắt, tiêu chí 5).
  g.ok(g.fill(lotCommand(/^git -C "<worktree-lô>" checkout "ticket\/<f>\/<NN>"$/)));
  g.ok(g.fill(lotCommand(/stash pop/, RESUME)));
  assert.equal(g.branch(), 'ticket/feat/01');
  assert.ok(fs.existsSync(path.join(g.lot, 'do-dang.txt')), 'việc dở được lấy lại');
});

test('chạy thật: nhánh lô đã đi tiếp so với nhánh ticket cũ, người điều phối tự đưa nhánh ticket lên rồi bản sửa của agent vẫn gộp tua nhanh được; xung đột để gộp dở', (t) => {
  assert.doesNotMatch(TEXT, /Agent đã kéo nhánh lô vào nhánh ticket/, 'agent không được kéo nhánh lô');
  assert.doesNotMatch(TEXT, /chỉ dẫn của dạng `sua-lai`[^\n]*gộp nhánh lô vào nhánh ticket/);
  const g = sandbox(t);
  const cut = lotCommand(/checkout -b "ticket\/<f>\/<NN>" "lo\/<f>"/);
  const toTicket = lotCommand(/^git -C "<worktree-lô>" checkout "ticket\/<f>\/<NN>"$/);
  const back = lotCommand(/^git -C "<worktree-lô>" checkout "lo\/<f>"$/);
  const ff = lotCommand(/merge --ff-only "ticket\/<f>\/<NN>"/);
  const update = lotCommand(/merge --no-edit "lo\/<f>"/, section(TEXT, 'Bước 6'));
  // Ticket 01 và 02 gộp tua nhanh lần lượt.
  for (const [nn, file] of [['01', 'a1.txt'], ['02', 'shared.txt']]) {
    g.ok(g.fill(cut, nn));
    g.ok(`echo ${nn} > ${file} && git add ${file} && git commit -q -m t${nn}`, g.lot);
    g.ok(g.fill(back));
    g.ok(g.fill(ff, nn));
  }
  // Lượt kiểm đỏ chỉ ra ticket 01: quay lại nhánh của nó; bản sửa của agent là commit mới trên đầu cũ.
  g.ok(g.fill(toTicket));
  g.ok('echo fix > a1.txt && git add a1.txt && git commit -q -m sua01', g.lot);
  g.ok(g.fill(back));
  assert.notEqual(g.sh(g.fill(ff)).status, 0, 'không đưa lên thì tua nhanh hỏng');
  g.ok(g.fill(toTicket));
  g.ok(g.fill(update));
  assert.equal(g.sh(`git merge-base --is-ancestor lo/feat ticket/feat/01`, g.lot).status, 0, 'nhánh ticket đã chứa đầu nhánh lô');
  g.ok(g.fill(update)); // chạy lại khi đã cập nhật: không đổi gì, không lỗi
  assert.equal(g.ok(`git -C "${g.lot}" status --porcelain`), '');
  g.ok(g.fill(back));
  g.ok(g.fill(ff));
  assert.equal(g.head('lo/feat'), g.head('ticket/feat/01'));
  assert.equal(g.ok(`git -C "${g.lot}" show lo/feat:a1.txt`), 'fix');
  assert.equal(g.ok(`git -C "${g.lot}" show lo/feat:shared.txt`), '02', 'việc của ticket 02 còn nguyên');
  // Xung đột: ticket 03 cắt từ lô hiện tại và sửa shared.txt; nhánh lô sau đó đổi shared.txt khác đi.
  g.ok(g.fill(cut, '03'));
  g.ok('echo ba > shared.txt && git add shared.txt && git commit -q -m t03', g.lot);
  g.ok(g.fill(back));
  g.ok('echo khac > shared.txt && git add shared.txt && git commit -q -m lo-doi', g.lot);
  g.ok(g.fill(toTicket, '03'));
  assert.notEqual(g.sh(g.fill(update, '03')).status, 0);
  assert.match(g.ok(`git -C "${g.lot}" diff --name-only --diff-filter=U`), /shared\.txt/);
  assert.match(TEXT, /để nguyên gộp dở trong thư mục lô/);
  // Không có văn bản ngoài đầu ra công cụ: lý do xung đột đi qua --ly-do-truot, không có khối riêng của người điều phối.
  const s6 = section(TEXT, 'Bước 6');
  assert.doesNotMatch(TEXT, /Khối của người điều phối|khối riêng/);
  assert.match(s6, /ghi MỘT lần trượt loại `xung-dot`[^\n]*`giao-viec --dang sua-lai` với `--ly-do-truot`[^\n]*không viết thêm câu nào ngoài đầu ra của công cụ/);
  assert.match(section(TEXT, 'Lời giao việc do công cụ sinh'), /Người điều phối không viết thêm câu nào trước, giữa hay sau đầu ra khi giao/);
});

test('văn bản nêu đủ ý: chuyển nhánh ticket, gộp tua nhanh khi đạt, chuyển về nhánh lô khi hỏng hay dừng vì ticket sai, giữ nhánh ticket', () => {
  const s3 = section(TEXT, 'Bước 3');
  assert.match(s3, /Chuyển sang nhánh ticket trong thư mục lô, cắt từ ĐẦU NHÁNH LÔ hiện tại/);
  assert.match(s3, /Rời nhánh ticket khi ticket hỏng hoặc dừng vì ticket thiếu hay sai \(`can-nguoi`\): đảm bảo thư mục lô sạch rồi chuyển về nhánh lô, GIỮ nhánh ticket/);
  const s5 = section(TEXT, 'Bước 5');
  assert.match(s5, /Gộp tua nhanh/);
  assert.match(s5, /merge --ff-only "ticket\/<f>\/<NN>"/);
  assert.match(section(TEXT, 'Lời giao việc do công cụ sinh'), /rời nhánh ticket như bước 3 mục 6/);
  assert.match(section(TEXT, 'Bước 6'), /GIỮ nhánh ticket để người dùng xem lại, rời nhánh ticket như bước 3 mục 6/);
});

// ---------- Tiêu chí 3: dựng thư mục lô bằng công cụ; dọn bằng lệnh xoá worktree chỉ khi mọi ticket đã gộp ----------

test('chạy thật: lệnh dựng thư mục lô của công cụ liên kết phụ thuộc từ checkout chính, chạy lại không đổi gì; lời lệnh không còn chép phụ thuộc thủ công', (t) => {
  assert.doesNotMatch(TEXT, /nhân bản sang|npm ci|cp -R|cp -r/, 'còn chép hay cài phụ thuộc thủ công');
  const s2 = section(TEXT, 'Bước 2');
  const cmd = [...s2.matchAll(/node "\$\{CLAUDE_PLUGIN_ROOT\}\/bin\/tf-lo\.mjs" dung-thu-muc-lo [^\n`]+/g)].map((m) => m[0]);
  assert.equal(cmd.length, 1, 'Bước 2 có đúng một lệnh dựng thư mục lô');
  const g = sandbox(t);
  const first = g.sh(g.fill(cmd[0]));
  assert.equal(first.status, 0, first.out);
  const link = path.join(g.lot, 'node_modules');
  assert.ok(fs.lstatSync(link).isSymbolicLink(), 'phụ thuộc là liên kết');
  assert.equal(fs.realpathSync(link), fs.realpathSync(path.join(g.repo, 'node_modules')));
  const again = g.sh(g.fill(cmd[0]));
  assert.equal(again.status, 0, again.out);
  assert.equal(fs.realpathSync(link), fs.realpathSync(path.join(g.repo, 'node_modules')));
  // Thiếu thư mục phụ thuộc ở checkout chính: công cụ báo lỗi (thoát khác 0) để lời lệnh dừng lô.
  fs.rmSync(link);
  fs.rmSync(path.join(g.repo, 'node_modules'), { recursive: true });
  assert.notEqual(g.sh(g.fill(cmd[0])).status, 0);
  assert.match(s2, /Thoát khác 0 thì nêu từng dòng lỗi của đầu ra cho người dùng và dừng lô/);
});

test('chạy thật: lệnh xoá worktree dọn thư mục lô (git bỏ qua phụ thuộc); văn bản chỉ dọn ở cuối lô khi mọi ticket đã gộp, ticket hỏng hay cần người thì giữ', (t) => {
  const remove = [...TEXT.matchAll(/`(git worktree remove "<worktree-lô>"[^`]*)`/g)].map((m) => m[1]);
  assert.deepEqual(remove, ['git worktree remove "<worktree-lô>"'], 'đúng một lệnh xoá worktree lô, không --force');
  // Lệnh chỉ nằm ở bước 8, không ở bước nào trước đó.
  assert.ok(section(TEXT, 'Bước 8').includes(remove[0]));
  for (const h of ['Bước 2', 'Bước 3', 'Bước 4', 'Bước 5', 'Bước 6', 'Bước 7']) assert.ok(!section(TEXT, h).includes('git worktree remove "<worktree-lô>"'), `${h} không được dọn thư mục lô`);
  const item4 = section(TEXT, 'Bước 8').split('\n').find((l) => l.startsWith('4. '));
  assert.match(item4, /CHỈ khi mọi ticket đã gộp \(`summary` của `frontier --json` không có ticket hỏng, bị chặn, cần người hay đang chạy\)/);
  assert.match(item4, /Còn ticket hỏng, bị chặn hay cần người thì KHÔNG dọn/);
  assert.match(item4, /Nhánh lô `lo\/<f>` luôn giữ/);

  const g = sandbox(t);
  fs.symlinkSync(path.join(g.repo, 'node_modules'), path.join(g.lot, 'node_modules'));
  g.ok(g.fill(remove[0]));
  assert.ok(!fs.existsSync(g.lot), 'thư mục lô đã được gỡ');
  assert.equal(g.ok('git branch --list lo/feat'), 'lo/feat', 'nhánh lô còn');
  // Cây không sạch thì git từ chối (không --force), thư mục lô được giữ.
  g.ok(`git worktree add -q "${g.lot}" lo/feat`);
  g.ok('echo bẩn > bay.txt', g.lot);
  assert.notEqual(g.sh(g.fill(remove[0])).status, 0);
  assert.ok(fs.existsSync(g.lot));
});

// ---------- Tiêu chí 4: lượt kiểm đầy đủ dùng danh sách lệnh trong cấu hình ----------

test('lượt kiểm đầy đủ dùng fullCheckCommands của cấu hình, trống thì testCommand cộng lệnh kiểm của hook; công cụ cấu hình in đúng danh sách', (t) => {
  const mode = section(TEXT, 'Thời điểm lượt kiểm đầy đủ');
  assert.match(mode, /`fullCheckCommands` của cấu hình nếu không trống; trống thì `testCommand` rồi từng lệnh trong `repo\.hookChecks` không trùng với `testCommand`/);
  assert.match(section(TEXT, 'Bước 5').split('\n').find((l) => l.startsWith('5. ')), /`fullCheckCommands` nếu không trống, trống thì `testCommand` rồi lệnh của `repo\.hookChecks` không trùng/);
  assert.match(section(TEXT, 'Bước 2'), /các lệnh của lượt kiểm đầy đủ \(mục "Thời điểm lượt kiểm đầy đủ"\)/);
  assert.match(section(TEXT, 'Bước 1'), /Lệnh của lượt kiểm đầy đủ trống/);
  assert.match(section(TEXT, 'Bước 8'), /lệnh của lượt kiểm đầy đủ/);
  // Lệnh đọc cấu hình trong bước 1 in đúng khoá fullCheckCommands (trống và có giá trị).
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-kiem-day-du-cfg-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.claude'));
  const show = (config) => {
    fs.writeFileSync(path.join(root, '.claude', 'ticket-flow.json'), JSON.stringify(config));
    const r = spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-config.mjs'), 'show', '--json'], { cwd: root, encoding: 'utf8', env: cleanEnv() });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  assert.deepEqual(show({ targetBranch: 'main' }).fullCheckCommands, []);
  assert.deepEqual(show({ targetBranch: 'main', fullCheckCommands: ['npm run lint', 'npm test'] }).fullCheckCommands, ['npm run lint', 'npm test']);
});

// ---------- Tiêu chí 5: chạy lại sau khi bị ngắt nhận ticket đã gộp, nhánh dở trong thư mục lô và lô cũ ----------

test('chạy lại sau khi bị ngắt: lời chính và tệp tình huống nhận ticket đã gộp, nhánh ticket dở trong thư mục lô, và lô cũ còn worktree theo ticket', () => {
  const s3 = section(TEXT, 'Bước 3');
  const item4 = s3.slice(s3.indexOf('4. Ticket `dang-chay`'), s3.indexOf('5. Với ticket trong'));
  assert.match(item4, /mục "Ticket dang-chay còn sót" của tệp chạy lại sau khi bị ngắt/);
  assert.match(item4, /nhận nhánh ticket dở trong thư mục lô/);
  assert.match(item4, /lô cũ còn worktree theo ticket cũng được nhận/);
  assert.match(item4, /Đã gộp: KHÔNG giao lại, KHÔNG ghi `hong`/);
  assert.match(item4, /Chưa gộp: chuyển vào nhánh ticket dở và giao một agent thực hiện mới/);
  for (const h of ['## Ticket dang-chay còn sót', '## Điểm gộp sau khi bị ngắt', '## Lô cũ còn worktree theo ticket']) assert.ok(RESUME.includes(h), `tệp chạy lại thiếu ${h}`);
  assert.match(RESUME, /Đang ở nhánh `ticket\/<f>\/<NN>` thì đó là nhánh ticket dở/);
  assert.match(RESUME, /Lô cũ gộp bằng commit gộp/);
  assert.match(RESUME, /git worktree list/);
  // Câu dẫn của lời chính tới tệp chạy lại vẫn nêu điều kiện và bảo đọc trước khi làm tiếp.
  const pointer = TEXT.split('\n').filter((l) => l.includes(pointerPath('docs/begin/chay-lai-sau-khi-bi-ngat.md')));
  assert.ok(pointer.length >= 1);
  for (const l of pointer) assert.match(l, /chạy lại một lô đã bị ngắt.*trước khi làm tiếp/);
});

test('chạy thật: lô cũ gộp bằng commit gộp vẫn nhận ra ticket đã gộp bằng lệnh của tệp chạy lại, điểm gộp đọc từ commit gộp', (t) => {
  const g = sandbox(t);
  // Lô cũ: ticket 01 làm trong worktree riêng, gộp --no-ff vào nhánh lô (như bản cũ của lệnh).
  const wt = path.join(g.dir, 'repo-worktrees', 'feat', '01');
  g.ok(`git worktree add -q -b ticket/feat/01 "${wt}" lo/feat`);
  g.ok('echo x > t.txt && git add t.txt && git commit -q -m t01', wt);
  const old = lotCommand(/merge --no-ff "ticket\/<f>\/<NN>"/);
  g.ok(g.fill(old));
  const ancestor = g.fill(lotCommand(/merge-base --is-ancestor/));
  assert.equal(g.sh(ancestor).status, 0);
  const merges = g.ok(g.fill(lotCommand(/log --merges --format/)));
  const [gop, cha1, cha2] = merges.split(' ');
  assert.equal(cha2, g.head('ticket/feat/01'), 'cha thứ hai của commit gộp là đầu nhánh ticket');
  assert.equal(gop, g.head('lo/feat'));
  assert.equal(cha1, g.ok(`git rev-parse main`), 'cha thứ nhất là điểm trước điểm gộp');
  // Gỡ worktree riêng của ticket như tệp chạy lại dặn, rồi xoá nhánh ticket (đã gộp vào nhánh lô).
  assert.ok(RESUME.includes('git worktree remove "<worktree-của-ticket>"'));
  g.ok(`git worktree remove "${wt}"`);
  g.ok(g.fill(lotCommand(/branch -d "ticket/, TEXT)));
  assert.equal(g.sh('git rev-parse --verify --quiet refs/heads/ticket/feat/01').status, 1);
});
