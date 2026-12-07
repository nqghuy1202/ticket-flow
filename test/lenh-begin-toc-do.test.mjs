// Kiểm cấu trúc phần "tốc độ" của lệnh /begin (commands/begin.md): kiểm nhánh đích trước khi giao, lời giao việc
// theo cấu hình, cổng kiểm của ticket (review độc lập), truyền số đo khi ghi kết quả.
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
import { FAILURE_KIND_NAMES, PHASE_NAMES, TIMELINE_PHASE_NAMES, readMetrics } from '../lib/tickets/index.mjs';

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
  /** Luồng một thư mục (bước 3): chuyển sang nhánh ticket cắt từ đầu nhánh lô ngay trong thư mục lô, commit một lần, về nhánh lô. */
  const ticket = (nn) => {
    ok(`git -C "${lot}" checkout -q -b ticket/feat/${nn} lo/feat`);
    ok(`echo ${nn} > t${nn}.txt && git add t${nn}.txt && git commit -q -m t${nn}`, lot);
    ok(`git -C "${lot}" checkout -q lo/feat`);
    return lot;
  };
  /** Gộp tua nhanh ticket vào nhánh lô trong thư mục lô, bằng lệnh gộp của tài liệu (bước 5 mục 2). */
  const mergeIntoLot = (nn) => ok(`git -C "${lot}" merge -q --ff-only "ticket/feat/${nn}"`);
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
  const outside = text.replace(/```[\s\S]*?```/g, '');
  const found = [...new Set([...outside.matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((c) => re.test(c)))];
  assert.equal(found.length, 1, `mong đúng một lệnh khớp ${re}, được: ${found.join(' | ')}`);
  return found[0];
}

// ---------- Tiêu chí 1: kiểm nhánh đích trước khi giao ----------

const TARGET_CHECK = [
  { label: 'chạy các lệnh của lượt kiểm đầy đủ (danh sách trong cấu hình, trống thì lệnh test cộng lệnh kiểm của hook)', tests: [/các lệnh của lượt kiểm đầy đủ \(mục "Thời điểm lượt kiểm đầy đủ"\)/] },
  { label: 'chạy trong thư mục lô, không checkout nhánh đích', tests: [/chạy trong thư mục lô \(không checkout nhánh đích\)/] },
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
    ['chạy các lệnh của lượt kiểm đầy đủ (danh sách trong cấu hình, trống thì lệnh test cộng lệnh kiểm của hook)', 'các lệnh của lượt kiểm đầy đủ', 'lệnh test'],
    ['chạy trong thư mục lô, không checkout nhánh đích', 'không checkout nhánh đích', ''],
    ['đỏ thì dừng lô, nêu lệnh nào đỏ kèm đầu ra', 'DỪNG LÔ', 'đi tiếp'],
    ['đỏ thì không giao ticket nào', 'không giao ticket nào', 'giao như thường'],
    ['nhánh lô đã có code ticket thì bỏ qua và nói rõ', 'bỏ qua việc kiểm nhánh đích và nói rõ', 'kiểm lại'],
  ]);
  // Bước kiểm đứng trong bước 2, trước vòng điều phối giao ticket (bước 3).
  assert.ok(TEXT.indexOf('4. Kiểm nhánh đích trước khi giao ticket nào') < TEXT.indexOf('## Bước 3:'));
  // Không giao việc, không ghi kết quả trước bước kiểm.
  const before = TEXT.slice(0, TEXT.indexOf('4. Kiểm nhánh đích trước khi giao ticket nào'));
  assert.doesNotMatch(before, /--trang-thai dang-chay/);
  // Lệnh thật: dấu hiệu "vừa cắt" là lệnh liệt kê commit của riêng nhánh lô, rỗng ở nhánh lô mới cắt (gộp tua nhanh không có commit gộp).
  assert.match(item, /log --oneline "<đích>\.\.lo\/<f>"` không in dòng nào/);
});

test('điều kiện "nhánh lô vừa cắt" của bước kiểm nhánh đích: rỗng khi chưa ticket nào gộp, có dòng khi đã gộp tua nhanh (chạy thật trên repo tạm)', (t) => {
  const item = section(TEXT, 'Bước 2');
  const cmd = inlineCommand(item, /log --oneline/);
  const g = gitSandbox(t);
  assert.equal(g.ok(g.fill(cmd)), '', 'nhánh lô vừa cắt phải không in dòng nào');
  g.ticket('01');
  assert.equal(g.ok(g.fill(cmd)), '', 'có nhánh ticket nhưng chưa gộp thì nhánh lô vẫn chưa có commit');
  g.mergeIntoLot('01');
  assert.notEqual(g.ok(g.fill(cmd)), '', 'đã có ticket gộp tua nhanh vào nhánh lô thì lệnh phải in dòng (bỏ qua việc kiểm)');
});

// ---------- Tiêu chí 2: lời giao việc theo cấu hình ----------

// Lời giao việc do công cụ sinh: cách tìm tài liệu ghép (nguyên văn quy tắc hoặc tự tìm), hook commit và lệnh của hook, cờ Astryx,
// bộ quy tắc giao diện khi repo.webUi bật (không nhắc khi tắt), hướng dẫn repo đích thắng nay nằm trong đầu ra thật của lệnh `giao-viec`
// và được canh ở lenh-begin-giao-viec-do-cong-cu-sinh.test.mjs (test "ý cũ về cấu hình"). Văn bản lệnh còn nêu công cụ đưa những gì.
const ASSIGNMENT = [
  { label: 'hook commit và lệnh kiểm của hook', tests: [/hook commit và lệnh kiểm của hook/] },
  { label: 'cách tìm tài liệu ghép và chế độ sửa tài liệu ghép', tests: [/cách tìm tài liệu ghép và chế độ sửa tài liệu ghép/] },
  { label: 'cờ Astryx', tests: [/cờ Astryx/] },
  { label: 'cờ giao diện web kèm đường dẫn bộ quy tắc giao diện', tests: [/cờ giao diện web kèm đường dẫn bộ quy tắc giao diện/] },
];

test('lời giao việc do công cụ sinh: văn bản lệnh nêu đầu ra có cách tìm tài liệu ghép, hook commit và lệnh của hook, cờ Astryx và bộ quy tắc giao diện theo cấu hình', () => {
  const s = section(TEXT, 'Lời giao việc do công cụ sinh');
  assertDetects(s, ASSIGNMENT, [
    ['hook commit và lệnh kiểm của hook', 'hook commit và lệnh kiểm của hook', 'cấu hình'],
    ['cách tìm tài liệu ghép và chế độ sửa tài liệu ghép', 'cách tìm tài liệu ghép và chế độ sửa tài liệu ghép', 'cách làm'],
    ['cờ Astryx', 'cờ Astryx', 'cờ'],
    ['cờ giao diện web kèm đường dẫn bộ quy tắc giao diện', 'cờ giao diện web kèm đường dẫn bộ quy tắc giao diện', 'cờ'],
  ]);
});

test('mọi trường repo.* nhắc trong lệnh là trường cấu hình có thật; tài liệu quy tắc và mã GD có thật (đường dẫn bộ quy tắc trong đầu ra của công cụ trỏ vào tệp này)', () => {
  for (const field of new Set([...TEXT.matchAll(/`repo\.([A-Za-z]+)`/g)].map((m) => m[1]))) {
    assert.ok(Object.hasOwn(DEFAULTS.repo, field), `repo.${field} không có trong cấu hình`);
  }
  const doc = 'docs/quy-tac-giao-dien.md';
  assert.ok(ctx.exists(doc), `${doc} không có trong gói`);
  assert.equal(CODES.length, 5);
  const rules = ctx.read(doc);
  for (const code of CODES) assert.ok(rules.includes(code), `tài liệu quy tắc thiếu ${code}`);
});

// ---------- Tiêu chí 3: cổng kiểm của ticket chỉ còn commit và review ----------
// Phần "không còn chạy test từng ticket, lượt kiểm đầy đủ sau gộp" kiểm ở lenh-begin-cong-kiem-hai-tang.test.mjs.

const GATE = [
  { label: 'gọi agent review', tests: [/`ticket-flow:reviewer`/] },
  { label: 'review ĐẠT thì gộp', tests: [/`KẾT LUẬN: ĐẠT`: sang bước 5/] },
  { label: 'review TRƯỢT thì trượt loại review', tests: [/`TRƯỢT`: trượt loại `review`/] },
  { label: 'review không chạy lại đủ bộ test', tests: [/Không chạy lại đủ bộ test: lượt kiểm đầy đủ chạy sau khi gộp vào nhánh lô/] },
];

test('cổng kiểm của ticket: review quyết đạt hay trượt, review không chạy đủ bộ test', () => {
  const s4 = section(TEXT, 'Bước 4');
  assertDetects(s4, GATE, [
    ['gọi agent review', '`ticket-flow:reviewer`', 'một agent'],
    ['review ĐẠT thì gộp', 'sang bước 5', 'xong'],
    ['review không chạy lại đủ bộ test', 'Không chạy lại đủ bộ test', 'Chạy đủ bộ test'],
  ]);
  // Lời giao review không bảo agent review chạy đủ bộ test hay đưa lệnh test đầy đủ.
  assert.doesNotMatch(s4, /chỉ đưa[^\n]*lệnh test/);
});

// ---------- Tiêu chí 5: kết quả đạt và hỏng không còn tham số thời gian; mốc và lần trượt ghi bằng lệnh ----------
// Các lệnh ghi mốc và ghi lần trượt chạy thật theo thứ tự của một ticket ở lenh-begin-lenh-ghi-moc-va-ly-do-truot.test.mjs.

/** Các lần gọi `tf-lo.mjs" ghi …` (đúng lệnh `ghi`, tới hết dòng hoặc dấu backtick) kèm cờ và trạng thái. */
function ghiCalls(text) {
  return [...text.matchAll(/tf-lo\.mjs"\s+ghi(\s[^`\n]*)/g)].map((m) => ({
    line: m[1],
    flags: [...m[1].matchAll(/(?<![\w-])--[a-z][a-z-]*/g)].map((x) => x[0]),
    status: /--trang-thai\s+([a-z-]+)/.exec(m[1])?.[1],
  }));
}

// Tham số thời gian và danh sách loại trượt mà lệnh `ghi` từng nhận: nay công cụ lấy từ tệp số đo, văn bản không được truyền.
const OLD_TIMING_FLAGS = [...PHASE_NAMES.map((n) => `--tg-${n}`), '--tg-cho', '--tg-tam-dung', '--treo', '--truot'];

/** Vấn đề: lệnh ghi còn tham số thời gian hay danh sách loại trượt, hay lệnh ghi đạt/hỏng thiếu `--sua`. */
function metricProblems(text) {
  const problems = [];
  for (const { flags, status } of ghiCalls(text)) {
    for (const f of flags.filter((x) => OLD_TIMING_FLAGS.includes(x))) problems.push(`ghi ${status ?? '?'} còn tham số cũ ${f}`);
    if ((status === 'dat' || status === 'hong') && !flags.includes('--sua')) problems.push(`ghi ${status} thiếu --sua`);
  }
  return problems;
}

test('mọi lệnh ghi đạt và hỏng không còn tham số thời gian và danh sách loại trượt, vẫn truyền số lần sửa', () => {
  assert.deepEqual(metricProblems(TEXT), []);
  const calls = ghiCalls(TEXT);
  for (const status of ['dat', 'hong']) assert.ok(calls.some((c) => c.status === status), `không có lệnh ghi ${status}`);
  // Hàm kiểm đỏ khi lệnh ghi còn một tham số cũ hay thiếu --sua.
  const dat = calls.find((c) => c.status === 'dat').line;
  assert.ok(metricProblems(`node "x/tf-lo.mjs" ghi${dat} --tg-review 5`).includes('ghi dat còn tham số cũ --tg-review'));
  assert.ok(metricProblems(`node "x/tf-lo.mjs" ghi${dat} --truot ""`).includes('ghi dat còn tham số cũ --truot'));
  assert.ok(metricProblems(`node "x/tf-lo.mjs" ghi${dat.replace('--sua <số lần đã sửa>', '')}`).includes('ghi dat thiếu --sua'));
  // Tên chặng của CLI có thật: văn bản gọi mo-chang và dong-chang với đúng các tên đó.
  const help = spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs'), '--help'], { encoding: 'utf8', env: cleanEnv() });
  assert.equal(help.status, 0, help.stderr);
  for (const f of ['mo-chang', 'dong-chang', 'ghi-truot']) assert.ok(help.stdout.includes(f), `CLI không có lệnh ${f}`);
});

test('lệnh ghi đạt và hỏng của tài liệu chạy được thật: số đo và lần trượt lấy từ tệp số đo, lệch số lần sửa thì bị từ chối (chạy CLI trên lô tạm)', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-toc-do-ghi-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const cli = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
  /** Tách chuỗi lệnh thành đối số, giữ nội dung trong dấu nháy kép làm một đối số. */
  const tokenize = (s) => [...s.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
  const ticket = '# 01: Mẫu\n\n**What to build:** việc\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n- [ ] tiêu chí một\n';
  const file = path.join(dir, '01-mau.md');
  fs.writeFileSync(file, ticket);
  for (const [loai, lyDo] of [['test', 'test đỏ'], ['review', 'thiếu ca rỗng'], ['test', 'test đỏ lần hai']]) {
    const r = spawnSync(process.execPath, [cli, 'ghi-truot', dir, '--ticket', '1', '--loai', loai, '--ly-do', lyDo], { encoding: 'utf8', env: cleanEnv() });
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
  }
  for (const [status, sua, expectedStatus] of [['dat', '3', 0], ['hong', '2', 0], ['dat', '2', 2], ['hong', '3', 2]]) {
    const call = ghiCalls(TEXT).find((c) => c.status === status);
    let line = call.line.replace('<số lần đã sửa>', sua).replace(/<[^>]+>/g, 'x');
    // Đối số đầu của lệnh ghi là đường dẫn tệp ticket: thay bằng tệp tạm thật.
    const args = tokenize(line);
    args[0] = file;
    const r = spawnSync(process.execPath, [cli, 'ghi', ...args], { encoding: 'utf8', env: cleanEnv() });
    assert.equal(r.status, expectedStatus, `${status} --sua ${sua}: ${r.stdout}${r.stderr}`);
    if (expectedStatus === 0) {
      const m = readMetrics(fs.readFileSync(file, 'utf8'));
      assert.deepEqual(m.failures, ['test', 'review', 'test'], `${status}: loại lý do trượt phải lấy từ tệp số đo`);
    } else {
      assert.match(r.stderr, /3/, 'lời từ chối nêu số lần trượt đã ghi');
    }
  }
});

const MEASURE = [
  { label: 'mốc ghi lên đĩa do công cụ lấy giờ, người điều phối không xem đồng hồ', tests: [/Mốc nằm trên đĩa: công cụ đọc lô tự lấy giờ/, /Người điều phối không xem đồng hồ/] },
  { label: 'ghi kết quả không còn tham số thời gian và danh sách loại trượt', tests: [/KHÔNG còn tham số thời gian và danh sách loại trượt/, /công cụ tự lấy số giây các chặng/] },
  { label: 'mỗi lần trượt ghi ngay loại và một dòng lý do tối đa 200 ký tự', tests: [/NGAY khi một ticket trượt/, /ghi-truot "<lô>" --ticket <NN> --loai <loại> --ly-do "<lý do một dòng, tối đa 200 ký tự>"/, /không quá 200 ký tự/] },
  { label: 'thiếu commit → thieu-commit', tests: [/thiếu commit[^\n]*`thieu-commit`/] },
  { label: 'test đỏ → test', tests: [/test đỏ[^\n]*`test`/] },
  { label: 'review TRƯỢT → review', tests: [/review `TRƯỢT`: `review`/] },
  { label: 'xung đột khi gộp → xung-dot', tests: [/xung đột khi gộp: `xung-dot`/] },
  { label: 'gộp bị hook chặn → hook', tests: [/gộp bị hook chặn: `hook`/] },
];

test('lệnh dặn ghi mốc thời gian từng chặng và ánh xạ mỗi kiểu trượt sang loại lý do đúng tên của CLI', () => {
  const s = section(TEXT, 'Đo thời gian và loại lý do trượt');
  assertDetects(s, MEASURE, [
    ['mốc ghi lên đĩa do công cụ lấy giờ, người điều phối không xem đồng hồ', 'Mốc nằm trên đĩa: công cụ đọc lô tự lấy giờ', 'Mốc do người điều phối lấy giờ'],
    ['ghi kết quả không còn tham số thời gian và danh sách loại trượt', 'KHÔNG còn tham số thời gian và danh sách loại trượt', 'truyền tham số thời gian và danh sách loại trượt'],
    ['mỗi lần trượt ghi ngay loại và một dòng lý do tối đa 200 ký tự', 'NGAY khi một ticket trượt', 'cuối lô, khi một ticket trượt'],
    ['thiếu commit → thieu-commit', '`thieu-commit`', '`thieu_commit`'],
    ['xung đột khi gộp → xung-dot', '`xung-dot`', '`xung_dot`'],
  ]);
  // Mọi tên chặng ghi mốc và loại lý do của CLI đều được nhắc; mọi loại nhắc tới đều hợp lệ. Chặng test không có mốc nên không có tên.
  for (const n of TIMELINE_PHASE_NAMES) assert.ok(s.includes(`\`${n}\``), `thiếu chặng ${n}`);
  assert.deepEqual(PHASE_NAMES.filter((n) => !TIMELINE_PHASE_NAMES.includes(n)), ['test']);
  assert.match(s, /Chặng test không có mốc[^\n]*công cụ ghi 0/);
  // Mọi loại lý do của công cụ, kể cả `kiem-dot-gop` (kiểm đợt gộp), đều phải được lệnh begin nêu.
  assert.ok(FAILURE_KIND_NAMES.includes('kiem-dot-gop'));
  for (const k of FAILURE_KIND_NAMES) assert.ok(s.includes(`\`${k}\``), `thiếu loại lý do ${k}`);
  const kinds = [...new Set([...TEXT.matchAll(/loại `([a-z-]+)`/g)].map((m) => m[1]))];
  assert.ok(kinds.length > 0);
  for (const k of kinds) assert.ok(FAILURE_KIND_NAMES.includes(k), `loại lý do không hợp lệ: ${k}`);
  // Lệnh ghi chạy dở (dang-chay, bi-chan) không bị ép truyền số đo.
  for (const c of ghiCalls(TEXT).filter((x) => x.status === 'dang-chay' || x.status === 'bi-chan')) {
    assert.ok(!c.flags.some((f) => f.startsWith('--tg-')), `${c.status} không cần số đo`);
  }
});
