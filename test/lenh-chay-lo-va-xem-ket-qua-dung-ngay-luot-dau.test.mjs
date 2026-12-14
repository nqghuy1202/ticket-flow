// Lời lệnh chạy lô (commands/begin.md và các tệp tách) và lời lệnh xem kết quả (commands/review.md) theo luồng dừng ngày lượt đầu:
// hai câu hỏi một lần (môi trường thử trống, nhánh lô sau nhánh đích), kiểm khi nộp đỏ là lần trượt loại test, kế hoạch lệch là ticket cần người,
// luồng sửa ghi chú sau review đạt, kiểm đầy đủ theo thời điểm của cấu hình bằng lệnh hỏi việc kiểm kế tiếp, lô xanh chỉ khi công cụ chấp nhận,
// vòng tự thử chỉ thử kịch bản của ticket trong lô, mục tiêu 180 giây, các số đo mới của lệnh xem kết quả.
// Hành vi của công cụ được kiểm bằng cách chạy chính các lệnh trích từ lời lệnh trên lô và repo git tạm (giờ cố định, không mạng);
// câu chữ chỉ được dò ở những tiêu chí nói về chính lời lệnh.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { readMainWithSplits, readSplit } from '../lib/check/tep-tach.mjs';
import { DEFAULTS } from '../lib/config/index.mjs';
import { MARKS_FILE } from '../lib/tickets/index.mjs';

const ctx = createContext(PACKAGE_ROOT);
const body = (file) => {
  const fm = parseFrontmatter(ctx.read(file));
  assert.ok(fm.ok, fm.error);
  return fm.body;
};
const BEGIN = readMainWithSplits(ctx);
const REVIEW = body('commands/review.md');
const SETUP = body('commands/setup.md');
const SPLIT = readSplit(ctx);
const ALL_COMMAND_TEXTS = [BEGIN, REVIEW, ...Object.values(SPLIT)];

const R = 'node "${CLAUDE_PLUGIN_ROOT}/bin/';
const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

/** Phần thân từ tiêu đề `## <đầu>` tới tiêu đề `## ` kế tiếp. */
function section(text, heading) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Mục đánh số `n. ` ở cột đầu của một phần. */
function item(text, n) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`${n}. `));
  assert.ok(start !== -1, `thiếu mục ${n}`);
  const end = lines.findIndex((l, i) => i > start && /^\d+\. /.test(l));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Mọi lệnh công cụ (trong khối ``` hay giữa hai dấu backtick) của văn bản, mỗi lệnh một dòng, không trùng. */
function toolCommands(text) {
  const all = [...text.matchAll(/(?:```[^\n]*\n([\s\S]*?)```|`(node "\$\{CLAUDE_PLUGIN_ROOT\}[^`]*)`)/g)]
    .flatMap((m) => (m[1] ?? m[2]).split('\n'))
    .map((l) => l.trim())
    .filter((l) => l.startsWith(R) && /\.mjs" \S/.test(l));
  return [...new Set(all)];
}

/** Đúng một lệnh của văn bản có lệnh-con `sub` (và khớp `also` nếu có). */
function commandOf(text, sub, also = /./) {
  const found = toolCommands(text).filter((c) => c.includes(`tf-lo.mjs" ${sub} `) && also.test(c));
  assert.equal(found.length, 1, `mong đúng một lệnh ${sub} ${also}, được ${found.length}`);
  return found[0];
}

/** Chạy một lệnh của văn bản (đã thay chỗ giữ chỗ) bằng shell, ở thư mục tạm. */
function sh(command, values, cwd) {
  let out = command.replaceAll('${CLAUDE_PLUGIN_ROOT}', PACKAGE_ROOT);
  for (const [k, v] of Object.entries(values)) out = out.replaceAll(k, v);
  assert.doesNotMatch(out, /<[^>\n]+>/, `còn chỗ giữ chỗ chưa thay trong: ${out}`);
  const r = spawnSync('sh', ['-c', out], { cwd, env: cleanEnv(), encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

const TICKET = (n, extra = '') =>
  `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n${extra}\n- [ ] một tiêu chí\n`;
const SCENARIO = '## Kịch bản thử\n\n### Xem trang chủ\n1. Mở trang chủ\n**Kết quả mong đợi:** Thấy chân trang\n';

/** Repo git tạm: nhánh main, nhánh lô lo/feat, cấu hình, và lô `.scratch/feat/issues`. */
function makeRepo(t, { scenario = false, target = '' } = {}) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-dung-ngay-')));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync('git', ['-C', repo, ...args], {
      env: { ...cleanEnv(), GIT_CONFIG_GLOBAL: path.join(repo, 'khong-co'), GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.invalid' },
      encoding: 'utf8',
    }).trim();
  git('init', '-q', '-b', 'main');
  fs.mkdirSync(path.join(repo, '.claude'));
  fs.writeFileSync(path.join(repo, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', testCommand: '', testEnv: { target, login: target ? 'tu-dang-nhap' : '', allowWrite: false } }));
  const lot = path.join(repo, '.scratch', 'feat', 'issues');
  fs.mkdirSync(lot, { recursive: true });
  fs.writeFileSync(path.join(lot, '01-viec.md'), TICKET('01', scenario ? SCENARIO : ''));
  fs.writeFileSync(path.join(repo, '.gitignore'), '.scratch/\n');
  git('add', '.gitignore', '.claude');
  git('commit', '-q', '-m', 'init');
  git('branch', 'lo/feat', 'main');
  const commitOnTarget = (name) => {
    fs.writeFileSync(path.join(repo, name), `${name}\n`);
    git('add', name);
    git('commit', '-q', '-m', name);
  };
  return { repo, lot, git, commitOnTarget, values: { '<lô>': lot, '<gốc>': repo, '<NN>': '01' } };
}

// ---------- Tiêu chí 1: hai câu hỏi một lần, mỗi câu gọi đúng lệnh con, không hỏi lại ----------

test('bước 2 mục 6 của lời lệnh chạy lô có hai câu hỏi một lần trước khi giao ticket đầu tiên và nói rõ không hỏi lại', () => {
  const s2 = section(BEGIN, 'Bước 2');
  const q = item(s2, 6);
  assert.match(q, /TRƯỚC khi giao ticket đầu tiên/);
  assert.match(q, /Mỗi câu hỏi tối đa một lần cho cả lô; có câu trả lời rồi thì không hỏi lại/);
  assert.match(q, /hoi-moi-truong-thu/);
  assert.match(q, /ghi-tra-loi-moi-truong-thu/);
  assert.match(q, /`ask` là `false`[^\n]*không hỏi, không nói gì/);
  assert.match(q, /`staleLot` của đầu ra `bat-dau-phien`/);
  assert.match(q, /số commit `behind` bằng 0[^\n]*không nói gì và không hỏi/);
  assert.match(q, /hỏi MỘT lần có gộp nhánh đích vào nhánh lô trước không/);
  assert.match(q, /chạy MỘT lượt kiểm đầy đủ trước khi giao ticket/);
  // Câu hỏi đứng trước vòng điều phối giao ticket.
  assert.ok(BEGIN.indexOf('6. Hai câu hỏi một lần') < BEGIN.indexOf('## Bước 3:'));
});

test('lệnh hỏi môi trường thử của lời lệnh: lô có kịch bản mà môi trường thử trống thì cần hỏi; ghi câu trả lời xong thì không hỏi lại', (t) => {
  const env = makeRepo(t, { scenario: true });
  const ask = commandOf(BEGIN, 'hoi-moi-truong-thu');
  const answer = commandOf(BEGIN, 'ghi-tra-loi-moi-truong-thu');
  const first = JSON.parse(sh(ask, env.values, env.repo).out);
  assert.equal(first.ask, true, 'môi trường thử trống và lô có kịch bản: cần hỏi');
  assert.ok(typeof first.reason === 'string' && first.reason.length > 0);
  const written = sh(answer, { ...env.values, '<câu-trả-lời>': 'chay-tiep' }, env.repo);
  assert.equal(written.code, 0, written.err);
  assert.equal(JSON.parse(fs.readFileSync(path.join(env.lot, MARKS_FILE), 'utf8')).testEnvAnswer, 'chay-tiep');
  const second = JSON.parse(sh(ask, env.values, env.repo).out);
  assert.equal(second.ask, false, 'đã có câu trả lời thì không hỏi lại');
  // Hai giá trị câu trả lời lời lệnh nêu đều là giá trị công cụ nhận; giá trị khác bị từ chối.
  const q = item(section(BEGIN, 'Bước 2'), 6);
  for (const v of ['chay-tiep', 'dung-khai']) assert.ok(q.includes(`\`${v}\``), `lời lệnh thiếu giá trị ${v}`);
  assert.equal(sh(answer, { ...env.values, '<câu-trả-lời>': 'khong-biet' }, env.repo).code, 2);
});

test('lệnh hỏi môi trường thử của lời lệnh: không có kịch bản thử hoặc đã khai môi trường thử thì không hỏi', (t) => {
  const ask = commandOf(BEGIN, 'hoi-moi-truong-thu');
  const noScenario = makeRepo(t, { scenario: false });
  assert.equal(JSON.parse(sh(ask, noScenario.values, noScenario.repo).out).ask, false);
  const declared = makeRepo(t, { scenario: true, target: 'http://localhost:3000' });
  assert.equal(JSON.parse(sh(ask, declared.values, declared.repo).out).ask, false);
});

test('lệnh bắt đầu phiên của lời lệnh báo nhánh lô sau nhánh đích bao nhiêu commit: có cờ cần hỏi khi lớn hơn 0, không có cờ khi bằng 0', (t) => {
  const start = commandOf(BEGIN, 'bat-dau-phien');
  assert.match(start, /--repo "<gốc>" --json/);
  const stale = (env) => {
    const first = sh(start, env.values, env.repo);
    assert.equal(first.code, 0, first.err);
    assert.equal(JSON.parse(first.out).staleLot, undefined, 'lần đầu chạy lô không có số commit');
    const again = sh(start, env.values, env.repo);
    assert.equal(again.code, 0, again.err);
    return JSON.parse(again.out).staleLot;
  };
  const behind = makeRepo(t);
  behind.commitOnTarget('a.txt');
  behind.commitOnTarget('b.txt');
  assert.deepEqual(stale(behind), { computed: true, lotBranch: 'lo/feat', targetBranch: 'main', ask: true, behind: 2 });
  const level = makeRepo(t);
  assert.deepEqual(stale(level), { computed: true, lotBranch: 'lo/feat', targetBranch: 'main', ask: false, behind: 0 });
  // Các khoá lời lệnh nêu có thật trong đầu ra.
  const begin2 = item(section(BEGIN, 'Bước 2'), 6);
  for (const key of ['staleLot', 'behind', 'ask']) assert.ok(`${begin2}${section(BEGIN, 'Số đo của lô, chờ, tạm dừng và phát hiện treo')}`.includes(`\`${key}\``), `lời lệnh thiếu khoá ${key}`);
});

// ---------- Tiêu chí 2: nộp ticket, kế hoạch lệch, luồng sửa ghi chú ----------

test('lời lệnh: kiểm khi nộp đỏ là một lần trượt loại test, kế hoạch lệch là ticket cần người không tự sửa kế hoạch', () => {
  const s4 = section(BEGIN, 'Bước 4');
  assert.match(s4, /`kiem-khi-nop-do` \(thoát 8\)[^\n]*một lần trượt loại `test`, vào luồng sửa lại \(bước 6\)/);
  assert.match(s4, /--chi-kiem[^\n]*`kiem-khi-nop-do`[^\n]*`test`/);
  const s6 = section(BEGIN, 'Bước 6');
  assert.match(s6, /test đỏ ngoài lượt kiểm đầy đủ, kể cả kết quả kiểm khi nộp đỏ \(`test`\)/);
  assert.match(s6, /Kiểm khi nộp đỏ \(`test`\): `--ly-do-truot` là nguyên văn đầu ra của lệnh nộp ticket/);
  const intake = item(section(BEGIN, 'Bước 3'), 5);
  assert.match(intake, /Thoát 3: ticket lệch code \(sự kiện đã kiểm hay kế hoạch thực hiện của ticket không khớp code[^\n]*can-nguoi/);
  assert.match(intake, /Kế hoạch lệch code thì ticket thành cần người như ca sự kiện lệch/);
  assert.match(intake, /báo chủ dự án đúng các dòng lệch, không tự sửa kế hoạch/);
});

test('lời lệnh: sau review đạt, ghi chú sửa ngay mở chặng sửa ghi chú, giao dạng sửa ghi chú, nộp lại, không gọi lại review, không ghi lần trượt; ghi chú để sau ghi bằng công cụ', () => {
  const pass = BEGIN.split('\n').find((l) => l.startsWith('     - `KẾT LUẬN: ĐẠT`'));
  assert.ok(pass, 'thiếu nhánh KẾT LUẬN: ĐẠT');
  const s5 = item(section(BEGIN, 'Bước 5'), 2);
  const after = s5.slice(s5.indexOf('`KẾT LUẬN: ĐẠT`'), s5.indexOf('`TRƯỢT`: trượt loại'));
  assert.match(after, /"Ghi chú sửa ngay" khác "không có": mở chặng sửa ghi chú, gửi lời giao việc dạng sửa ghi chú cho agent thực hiện của ticket/);
  assert.match(after, /`--chang sua-ghi-chu`/);
  assert.match(after, /dạng `sua-ghi-chu`/);
  assert.match(after, /rồi nộp lại bằng `nop-ticket` \(bước 4, qua kiểm khi nộp/);
  assert.match(after, /KHÔNG gọi lại agent review và KHÔNG ghi lần trượt/);
  assert.match(after, /"Ghi chú để sau" khác "không có": ghi bằng công cụ/);
  assert.match(after, /ghi-chu-sau/);
  // Chặng và dạng lời giao việc có trong phần đo thời gian và phần lời giao việc.
  assert.match(section(BEGIN, 'Đo thời gian và loại lý do trượt'), /`sua-ghi-chu`: mọi lần sửa ghi chú sau review đạt/);
  assert.match(section(BEGIN, 'Lời giao việc do công cụ sinh'), /Dạng `sua-ghi-chu`, cho lượt sửa các "Ghi chú sửa ngay"/);
  assert.match(section(BEGIN, 'Bước 6'), /Lượt sửa ghi chú sau review đạt \(bước 5 mục 2\) không là lần trượt, không ghi `ghi-truot`/);
});

test('lệnh ghi ghi chú để sau và chặng sửa ghi chú của lời lệnh chạy thật: ghi chú vào danh sách tổng hợp, chặng sửa ghi chú có số giây, không ghi lần trượt', (t) => {
  const env = makeRepo(t);
  const note = commandOf(BEGIN, 'ghi-chu-sau');
  const w = sh(note, { ...env.values, '<ghi chú để sau, một dòng>': 'đặt tên lại hàm cho rõ' }, env.repo);
  assert.equal(w.code, 0, w.err);
  // Chặng sửa ghi chú: lệnh mở và đóng chung của lời lệnh với tên chặng riêng, giờ cố định.
  const open = commandOf(BEGIN, 'mo-chang');
  const close = commandOf(BEGIN, 'dong-chang');
  assert.equal(sh(`${open} --gio 1000`, { ...env.values, '<chặng>': 'sua-ghi-chu' }, env.repo).code, 0);
  assert.equal(sh(`${close} --gio 1070`, { ...env.values, '<chặng>': 'sua-ghi-chu' }, env.repo).code, 0);
  const seconds = JSON.parse(sh(commandOf(BEGIN, 'giay-chang'), env.values, env.repo).out);
  assert.equal(seconds.phases.notes.seconds, 70, 'chặng sửa ghi chú được đo riêng');
  assert.equal(seconds.failures, null, 'sửa ghi chú không là lần trượt');
  const sum = JSON.parse(sh(commandOf(BEGIN, 'tong-hop'), env.values, env.repo).out);
  assert.deepEqual(sum.notes, [{ ticket: 1, note: 'đặt tên lại hàm cho rõ' }]);
});

test('lệnh giao việc dạng sửa ghi chú của lời lệnh in lời giao việc có ghi chú nguyên văn, dạng khác truyền ghi chú thì bị từ chối', (t) => {
  const env = makeRepo(t);
  const command = commandOf(BEGIN, 'giao-viec', /--dang sua-ghi-chu/);
  const values = { ...env.values, '<tệp>': '01-viec.md', '<worktree>': path.join(os.tmpdir(), 'wt-khong-co'), '<f>': 'feat', '<ghi chú sửa ngay>': 'đổi tên biến cho rõ nghĩa' };
  const r = sh(command.replace('"<lô>/<tệp>"', `"${path.join(env.lot, '01-viec.md')}"`), values, env.repo);
  assert.equal(r.code, 0, r.err);
  // Lệnh của lời lệnh ghi lời giao vào tệp (`--ra-tep`) và chỉ in đường dẫn tệp: đọc nội dung từ tệp đó.
  assert.match(command, / --ra-tep$/);
  const written = /^Lời giao đã ghi vào tệp: (.+)$/m.exec(r.out);
  assert.ok(written, r.out);
  const assignment = fs.readFileSync(written[1].trim(), 'utf8');
  assert.ok(assignment.startsWith('# Lời giao việc cho lượt sửa ghi chú'));
  assert.ok(assignment.includes('đổi tên biến cho rõ nghĩa'));
  const wrongForm = sh(command.replace('--dang sua-ghi-chu', '--dang thuc-hien').replace('"<lô>/<tệp>"', `"${path.join(env.lot, '01-viec.md')}"`), values, env.repo);
  assert.equal(wrongForm.code, 2);
});

// ---------- Tiêu chí 3: kiểm đầy đủ theo thời điểm của cấu hình, thủ phạm, lô xanh ----------

test('lời lệnh: kiểm đầy đủ theo thời điểm của cấu hình bằng lệnh hỏi việc kiểm kế tiếp, chạy nền qua hàng đợi, xử lý thủ phạm và ca không tìm ra thủ phạm, điều kiện ghi lô xanh', () => {
  const mode = section(BEGIN, 'Thời điểm lượt kiểm đầy đủ');
  assert.match(mode, /Lượt kiểm đầy đủ chạy theo thời điểm của cấu hình \(`fullCheckTiming`/);
  assert.match(mode, /sau MỖI lần một ticket gộp xong/);
  assert.match(mode, /hỏi công cụ việc kiểm kế tiếp bằng `kiem-ke-tiep`/);
  assert.match(mode, /chạy nền qua hàng đợi lệnh nặng[^\n]*không chặn ticket khác/);
  assert.match(mode, /ghi bắt đầu và kết thúc kèm điểm kiểm và danh sách ticket/);
  assert.match(mode, /`da-co-thu-pham` với `culprit` là số ticket: ticket đó là thủ phạm, vào luồng sửa lại với loại trượt `kiem-dot-gop`/);
  assert.match(mode, /`culprit` là `null` \("không tìm ra thủ phạm trong nhóm"\): kiểm đầu nhánh đích để tách lỗi có sẵn/);
  const s5 = section(BEGIN, 'Bước 5');
  assert.match(item(s5, 4), /KHÔNG tự dò thủ phạm bằng tay/);
  const green = item(s5, 5);
  assert.match(green, /chỉ ghi khi công cụ chấp nhận/i);
  assert.match(green, /Công cụ từ chối[^\n]*thì không ghi mốc: chạy lượt kiểm cho các ticket còn thiếu/);
  assert.match(green, /Trạng thái cuối của nhánh lô đã được lượt kiểm xanh phủ thì không chạy thêm lượt cuối lô/);
  // Câu cũ nói lượt kiểm đầy đủ luôn chỉ chạy một lần ở cuối lô và đoạn tự dò thủ phạm bằng tay không còn.
  for (const text of [BEGIN, ...Object.values(SPLIT)]) {
    assert.doesNotMatch(text, /Chỉ còn MỘT lượt kiểm đầy đủ|luôn chạy một lần cuối lô|Chỉ chạy lượt này một lần ở cuối lô|không còn tác dụng|dò theo điểm gộp trên MỌI điểm gộp|1\. Đối chiếu: lấy tệp và test đỏ/);
  }
});

test('các việc kiểm kế tiếp lời lệnh nêu (khong-co-gi, kiem-nhom, tim-thu-pham, da-co-thu-pham) đúng là các kết quả thật của lệnh hỏi, kể cả thủ phạm null', (t) => {
  const ask = commandOf(BEGIN, 'kiem-ke-tiep');
  const named = new Set([...section(BEGIN, 'Thời điểm lượt kiểm đầy đủ').matchAll(/^- `([a-z-]+)`/gm)].map((m) => m[1]));
  assert.deepEqual([...named].sort(), ['da-co-thu-pham', 'khong-co-gi', 'kiem-nhom', 'tim-thu-pham']);
  const observe = (marks, timing = 'moi-dot') => {
    const env = makeRepo(t);
    fs.writeFileSync(path.join(env.repo, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', testCommand: '', fullCheckTiming: timing }));
    fs.writeFileSync(path.join(env.lot, MARKS_FILE), JSON.stringify({ fullChecks: [], ...marks }));
    const r = sh(ask, env.values, env.repo);
    assert.equal(r.code, 0, r.err);
    return JSON.parse(r.out);
  };
  const m = (ticket) => ({ ticket, commit: `c${ticket}` });
  const check = (result, tickets, merged, commit) => ({ seconds: 5, result, tickets, merged, commit });
  assert.equal(observe({}).kind, 'khong-co-gi');
  assert.equal(observe({ merges: [m(2), m(3)] }).kind, 'kiem-nhom');
  const red = observe({ merges: [m(2), m(3)], fullChecks: [check('do', [2, 3], 2, 'c3')] });
  assert.equal(red.kind, 'tim-thu-pham');
  assert.equal(red.point, 'c2', 'kiểm đúng điểm gộp công cụ nêu');
  const culprit = observe({ merges: [m(2), m(3)], fullChecks: [check('do', [2, 3], 2, 'c3'), check('xanh', [2], 1, 'c2')] });
  assert.equal(culprit.kind, 'da-co-thu-pham');
  assert.equal(culprit.culprit, 3);
  const none = observe({ merges: [m(2), m(3)], fullChecks: [check('do', [2, 3], 2, 'c3'), check('xanh', [2], 1, 'c2'), check('xanh', [3], 2, 'c3')] });
  assert.equal(none.kind, 'da-co-thu-pham');
  assert.equal(none.culprit, null, 'không tìm ra thủ phạm trong nhóm');
  // Thời điểm cuối lô: còn ticket chưa gộp thì chưa có gì để kiểm. Cấu hình hiện giá trị mặc định moi-dot nên lời lệnh nêu cả hai giá trị.
  assert.equal(DEFAULTS.fullCheckTiming, 'moi-dot');
  const timing = section(BEGIN, 'Thời điểm lượt kiểm đầy đủ');
  for (const v of ['moi-dot', 'cuoi-lo']) assert.ok(timing.includes(`\`${v}\``), `lời lệnh thiếu thời điểm ${v}`);
});

test('lệnh ghi lô xanh của lời lệnh bị công cụ từ chối khi còn ticket đã gộp chưa nằm trong lượt kiểm xanh, và được chấp nhận khi đã phủ', (t) => {
  const green = commandOf(BEGIN, 'lo-xanh');
  const env = makeRepo(t);
  const marks = (fullChecks) => fs.writeFileSync(path.join(env.lot, MARKS_FILE), JSON.stringify({ startedAt: 100, merges: [{ ticket: 2, commit: 'c2' }, { ticket: 3, commit: 'c3' }], fullChecks }));
  marks([{ seconds: 5, result: 'xanh', tickets: [2], merged: 1, commit: 'c2' }]);
  const refused = sh(`${green} --gio 200`, env.values, env.repo);
  assert.equal(refused.code, 2);
  assert.match(refused.err, /chưa nằm trong lượt kiểm xanh nào: 3/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(env.lot, MARKS_FILE), 'utf8')).greenAt, undefined, 'bị từ chối thì không ghi mốc');
  marks([{ seconds: 5, result: 'xanh', tickets: [2, 3], merged: 2, commit: 'c3' }]);
  const accepted = sh(`${green} --gio 200`, env.values, env.repo);
  assert.equal(accepted.code, 0, accepted.err);
  assert.equal(JSON.parse(fs.readFileSync(path.join(env.lot, MARKS_FILE), 'utf8')).greenAt, 200);
});

test('lệnh bắt đầu và kết thúc kiểm của lời lệnh lưu điểm kiểm và ticket phủ, nên lượt xanh phủ ticket đó mới cho ghi lô xanh', (t) => {
  const env = makeRepo(t);
  fs.writeFileSync(path.join(env.lot, MARKS_FILE), JSON.stringify({ startedAt: 100, merges: [{ ticket: 1, commit: 'c1' }], fullChecks: [] }));
  const values = { ...env.values, '<mã-commit>': 'c1', '<số,số>': '1', '<xanh|do>': 'xanh' };
  assert.equal(sh(`${commandOf(BEGIN, 'bat-dau-kiem')} --gio 300`, values, env.repo).code, 0);
  assert.equal(sh(`${commandOf(BEGIN, 'ket-thuc-kiem')} --gio 360`, values, env.repo).code, 0);
  const saved = JSON.parse(fs.readFileSync(path.join(env.lot, MARKS_FILE), 'utf8')).fullChecks;
  assert.deepEqual(saved, [{ seconds: 60, result: 'xanh', commit: 'c1', tickets: [1], merged: 1 }]);
  assert.equal(sh(`${commandOf(BEGIN, 'lo-xanh')} --gio 400`, values, env.repo).code, 0);
});

// ---------- Tiêu chí 4: mọi lệnh con nhắc trong lời lệnh đều có thật ----------

test('mọi lệnh con của tf-lo và tf-config nhắc trong lời lệnh chạy lô, lời lệnh xem kết quả và các tệp tách được công cụ nhận (không có lỗi "lệnh con không có")', () => {
  const subs = new Set();
  const configSubs = new Set();
  for (const text of ALL_COMMAND_TEXTS) {
    for (const m of text.matchAll(/tf-lo\.mjs"\s+([a-z][a-z-]*)/g)) subs.add(m[1]);
    for (const m of text.matchAll(/tf-config\.mjs"\s+([a-z][a-z-]*)/g)) configSubs.add(m[1]);
  }
  assert.ok(subs.size >= 30, `trích được quá ít lệnh con: ${subs.size}`);
  for (const need of ['kiem-ke-tiep', 'hoi-moi-truong-thu', 'ghi-tra-loi-moi-truong-thu', 'ghi-chu-sau', 'bat-dau-phien', 'bat-dau-kiem', 'ket-thuc-kiem', 'lo-xanh', 'tong-hop', 'giay-chang', 'bao-cao-thu', 'kich-ban', 'ghi-thu', 'giao-viec']) {
    assert.ok(subs.has(need), `lời lệnh không nhắc ${need}`);
  }
  const callTfLo = (sub) => spawnSync(process.execPath, [CLI, sub], { cwd: os.tmpdir(), env: cleanEnv(), encoding: 'utf8' });
  for (const sub of subs) {
    const r = callTfLo(sub);
    assert.doesNotMatch(`${r.stdout}${r.stderr}`, /Lệnh-con không có/, `tf-lo không có lệnh con "${sub}" mà lời lệnh nhắc`);
  }
  for (const sub of configSubs) {
    const r = spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-config.mjs'), sub], { cwd: os.tmpdir(), env: cleanEnv(), encoding: 'utf8' });
    assert.doesNotMatch(`${r.stdout}${r.stderr}`, /Lệnh-con không có|không có lệnh-con|Dùng: /, `tf-config không có lệnh con "${sub}"`);
  }
  // Phép thử có răng: tên lệnh con bịa thì công cụ báo đúng lỗi đó.
  assert.match(callTfLo('kiem-ke-tiepp').stderr, /Lệnh-con không có: kiem-ke-tiepp/);
});

// ---------- Tiêu chí 5: lệnh xem kết quả, vòng tự thử, mục tiêu 180 giây ----------

test('lời lệnh xem kết quả nêu các số đo mới: ticket sửa theo nguồn, giây làm lại, hook so với mục tiêu, ghi chú đáng thành ticket, lượt kiểm sau gộp kèm ticket phủ', () => {
  const rework = REVIEW.split('\n').filter((l) => l.startsWith('- `rework`'))[0];
  assert.ok(rework, 'thiếu mô tả khoá rework');
  for (const re of [/`fixCount`/, /`agentCount`/, /`bySource`/, /`reworkSeconds`/, /`reworkRate`/, /`medianPerCommit`/, /`overTarget`/, /`suggestLightGate`/, /mặc định 180 giây và con số này gồm cả thực hiện và review/]) assert.match(rework, re);
  const batch = REVIEW.slice(REVIEW.indexOf('**Số đo làm lại**'), REVIEW.indexOf('**Số đo lượt của lô**'));
  assert.match(batch, /\*\*ticket sửa theo nguồn\*\*/);
  assert.match(batch, /\*\*giây làm lại\*\* \(`reworkSeconds`\) kèm \*\*tỉ lệ\*\*/);
  assert.match(batch, /\*\*hook so với mục tiêu\*\*[^\n]*gợi ý bật cổng commit nhẹ/);
  assert.match(batch, /\*\*Ghi chú đáng thành ticket\*\* \(khoá `notes`\)/);
  assert.match(batch, /ticket đó khai nguồn sửa là ghi chú review/);
  assert.match(REVIEW, /\*\*các lượt kiểm sau gộp\*\*[^\n]*`marks\.fullChecks`[^\n]*các ticket lượt đó phủ \(`tickets`\)/);
  assert.match(REVIEW, /\| Số \| Thực hiện \| Test \| Review \| Gộp \| Sửa lại \| Sửa ghi chú \| Tổng \|/);
  // Lệnh xem kết quả vẫn chỉ đọc: không có lệnh ghi nào của công cụ trong lời lệnh.
  const writers = ['ghi-chu-sau', 'ghi-truot', 'bat-dau-kiem', 'ket-thuc-kiem', 'lo-xanh', 'ghi-thu', 'ghi-luot'];
  for (const sub of writers) assert.ok(!REVIEW.includes(`tf-lo.mjs" ${sub} `), `lời lệnh xem kết quả gọi lệnh ghi ${sub}`);
});

test('các khoá số đo mới mà lời lệnh xem kết quả nêu có thật trong đầu ra của tong-hop trên lô tạm', (t) => {
  const env = makeRepo(t);
  fs.writeFileSync(
    path.join(env.lot, '01-viec.md'),
    `${TICKET('01').replace('ready-for-agent', 'dat').replace('- [ ]', '- [x]')}\n## Kết quả\n\n- Trạng thái: dat\n- Thời gian (giây): thực hiện 50, sửa lại 20, tổng 70\n`,
  );
  fs.writeFileSync(path.join(env.lot, MARKS_FILE), JSON.stringify({ startedAt: 100, merges: [{ ticket: 1, commit: 'c1' }], fullChecks: [{ seconds: 9, result: 'xanh', tickets: [1], merged: 1, commit: 'c1' }] }));
  const note = commandOf(BEGIN, 'ghi-chu-sau');
  assert.equal(sh(note, { ...env.values, '<ghi chú để sau, một dòng>': 'đổi tên hàm' }, env.repo).code, 0);
  const out = JSON.parse(sh(commandOf(BEGIN, 'tong-hop'), env.values, env.repo).out);
  for (const key of ['agentCount', 'fixCount', 'bySource', 'workSeconds', 'reworkSeconds', 'reworkRate', 'hook', 'reviewSharePerTicket', 'ticketsOver']) assert.ok(key in out.rework, `rework thiếu ${key}`);
  for (const key of ['count', 'medianPerCommit', 'targetSeconds', 'overTarget', 'suggestLightGate']) assert.ok(key in out.rework.hook, `rework.hook thiếu ${key}`);
  assert.deepEqual(Object.keys(out.rework.bySource), ['vong-thu', 'ghi-chu-review', 'nguoi-dung-bao', 'nhanh-lo-cu']);
  assert.equal(out.rework.hook.targetSeconds, 180, 'mục tiêu thời gian ticket mặc định 180 giây');
  assert.deepEqual(out.notes, [{ ticket: 1, note: 'đổi tên hàm' }]);
  assert.deepEqual(out.marks.fullChecks, [{ seconds: 9, result: 'xanh', tickets: [1], merged: 1, commit: 'c1' }]);
});

test('lời vòng tự thử nêu chỉ chạy kịch bản lấy từ ticket của lô, không thử tính năng khác', () => {
  const vong = SPLIT.vongTuThu;
  assert.match(vong, /Vòng này CHỈ chạy kịch bản lấy từ ticket của lô/);
  assert.match(vong, /không thử tính năng khác, không tự nghĩ thêm kịch bản/);
  assert.match(vong, /Lượt gần nhất phải phủ mọi ticket đã gộp/);
});

test('mọi chỗ nhắc mục tiêu thời gian ticket dùng mặc định 180 giây và nói con số gồm thực hiện và review; công cụ thật dùng cùng mặc định', () => {
  assert.equal(DEFAULTS.ticketTargetSeconds, 180);
  const mentions = (text) => [...text.matchAll(/`ticketTargetSeconds`[^\n.;)]*?mặc định (\d+) giây/g)].map((m) => Number(m[1]));
  for (const [name, text] of [['begin', BEGIN], ['setup', SETUP]]) {
    const found = mentions(text);
    assert.ok(found.length >= 1, `${name} không nhắc mục tiêu thời gian ticket`);
    for (const seconds of found) assert.equal(seconds, 180, `${name} còn mặc định ${seconds} giây`);
  }
  assert.match(BEGIN, /`ticketTargetSeconds`, mặc định 180 giây, con số này gồm cả thực hiện và review/);
  assert.match(BEGIN, /`ticketTargetSeconds`, mặc định 180 giây, gồm cả thực hiện và review\) chỉ để soi/);
  assert.match(SETUP, /`ticketTargetSeconds`, mặc định 180 giây, gồm cả thực hiện và review/);
  assert.match(REVIEW, /mặc định 180 giây và con số này gồm cả thực hiện và review/);
});
