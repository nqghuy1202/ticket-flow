// Kiểm cổng kiểm hai tầng của lệnh /begin (commands/begin.md): cổng của từng ticket chỉ còn commit và review,
// lượt kiểm đầy đủ chạy sau đợt gộp, truy ticket gây lỗi, nhánh lô đỏ, lời giao việc về kiểm, kết quả "được kiểm bằng gì".
// Mỗi điểm có hàm kiểm trả danh sách thiếu sót: chạy trên tệp thật (phải rỗng) và trên bản đã bị phá một ý (phải đỏ
// đúng chỗ). Các lệnh git và lệnh ghi của tài liệu được lấy từ chính văn bản lệnh và chạy thật trên thư mục tạm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { readMainWithSplits } from '../lib/check/tep-tach.mjs';
import { FAILURE_KIND_NAMES, readExtraMetrics, readMetrics } from '../lib/tickets/index.mjs';

const ctx = createContext(PACKAGE_ROOT);
const fm = parseFrontmatter(ctx.read('commands/begin.md'));
assert.ok(fm.ok, fm.error);
const TEXT = readMainWithSplits(ctx);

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

/** Mục đánh số `n. ` của một phần (từ đầu mục tới mục đánh số kế tiếp ở cột đầu). */
function item(text, n) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`${n}. `));
  assert.ok(start !== -1, `thiếu mục ${n}`);
  const end = lines.findIndex((l, i) => i > start && /^\d+\. /.test(l));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Lệnh nằm trong dấu backtick của văn bản (bỏ khối ``` ra trước), khớp mẫu; phải có đúng một lệnh khác nhau. */
function inlineCommand(text, re) {
  const outside = text.replace(/```[\s\S]*?```/g, '');
  const found = [...new Set([...outside.matchAll(/`([^`]+)`/g)].map((m) => m[1]).filter((c) => re.test(c)))];
  assert.equal(found.length, 1, `mong đúng một lệnh khớp ${re}, được: ${found.join(' | ')}`);
  return found[0];
}

// ---------- Hạ tầng git tạm ----------

const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

/** Repo git tạm tách khỏi cấu hình git của máy; nhánh lô `lo/feat` có worktree riêng; có thể gộp ticket bằng lệnh của tài liệu. */
function gitSandbox(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-cong-kiem-'));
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
  /** Luồng một thư mục: nhánh ticket cắt từ đầu nhánh lô ngay trong thư mục lô, một commit sửa tệp `file`; về nhánh lô rồi gộp tua nhanh; trả điểm gộp và điểm trước nó. */
  const mergedTicket = (nn, file, content = nn) => {
    const truoc = ok(`git -C "${lot}" rev-parse HEAD`);
    ok(`git -C "${lot}" checkout -q -b ticket/feat/${nn} lo/feat`);
    ok(`echo ${content} > ${file} && git add ${file} && git commit -q -m t${nn}`, lot);
    ok(`git -C "${lot}" checkout -q lo/feat`);
    ok(`git -C "${lot}" merge -q --ff-only "ticket/feat/${nn}"`);
    return { gop: ok(`git -C "${lot}" rev-parse HEAD`), truoc };
  };
  /** Thay chỗ giữ chỗ của lệnh trong tài liệu bằng giá trị thật của repo tạm. */
  const fill = (cmd, extra = {}) => {
    let out = cmd.replaceAll('<worktree-lô>', lot).replaceAll('<đích>', 'main').replaceAll('<f>', 'feat');
    for (const [k, v] of Object.entries(extra)) out = out.replaceAll(k, v);
    return out;
  };
  return { repo, lot, sh, ok, mergedTicket, fill };
}

// ---------- Tiêu chí 1: cổng của ticket không còn bước người điều phối chạy test; lời giao việc không dặn chạy lệnh của hook ----------

const TICKET_GATE = [
  { label: 'gọi agent review độc lập', tests: [/`ticket-flow:reviewer`/, /KHÔNG đưa hội thoại hay báo cáo của agent thực hiện/] },
  { label: 'cổng ba điều do lệnh nộp ticket kiểm: commit mới, không thay đổi chưa commit, kiểm khi nộp xanh', tests: [/Cổng của từng ticket là ba điều do lệnh nộp ticket kiểm: có commit mới, không còn thay đổi chưa commit, và kết quả kiểm khi nộp/] },
  { label: 'người điều phối không tự chạy lệnh test cho từng ticket', tests: [/Người điều phối KHÔNG tự chạy lệnh test cho từng ticket/] },
  { label: 'việc chạy test của cả lô là lượt kiểm đầy đủ sau gộp', tests: [/lượt kiểm đầy đủ sau gộp \(bước 5 mục 3\)/] },
  { label: 'review không chạy đủ bộ test vì lượt kiểm chạy sau khi gộp', tests: [/Không chạy lại đủ bộ test: lượt kiểm đầy đủ chạy sau khi gộp vào nhánh lô/] },
];

test('cổng kiểm của ticket chỉ còn commit mới và sạch thay đổi (lệnh nộp ticket) rồi review; người điều phối không chạy lệnh test cho từng ticket', () => {
  const s4 = `${section(TEXT, 'Bước 4')}\n${section(TEXT, 'Bước 5')}`;
  assertDetects(s4, TICKET_GATE, [
    ['cổng ba điều do lệnh nộp ticket kiểm: commit mới, không thay đổi chưa commit, kiểm khi nộp xanh', 'có commit mới, không còn thay đổi chưa commit, và kết quả kiểm khi nộp', 'có test xanh'],
    ['người điều phối không tự chạy lệnh test cho từng ticket', 'KHÔNG tự chạy lệnh test cho từng ticket', 'chạy lệnh test cho từng ticket'],
    ['việc chạy test của cả lô là lượt kiểm đầy đủ sau gộp', 'lượt kiểm đầy đủ sau gộp (bước 5 mục 3)', 'bước kiểm'],
  ]);
  // Không còn bước tự chạy lệnh test trong worktree ticket, không còn bỏ kết luận review vì test đỏ.
  for (const re of [/TỰ chạy lệnh test/, /BỎ kết luận của review/, /<testCommand>/, /Test đỏ:/, /Test xanh/]) assert.doesNotMatch(s4, re, `Bước 4 và 5 còn ý cũ: ${re}`);
  assert.doesNotMatch(TEXT, /cd "<worktree>" && /, 'không lệnh nào chạy test trong worktree ticket');
  // Các điều kiện của cổng đều có trong văn bản theo đúng thứ tự: nộp ticket (commit và cây sạch), rồi review, rồi quyết.
  assert.ok(s4.indexOf('nop-ticket "<lô>"') < s4.indexOf('`ticket-flow:reviewer`'));
  assert.ok(s4.indexOf('`ticket-flow:reviewer`') < s4.indexOf('Quyết theo kết luận review'));
  // Hai nhánh quyết định còn đủ.
  assert.match(s4, /`KẾT LUẬN: ĐẠT`: review từng ticket thì nộp ticket/);
  assert.match(s4, /`TRƯỢT`: trượt loại `review` \(bước 6\)/);
});

// Lời giao việc do công cụ sinh (`tf-lo giao-viec`): ý cũ không quay lại ở văn bản lệnh; đầu ra thật của công cụ cũng được kiểm
// không có ý cũ ở lenh-begin-giao-viec-do-cong-cu-sinh.test.mjs (test "ý cũ về hook và kiểm").
test('lời giao việc cho agent thực hiện không còn dặn chạy lệnh kiểm của hook sau thay đổi đầu tiên và trước mỗi lần commit', () => {
  const s = section(TEXT, 'Lời giao việc do công cụ sinh');
  for (const re of [/ngay sau thay đổi đầu tiên/, /trước mỗi lần commit/, /dặn agent chạy chúng/]) assert.doesNotMatch(s, re, `lời giao việc còn ý cũ: ${re}`);
  // Hàm kiểm đỏ khi ý cũ quay lại.
  assert.match(`${s}\ndặn agent chạy chúng ngay sau thay đổi đầu tiên và trước mỗi lần commit`, /ngay sau thay đổi đầu tiên/);
});

// ---------- Tiêu chí 2: lượt kiểm đầy đủ sau đợt gộp ----------

const FULL_CHECK = [
  { label: 'lượt theo thời điểm của cấu hình, trên nhánh lô, trong thư mục lô, qua hàng đợi lệnh nặng', tests: [/Lượt kiểm đầy đủ: theo thời điểm của cấu hình/, /trên nhánh lô, trong thư mục lô, qua hàng đợi lệnh nặng của máy/] },
  { label: 'dùng danh sách lệnh của lượt kiểm đầy đủ trong cấu hình, trống thì testCommand cộng lệnh kiểm của hook không trùng', tests: [/`fullCheckCommands` nếu không trống, trống thì `testCommand` rồi lệnh của `repo\.hookChecks` không trùng/] },
  { label: 'chạy từng lệnh qua xep-hang trong thư mục lô', tests: [/`xep-hang`/, /cd "<worktree-lô>" && node "\$\{CLAUDE_PLUGIN_ROOT\}\/bin\/tf-lo\.mjs" xep-hang --lo "<lô>" --nhat-ky "<lô>\/nhat-ky-kiem\.log" -- <lệnh> \[tham số…\]/] },
  { label: 'hỏi việc kiểm kế tiếp sau mỗi lần gộp, chạy nền không chặn ticket khác', tests: [/Gọi `kiem-ke-tiep` sau mỗi lần gộp xong và sau mỗi lượt kiểm kết thúc/, /chạy NỀN để người điều phối tiếp tục nhận, nộp và gộp ticket khác/] },
  { label: 'review cả lô chạy cùng lúc với lượt kiểm khi mọi ticket đã gộp', tests: [/giao agent review cả lô CÙNG LÚC với lượt kiểm khi mọi ticket đã gộp/] },
  { label: 'lô xong khi lượt cuối xanh', tests: [/Lô chỉ xong khi lượt kiểm đầy đủ cuối cùng xanh/] },
  { label: 'không có lệnh nào để kiểm thì ghi rõ không có lượt', tests: [/Lệnh của lượt kiểm đầy đủ trống: không có lượt; ghi rõ "không có lượt kiểm đầy đủ"/] },
  { label: 'dọn nhánh và worktree ticket khi lượt kiểm phủ ticket xanh', tests: [/Dọn nhánh và worktree của ticket khi lượt kiểm đầy đủ phủ ticket xanh/] },
];

test('lệnh mô tả đúng một lượt kiểm đầy đủ cuối lô qua hàng đợi lệnh nặng: chạy gì, chạy cùng review cả lô, điều kiện lô xong', () => {
  const s5 = section(TEXT, 'Bước 5');
  assertDetects(s5, FULL_CHECK, [
    ['lượt theo thời điểm của cấu hình, trên nhánh lô, trong thư mục lô, qua hàng đợi lệnh nặng', 'qua hàng đợi lệnh nặng của máy', 'trực tiếp'],
    ['dùng danh sách lệnh của lượt kiểm đầy đủ trong cấu hình, trống thì testCommand cộng lệnh kiểm của hook không trùng', '`fullCheckCommands` nếu không trống', 'chỉ `testCommand`'],
    ['chạy từng lệnh qua xep-hang trong thư mục lô', ' xep-hang --lo "<lô>" --nhat-ky "<lô>/nhat-ky-kiem.log" -- <lệnh>', ' -- <lệnh>'],
    ['hỏi việc kiểm kế tiếp sau mỗi lần gộp, chạy nền không chặn ticket khác', 'chạy NỀN để người điều phối tiếp tục nhận, nộp và gộp ticket khác', 'chặn mọi ticket khác'],
    ['review cả lô chạy cùng lúc với lượt kiểm khi mọi ticket đã gộp', 'CÙNG LÚC với lượt kiểm khi mọi ticket đã gộp', 'sau lượt kiểm'],
    ['lô xong khi lượt cuối xanh', 'Lô chỉ xong khi lượt kiểm đầy đủ cuối cùng xanh', 'Lô xong khi hết ticket'],
    ['không có lệnh nào để kiểm thì ghi rõ không có lượt', 'không có lượt kiểm đầy đủ', 'xanh'],
    ['dọn nhánh và worktree ticket khi lượt kiểm phủ ticket xanh', 'khi lượt kiểm đầy đủ phủ ticket xanh', 'ngay sau khi gộp'],
  ]);
  // Không còn lượt kiểm sau đợt gộp, không còn khái niệm đợt, không còn quay nhánh lô bằng reset.
  for (const re of [/KHÔNG chạy lại test/, /bỏ lượt sau gộp/, /reset --hard/, /<đầu-trước-gộp>/, /Lượt kiểm đầy đủ sau đợt gộp/, /Đợt là ticket vừa gộp/, /chạy xong rồi mới nhận ticket kế/]) assert.doesNotMatch(s5, re, `Bước 5 còn ý cũ: ${re}`);
});

test('điều kiện lô xong ở vòng điều phối và ở tổng kết: lượt kiểm đầy đủ cuối cùng xanh, hoặc ghi rõ không có lượt', () => {
  const s3 = section(TEXT, 'Bước 3');
  const done = item(s3, 3);
  for (const re of [/không còn ticket nào chờ nộp/, /lượt kiểm đầy đủ cuối cùng xanh/, /nhánh lô đang đỏ thì lô chưa xong/]) assert.match(done, re, `bước 3 mục 3 thiếu ${re}`);
  assert.ok(done.indexOf('lượt kiểm đầy đủ cuối cùng xanh') < done.indexOf('sang bước 8'));
  const s1 = section(TEXT, 'Bước 1');
  assert.match(s1, /Lệnh của lượt kiểm đầy đủ trống \(mục "Thời điểm lượt kiểm đầy đủ"\): nói rõ lô không có lệnh nào để kiểm/);
  const s8 = section(TEXT, 'Bước 8');
  assert.match(s8, /Nêu kết quả lượt kiểm đầy đủ cuối cùng trên nhánh lô/);
  assert.match(s8, /Lô không có lệnh nào để kiểm thì ghi rõ "không có lượt kiểm đầy đủ" thay vì nói xanh/);
});

// ---------- Tiêu chí 3: truy ticket gây lỗi, loại trượt kiểm đợt gộp, nhánh lô đỏ ----------

const BLAME = [
  { label: 'nhánh lô đỏ cho tới khi một lượt sau xanh', tests: [/Lượt kiểm đầy đủ đỏ: nhánh lô đỏ cho tới khi một lượt sau đó xanh/] },
  { label: 'không nhận ticket mới khi nhánh lô đỏ', tests: [/không nhận ticket mới/] },
  { label: 'không gộp thêm khi nhánh lô đỏ', tests: [/không gộp thêm ticket nào \(trừ bản sửa của ticket gây lỗi/] },
  { label: 'ticket gây lỗi được sửa bằng cách giao lại cho agent của nó trong worktree của nó', tests: [/giao lại cho agent của nó trong worktree của nó/] },
  { label: 'không tự dò thủ phạm bằng tay mà hỏi công cụ', tests: [/KHÔNG tự dò thủ phạm bằng tay/, /hỏi công cụ bằng `kiem-ke-tiep`/] },
  { label: 'bước 1: tim-thu-pham thì kiểm đúng điểm gộp công cụ nêu rồi hỏi lại', tests: [/1\. `tim-thu-pham`: kiểm đúng điểm gộp `point` công cụ nêu/, /lặp cho tới khi công cụ trả `da-co-thu-pham`/] },
  { label: 'bước 2: có số ticket thủ phạm thì ticket đó gây lỗi', tests: [/2\. `da-co-thu-pham` với `culprit` là số ticket: ticket đó là thủ phạm/] },
  { label: 'bước 3: không tìm ra thủ phạm trong nhóm thì chạy bộ kiểm ở đầu nhánh đích để tách lỗi có sẵn', tests: [/3\. `da-co-thu-pham` với `culprit` là `null` \("không tìm ra thủ phạm trong nhóm"\): chạy bộ kiểm ở ĐẦU NHÁNH ĐÍCH để tách lỗi có sẵn/] },
  { label: 'quay về nhánh lô sau khi kiểm từng điểm', tests: [/luôn quay về nhánh lô bằng `git -C "<worktree-lô>" checkout "lo\/<f>"`/] },
  { label: 'ticket gây lỗi vào luồng sửa lại với loại kiem-dot-gop', tests: [/vào luồng sửa lại \(bước 6\) với loại trượt `kiem-dot-gop`/, /số lần sửa tăng như mọi lần trượt/] },
];

test('lệnh mô tả cách truy ticket gây lỗi sau lượt đỏ (đối chiếu rồi kiểm từng điểm gộp), loại trượt kiểm đợt gộp, nhánh lô đỏ không chuyển sang nhánh ticket mới và không gộp thêm', () => {
  const s5 = section(TEXT, 'Bước 5');
  assertDetects(item(s5, 4), BLAME, [
    ['không nhận ticket mới khi nhánh lô đỏ', 'không nhận ticket mới', 'nhận ticket mới'],
    ['không gộp thêm khi nhánh lô đỏ', 'không gộp thêm ticket nào', 'gộp thêm ticket'],
    ['ticket gây lỗi được sửa bằng cách giao lại cho agent của nó trong worktree của nó', 'giao lại cho agent của nó trong worktree của nó', 'cắt worktree mới'],
    ['không tự dò thủ phạm bằng tay mà hỏi công cụ', 'hỏi công cụ bằng `kiem-ke-tiep`', 'tự đối chiếu'],
    ['bước 1: tim-thu-pham thì kiểm đúng điểm gộp công cụ nêu rồi hỏi lại', 'lặp cho tới khi công cụ trả `da-co-thu-pham`', 'kiểm một lần'],
    ['bước 2: có số ticket thủ phạm thì ticket đó gây lỗi', 'ticket đó là thủ phạm', 'đoán ticket'],
    ['bước 3: không tìm ra thủ phạm trong nhóm thì chạy bộ kiểm ở đầu nhánh đích để tách lỗi có sẵn', 'chạy bộ kiểm ở ĐẦU NHÁNH ĐÍCH để tách lỗi có sẵn', 'dừng lô'],
    ['quay về nhánh lô sau khi kiểm từng điểm', 'luôn quay về nhánh lô', 'ở lại điểm đó'],
    ['ticket gây lỗi vào luồng sửa lại với loại kiem-dot-gop', '`kiem-dot-gop`', '`test`'],
  ]);
  // Vòng điều phối cũng chặn: nhánh lô đỏ thì không nhận ticket mới.
  const s3 = section(TEXT, 'Bước 3');
  assert.match(item(s3, 5), /nhánh lô đang đỏ[^\n]*KHÔNG nhận ticket mới/);
  // Ba trường hợp của việc truy lỗi đứng đúng thứ tự.
  const blame = item(s5, 4);
  assert.ok(blame.indexOf('1. `tim-thu-pham`') < blame.indexOf('2. `da-co-thu-pham`'));
  assert.ok(blame.indexOf('2. `da-co-thu-pham`') < blame.indexOf('3. `da-co-thu-pham`'));
  // Đoạn tự dò thủ phạm bằng tay (đối chiếu tệp đỏ với từng ticket, lặp qua mọi điểm gộp) không còn.
  assert.doesNotMatch(blame, /Đối chiếu: lấy tệp và test đỏ|dừng ở điểm ĐẦU TIÊN đỏ|diff --name-only "<trước-điểm-gộp>"/);
});

test('loại trượt kiem-dot-gop có trong công cụ, được nêu ở mục đo, ở bước trượt và ở bước truy lỗi; ticket gây lỗi ghi lại dang-chay', () => {
  assert.ok(FAILURE_KIND_NAMES.includes('kiem-dot-gop'));
  assert.ok(section(TEXT, 'Đo thời gian và loại lý do trượt').includes('`kiem-dot-gop`'));
  assert.ok(section(TEXT, 'Bước 6').includes('`kiem-dot-gop`'));
  // Lời dặn cập nhật nhánh ticket theo nhánh lô khi xung đột hoặc kiểm đợt gộp đỏ nay do công cụ sinh (đầu ra dạng sua-lai, canh ở
  // lenh-begin-giao-viec-do-cong-cu-sinh.test.mjs); văn bản chỉ nêu lý do truyền cho loại kiem-dot-gop.
  assert.match(section(TEXT, 'Bước 6'), /Lượt kiểm đầy đủ sau gộp đỏ \(`kiem-dot-gop`\): `--ly-do-truot` chỉ gồm lệnh đỏ và phần lỗi của đầu ra, nguyên văn/);
  const blame = item(section(TEXT, 'Bước 5'), 4);
  assert.match(blame, /ghi lại `--trang-thai dang-chay --nhanh "ticket\/<f>\/<NN>"`/);
  // Ticket hỏng vì kiểm đợt gộp được gỡ khỏi nhánh lô bằng đảo commit gộp, hook vẫn chạy.
  const s6 = section(TEXT, 'Bước 6');
  assert.match(s6, /revert --no-edit "<trước-điểm-gộp>\.\.<điểm-gộp>"` \(gộp tua nhanh\)/);
  assert.match(s6, /lô cũ gộp bằng commit gộp thì `git -C "<worktree-lô>" revert -m 1 --no-edit "<điểm-gộp>"` \(hook vẫn chạy, không bỏ qua\)/);
  assert.match(s6, /dừng lô và báo người dùng rằng nhánh lô đang đỏ/);
});

test('các lệnh git của việc truy lỗi chạy thật: kiểm điểm gộp công cụ nêu rồi quay về nhánh lô, kiểm đầu nhánh đích, đảo commit gộp của ticket hỏng', (t) => {
  const blame = item(section(TEXT, 'Bước 5'), 4);
  const detachCmd = inlineCommand(section(TEXT, 'Thời điểm lượt kiểm đầy đủ'), /checkout --detach "<point>"/).replace('<point>', '<điểm-gộp>');
  const backCmd = inlineCommand(blame, /checkout "lo\/<f>"/);
  const readTargetCmd = inlineCommand(blame, /rev-parse "<đích>"/);
  const detachTargetCmd = inlineCommand(blame, /checkout --detach "<đầu-đích>"/);
  const revertCmd = inlineCommand(section(TEXT, 'Bước 6'), /revert --no-edit "<trước-điểm-gộp>\.\.<điểm-gộp>"/);

  const g = gitSandbox(t);
  const { gop: p1, truoc: b1 } = g.mergedTicket('01', 'one.txt');
  const { gop: p2, truoc: b2 } = g.mergedTicket('02', 'two.txt');
  const { gop: p3, truoc: b3 } = g.mergedTicket('03', 'three.txt');
  const lotHead = () => g.ok(`git -C "${g.lot}" rev-parse HEAD`);
  const lotBranch = () => g.ok(`git -C "${g.lot}" rev-parse --abbrev-ref HEAD`);
  assert.equal(lotHead(), p3);
  assert.equal(b2, p1);
  assert.equal(b3, p2);

  // Tìm thủ phạm: tại điểm gộp của ticket 02 chưa có tệp của ticket 03; xong quay về nhánh lô, đúng đầu cũ.
  g.ok(g.fill(detachCmd, { '<điểm-gộp>': p2 }));
  assert.equal(lotHead(), p2);
  assert.equal(fs.existsSync(path.join(g.lot, 'three.txt')), false, 'tại điểm gộp của 02 chưa có code của 03');
  assert.equal(fs.existsSync(path.join(g.lot, 'two.txt')), true);
  g.ok(g.fill(backCmd));
  assert.equal(lotBranch(), 'lo/feat');
  assert.equal(lotHead(), p3);

  // Không tìm ra thủ phạm trong nhóm: bộ kiểm ở đầu nhánh đích: đọc mã commit nhánh đích, tách HEAD của thư mục lô ra đó (nhánh đích không bị đổi), rồi quay về nhánh lô.
  const targetHead = g.ok(g.fill(readTargetCmd));
  assert.equal(targetHead, g.ok('git rev-parse main'));
  g.ok(g.fill(detachTargetCmd, { '<đầu-đích>': targetHead }));
  assert.equal(lotHead(), targetHead);
  assert.equal(fs.existsSync(path.join(g.lot, 'one.txt')), false, 'ở đầu nhánh đích chưa có code của lô');
  assert.equal(g.ok('git rev-parse main'), targetHead, 'nhánh đích không bị đổi');
  g.ok(g.fill(backCmd));
  assert.equal(lotBranch(), 'lo/feat');
  assert.equal(lotHead(), p3);

  // Ticket 02 hết lượt sửa: đảo commit gộp của nó khỏi nhánh lô, giữ nguyên code của 01 và 03.
  g.ok(g.fill(revertCmd, { '<điểm-gộp>': p2, '<trước-điểm-gộp>': b2 }));
  assert.equal(fs.existsSync(path.join(g.lot, 'two.txt')), false, 'code của ticket hỏng đã được gỡ');
  assert.equal(fs.existsSync(path.join(g.lot, 'one.txt')), true);
  assert.equal(fs.existsSync(path.join(g.lot, 'three.txt')), true);
  assert.equal(g.ok(`git -C "${g.lot}" status --porcelain`), '');
  // Lệnh huỷ đảo của tài liệu có thật và chạy được ngay cả khi không có gì để huỷ (báo lỗi chứ không đổi nhánh).
  const abortCmd = inlineCommand(section(TEXT, 'Bước 6'), /revert --abort/);
  assert.notEqual(g.sh(g.fill(abortCmd)).status, 0);
  assert.equal(lotBranch(), 'lo/feat');
});

// ---------- Tiêu chí 4: lời giao việc về kiểm, kết quả "được kiểm bằng gì", hook không sửa không bỏ qua ----------

// Lời giao việc do công cụ sinh: bảy ý đầu của danh sách tự soạn cũ (có hook commit hay không và hook chạy gì, danh sách hook trống,
// chỉ chạy test liên quan, không chạy riêng lệnh của hook, commit một lần mỗi lượt, lượt kiểm đầy đủ do người điều phối chạy,
// không sửa không bỏ qua hook) nay nằm trong đầu ra thật của lệnh `giao-viec` và được canh ở
// lenh-begin-giao-viec-do-cong-cu-sinh.test.mjs (test "ý cũ về hook và kiểm"). Ở văn bản lệnh còn lại ý cuối: dòng Test đã chạy.
const ASSIGN_CHECK = [
  { label: 'báo cáo có dòng Test đã chạy dùng để ghi được kiểm bằng gì', tests: [/dòng `Test đã chạy: …`/, /ghi ticket được kiểm bằng gì/] },
  { label: 'lời giao việc do công cụ sinh, ghi ra tệp rồi gọi agent bằng lời ngắn cố định', tests: [/Người điều phối KHÔNG tự soạn lời giao việc/, /tuỳ chọn `--ra-tep`/] },
  { label: 'đầu ra có cấu hình hook và lệnh kiểm của hook', tests: [/hook commit và lệnh kiểm của hook/] },
];

test('lời giao việc do công cụ sinh: văn bản lệnh nêu đầu ra có hook commit và lệnh kiểm của hook, báo cáo có dòng Test đã chạy để ghi ticket được kiểm bằng gì; hook không sửa không bỏ qua', () => {
  const s = section(TEXT, 'Lời giao việc do công cụ sinh');
  assertDetects(s, ASSIGN_CHECK, [
    ['báo cáo có dòng Test đã chạy dùng để ghi được kiểm bằng gì', 'ghi ticket được kiểm bằng gì', 'ghi gì cũng được'],
    ['lời giao việc do công cụ sinh, ghi ra tệp rồi gọi agent bằng lời ngắn cố định', 'tuỳ chọn `--ra-tep`', 'tự soạn lại'],
    ['đầu ra có cấu hình hook và lệnh kiểm của hook', 'hook commit và lệnh kiểm của hook', 'cấu hình'],
  ]);
  // Giới hạn cứng của lệnh về hook vẫn còn.
  const g = section(TEXT, 'Giới hạn cứng');
  assert.match(g, /Không bỏ qua hook \(`--no-verify`, biến môi trường tắt hook\) và không sửa hook, kể cả khi gộp/);
});

/** Các lần gọi `tf-lo.mjs" ghi …` (tới hết dòng hoặc dấu backtick) kèm cờ và trạng thái. */
function ghiCalls(text) {
  return [...text.matchAll(/tf-lo\.mjs"\s+ghi([^`\n]*)/g)].map((m) => ({
    line: m[1],
    flags: [...m[1].matchAll(/(?<![\w-])--[a-z][a-z-]*/g)].map((x) => x[0]),
    status: /--trang-thai\s+([a-z-]+)/.exec(m[1])?.[1],
  }));
}

test('kết quả đạt và hỏng ghi ticket được kiểm bằng gì (--kiem-bang), nêu cả hook là bằng chứng kiểm khi repo có hook chạy lệnh test', () => {
  const calls = ghiCalls(TEXT);
  for (const status of ['dat', 'hong']) {
    const c = calls.find((x) => x.status === status);
    assert.ok(c, `không có lệnh ghi ${status}`);
    assert.ok(c.flags.includes('--kiem-bang'), `lệnh ghi ${status} thiếu --kiem-bang`);
    assert.match(c.line, /--kiem-bang "[^"]+"/, `${status}: --kiem-bang phải có giá trị trong dấu nháy`);
  }
  // Lệnh ghi dở dang không cần --kiem-bang.
  for (const c of calls.filter((x) => x.status === 'dang-chay' || x.status === 'bi-chan')) assert.ok(!c.flags.includes('--kiem-bang'), `${c.status} không cần --kiem-bang`);
  const mergeStep = item(section(TEXT, 'Bước 5'), 1);
  for (const re of [
    /`--kiem-bang` nói ticket được kiểm bằng gì/,
    /review độc lập hoặc review cả lô/,
    /test liên quan agent đã chạy/,
    /`repo\.commitHook` bật và `repo\.hookChecks` có lệnh test/,
    /commit của agent thành công qua hook/,
    /lượt kiểm đầy đủ sau gộp sẽ phủ ticket này theo thời điểm của cấu hình/,
  ]) assert.match(mergeStep, re, `bước 5 mục 1 thiếu ${re}`);
  assert.match(section(TEXT, 'Đo thời gian và loại lý do trượt'), /`--kiem-bang`: MỘT dòng nói ticket được kiểm bằng gì/);
  // Hàm kiểm đỏ khi lệnh ghi bỏ --kiem-bang.
  assert.ok(!ghiCalls(TEXT.replaceAll(' --kiem-bang "<được kiểm bằng gì>"', '')).find((x) => x.status === 'dat').flags.includes('--kiem-bang'));
});

test('lệnh ghi đạt của tài liệu chạy được thật và ghi dòng "Được kiểm bằng" (chạy CLI trên ticket tạm)', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-cong-kiem-ghi-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  // Tệp ticket nằm trong thư mục lô: hai lần trượt ghi bằng lệnh ghi-truot của văn bản, rồi lệnh ghi đạt của văn bản.
  const file = path.join(dir, '01-mau.md');
  fs.writeFileSync(file, '# 01: Mẫu\n\n**What to build:** việc\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n- [ ] tiêu chí một\n');
  const cli = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
  const tokenize = (s) => [...s.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
  const truot = /tf-lo\.mjs"\s+(ghi-truot[^`\n]*)/.exec(TEXT)[1];
  for (const [loai, lyDo] of [['review', 'thiếu test'], ['kiem-dot-gop', 'test đỏ sau gộp']]) {
    const t = tokenize(truot.replace('"<lô>"', 'LO').replace('<NN>', '1').replace('<loại>', loai).replace(/"<lý do[^"]*"/, '"X"'));
    t[1] = dir;
    t[t.indexOf('X')] = lyDo;
    const w = spawnSync(process.execPath, [cli, ...t], { encoding: 'utf8', env: cleanEnv() });
    assert.equal(w.status, 0, `${w.stdout}${w.stderr}`);
  }
  const values = {
    '<số lần đã sửa>': '2',
    '<được kiểm bằng gì>': 'review độc lập ĐẠT; test liên quan; commit qua hook; lượt kiểm đầy đủ chạy sau đợt gộp',
  };
  let line = ghiCalls(TEXT).find((c) => c.status === 'dat').line;
  for (const [k, v] of Object.entries(values)) line = line.replaceAll(k, v);
  line = line.replace(/<[^>]+>/g, 'x');
  const args = tokenize(line);
  args[0] = file;
  const r = spawnSync(process.execPath, [cli, 'ghi', ...args], { encoding: 'utf8', env: cleanEnv() });
  assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
  const written = fs.readFileSync(file, 'utf8');
  assert.equal(readExtraMetrics(written).verifiedBy, values['<được kiểm bằng gì>']);
  assert.deepEqual(readMetrics(written).failures, ['review', 'merge-check']);
});
