// Hướng dẫn và phần giới thiệu cho lô "chính xác và tự thử" (phiên bản 0.4.0; số phiên bản hiện hành là 0.5.0 từ lô "rút ngắn thời gian lô B"):
// - hướng dẫn có mục cho từng phần mới (loại việc và mục mới của ticket, luật test chứng minh hành vi, lời giao việc do công cụ sinh,
//   môi trường thử và giới hạn ticket sửa, vòng tự thử và báo cáo thử, ba loại ticket cần người); nội dung mỗi mục được đối chiếu với
//   công cụ và văn bản lệnh/agent/skill thật, không chỉ dò chữ;
// - MỌI lệnh mẫu của công cụ (`tf-lo.mjs`, `tf-config.mjs`) trong khối ```sh của hướng dẫn được lấy ra từ chính văn bản, thay chỗ giữ chỗ
//   bằng giá trị của lô tạm, rồi chạy thật như tiến trình con; lệnh nào không chạy được thì test đỏ;
// - hướng dẫn nêu hai điều gói không làm (dựng môi trường thử, đổi hook commit) và công cụ thật không làm chúng;
// - số phiên bản là 0.6.0 ở mọi nơi khai phiên bản và các nơi khớp nhau.
// Dữ liệu cố định, không mạng, không thời gian thực.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext } from '../lib/check/index.mjs';
import { SPLIT_SCENARIOS } from '../lib/check/tep-tach.mjs';
import { DEFAULTS } from '../lib/config/index.mjs';
import { BATCH_ERROR_CODES } from '../lib/tickets/batch.mjs';
import { formatConstraints, writingConstraints } from '../lib/tickets/rang-buoc.mjs';
import { TICKET_KINDS, normalizeKind } from '../lib/tickets/ticket.mjs';

const ctx = createContext(PACKAGE_ROOT);
const read = (f) => ctx.read(f);
// Lời chính của lệnh chạy lô cộng bốn tệp tách của nó: các ý của hướng dẫn được đối chiếu với cả lời chính lẫn nội dung đã tách.
const readBegin = () => [read('commands/begin.md'), ...SPLIT_SCENARIOS.map((s) => read(s.file))].join('\n');
const guide = read('docs/huong-dan.md');
const readme = read('README.md');
const EXPECTED_VERSION = '0.10.0';

/** Phần thân từ tiêu đề `## <đầu>` tới tiêu đề `## ` kế tiếp (không tính dòng trong khối code). */
function section(text, heading) {
  const lines = text.split('\n');
  let fenced = false;
  const isHeading = lines.map((l) => {
    if (l.startsWith('```')) fenced = !fenced;
    return !fenced && l.startsWith('## ');
  });
  const start = lines.findIndex((l, i) => isHeading[i] && l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = isHeading.findIndex((h, i) => i > start && h);
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Nội dung các khối mã ```<lang> của văn bản. */
function fenced(text, lang) {
  return [...text.matchAll(new RegExp(`^( *)\`\`\`${lang}\\n([\\s\\S]*?)\\n\\1\`\`\`$`, 'gm'))].map((m) => m[2]);
}

const H = {
  kind: 'Loại việc và các mục mới của ticket',
  proof: 'Luật test chứng minh hành vi',
  assignment: 'Lời giao việc do công cụ sinh',
  testEnv: 'Môi trường thử và giới hạn ticket sửa',
  round: 'Vòng tự thử cuối lô và báo cáo thử',
  human: 'Ba loại ticket cần người',
  limits: 'Yêu cầu và những việc gói không làm',
};

// ---------- Hạ tầng: lô tạm, chạy công cụ ----------

const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

/** Chạy một dòng lệnh shell như tiến trình con: `${CLAUDE_PLUGIN_ROOT}` là gốc gói, `node` là node đang chạy test. */
function sh(command, cwd = os.tmpdir()) {
  const env = { ...cleanEnv(), CLAUDE_PLUGIN_ROOT: PACKAGE_ROOT, PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH ?? ''}` };
  const r = spawnSync('sh', ['-c', command], { cwd, env, encoding: 'utf8' });
  return { status: r.status, out: r.stdout, err: r.stderr };
}
const tf = (args, cwd) => sh(`node "\${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ${args}`, cwd);
const tfConfig = (args, cwd) => sh(`node "\${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" ${args}`, cwd);

const ticket = (n, title, { status = 'ready-for-agent', head = '', body = '' } = {}) =>
  `# ${n}: ${title}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** ${status}\n\n${head}- [ ] tiêu chí một\n\n${body}`;

const SCENARIOS = [
  '## Kịch bản thử',
  '',
  '### Tạo bản ghi',
  '',
  '1. Mở trang danh sách',
  '2. Bấm thêm và nhập tên',
  '',
  '**Kết quả mong đợi:** bản ghi mới hiện ở đầu danh sách',
  '',
  '### Duyệt bản ghi',
  '',
  '**Vai trò:** Quản trị',
  '',
  '1. Mở trang duyệt',
  '2. Bấm duyệt (ghi dữ liệu)',
  '',
  '**Kết quả mong đợi:** bản ghi chuyển sang đã duyệt',
  '',
].join('\n');

const RESULT_MARK = 'DAU-KET-QUA-RIENG';
const CONFIG = { targetBranch: 'main', maxFixTickets: 2, testEnv: { target: 'http://localhost:3000', login: 'người dùng tự đăng nhập', allowWrite: false } };

/** Repo tạm có cấu hình và lô `lo-thu`: ticket 01 đạt có hai kịch bản, ticket 02 sẵn sàng (có mục kết quả riêng). */
function makeRepo(t, { config = CONFIG } = {}) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-tai-lieu-')));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.mkdirSync(path.join(repo, '.git'));
  fs.mkdirSync(path.join(repo, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(repo, '.claude', 'ticket-flow.json'), JSON.stringify(config));
  const lot = path.join(repo, '.scratch', 'lo-thu', 'issues');
  fs.mkdirSync(lot, { recursive: true });
  fs.writeFileSync(path.join(lot, '01-chuc-nang.md'), ticket('01', 'Chức năng mới', { status: 'dat', body: SCENARIOS }));
  fs.writeFileSync(path.join(lot, '02-viec.md'), ticket('02', 'Việc giao', { body: `## Kết quả\n\n- Trạng thái: dat\n- ${RESULT_MARK}\n` }));
  fs.writeFileSync(path.join(repo, '.scratch', 'lo-thu', 'spec.md'), '# spec\n');
  return { repo, lot };
}

const kiemJson = (lot) => JSON.parse(tf(`kiem "${lot}" --json`).out);

// ---------- Lệnh mẫu của công cụ trong hướng dẫn: lấy ra từ văn bản và chạy thật ----------

/** Các dòng lệnh của công cụ trong mọi khối ```sh của văn bản, theo thứ tự xuất hiện. */
function toolCommands(text) {
  return fenced(text, 'sh')
    .flatMap((block) => block.split('\n'))
    .map((l) => l.trim())
    .filter((l) => /bin\/tf-(lo|config)\.mjs/.test(l));
}

/** Lệnh con của một dòng lệnh công cụ: từ đứng sau tên tệp công cụ. */
const subcommandOf = (line) => /bin\/tf-(?:lo|config)\.mjs"?\s+(\S+)/.exec(line)?.[1];

// Lệnh ghi mốc và lệnh ghi đạt chỉ chạy được theo thứ tự trên một lô (đóng chặng chưa mở thì lỗi; ghi đạt phải khớp số lần trượt
// đã ghi): chúng chạy theo thứ tự trong test/tai-lieu-rut-ngan-thoi-gian-lo.test.mjs, không chạy độc lập ở đây.
const ORDERED_SUBS = new Set(['bat-dau-lo', 'gop-cuoi', 'bat-dau-kiem', 'ket-thuc-kiem', 'bat-dau-phien', 'mo-chang', 'dong-chang', 'mo-cho', 'dong-cho', 'tam-dung', 'chay-tiep', 'ghi-treo', 'ghi-truot', 'ghi-tai-lieu', 'giay-chang']);
const isOrdered = (command) => ORDERED_SUBS.has(subcommandOf(command)) || (subcommandOf(command) === 'ghi' && /--trang-thai dat/.test(command));

/** Thay chỗ giữ chỗ bằng giá trị thử; còn sót chỗ giữ chỗ nào thì lỗi (shell sẽ hiểu `<` là chuyển hướng). */
function fill(command, values) {
  let out = command;
  for (const [k, v] of Object.entries(values)) out = out.replaceAll(k, v);
  assert.doesNotMatch(out, /<[^>\n]+>/, `còn chỗ giữ chỗ chưa thay trong: ${out}`);
  return out;
}

const WORKTREE = path.join(os.tmpdir(), 'tf-huong-dan-worktrees', 'lo-thu', '02');

const placeholders = (lot) => ({
  '<lô>': lot,
  '<tệp>': '02-viec.md',
  '<worktree>': WORKTREE,
  '<f>': 'lo-thu',
  '<NN>': '02',
  '<lý-do-trượt>': 'test đỏ ở tiêu chí một',
  '<ticket thiếu hay sai ở đâu>': 'tiêu chí một lệch code',
  '<số-ticket>': '1',
  '<tên-kịch-bản>': 'Duyệt bản ghi',
  '<lượt>': '1',
  '<điều-đã-thấy>': 'nút duyệt báo lỗi 500',
  '<mã-lỗi>': 'duyet-loi-500',
  '<nguồn>': 'lo',
  '<vì-sao-chưa-thử>': 'cần quyết định nghiệp vụ: cho phép duyệt lại hay không',
});

/**
 * Chạy MỌI lệnh mẫu của công cụ trong văn bản hướng dẫn, mỗi lệnh trên một lô tạm mới (mỗi lệnh độc lập).
 * Trả danh sách { command, status, out, err, repo, lot, sub }; người gọi kiểm trạng thái và đầu ra.
 */
function runGuideCommands(t, text) {
  return toolCommands(text).filter((command) => !isOrdered(command)).map((command) => {
    const { repo, lot } = makeRepo(t);
    const filled = fill(command, placeholders(lot));
    const r = sh(filled, repo);
    return { command, filled, ...r, repo, lot, sub: subcommandOf(command) };
  });
}

test('mọi lệnh mẫu của công cụ trong hướng dẫn lấy ra từ văn bản và chạy thật trên lô tạm, thoát 0', (t) => {
  const runs = runGuideCommands(t, guide);
  const failed = runs.filter((r) => r.status !== 0).map((r) => `${r.command} → thoát ${r.status}: ${r.err}${r.out}`);
  assert.deepEqual(failed, []);
  // Hướng dẫn có đủ lệnh mẫu cho từng phần mới và các lệnh sẵn có (không chỉ vài lệnh).
  const subs = new Set(runs.map((r) => r.sub));
  for (const sub of ['tong-hop', 'kiem', 'giao-viec', 'ghi', 'kich-ban', 'ghi-thu', 'bao-cao-thu', 'gioi-han-sua', 'thu-xong', 'show']) {
    assert.ok(subs.has(sub), `hướng dẫn thiếu lệnh mẫu của lệnh con ${sub}`);
  }
  // Ba dạng lời giao việc, ba loại ghi-thu.
  for (const dang of ['thuc-hien', 'review', 'sua-lai']) assert.ok(runs.some((r) => r.command.includes(`--dang ${dang}`)), `thiếu lệnh mẫu giao-viec dạng ${dang}`);
  for (const kq of ['dat', 'hong', 'chua-thu']) assert.ok(runs.some((r) => r.sub === 'ghi-thu' && r.command.includes(`--ket-qua ${kq}`)), `thiếu lệnh mẫu ghi-thu ${kq}`);
});

test('lệnh mẫu làm đúng việc của nó, không chỉ thoát 0: lời giao việc có nguyên văn ticket (dạng review bỏ mục kết quả), ghi-thu ghi báo cáo, ghi đổi trạng thái', (t) => {
  const runs = runGuideCommands(t, guide);
  const one = (pred) => {
    const r = runs.find(pred);
    assert.ok(r, 'không tìm thấy lệnh mẫu');
    return r;
  };
  const thucHien = one((r) => r.command.includes('--dang thuc-hien'));
  assert.match(thucHien.out, /Việc giao/);
  assert.ok(thucHien.out.includes(RESULT_MARK), 'dạng thực hiện đưa nguyên văn tệp ticket');
  assert.ok(thucHien.out.includes(WORKTREE) && thucHien.out.includes('ticket/lo-thu/02'), 'lời giao việc có worktree và nhánh');
  const review = one((r) => r.command.includes('--dang review'));
  assert.match(review.out, /Việc giao/);
  assert.ok(!review.out.includes(RESULT_MARK), 'dạng review bỏ mục "## Kết quả" của tệp ticket');
  const suaLai = one((r) => r.command.includes('--dang sua-lai'));
  assert.ok(suaLai.out.includes('test đỏ ở tiêu chí một'), 'dạng sửa lại hiện nguyên văn lý do trượt');

  const canNguoi = one((r) => r.sub === 'ghi' && r.command.includes('--trang-thai can-nguoi'));
  assert.match(fs.readFileSync(path.join(canNguoi.lot, '02-viec.md'), 'utf8'), /\*\*Status:\*\* can-nguoi/);
  assert.equal(kiemJson(canNguoi.lot).tickets.find((x) => x.number === 2).status, 'can-nguoi');

  const hong = one((r) => r.sub === 'ghi-thu' && r.command.includes('--ket-qua hong'));
  const report = JSON.parse(fs.readFileSync(path.join(hong.lot, 'bao-cao-thu.json'), 'utf8'));
  assert.deepEqual(report.runs.map((x) => [x.scenario, x.result, x.errorCode, x.origin]), [['Duyệt bản ghi', 'hong', 'duyet-loi-500', 'lo']]);
  const thuXong = one((r) => r.sub === 'thu-xong');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(thuXong.lot, 'bao-cao-thu.json'), 'utf8')).doneRounds, [1]);
  const gioiHan = one((r) => r.sub === 'gioi-han-sua');
  assert.deepEqual([JSON.parse(gioiHan.out).count, JSON.parse(gioiHan.out).limit, JSON.parse(gioiHan.out).allowed], [0, 2, true]);
  const show = one((r) => r.sub === 'show');
  assert.equal(JSON.parse(show.out).testEnv.target, 'http://localhost:3000');
});

test('lệnh mẫu viết ở dạng chạy được: không dùng cách gọi gọn `tf-lo …` trong khối sh, mọi lệnh gọi công cụ qua node và ${CLAUDE_PLUGIN_ROOT}', () => {
  const lines = fenced(guide, 'sh').flatMap((b) => b.split('\n'));
  assert.deepEqual(lines.filter((l) => /(^|\s)tf-(lo|config)(\s|$)/.test(l)), [], 'khối sh còn lệnh viết gọn không chạy được');
  const commands = toolCommands(guide);
  assert.ok(commands.length >= 14, `ít lệnh mẫu bất thường: ${commands.length}`);
  for (const c of commands) assert.match(c, /^node "\$\{CLAUDE_PLUGIN_ROOT\}\/bin\/tf-(lo|config)\.mjs" \S/, `lệnh không đúng dạng chạy được: ${c}`);
});

test('bộ chạy lệnh mẫu đỏ khi một lệnh mẫu sai: lệnh con lạ, tuỳ chọn lạ hay chỗ giữ chỗ chưa có giá trị', (t) => {
  const bad = guide.replace('tf-lo.mjs" kich-ban "<lô>" --json', 'tf-lo.mjs" kich-ban-sai "<lô>" --json');
  assert.notEqual(bad, guide);
  assert.ok(runGuideCommands(t, bad).some((r) => r.status !== 0 && r.sub === 'kich-ban-sai'));
  const badOption = guide.replace('--ket-qua dat --luot', '--ket-qua tot --luot');
  assert.notEqual(badOption, guide);
  assert.ok(runGuideCommands(t, badOption).some((r) => r.status !== 0 && r.sub === 'ghi-thu'));
  const unfilled = guide.replace('--ma-loi "<mã-lỗi>" --json', '--ma-loi "<mã-chưa-có-giá-trị>" --json');
  assert.notEqual(unfilled, guide);
  assert.throws(() => runGuideCommands(t, unfilled), /còn chỗ giữ chỗ chưa thay/);
});

// ---------- Tiêu chí 1: có mục cho từng phần mới ----------

test('hướng dẫn có đủ bảy mục mới và đầu trang trỏ tới chúng; README có mục tóm tắt từng phần', () => {
  for (const h of Object.values(H)) assert.ok(section(guide, h).split('\n').length > 3, `mục "${h}" quá ngắn`);
  const head = guide.split('\n').slice(0, 20).join('\n');
  assert.ok(head.includes(`"${H.kind}"`) && head.includes(`"${H.human}"`) && head.includes(`"${H.limits}"`), 'đầu trang không trỏ tới các mục mới');
  const r = section(readme, 'Chính xác và tự thử');
  for (const re of [/\*\*Loại việc và các mục mới của ticket:\*\*/, /\*\*Luật test chứng minh hành vi:\*\*/, /\*\*Lời giao việc do công cụ sinh:\*\*/, /\*\*Môi trường thử và giới hạn ticket sửa:\*\*/, /\*\*Vòng tự thử cuối lô và báo cáo thử:\*\*/, /\*\*Ba loại ticket cần người:\*\*/, /\*\*Gói không làm:\*\*/]) {
    assert.match(r, re);
  }
  // README nêu mặc định thật của các trường mới và liên kết tới hướng dẫn.
  assert.ok(r.includes(`\`maxFixTickets\` (${DEFAULTS.maxFixTickets})`));
  assert.ok(r.includes('[hướng dẫn](docs/huong-dan.md)'));
  assert.match(readme, /luật test chứng minh hành vi/);
});

test('mục loại việc: năm loại khớp bộ đọc ticket, mỗi loại thiếu mục thì công cụ kiểm lô báo đúng mã lỗi hướng dẫn nêu', (t) => {
  const s = section(guide, H.kind);
  const rows = s.split('\n').filter((l) => /^\| `/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
  assert.deepEqual(rows.map((c) => normalizeKind(c[0])), TICKET_KINDS, 'bảng loại việc phải đủ năm loại, đúng thứ tự của bộ đọc');
  // Mã lỗi nêu trong mục có thật trong công cụ.
  const codes = new Set(rows.flatMap((c) => [...c[2].matchAll(/`([a-z-]+)`/g)].map((m) => m[1])).concat('loai-viec-la'));
  for (const code of codes) assert.ok(code in BATCH_ERROR_CODES, `mã lỗi lô không có trong công cụ: ${code}`);
  assert.ok(s.includes('`loai-viec-la`'));
  // Hành vi: ticket mỗi loại thiếu mục bắt buộc → đúng mã đầu tiên của hàng đó.
  const { lot } = makeRepo(t);
  const facts = '## Sự kiện đã kiểm\n\n- tên hàm\n- Commit lúc kiểm: 9a46010\n\n';
  const bodyMissing = { 'thêm mới': '', 'chuyển đổi': facts, logic: facts, 'rà toàn bộ': facts };
  let n = 10;
  for (const row of rows.filter((c) => c[0].replace(/`/g, '') in bodyMissing)) {
    const kind = row[0].replace(/`/g, '');
    const file = `${n}-thieu-muc.md`;
    fs.writeFileSync(path.join(lot, file), ticket(String(n), `Thiếu mục ${kind}`, { head: `**Loại việc:** ${kind}\n\n`, body: bodyMissing[kind] }));
    const expected = /`([a-z-]+)`/.exec(row[2])[1];
    const errors = kiemJson(lot).errors.filter((e) => e.file === file).map((e) => e.code);
    assert.ok(errors.includes(expected), `${kind}: kỳ vọng ${expected}, được ${JSON.stringify(errors)}`);
    fs.rmSync(path.join(lot, file));
    n += 1;
  }
  // Loại tài liệu không cần sự kiện đã kiểm.
  const doc = path.join(lot, '20-tai-lieu.md');
  fs.writeFileSync(doc, ticket('20', 'Sửa tài liệu', { head: '**Loại việc:** tài liệu\n\n' }));
  assert.deepEqual(kiemJson(lot).errors.filter((e) => e.file === '20-tai-lieu.md'), []);
  assert.match(rows.find((c) => normalizeKind(c[0]) === 'tai-lieu')[1], /không cần `## Sự kiện đã kiểm`/);
});

test('mục loại việc: dòng `- [ ]` trong mục thật sự đóng mục (công cụ báo thiếu), đúng như hướng dẫn cảnh báo', (t) => {
  const s = section(guide, H.kind);
  assert.match(s, /\*\*Dòng `- \[ \]` chỉ dành cho tiêu chí\.\*\*/);
  assert.match(s, /bộ đọc coi dòng `- \[ \]` là tiêu chí và đóng mục/);
  const { lot } = makeRepo(t);
  const bad = path.join(lot, '30-sai-muc.md');
  fs.writeFileSync(bad, ticket('30', 'Hiện trạng dùng ô tích', { head: '**Loại việc:** chuyển đổi\n\n## Hiện trạng phải giữ\n\n- [ ] hành vi một\n\n## Sự kiện đã kiểm\n\n- tên\n- Commit lúc kiểm: 9a46010\n\n' }));
  assert.ok(kiemJson(lot).errors.some((e) => e.file === '30-sai-muc.md' && e.code === 'thieu-hien-trang'));
  // Cùng mục viết bằng gạch đầu dòng thường thì qua.
  fs.writeFileSync(bad, ticket('30', 'Hiện trạng gạch đầu dòng', { head: '**Loại việc:** chuyển đổi\n\n## Hiện trạng phải giữ\n\n- hành vi một\n\n## Sự kiện đã kiểm\n\n- tên\n- Commit lúc kiểm: 9a46010\n\n' }));
  assert.deepEqual(kiemJson(lot).errors.filter((e) => e.file === '30-sai-muc.md'), []);
});

test('mọi ví dụ ticket trong hướng dẫn qua công cụ kiểm lô; ví dụ loại logic và ví dụ ticket sửa đọc đúng loại, mã lỗi gốc và đếm vào giới hạn', (t) => {
  const examples = fenced(guide, 'markdown').filter((b) => /^# \d+: /.test(b));
  assert.ok(examples.length >= 3, 'hướng dẫn phải có ít nhất ba ví dụ ticket (mẫu cũ, loại logic, ticket sửa)');
  const { lot } = makeRepo(t);
  fs.rmSync(path.join(lot, '02-viec.md')); // ví dụ mẫu cũ mang số 02; ticket 01 của lô thử giữ lại để ví dụ chặn bởi 01 có chỗ trỏ
  for (const ex of examples) {
    const n = /^# (\d+): /.exec(ex)[1];
    assert.ok(Number(n) > 1, `số ví dụ ${n} đụng ticket 01 của lô thử`);
    fs.writeFileSync(path.join(lot, `${n}-vi-du.md`), `${ex}\n`);
  }
  const r = tf(`kiem "${lot}" --json`);
  const listing = JSON.parse(r.out);
  assert.deepEqual(listing.errors, [], r.out);
  const byNumber = (n) => listing.tickets.find((x) => x.number === n);
  assert.equal(byNumber(4).kind, 'logic');
  assert.deepEqual([byNumber(4).fromTestRound, byNumber(4).originError], [false, null]);
  assert.equal(byNumber(5).kind, 'logic');
  assert.deepEqual([byNumber(5).fromTestRound, byNumber(5).originError], [true, 'duyet-loi-500']);
  assert.deepEqual(byNumber(5).scenarios.list.map((x) => x.name), ['Duyệt bản ghi']);
  const limit = JSON.parse(tf(`gioi-han-sua "${lot}" --ma-loi duyet-loi-500 --json`).out);
  assert.deepEqual([limit.count, limit.fixTickets], [1, [5]]);
  // Ví dụ ticket sửa dùng đúng mã lỗi và nhãn hướng dẫn nói tới.
  const s = section(guide, H.round);
  assert.match(s, /`\*\*Sinh từ vòng thử:\*\* có` và `\*\*Mã lỗi gốc:\*\* <mã lỗi>`/);
});

// ---------- Luật test chứng minh hành vi và định dạng kết luận review ----------

test('mục luật test chứng minh hành vi khớp tệp agent thực hiện, agent review và skill chia ticket', () => {
  const s = section(guide, H.proof);
  const implementer = read('agents/implementer.md');
  const reviewer = read('agents/reviewer.md');
  const toTickets = read('skills/to-tickets/SKILL.md');
  assert.match(s, /dò chuỗi trong mã nguồn vẫn xanh khi code chạy sai/);
  assert.match(s, /Tiêu chí hành vi phải có test gọi code thật/);
  assert.match(implementer, /Luật test chứng minh hành vi: test của tiêu chí về hành vi phải gọi code thật/);
  assert.match(reviewer, /Luật test chứng minh hành vi: tiêu chí về hành vi phải có test gọi code thật/);
  assert.match(s, /thấy nó đỏ đúng lý do/);
  assert.match(implementer, /thấy nó đỏ đúng lý do/);
  assert.match(s, /bảng tự soát \(tiêu chí, test chứng minh nó, cột "đã thấy đỏ khi chưa có thay đổi"\)/);
  assert.match(implementer, /cột "đã thấy đỏ khi chưa có thay đổi"/);
  assert.match(s, /kết luận `TRƯỢT` khi một tiêu chí hành vi chỉ có test dò chuỗi trong mã nguồn/);
  assert.match(reviewer, /Tiêu chí về hành vi mà chỉ có test dò chuỗi trong mã nguồn thì TRƯỢT/);
  assert.match(s, /\*\*Ngoại lệ:\*\* tiêu chí nói về chính văn bản/);
  assert.match(reviewer, /Ngoại lệ: tiêu chí nói về chính văn bản/);
  assert.match(s, /không viết tiêu chí dạng "chuỗi X có trong tệp Y"/);
  assert.match(toTickets, /không viết tiêu chí hành vi dạng "chuỗi X có trong tệp Y"/);
});

test('mục nêu định dạng kết luận duy nhất của agent review đúng thứ tự phần với tệp agent, kể cả "Đối chiếu sự kiện"', () => {
  const s = section(guide, H.proof);
  const reviewer = read('agents/reviewer.md');
  const format = fenced(reviewer, 'text')[0];
  const headings = ['KẾT LUẬN', 'Tiêu chí', 'Đối chiếu sự kiện', 'Danh mục kiểm', 'Lỗi phải sửa', 'Ghi chú không chặn'];
  let last = -1;
  for (const h of headings) {
    const at = format.indexOf(h);
    assert.ok(at > last, `tệp agent: phần "${h}" sai thứ tự hoặc thiếu`);
    last = at;
  }
  const listed = headings.map((h) => s.indexOf(`\`${h}\``));
  assert.ok(listed.every((x) => x !== -1), 'hướng dẫn thiếu tên một phần của kết luận');
  assert.deepEqual([...listed].sort((a, b) => a - b), listed, 'hướng dẫn nêu các phần sai thứ tự');
  assert.match(s, /MỘT định dạng duy nhất/);
  assert.match(reviewer, /Đây là định dạng kết luận DUY NHẤT/);
  assert.match(s, /không có thì ghi "không có lệch"/);
  assert.match(reviewer, /không có lệch/);
  assert.match(s, /Chỗ lệch làm sai một tiêu chí thì tiêu chí đó trượt/);
});

// ---------- Lời giao việc do công cụ sinh ----------

test('mục lời giao việc nêu đúng luật của lệnh begin: đưa nguyên đầu ra, không thêm sự kiện về code, ticket thiếu hay sai thì dừng ở can-nguoi và phải đổi Status', () => {
  const s = section(guide, H.assignment);
  const begin = readBegin();
  assert.match(s, /Người điều phối không tự soạn lời giao việc/);
  assert.match(begin, /Người điều phối KHÔNG tự soạn lời giao việc/);
  assert.match(s, /đưa NGUYÊN đầu ra cho agent: không sửa, không rút gọn, không thêm hay bớt câu/);
  // Lệnh begin nay ghi lời giao ra tệp (`--ra-tep`) và gọi agent bằng lời ngắn cố định; hướng dẫn cập nhật ở ticket phát hành.
  assert.match(begin, /tuỳ chọn `--ra-tep`[\s\S]*không chép nội dung lời giao vào lời gọi agent/);
  assert.match(s, /Người điều phối không thêm sự kiện về code/);
  assert.match(begin, /Không thêm sự kiện về code vào lời giao việc/);
  assert.match(s, /Ticket thiếu hay sai thì dừng ticket đó, không vá bằng lời giao việc/);
  assert.match(begin, /Thấy ticket thiếu hay sai thì DỪNG ticket đó/);
  // Bốn trường hợp ticket thiếu hay sai, như begin.
  for (const phrase of ['`giao-viec` thoát khác 0 vì chính tệp ticket', 'lệch với code thật', 'không thể đáp ứng', 'mục "Đối chiếu sự kiện" của kết luận review ghi lệch làm sai tiêu chí']) {
    assert.ok(s.includes(phrase), `mục thiếu: ${phrase}`);
  }
  // Ghi can-nguoi rồi người dùng sửa ticket VÀ đổi Status về ready-for-agent.
  assert.match(s, /ghi ticket `can-nguoi` kèm lý do/);
  assert.match(s, /sửa tệp ticket VÀ đổi dòng `\*\*Status:\*\*` về `ready-for-agent`/);
  assert.match(s, /vẫn `can-nguoi`, không bao giờ vào frontier/);
  assert.match(begin, /đổi dòng `\*\*Status:\*\*` về `ready-for-agent`/);
  assert.match(begin, /ticket đang `can-nguoi` không bao giờ vào frontier/);
  // Bảng trạng thái nói người dùng phải đổi Status.
  const row = guide.split('\n').find((l) => l.startsWith('| `can-nguoi` |'));
  assert.match(row, /đổi `Status` về `ready-for-agent`/);
  // Tham số thêm có thật trong công cụ.
  const help = tf('--help').out;
  for (const opt of new Set(s.match(/--[a-z][a-z-]*/g))) assert.ok(help.includes(opt), `công cụ không có tuỳ chọn ${opt}`);
});

// ---------- Mục môi trường thử và giới hạn ticket sửa ----------

const getPath = (obj, key) => key.split('.').reduce((o, k) => o[k], obj);
const NEW_FIELDS = ['maxFixTickets', 'testEnv.target', 'testEnv.login', 'testEnv.allowWrite'];
const renderDefault = (v) => (v === '' ? 'trống' : typeof v === 'number' ? String(v) : `\`${v}\``);

test('bảng cấu hình có đúng một hàng cho mỗi trường mới (maxFixTickets, testEnv.*) với mặc định khớp mặc định thật', () => {
  for (const field of NEW_FIELDS) {
    const rows = guide.split('\n').filter((l) => l.startsWith(`| \`${field}\` |`));
    assert.equal(rows.length, 1, `${field}: cần đúng một hàng trong bảng cấu hình`);
    const cells = rows[0].split('|').slice(1, -1).map((c) => c.trim());
    assert.equal(cells[2], renderDefault(getPath(DEFAULTS, field)), `${field}: mặc định trong bảng lệch mặc định thật`);
  }
  assert.deepEqual(NEW_FIELDS.map((f) => getPath(DEFAULTS, f)), [3, '', '', false]);
  // Bảng không được thiếu trường nào của testEnv trong mặc định thật.
  assert.deepEqual(Object.keys(DEFAULTS.testEnv), ['target', 'login', 'allowWrite']);
  // Mặc định giả khác thì kỳ vọng khác: hàm so có răng.
  assert.notEqual(renderDefault(5), renderDefault(DEFAULTS.maxFixTickets));
});

test('mục môi trường thử nói gói không dựng môi trường thử, ba cách dùng testEnv.target/login/allowWrite và giới hạn ticket sửa, khớp lệnh begin và setup', () => {
  const s = section(guide, H.testEnv);
  const begin = readBegin();
  const setup = read('commands/setup.md');
  assert.match(s, /\*\*Gói không dựng môi trường thử, không tạo dữ liệu thử hay tài khoản thử; gói chỉ đọc mục này để biết thử ở đâu\.\*\*/);
  assert.match(setup, /gói không dựng môi trường thử, không tạo dữ liệu thử hay tài khoản thử; gói chỉ đọc mục này để biết thử ở đâu/);
  assert.match(begin, /Gói không dựng môi trường thử/);
  assert.match(s, /đúng chuỗi `người dùng tự đăng nhập`/);
  assert.ok(setup.includes('người dùng tự đăng nhập'));
  assert.match(s, /gói không in nội dung tệp ra đâu cả/);
  assert.match(s, /Đã có `testEnv\.target` thì `testEnv\.login` không được trống/);
  assert.match(s, /Bước ghi dữ liệu trong kịch bản thử \(đuôi "\(ghi dữ liệu\)"\) chỉ chạy khi cờ này là `true`/);
  assert.match(begin, /chỉ chạy khi `testEnv\.allowWrite` là true/);
  assert.match(s, /số ticket sửa tối đa cho MỘT mã lỗi/);
  assert.match(s, /mặc định 3, số nguyên dương/);
  assert.match(s, /Là lệnh bật thì chạy nền trong thư mục lô/);
  assert.match(begin, /chạy lệnh đó nền trong worktree lô/);
  assert.match(s, /vòng tự thử chỉ làm phần không cần trình duyệt/);
  assert.match(s, /Cấu hình cũ không có mục `testEnv` vẫn hợp lệ/);
});

test('ví dụ cấu hình trong hướng dẫn hợp lệ (công cụ cấu hình đọc được); cấu hình cũ không có các trường mới vẫn hợp lệ và nhận mặc định', (t) => {
  const s = section(guide, H.testEnv);
  const example = JSON.parse(fenced(s, 'json')[0]);
  const { repo } = makeRepo(t, { config: { targetBranch: 'main', ...example } });
  const shown = tfConfig('show --json', repo);
  assert.equal(shown.status, 0, shown.err);
  const config = JSON.parse(shown.out);
  assert.deepEqual(config.testEnv, example.testEnv);
  assert.equal(config.maxFixTickets, example.maxFixTickets);
  // Cấu hình cũ (không có testEnv và maxFixTickets).
  const old = makeRepo(t, { config: { targetBranch: 'main' } });
  const oldShown = tfConfig('show --json', old.repo);
  assert.equal(oldShown.status, 0, oldShown.err);
  assert.deepEqual(JSON.parse(oldShown.out).testEnv, DEFAULTS.testEnv);
  assert.equal(JSON.parse(oldShown.out).maxFixTickets, DEFAULTS.maxFixTickets);
  // Ví dụ sai (login trống khi đã có target) bị công cụ từ chối đúng như hướng dẫn nói.
  const bad = makeRepo(t, { config: { targetBranch: 'main', testEnv: { target: 'http://localhost:3000', login: '', allowWrite: false } } });
  assert.equal(tfConfig('show --json', bad.repo).status, 2);
  assert.match(tfConfig('show --json', bad.repo).err, /testEnv\.login/);
});

// ---------- Vòng tự thử cuối lô và báo cáo thử ----------

test('mục vòng tự thử nêu đúng hành vi của lệnh begin và review: điểm dừng, nguồn lỗi, giới hạn theo mã lỗi, đăng nhập, ghi dữ liệu, thu-xong, ticket kiểm mắt', () => {
  const s = section(guide, H.round);
  const begin = readBegin();
  const review = read('commands/review.md');
  assert.match(s, /Người điều phối quyết theo `openErrors`, không theo `counts\.hong`/);
  assert.match(begin, /Quyết theo `openErrors` \(lỗi do lô còn mở\), KHÔNG theo `counts\.hong`/);
  assert.match(s, /`allowed` đúng khi số ticket sửa nhỏ hơn `maxFixTickets`/);
  assert.match(s, /Mã lỗi viết một dạng nhất quán: chữ thường không dấu, nối bằng gạch nối/);
  assert.match(s, /Cùng một nguyên nhân dùng cùng một mã/);
  assert.match(s, /`co-san` là lỗi có sẵn.*`khong-ro` là không chắc nguồn/);
  assert.match(s, /không tính vào lỗi còn mở, không sinh ticket sửa/);
  assert.match(begin, /Lỗi `co-san` và `khong-ro` KHÔNG sinh ticket sửa và không tính vào lỗi còn mở/);
  assert.match(s, /chạm giới hạn `maxFixTickets`/);
  assert.match(s, /cách sửa cần quyết định nghiệp vụ/);
  assert.match(s, /không tự chọn thay bạn/);
  assert.match(s, /không thử mật khẩu khác, không đọc cookie hay phiên đã lưu/);
  assert.match(begin, /Không thử mật khẩu khác hay đoán mật khẩu, không đọc cookie hay phiên đã lưu/);
  assert.match(s, /Bước ghi dữ liệu không chạy khi `testEnv\.allowWrite` tắt: kịch bản đó ghi chưa thử, không ghi đạt/);
  assert.match(s, /`\*\*Chờ vòng tự thử:\*\* có`/);
  assert.match(s, /`awaitingSelfTest`/);
  assert.match(s, /`selfTestDone`/);
  assert.match(s, /`humanTurn`/);
  assert.match(s, /`bao-cao-thu\.json`/);
  assert.match(s, /MỘT ticket sửa/);
  assert.match(s, /CUỐI `spec\.md`/);
  assert.match(review, /Kết quả vòng thử/);
  assert.match(s, /mục "Kết quả vòng thử" của báo cáo/);
  // Cách đọc báo cáo review (mục 6) có mục kết quả vòng thử.
  assert.match(section(guide, '6. Cách đọc'), /\d+\. \*\*Kết quả vòng thử:\*\* lấy nguyên từ `bao-cao-thu`/);
});

test('khoá của frontier nêu trong hướng dẫn có thật trong đầu ra: ticket kiểm mắt chờ vòng tự thử chỉ tới lượt người sau thu-xong', (t) => {
  const { lot } = makeRepo(t);
  fs.writeFileSync(path.join(lot, '02-viec.md'), ticket('02', 'Việc giao', { status: 'dat' })); // lô hết việc của agent
  fs.writeFileSync(path.join(lot, '03-kiem-mat.md'), ticket('03', 'Kiểm mắt', { status: 'can-nguoi', head: '**Chờ vòng tự thử:** có\n\n' }));
  const state = () => JSON.parse(tf(`frontier "${lot}" --json`).out);
  for (const key of ['selfTestDone', 'awaitingSelfTest', 'humanTurn']) assert.ok(key in state(), `frontier thiếu khoá ${key}`);
  assert.deepEqual([state().selfTestDone, state().awaitingSelfTest.map((x) => x.number)], [false, [3]]);
  assert.equal(state().humanTurn, false);
  const done = tf(`thu-xong "${lot}" --luot 1`);
  assert.equal(done.status, 0, done.err);
  assert.deepEqual([state().selfTestDone, state().awaitingSelfTest], [true, []]);
  assert.equal(state().humanTurn, true);
});

// ---------- Ba loại ticket cần người ----------

test('mục ba loại ticket cần người khớp skill chia ticket và lệnh start; việc soạn review bảo mật và hướng dẫn vận hành chia cho agent', () => {
  const s = section(guide, H.human);
  const skill = read('skills/to-tickets/SKILL.md');
  const items = s.split('\n').filter((l) => /^\d+\. /.test(l));
  assert.equal(items.length, 3, 'đúng ba loại đánh số');
  assert.match(items[0], /^1\. \*\*Duyệt:\*\*/);
  assert.match(items[1], /^2\. \*\*Kiểm mắt sau vòng tự thử:\*\*/);
  assert.match(items[2], /^3\. \*\*Việc ngoài repo:\*\*/);
  assert.match(skill, /ba loại: duyệt .*kiểm mắt sau vòng tự thử .*việc ngoài repo/);
  assert.match(items[1], /`\*\*Chờ vòng tự thử:\*\* có`/);
  assert.match(items[1], /chỉ mở cho người khi vòng tự thử đã xong/);
  assert.match(s, /Việc nào agent làm được trong repo thì không đặt `can-nguoi`/);
  assert.match(s, /soạn bản review bảo mật và soạn hướng dẫn vận hành là việc agent làm được/);
  assert.match(s, /ticket `ready-for-agent` \(loại `tài liệu`/);
  assert.match(s, /ticket `can-nguoi` riêng bị chặn bởi ticket soạn/);
  assert.match(s, /ghi loại ngay đầu phần `What to build`/);
  assert.match(skill, /Ghi loại của ticket cần người ngay đầu "What to build"/);
  // Danh sách ràng buộc nay do `tf-lo rang-buoc-viet-ticket` in, không còn chép trong lời lệnh start.
  assert.match(formatConstraints(writingConstraints(DEFAULTS)), /ticket cần người chỉ gồm ba loại: duyệt, kiểm mắt sau vòng tự thử, việc ngoài repo/);
  // Danh sách ràng buộc viết ticket trong hướng dẫn trỏ tới các mục mới.
  const constraints = section(guide, '4. Ràng buộc khi viết ticket');
  for (const n of [14, 15, 16, 17]) assert.ok(constraints.split('\n').some((l) => l.startsWith(`${n}. `)), `thiếu ràng buộc ${n}`);
});

// ---------- Tiêu chí 2: hai điều gói không làm ----------

test('hướng dẫn nêu hai điều gói không làm: dựng môi trường thử và đổi hook commit của dự án', () => {
  const s = section(guide, H.limits);
  assert.match(s, /\*\*Gói không dựng môi trường thử\.\*\*/);
  assert.match(s, /Không chạy máy chủ thay bạn, không tạo dữ liệu thử hay tài khoản thử, không đoán địa chỉ/);
  assert.match(s, /\*\*Gói không đổi hook commit của dự án\.\*\*/);
  assert.match(s, /Không tạo, không sửa, không tắt, không bỏ qua hook \(không `--no-verify`/);
  // Mục An toàn và README nhắc lại cả hai điều.
  assert.match(section(guide, 'An toàn'), /Gói cũng không đổi hook commit của dự án và không dựng môi trường thử/);
  assert.match(readme, /\*\*Gói không làm:\*\* dựng môi trường thử, đổi hook commit của dự án\./);
  // Khớp tệp agent: không sửa hook, không bỏ qua hook.
  assert.match(read('agents/implementer.md'), /Không sửa hook commit, không bỏ qua hook \(không `--no-verify`/);
});

test('công cụ thật không làm hai điều đó: chạy công cụ trên repo git có hook thì hook, cấu hình git giữ nguyên và lệnh bật của testEnv.target không chạy', (t) => {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-khong-lam-')));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  const init = sh('git init -q && git symbolic-ref HEAD refs/heads/main', repo);
  assert.equal(init.status, 0, init.err);
  const hookFile = path.join(repo, '.git', 'hooks', 'pre-commit');
  const hook = '#!/bin/sh\nexit 0\n';
  fs.mkdirSync(path.dirname(hookFile), { recursive: true });
  fs.writeFileSync(hookFile, hook, { mode: 0o755 });
  const hooksBefore = fs.readdirSync(path.dirname(hookFile)).sort();
  const marker = path.join(repo, 'moi-truong-da-bat.txt');
  fs.mkdirSync(path.join(repo, '.claude'));
  fs.writeFileSync(path.join(repo, '.claude', 'ticket-flow.json'), JSON.stringify({ ...CONFIG, testEnv: { target: `touch "${marker}"`, login: 'người dùng tự đăng nhập', allowWrite: false } }));
  const lot = path.join(repo, '.scratch', 'lo-thu', 'issues');
  fs.mkdirSync(lot, { recursive: true });
  fs.writeFileSync(path.join(lot, '01-viec.md'), ticket('01', 'Việc', { body: SCENARIOS }));
  for (const cmd of ['show --json', 'detect', 'propose --set targetBranch=main', 'write --set targetBranch=main']) {
    const r = tfConfig(cmd, repo);
    assert.equal(r.status, 0, `${cmd}: ${r.err}`);
  }
  for (const cmd of [`kiem "${lot}"`, `kich-ban "${lot}" --json`, `bao-cao-thu "${lot}" --json`, `frontier "${lot}" --json`, `giao-viec "${lot}/01-viec.md" --dang thuc-hien --worktree "${WORKTREE}" --nhanh-lo lo/lo-thu --nhanh-ticket ticket/lo-thu/01`]) {
    const r = tf(cmd, repo);
    assert.equal(r.status, 0, `${cmd}: ${r.err}${r.out}`);
  }
  assert.equal(fs.readFileSync(hookFile, 'utf8'), hook, 'hook commit bị đổi');
  assert.deepEqual(fs.readdirSync(path.dirname(hookFile)).sort(), hooksBefore, 'có hook được thêm hay xoá');
  assert.equal(sh('git config --get core.hooksPath || true', repo).out.trim(), '', 'cấu hình hook của git bị đổi');
  assert.equal(fs.existsSync(marker), false, 'công cụ đã chạy lệnh bật môi trường thử');
});

test('hướng dẫn và README cùng nói yêu cầu Node 22 trở lên, khớp việc công cụ dùng import.meta.dirname', () => {
  assert.match(section(guide, H.limits), /cần Node 22 trở lên/);
  assert.match(section(readme, 'Chạy bộ kiểm của gói'), /Cần Node 22 trở lên/);
  assert.match(read('bin/tf-lo.mjs'), /import\.meta\.dirname/);
  assert.match(section(guide, H.limits), /`import\.meta\.dirname` nên bản Node cũ hơn 20\.11 chắc chắn không chạy được/);
  assert.match(process.versions.node, /^\d+\./);
  assert.ok(Number(process.versions.node.split('.')[0]) >= 22, 'test này chạy trên Node 22 trở lên như tài liệu khai');
});

// ---------- Tiêu chí 3: số phiên bản ----------

/** Mọi nơi khai phiên bản của gói: tệp JSON (bản kê plugin, từng mục plugin của chợ, tệp gói Node nếu có) và dòng "Phiên bản hiện tại" của README. */
function declaredVersions() {
  const found = [];
  for (const file of ctx.files.filter((f) => f.endsWith('.json'))) {
    const json = JSON.parse(read(file));
    if (typeof json?.version === 'string') found.push([file, json.version]);
    for (const [i, p] of (Array.isArray(json?.plugins) ? json.plugins : []).entries()) {
      if (typeof p?.version === 'string') found.push([`${file}#plugins[${i}]`, p.version]);
    }
  }
  for (const m of readme.matchAll(/\*\*Phiên bản hiện tại:\*\*\s*(\S+)/g)) found.push(['README.md', m[1]]);
  return found;
}

/** Vấn đề của danh sách [nơi khai, phiên bản]: sai dạng, khác nhau, hay khác phiên bản kỳ vọng. */
function versionProblems(versions, expected) {
  const problems = [];
  for (const [file, v] of versions) if (!/^\d+\.\d+\.\d+$/.test(v)) problems.push(`${file}: phiên bản phải dạng x.y.z: ${v}`);
  if (new Set(versions.map(([, v]) => v)).size > 1) problems.push(`các nơi khai phiên bản khác nhau: ${JSON.stringify(versions)}`);
  for (const [file, v] of versions) if (v !== expected) problems.push(`${file}: phiên bản ${v}, cần ${expected}`);
  return problems;
}

test('số phiên bản của gói là 0.10.0 ở mọi nơi khai phiên bản và các nơi khớp nhau', () => {
  const versions = declaredVersions();
  assert.ok(versions.some(([f]) => f === '.claude-plugin/plugin.json'), 'bản kê plugin phải khai phiên bản');
  assert.ok(versions.some(([f]) => f === 'README.md'), 'README phải khai phiên bản hiện tại');
  assert.deepEqual(versionProblems(versions, EXPECTED_VERSION), []);
  assert.equal(JSON.parse(read('.claude-plugin/plugin.json')).version, EXPECTED_VERSION);
  // Số cũ không còn ở các tệp khai phiên bản hay trong tài liệu.
  for (const file of ['.claude-plugin/plugin.json', 'README.md', 'docs/huong-dan.md']) assert.doesNotMatch(read(file), /\b0\.[34]\.\d+\b/, `${file} còn số phiên bản cũ 0.3.x hay 0.4.x`);
});

test('bộ so phiên bản đỏ khi hai nơi khai khác nhau, khi còn số cũ hay khi sai dạng', () => {
  assert.deepEqual(versionProblems([['a.json', '0.5.0'], ['b.json', '0.5.0']], '0.5.0'), []);
  assert.ok(versionProblems([['a.json', '0.5.0'], ['README.md', '0.4.0']], '0.5.0').some((p) => /khác nhau/.test(p)));
  assert.ok(versionProblems([['a.json', '0.4.0']], '0.5.0').some((p) => /cần 0\.5\.0/.test(p)));
  assert.ok(versionProblems([['a.json', 'v0.5']], '0.5.0').some((p) => /dạng x\.y\.z/.test(p)));
  assert.deepEqual(declaredVersions().filter(([, v]) => v !== EXPECTED_VERSION), []);
});
