// Lệnh chạy lô (commands/begin.md) dùng vùng chạm, bản đồ hệ thống và chế độ sửa tài liệu ghép:
// cập nhật bản đồ theo commit ở bước đầu, phần trích bản đồ trong lời giao việc, frontier có `held`,
// hai chế độ sửa tài liệu ghép (cùng commit / cuối lô), lượt kiểm đầy đủ của phiên chạy lại.
// Mỗi điểm có hàm kiểm trả danh sách thiếu sót: chạy trên tệp thật (phải rỗng) và trên bản đã bị phá một ý (phải đỏ
// đúng chỗ). Các lệnh trong văn bản được lấy ra và chạy thật trên repo git tạm / lô tạm; không mạng, không đồng hồ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { readSplit, readMainWithSplits } from '../lib/check/tep-tach.mjs';

const ctx = createContext(PACKAGE_ROOT);
const fm = parseFrontmatter(ctx.read('commands/begin.md'));
assert.ok(fm.ok, fm.error);
const TEXT = readMainWithSplits(ctx);
// Tài liệu ghép cuối lô nằm ở tệp tách (lời chính chỉ giữ câu dẫn).
const SPLIT = readSplit(ctx);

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

/** Lệnh nằm trong dấu backtick của văn bản (bỏ khối ``` ra trước), khớp mẫu; phải có đúng một lệnh khác nhau. */
function inlineCommand(text, re) {
  const outside = text.replace(/```[\s\S]*?```/g, '');
  const found = [...new Set([...outside.matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((c) => re.test(c)))];
  assert.equal(found.length, 1, `mong đúng một lệnh khớp ${re}, được: ${found.join(' | ')}`);
  return found[0];
}

/** Lệnh trong khối ``` của văn bản, khớp mẫu; phải có đúng một. */
function fencedCommand(text, re) {
  const found = [...text.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1].trim()).filter((c) => re.test(c));
  assert.equal(found.length, 1, `mong đúng một khối lệnh khớp ${re}, được ${found.length}`);
  return found[0];
}

// ---------- Hạ tầng chạy lệnh của tài liệu ----------

const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

/** Thay chỗ giữ chỗ chung của lệnh trong tài liệu bằng giá trị thật. */
const fill = (cmd, map = {}) => {
  let out = cmd.replaceAll('${CLAUDE_PLUGIN_ROOT}', PACKAGE_ROOT);
  for (const [k, v] of Object.entries(map)) out = out.replaceAll(k, v);
  return out;
};

function sandbox(t, prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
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
  const sh = (cmd, cwd = dir) => {
    const r = spawnSync('sh', ['-c', cmd], { cwd, env, encoding: 'utf8' });
    return { status: r.status, stdout: r.stdout, stderr: r.stderr, out: `${r.stdout}${r.stderr}`.trim() };
  };
  const ok = (cmd, cwd) => {
    const r = sh(cmd, cwd);
    assert.equal(r.status, 0, `${cmd}\n${r.out}`);
    return r.stdout.trim();
  };
  return { dir, sh, ok };
}

// ---------- Tiêu chí 1: bước đầu cập nhật bản đồ theo commit, và hai nhánh còn lại ----------

const MAP_UPDATE = [
  { label: 'bản đồ hiện hành ưu tiên bản cập nhật cạnh tệp ticket', tests: [/`<workDir>\/<f>\/ban-do-cap-nhat\.md` nếu đã có/, /không thì `<gốc>\/<repo\.systemMap>`/] },
  { label: 'phân loại bằng ban-do: thoát 0 là bản đồ do gói lập', tests: [/tf-lo\.mjs" ban-do "<bản-đồ>" --json/, /Thoát 0: bản đồ do gói lập/] },
  { label: 'chỉ cập nhật khi nhánh lô vừa cắt (mục 4 đã chạy)', tests: [/CHỈ khi mục 4 đã đưa nhánh lô lên đầu nhánh đích ở lần này/, /Lô đã có ticket gộp thì không dò lại/] },
  { label: 'lấy tệp đổi từ commit ghi trong bản đồ tới đầu nhánh đích, không checkout nhánh đích', tests: [/git -C "<worktree-lô>" diff --name-only "<commit>" HEAD/, /không checkout nhánh đích/] },
  { label: 'hỏi công cụ vùng nào cần dò lại bằng ban-do-vung-cu', tests: [/Hỏi công cụ vùng nào cần dò lại/, /ban-do-vung-cu "<bản-đồ>" --tep "<tệp>,<tệp>…" --json/] },
  { label: 'dò lại đúng các vùng cần dò, không vùng nào khác', tests: [/Dò lại ĐÚNG các vùng ở `areas`, không vùng nào khác/] },
  { label: 'cập nhật dòng commit bằng đầu nhánh đích', tests: [/đặt dòng `\*\*Commit:\*\*` bằng đầu nhánh đích/, /rev-parse --short=12 HEAD/] },
  { label: 'ghi bản cập nhật cạnh tệp ticket, kiểm lại bằng ban-do', tests: [/chép `<bản-đồ>` sang `<workDir>\/<f>\/ban-do-cap-nhat\.md`/, /Chạy lại `ban-do` trên tệp này, phải thoát 0/] },
  { label: 'không commit tệp bản đồ', tests: [/không sửa gì ngoài tệp bản đồ cập nhật và không commit/, /gói không commit nó/] },
  { label: 'lời giao việc luôn dùng nội dung mới nhất', tests: [/lời giao việc luôn dùng nội dung mới nhất này/] },
  { label: 'bản đồ không do gói lập: đọc như tài liệu, không có bước cập nhật theo commit', tests: [/Thoát 1 \(không đúng định dạng của gói\): bản đồ riêng của repo, đọc như tài liệu/, /không có bước cập nhật theo commit/, /tự trích phần liên quan/] },
  { label: 'không có bản đồ: nói một dòng rồi chạy tiếp', tests: [/Không có bản đồ: `repo\.systemMap` là null/, /đúng MỘT dòng/, /chạy tiếp; không dừng, không hỏi/] },
];

test('bước đầu của lệnh mô tả cập nhật bản đồ theo commit (tệp đổi, hỏi vùng cần dò lại, dò đúng vùng, không commit) và hai nhánh còn lại: bản đồ không do gói lập, không có bản đồ', () => {
  const m = item(section(TEXT, 'Bước 2'), 5);
  assertDetects(m, MAP_UPDATE, [
    ['bản đồ hiện hành ưu tiên bản cập nhật cạnh tệp ticket', '`<workDir>/<f>/ban-do-cap-nhat.md` nếu đã có', '`<gốc>/<repo.systemMap>` nếu đã có'],
    ['phân loại bằng ban-do: thoát 0 là bản đồ do gói lập', 'Thoát 0: bản đồ do gói lập', 'Thoát 0: bản đồ riêng'],
    ['chỉ cập nhật khi nhánh lô vừa cắt (mục 4 đã chạy)', 'CHỈ khi mục 4 đã đưa nhánh lô lên đầu nhánh đích ở lần này', 'ở mọi lần'],
    ['lấy tệp đổi từ commit ghi trong bản đồ tới đầu nhánh đích, không checkout nhánh đích', 'diff --name-only "<commit>" HEAD', 'status'],
    ['hỏi công cụ vùng nào cần dò lại bằng ban-do-vung-cu', 'ban-do-vung-cu', 'ban-do'],
    ['dò lại đúng các vùng cần dò, không vùng nào khác', 'Dò lại ĐÚNG các vùng ở `areas`, không vùng nào khác', 'Dò lại toàn bộ các vùng'],
    ['cập nhật dòng commit bằng đầu nhánh đích', 'đặt dòng `**Commit:**` bằng đầu nhánh đích', 'giữ dòng commit cũ'],
    ['ghi bản cập nhật cạnh tệp ticket, kiểm lại bằng ban-do', 'phải thoát 0', 'có thể thoát bất kỳ'],
    ['không commit tệp bản đồ', 'gói không commit nó', 'gói commit nó'],
    ['lời giao việc luôn dùng nội dung mới nhất', 'lời giao việc luôn dùng nội dung mới nhất này', 'lời giao việc dùng bản cũ'],
    ['bản đồ không do gói lập: đọc như tài liệu, không có bước cập nhật theo commit', 'không có bước cập nhật theo commit', 'cập nhật theo commit như thường'],
    ['không có bản đồ: nói một dòng rồi chạy tiếp', 'chạy tiếp; không dừng, không hỏi', 'dừng lô'],
  ]);
});

test('các lệnh của bước cập nhật bản đồ chạy thật: tệp đổi từ commit trong bản đồ, vùng cần dò lại, dòng commit mới đọc lại được; bản đồ riêng của repo bị ban-do trả mã 1', (t) => {
  const m = item(section(TEXT, 'Bước 2'), 5);
  const diffCmd = inlineCommand(m, /diff --name-only "<commit>" HEAD/);
  const vungCuCmd = inlineCommand(m, /ban-do-vung-cu "<bản-đồ>"/);
  const revCmd = inlineCommand(m, /rev-parse --short=12 HEAD/);
  const classifyCmd = inlineCommand(m, /tf-lo\.mjs" ban-do "<bản-đồ>" --json/);

  const { dir, sh, ok } = sandbox(t, 'ticket-flow-ban-do-');
  const repo = path.join(dir, 'repo');
  const lot = path.join(dir, 'repo-worktrees', 'feat', 'lo');
  fs.mkdirSync(path.join(repo, 'lib'), { recursive: true });
  fs.mkdirSync(path.join(repo, 'docs'));
  fs.writeFileSync(path.join(repo, 'lib', 'a.js'), 'a1\n');
  fs.writeFileSync(path.join(repo, 'docs', 'd.md'), 'd1\n');
  ok('git init -q -b main . && git add -A && git commit -q -m c1', repo);
  const c1 = ok('git rev-parse --short=12 HEAD', repo);
  const mapOf = (commit) =>
    `# Bản đồ hệ thống\n\n**Commit:** ${commit}\n\n` +
    '## Thư viện\n**Mô tả:** Mã dùng chung.\n**Đường dẫn:** lib/\n**Tệp chính:** lib/a.js\n**Quy ước:** Không có.\n**Lệnh test:** node --test test/a.test.mjs\n\n' +
    '## Tài liệu\n**Mô tả:** Hướng dẫn.\n**Đường dẫn:** docs/\n**Tệp chính:** docs/d.md\n**Quy ước:** Không có.\n**Lệnh test:** node --test test/d.test.mjs\n';
  // Tệp bản đồ nằm ngoài cây git của repo tạm để không lẫn vào danh sách tệp đổi.
  const mapFile = path.join(dir, 'ban-do.md');
  fs.writeFileSync(mapFile, mapOf(c1));
  // Nhánh đích tiến thêm một commit (đổi vùng Thư viện) và một tệp không thuộc vùng nào; nhánh lô đứng ở đầu nhánh đích như sau bước tiến thẳng.
  fs.writeFileSync(path.join(repo, 'lib', 'a.js'), 'a2\n');
  fs.writeFileSync(path.join(repo, 'ngoai.txt'), 'x\n');
  ok('git add -A && git commit -q -m c2', repo);
  ok(`git branch lo/feat main && git worktree add -q "${lot}" lo/feat`, repo);

  const bd = (extra = {}) => ({ '<bản-đồ>': mapFile, '<worktree-lô>': lot, ...extra });

  // Phân loại: bản đồ do gói lập thoát 0 và cho commit.
  const cls = sh(fill(classifyCmd, bd()), dir);
  assert.equal(cls.status, 0, cls.out);
  const commit = JSON.parse(cls.stdout).commit;
  assert.equal(commit, c1);

  // Tệp đổi từ commit trong bản đồ tới đầu nhánh lô (= đầu nhánh đích).
  const changed = ok(fill(diffCmd, bd({ '<commit>': commit })), dir).split('\n').sort();
  assert.deepEqual(changed, ['lib/a.js', 'ngoai.txt']);

  // Hỏi công cụ vùng cần dò lại: chỉ "Thư viện"; "ngoai.txt" không thuộc vùng nào.
  const asked = sh(fill(vungCuCmd, bd({ '<tệp>,<tệp>…': changed.join(',') })), dir);
  assert.equal(asked.status, 0, asked.out);
  const stale = JSON.parse(asked.stdout);
  assert.deepEqual(stale.areas.map((a) => a.name), ['Thư viện']);
  assert.deepEqual(stale.unmapped, ['ngoai.txt']);
  assert.equal(stale.none, false);

  // Dòng commit mới là đầu nhánh lô; bản cập nhật đọc lại được bằng ban-do (thoát 0) và mang đúng commit mới.
  const head = ok(fill(revCmd, bd()), dir);
  assert.match(head, /^[0-9a-f]{12}$/);
  const updated = path.join(dir, 'ban-do-cap-nhat.md');
  fs.writeFileSync(updated, mapOf(head));
  const again = sh(fill(classifyCmd, bd({ '<bản-đồ>': updated })), dir);
  assert.equal(again.status, 0, again.out);
  assert.equal(JSON.parse(again.stdout).commit, head);
  assert.notEqual(head, c1);

  // Bản đồ riêng của repo (không đúng định dạng của gói): ban-do trả mã 1, nên coi là đọc như tài liệu.
  const own = path.join(dir, 'tai-lieu-he-thong.md');
  fs.writeFileSync(own, '# Kiến trúc\n\nHệ thống gồm các mô-đun A và B, mô tả tự do.\n');
  const notPkg = sh(fill(classifyCmd, bd({ '<bản-đồ>': own })), dir);
  assert.equal(notPkg.status, 1, notPkg.out);
});

// ---------- Tiêu chí 2: lời giao việc có phần trích bản đồ theo vùng ticket khai, và câu thay thế ----------

// Phần trích bản đồ do công cụ sinh lời giao việc (`tf-lo giao-viec`) tự làm: theo vùng ticket khai, từ bản đồ mới nhất, nguyên chữ,
// nêu vùng thiếu, câu thay thế khi không có phần trích, lệnh test của vùng là cách xác định test liên quan. Nội dung thật của đầu ra
// được canh ở lenh-begin-giao-viec-do-cong-cu-sinh.test.mjs (test "ý cũ về phần trích bản đồ"). Văn bản lệnh còn nêu cách dùng.
const BRIEF_MAP = [
  { label: 'vùng lấy từ dòng Vùng chạm của ticket, công cụ tự trích', tests: [/công cụ tự trích theo vùng ticket khai \(dòng `\*\*Vùng chạm:\*\*` của tệp ticket\)/] },
  { label: 'bản đồ mới nhất: bản cập nhật cạnh lô trước, không có thì repo.systemMap', tests: [/`ban-do-cap-nhat\.md` cạnh thư mục lô nếu có, không thì `repo\.systemMap`/] },
  { label: 'vùng khai mà bản đồ không có thì nêu rõ', tests: [/nêu rõ vùng chưa có trong bản đồ/] },
  { label: 'ticket không khai vùng hoặc repo không có bản đồ thì công cụ tự ghi không có phần trích', tests: [/"không có phần trích bản đồ" kèm lý do/] },
  { label: 'bản đồ riêng của repo: người điều phối tự trích, chỉ qua --trich-them', tests: [/Phần trích bản đồ riêng của repo[^\n]*chỉ đi qua `--trich-them`: chép NGUYÊN VĂN/, /Bản đồ do gói lập thì không dùng `--trich-them`/] },
];

test('lời giao việc có phần trích bản đồ theo vùng ticket khai do công cụ tự trích, và câu thay thế khi không có phần trích; bản đồ riêng của repo chỉ đi qua --trich-them', () => {
  const s = section(TEXT, 'Lời giao việc do công cụ sinh');
  assertDetects(s, BRIEF_MAP, [
    ['vùng lấy từ dòng Vùng chạm của ticket, công cụ tự trích', 'công cụ tự trích theo vùng ticket khai', 'công cụ tự trích toàn bộ bản đồ'],
    ['bản đồ mới nhất: bản cập nhật cạnh lô trước, không có thì repo.systemMap', '`ban-do-cap-nhat.md` cạnh thư mục lô nếu có', 'bản đồ nào cũng được'],
    ['vùng khai mà bản đồ không có thì nêu rõ', 'nêu rõ vùng chưa có trong bản đồ', 'bỏ qua'],
    ['ticket không khai vùng hoặc repo không có bản đồ thì công cụ tự ghi không có phần trích', '"không có phần trích bản đồ"', '"đủ"'],
    ['bản đồ riêng của repo: người điều phối tự trích, chỉ qua --trich-them', 'Bản đồ do gói lập thì không dùng `--trich-them`', ''],
  ]);
  // Bước chuẩn bị bản đồ: bản đồ riêng của repo thì người điều phối tự trích rồi đưa qua --trich-them.
  assert.match(item(section(TEXT, 'Bước 2'), 5), /tự trích phần liên quan tới vùng ticket khai, rồi đưa phần trích đó vào lời giao việc CHỈ qua tham số `--trich-them`/);
});

test('phần trích bản đồ của lệnh giao-viec chạy thật (thay lệnh ban-do-trich cũ): vùng ticket khai không phân biệt hoa thường được trích kèm lệnh test, vùng thiếu được nêu', (t) => {
  const { dir, sh } = sandbox(t, 'ticket-flow-trich-');
  fs.mkdirSync(path.join(dir, '.git'));
  fs.mkdirSync(path.join(dir, '.claude'));
  fs.writeFileSync(path.join(dir, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', repo: { systemMap: 'ban-do.md' } }));
  fs.writeFileSync(
    path.join(dir, 'ban-do.md'),
    '# Bản đồ\n\n**Commit:** abcdef1\n\n## Thư viện\n**Mô tả:** Mã dùng chung.\n**Đường dẫn:** lib/\n**Tệp chính:** lib/a.js\n**Quy ước:** Không có.\n**Lệnh test:** node --test test/a.test.mjs\n\n' +
      '## Tài liệu\n**Mô tả:** Hướng dẫn.\n**Đường dẫn:** docs/\n**Tệp chính:** docs/d.md\n**Quy ước:** Không có.\n**Lệnh test:** node --test test/d.test.mjs\n',
  );
  const lot = path.join(dir, '.scratch', 'f', 'issues');
  fs.mkdirSync(lot, { recursive: true });
  fs.writeFileSync(path.join(lot, '01-a.md'), '# 01: A\n\n**What to build:** việc\n\n**Vùng chạm:** thư viện, Không có vùng này\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n- [ ] tiêu chí\n');
  const cmd = `node "${PACKAGE_ROOT}/bin/tf-lo.mjs" giao-viec "${path.join(lot, '01-a.md')}" --dang thuc-hien --worktree "/tmp/w/01" --nhanh-lo "lo/f" --nhanh-ticket "ticket/f/01"`;
  const r = sh(cmd, dir);
  assert.equal(r.status, 0, r.out);
  assert.match(r.stdout, /## Thư viện\n\*\*Mô tả:\*\* Mã dùng chung\./);
  assert.ok(r.stdout.includes('**Lệnh test:** node --test test/a.test.mjs'));
  assert.ok(!r.stdout.includes('test/d.test.mjs'), 'vùng ticket không khai không được trích');
  assert.match(r.stdout, /Vùng ticket khai mà chưa có trong bản đồ: Không có vùng này/);
});

// ---------- Tiêu chí 3: vòng điều phối lấy frontier từ công cụ đọc lô và báo ticket bị giữ vì trùng vùng ----------

const FRONTIER_HELD = [
  { label: 'hỏi frontier bằng công cụ đọc lô', tests: [/tf-lo\.mjs" frontier "<lô>" --json/] },
  { label: 'công cụ đã tính đụng vùng, chỉ giao ticket trong frontier', tests: [/Công cụ đã tính đụng vùng/, /chỉ giao ticket có trong `frontier`, không tự tính đụng vùng/] },
  { label: 'khoá held liệt kê ticket bị giữ kèm ticket nó đụng và vùng chung', tests: [/Khoá `held` của JSON liệt kê ticket bị giữ vì trùng vùng/, /`conflicts` \(`number` của ticket nó đụng và `areas`/] },
  { label: 'nêu cho người dùng ticket nào bị giữ vì trùng vùng với ticket nào', tests: [/nêu cho người dùng từng ticket bị giữ và vì sao/, /ticket 03 bị giữ vì trùng vùng cấu hình với ticket 01/] },
  { label: 'ticket bị giữ không hỏng, không bị chặn, không ghi bi-chan', tests: [/Ticket bị giữ không hỏng và không bị chặn: không ghi `bi-chan`/, /tự vào `frontier` khi ticket nó đụng không còn chạy/] },
];

test('vòng điều phối lấy frontier từ công cụ đọc lô (đã tính đụng vùng) và báo ticket bị giữ vì trùng vùng với ticket nào', () => {
  const s3 = item(section(TEXT, 'Bước 3'), 1);
  assertDetects(s3, FRONTIER_HELD, [
    ['hỏi frontier bằng công cụ đọc lô', 'frontier "<lô>" --json', 'frontier "<lô>" --jso'],
    ['công cụ đã tính đụng vùng, chỉ giao ticket trong frontier', 'không tự tính đụng vùng', 'tự tính đụng vùng'],
    ['khoá held liệt kê ticket bị giữ kèm ticket nó đụng và vùng chung', 'Khoá `held` của JSON', 'Khoá `markBlocked` của JSON'],
    ['nêu cho người dùng ticket nào bị giữ vì trùng vùng với ticket nào', 'nêu cho người dùng từng ticket bị giữ và vì sao', 'không nói gì'],
    ['ticket bị giữ không hỏng, không bị chặn, không ghi bi-chan', 'không ghi `bi-chan`', 'ghi `bi-chan`'],
  ]);
});

test('lệnh frontier của tài liệu chạy thật: ticket trùng vùng nằm ở held kèm ticket nó đụng và vùng chung, không nằm ở frontier', (t) => {
  const cmd = fencedCommand(item(section(TEXT, 'Bước 3'), 1), /tf-lo\.mjs" frontier/);
  const { dir, sh } = sandbox(t, 'ticket-flow-held-');
  const lot = path.join(dir, 'feat', 'issues');
  fs.mkdirSync(lot, { recursive: true });
  const ticket = (n, areas) =>
    `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n` + (areas ? `**Vùng chạm:** ${areas}\n\n` : '') + `**Blocked by:** None\n\n**Status:** ready-for-agent\n\n- [ ] tiêu chí ${n}\n`;
  fs.writeFileSync(path.join(lot, '01-a.md'), ticket('01', 'Cấu hình, Tài liệu'));
  fs.writeFileSync(path.join(lot, '02-b.md'), ticket('02', 'tài liệu'));
  fs.writeFileSync(path.join(lot, '03-c.md'), ticket('03', 'Công cụ'));
  const r = sh(fill(cmd, { '<lô>': lot }), dir);
  assert.equal(r.status, 0, r.out);
  const out = JSON.parse(r.stdout);
  assert.deepEqual(out.frontier.map((x) => x.number), [1]);
  assert.deepEqual(out.held.map((h) => h.number), [2]);
  assert.equal(out.held[0].conflicts.length, 1);
  assert.equal(out.held[0].conflicts[0].number, 1);
  assert.deepEqual(out.held[0].conflicts[0].areas.map((a) => a.toLowerCase()), ['tài liệu']);
});

// ---------- Tiêu chí 4: hai chế độ sửa tài liệu ghép; ở cuối lô, bước cập nhật sau mọi gộp và trước lượt kiểm cuối ----------

const DOC_MODES = [
  { label: 'cùng commit: cách làm hiện tại giữ nguyên, agent sửa tài liệu ghép cùng commit', tests: [/`repo\.docUpdateTiming` là `cung-commit` \(mặc định; cách làm hiện tại giữ nguyên\)/, /tìm tài liệu ghép với tệp đó và cập nhật trong cùng commit/] },
  { label: 'cuối lô: agent không sửa tài liệu ghép mà liệt kê tài liệu cần cập nhật', tests: [/`repo\.docUpdateTiming` là `cuoi-lo`, lời giao việc dặn agent KHÔNG sửa tài liệu ghép/, /mục riêng `Tài liệu cần cập nhật: …`/] },
  { label: 'cuối lô: người điều phối gom danh sách từ báo cáo của mọi ticket', tests: [/lấy mục `Tài liệu cần cập nhật` của mọi ticket đã gộp/, /gộp trùng theo tài liệu/] },
  { label: 'cuối lô: review không trượt vì tài liệu ghép chưa cập nhật trên nhánh ticket', tests: [/không trượt vì lý do đó/] },
];

// Lời dặn của từng chế độ nằm trong đầu ra của lệnh `giao-viec` (canh bằng đầu ra thật ở lenh-begin-giao-viec-do-cong-cu-sinh.test.mjs,
// test "ý cũ về hai chế độ sửa tài liệu ghép"); văn bản lệnh còn mô tả hai chế độ để người điều phối biết việc của mình.
test('lệnh mô tả cả hai chế độ sửa tài liệu ghép: cùng commit giữ nguyên, cuối lô agent chỉ liệt kê và người điều phối gom', () => {
  const brief = section(TEXT, 'Lời giao việc do công cụ sinh');
  const s4 = section(TEXT, 'Bước 4');
  const s5 = section(TEXT, 'Bước 5');
  // Gom danh sách tài liệu của mọi ticket nằm ở tệp tách tài liệu ghép cuối lô (lời chính chỉ giữ câu dẫn ở bước 4 và bước 5 mục 8).
  const all = [brief, s4, s5, SPLIT.taiLieuGhep].join('\n');
  assertDetects(all, DOC_MODES, [
    ['cùng commit: cách làm hiện tại giữ nguyên, agent sửa tài liệu ghép cùng commit', '(mặc định; cách làm hiện tại giữ nguyên)', ''],
    ['cuối lô: agent không sửa tài liệu ghép mà liệt kê tài liệu cần cập nhật', 'dặn agent KHÔNG sửa tài liệu ghép', 'dặn agent sửa tài liệu ghép'],
    ['cuối lô: người điều phối gom danh sách từ báo cáo của mọi ticket', 'gộp trùng theo tài liệu', 'giữ nguyên'],
    ['cuối lô: review không trượt vì tài liệu ghép chưa cập nhật trên nhánh ticket', 'không trượt vì lý do đó', 'trượt'],
  ]);
  // Hai chế độ là hai giá trị có thật của cấu hình.
  assert.match(ctx.read('lib/config/index.mjs'), /DOC_UPDATE_TIMINGS = Object\.freeze\(\['cung-commit', 'cuoi-lo'\]\)/);
});

test('ở chế độ cuối lô, bước cập nhật tài liệu nằm sau khi mọi ticket đã gộp và trước lượt kiểm đầy đủ cuối cùng; một commit trên nhánh lô, không bỏ qua hook', () => {
  const s5 = section(TEXT, 'Bước 5');
  // Mục 8 của lời chính chỉ giữ câu dẫn (điều kiện, tệp cần đọc, thời điểm); nội dung của bước nằm ở tệp tách.
  const pointer = item(s5, 6);
  assert.match(pointer, /^6\. Cập nhật tài liệu ghép cuối lô: khi `repo\.docCoupling` bật và `repo\.docUpdateTiming` là `cuoi-lo`/);
  const step = section(SPLIT.taiLieuGhep, 'Cập nhật tài liệu ghép cuối lô');
  assert.match(step, /Cập nhật tài liệu ghép cuối lô: chỉ khi `repo\.docCoupling` bật và `repo\.docUpdateTiming` là `cuoi-lo`/);
  // Thứ tự trong chính bước (ở câu dẫn và ở tệp tách): sau khi mọi ticket đã gộp, rồi mới tới trước lượt kiểm cuối.
  for (const text of [pointer, step]) {
    const after = text.indexOf('sau khi MỌI ticket đã gộp');
    const before = text.indexOf('TRƯỚC lượt kiểm đầy đủ cuối cùng');
    assert.ok(after !== -1 && before !== -1 && after < before, 'bước phải nói sau khi mọi ticket đã gộp rồi trước lượt kiểm đầy đủ cuối cùng');
  }
  // Lượt cuối: frontier done, không còn agent chạy, không còn ticket chờ nộp; bước này chạy TRƯỚC lượt kiểm cuối lô (phủ cả commit tài liệu).
  assert.match(step, /Mọi ticket đã gộp khi frontier có cờ `done`[^\n]*không còn agent nào đang chạy và không còn ticket nào chờ nộp/);
  assert.match(step, /làm bước này rồi mới chạy lượt kiểm đầy đủ cuối lô/);
  // Mục 3 (lượt kiểm đầy đủ) và mục thời điểm trỏ lại: làm mục 6 trước lượt này; mục 6 đứng sau mục lượt kiểm (3)? không: trước lượt, sau review mục 2.
  assert.match(section(TEXT, 'Thời điểm lượt kiểm đầy đủ'), /làm bước đó trước \(bước 5 mục 6\)/);
  assert.ok(s5.indexOf('\n2. Review:') < s5.indexOf('\n6. Cập nhật tài liệu ghép cuối lô'));
  // Một cách duy nhất, nêu rõ: người điều phối tự làm trong worktree lô, một commit, hook không bị bỏ qua.
  assert.match(step, /người điều phối tự làm MỘT bước này, trong worktree lô, trên nhánh lô, thành MỘT commit/);
  assert.match(step, /Hook chạy bình thường, không bỏ qua/);
  // Chế độ cùng commit không có bước này.
  assert.match(step, /Chế độ `cung-commit` không có bước này/);
  // Giới hạn cứng không cấm bước này: không đụng nhánh đích, chỉ commit trên nhánh lô.
  assert.doesNotMatch(step, /<đích>/);
});

// ---------- Tiêu chí 5 (điểm từ review ticket 10): chạy lại lô đã có ticket dat cần lượt kiểm đầy đủ xanh của phiên này ----------

const RERUN_CHECK = [
  { label: 'lượt kiểm xanh phải là của chính phiên này', tests: [/lượt kiểm đầy đủ xanh phải là của chính phiên này/, /phiên trước có thể đã bị ngắt giữa lúc gộp và lượt kiểm/] },
  { label: 'phiên này chưa có lượt xanh nào thì chạy một lượt trên nhánh lô trước khi coi lô xong', tests: [/Phiên này chưa có lượt kiểm đầy đủ xanh nào thì trước khi coi lô xong, chạy một lượt kiểm đầy đủ trên nhánh lô/, /kể cả khi không còn ticket nào để gộp/] },
  { label: 'đỏ thì hỏi công cụ thủ phạm và lô chưa xong', tests: [/đỏ thì hỏi công cụ thủ phạm như bước 5 mục 4/, /lô chưa xong/] },
  { label: 'không ghi số đo cho ticket nào', tests: [/Lượt này không ghi số đo cho ticket nào/] },
];

test('chạy lại lô đã có ticket dat mà phiên này chưa có lượt kiểm đầy đủ xanh: phải chạy một lượt trên nhánh lô trước khi coi lô xong', () => {
  const done = item(section(TEXT, 'Bước 3'), 3);
  assertDetects(done, RERUN_CHECK, [
    ['lượt kiểm xanh phải là của chính phiên này', 'của chính phiên này', 'của phiên nào cũng được'],
    ['phiên này chưa có lượt xanh nào thì chạy một lượt trên nhánh lô trước khi coi lô xong', 'kể cả khi không còn ticket nào để gộp', 'khi còn ticket để gộp'],
    ['đỏ thì hỏi công cụ thủ phạm và lô chưa xong', 'đỏ thì hỏi công cụ thủ phạm như bước 5 mục 4', 'đỏ thì bỏ qua'],
    ['không ghi số đo cho ticket nào', 'Lượt này không ghi số đo cho ticket nào', ''],
  ]);
  // Điều kiện cũ của mục 3 còn nguyên: lượt cuối xanh đứng trước "sang bước 8".
  assert.ok(done.indexOf('lượt kiểm đầy đủ cuối cùng xanh') < done.indexOf('sang bước 8'));
  // Bước 2 mục 4 trỏ sang điều kiện này khi lô đã có ticket dat.
  assert.match(item(section(TEXT, 'Bước 2'), 4), /Lô đã có ticket `dat` thì bước 3 mục 3 còn đòi một lượt kiểm đầy đủ xanh của chính phiên này/);
});

// ---------- Giữ nguyên cấu trúc: tên và thứ tự các mục Bước, giới hạn cứng ----------

test('các mục Bước 1..8 giữ nguyên tên và thứ tự; giới hạn cứng nêu tệp bản đồ cập nhật nằm cạnh tệp ticket và không commit', () => {
  const heads = TEXT.split('\n').filter((l) => /^## Bước \d+:/.test(l)).map((l) => l.replace(/^## (Bước \d+):.*/, '$1'));
  assert.deepEqual(heads, ['Bước 1', 'Bước 2', 'Bước 3', 'Bước 4', 'Bước 5', 'Bước 6', 'Bước 7', 'Bước 8']);
  const g = section(TEXT, 'Giới hạn cứng');
  assert.match(g, /ngoài các tệp ticket của lô và tệp bản đồ cập nhật cạnh chúng \(`<workDir>\/<f>\/ban-do-cap-nhat\.md`/);
  assert.match(g, /tệp bản đồ nằm trong repo \(`repo\.systemMap`\) không bị sửa tại chỗ/);
  // Bước tổng kết nhắc người dùng commit bản đồ và nêu commit tài liệu cuối lô.
  const s8 = section(TEXT, 'Bước 8');
  assert.match(s8, /sao nó đè lên `repo\.systemMap` rồi commit khi muốn/);
  assert.match(s8, /nêu commit cập nhật tài liệu \(bước 5 mục 6\)/);
});
