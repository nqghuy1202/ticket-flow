// Vòng tự thử cuối lô của lệnh chạy lô: lời chính (commands/begin.md, mục "Vòng tự thử cuối lô") chỉ giữ câu dẫn,
// nội dung nằm ở docs/begin/vong-tu-thu.md; các kiểm dưới đây đọc nội dung ở tệp đó và vị trí mục ở lời chính:
// - các lệnh của công cụ đọc lô ghi trong mục (in kịch bản, ghi kết quả, tổng hợp, hỏi giới hạn ticket sửa, ghi vòng thử xong, số kế tiếp)
//   được lấy ra từ văn bản, thay chỗ giữ chỗ và chạy thật như tiến trình con trên lô tạm; mẫu ticket sửa trong văn bản cũng được lấy ra,
//   điền và cho công cụ kiểm lô, công cụ giới hạn ticket sửa đọc thật;
// - phần còn lại là tiêu chí về văn bản, kiểm bằng hàm kiểm trả danh sách thiếu sót: chạy trên văn bản thật (phải rỗng) và trên bản bị phá
//   từng ý (phải báo đúng điểm bị phá).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext } from '../lib/check/index.mjs';
import { SPLIT_SCENARIOS, readMainWithSplits } from '../lib/check/tep-tach.mjs';

const ctx = createContext(PACKAGE_ROOT);
const BEGIN = readMainWithSplits(ctx);
const HEADING = 'Vòng tự thử cuối lô';

/** Phần thân từ tiêu đề `## <đầu>` tới tiêu đề `## ` kế tiếp (tiêu đề `### ` không kết thúc phần). */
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
  const labels = new Set(points.map((p) => p.label));
  for (const [label, from, to] of breaks) {
    assert.ok(labels.has(label), `nhãn không có trong bảng điểm: ${label}`);
    assert.ok(lacking(broken(text, from, to), points).includes(label), `phá "${from}" mà không báo thiếu: ${label}`);
  }
}

/** Nội dung các khối mã ```<lang> của văn bản (bỏ thụt lề chung của khối nếu khối nằm trong mục danh sách). */
function fenced(text, lang) {
  return [...text.matchAll(new RegExp(`^( *)\`\`\`${lang}\\n([\\s\\S]*?)\\n\\1\`\`\`$`, 'gm'))].map((m) =>
    m[2]
      .split('\n')
      .map((l) => (l.startsWith(m[1]) ? l.slice(m[1].length) : l))
      .join('\n'),
  );
}

// Nội dung vòng tự thử nằm ở tệp tách (lời chính chỉ giữ câu dẫn); các mục con của tệp là tiêu đề `## `.
const VONG = ctx.read(SPLIT_SCENARIOS.find((s) => s.key === 'vongTuThu').file);

// ---------- Hạ tầng: lô tạm và chạy lệnh của văn bản ----------

const TICKET_NAME = '01-chuc-nang.md';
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

const CONFIG = {
  targetBranch: 'main',
  maxFixTickets: 2,
  testEnv: { target: 'http://localhost:3000', login: 'người dùng tự đăng nhập', allowWrite: false },
};

/** Repo tạm có cấu hình và lô `lo-thu`: ticket 01 đạt có hai kịch bản, ticket 02 kiểm mắt chờ vòng tự thử. */
function makeRepo(t) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-begin-vtt-')));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.mkdirSync(path.join(repo, '.git'));
  fs.mkdirSync(path.join(repo, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(repo, '.claude', 'ticket-flow.json'), JSON.stringify(CONFIG));
  const lot = path.join(repo, '.scratch', 'lo-thu', 'issues');
  fs.mkdirSync(lot, { recursive: true });
  fs.writeFileSync(path.join(lot, TICKET_NAME), ticket('01', 'Chức năng mới', { status: 'dat', body: SCENARIOS }));
  fs.writeFileSync(path.join(lot, '02-kiem-mat.md'), ticket('02', 'Kiểm mắt', { status: 'can-nguoi', head: '**Chờ vòng tự thử:** có\n\n' }));
  fs.writeFileSync(path.join(repo, '.scratch', 'lo-thu', 'spec.md'), '# spec\n');
  return { repo, lot };
}

const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

/** Chạy một dòng lệnh shell của văn bản như tiến trình con: `${CLAUDE_PLUGIN_ROOT}` là gốc gói, `node` là node đang chạy test. */
function sh(command) {
  const env = { ...cleanEnv(), CLAUDE_PLUGIN_ROOT: PACKAGE_ROOT, PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH ?? ''}` };
  const r = spawnSync('sh', ['-c', command], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { status: r.status, out: r.stdout, err: r.stderr };
}

/** Thay chỗ giữ chỗ của lệnh bằng giá trị thử; còn sót chỗ giữ chỗ nào thì lỗi (shell sẽ hiểu `<` là chuyển hướng). */
function fill(command, values) {
  let out = command;
  for (const [k, v] of Object.entries(values)) out = out.replaceAll(k, v);
  assert.doesNotMatch(out, /<[^>\n]+>/, `còn chỗ giữ chỗ chưa thay trong: ${out}`);
  return out;
}

/** Lệnh của mục vòng tự thử chứa `needle` (đúng một khối `sh`). */
function command(needle) {
  const found = fenced(VONG, 'sh').filter((c) => c.includes(needle));
  assert.equal(found.length, 1, `mong đúng một khối lệnh chứa "${needle}", được ${found.length}`);
  return found[0].trim();
}

const THU = (lot, extra = {}) => ({
  '<lô>': lot,
  '<số-ticket>': '1',
  '<tên-kịch-bản>': 'Duyệt bản ghi',
  '<lượt>': '1',
  '<điều-đã-thấy>': 'nút duyệt báo lỗi 500',
  '<mã-lỗi>': 'duyet-loi-500',
  '<nguồn>': 'lo',
  '<vì-sao-chưa-thử>': 'cần quyết định nghiệp vụ: cho phép duyệt lại hay không',
  ...extra,
});

const runJson = (needle, lot, extra) => {
  const r = sh(fill(command(needle), THU(lot, extra)));
  assert.equal(r.status, 0, `${needle}: ${r.err}${r.out}`);
  return JSON.parse(r.out);
};

/** Mẫu ticket sửa trong văn bản (khối `md` có dòng "Sinh từ vòng thử"), điền giá trị thử cho từng chỗ giữ chỗ. */
function fixTicket(number, { code = 'duyet-loi-500', drop = [] } = {}) {
  const template = fenced(VONG, 'md').filter((b) => b.includes('**Sinh từ vòng thử:** có'));
  assert.equal(template.length, 1, 'mong đúng một mẫu ticket sửa');
  const named = { '<NN>': String(number).padStart(2, '0'), '<tên-lỗi>': 'duyệt báo lỗi', '<mã-lỗi>': code, '<mã-commit>': 'abc1234', '<vai trò, hoặc Không>': 'Quản trị', '<mã mục tiêu của ticket gây lỗi>': 'M1' };
  const lines = template[0].replace(/<[^>\n]+>/g, (ph) => named[ph] ?? 'nội dung thử').split('\n');
  return `${lines.filter((l) => !drop.some((d) => l.includes(d))).join('\n')}\n`;
}

const writeFix = (lot, number, opts) => fs.writeFileSync(path.join(lot, `${String(number).padStart(2, '0')}-sua-loi.md`), fixTicket(number, opts));
const tf = (args) => sh(`node "\${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ${args}`);

// ---------- Tiêu chí 1: các lệnh ghi trong bước tự thử chạy thật trên lô tạm ----------

test('các lệnh công cụ ghi trong vòng tự thử (in kịch bản, ghi kết quả, tổng hợp, hỏi giới hạn ticket sửa) lấy từ văn bản và chạy thật trên lô tạm, không lỗi', (t) => {
  const { lot } = makeRepo(t);

  // In kịch bản: nhóm không cần đăng nhập đứng đầu, rồi từng vai trò; bước ghi dữ liệu được đánh dấu.
  const list = runJson('kich-ban "<lô>" --json', lot);
  assert.deepEqual(list.groups.map((g) => [g.role, g.loginRequired, g.scenarios.map((s) => s.name)]), [
    [null, false, ['Tạo bản ghi']],
    ['Quản trị', true, ['Duyệt bản ghi']],
  ]);
  assert.deepEqual(list.groups[1].scenarios[0].steps.map((s) => s.writes), [false, true]);
  assert.equal(list.groups[1].scenarios[0].writes, true);

  // Ghi ba loại kết quả; mỗi lệnh thoát 0 và ghi một dòng.
  for (const [needle, extra] of [
    ['--ket-qua dat', { '<tên-kịch-bản>': 'Tạo bản ghi' }],
    ['--ket-qua hong', {}],
  ]) {
    const r = sh(fill(command(needle), THU(lot, extra)));
    assert.equal(r.status, 0, `${needle}: ${r.err}${r.out}`);
  }
  // Tổng hợp: một đạt, một hỏng vì lỗi do lô; ticket sửa chưa có.
  let report = runJson('bao-cao-thu "<lô>" --json', lot);
  assert.deepEqual(report.counts, { dat: 1, hong: 1, chuaThu: 0, total: 2 });
  assert.deepEqual(report.openErrors.map((e) => [e.code, e.fixCount, e.limitReached]), [['duyet-loi-500', 0, false]]);

  // Hỏi giới hạn: chưa có ticket sửa thì được viết thêm; giới hạn lấy từ cấu hình.
  let limit = runJson('gioi-han-sua "<lô>"', lot);
  assert.deepEqual([limit.count, limit.limit, limit.allowed], [0, 2, true]);

  // Số kế tiếp lấy từ `kiem --json`: số lớn nhất trong lô cộng 1; ticket sửa viết theo mẫu của văn bản qua được `kiem`.
  const numbers = (listing) => listing.tickets.map((x) => x.number);
  const next = () => Math.max(...numbers(runJson('kiem "<lô>" --json', lot))) + 1;
  assert.equal(next(), 3);
  writeFix(lot, next());
  const kiem = tf(`kiem "${lot}"`);
  assert.equal(kiem.status, 0, kiem.out + kiem.err);
  assert.equal(next(), 4);
  limit = runJson('gioi-han-sua "<lô>"', lot);
  assert.deepEqual([limit.count, limit.fixTickets, limit.allowed], [1, [3], true]);
  report = runJson('bao-cao-thu "<lô>" --json', lot);
  assert.deepEqual(report.openErrors[0].fixTickets, [3], 'ticket sửa khai mã lỗi gốc nào thì được tính cho mã lỗi đó');

  // Ticket sửa thứ hai chạm giới hạn 2: không được viết thêm, báo cáo nói đã chạm giới hạn.
  writeFix(lot, next());
  limit = runJson('gioi-han-sua "<lô>"', lot);
  assert.deepEqual([limit.count, limit.allowed], [2, false]);
  report = runJson('bao-cao-thu "<lô>" --json', lot);
  assert.equal(report.openErrors[0].limitReached, true);

  // Điểm dừng nghiệp vụ: ghi chua-thu kèm lý do cùng lượt thì kịch bản đó không còn là lỗi mở nhưng lý do nằm trong báo cáo.
  const stop = sh(fill(command('--ket-qua chua-thu'), THU(lot)));
  assert.equal(stop.status, 0, stop.err + stop.out);
  report = runJson('bao-cao-thu "<lô>" --json', lot);
  assert.deepEqual(report.openErrors, []);
  assert.match(report.scenarios.find((s) => s.name === 'Duyệt bản ghi').reason, /cần quyết định nghiệp vụ/);

  // Ghi vòng thử xong: ticket kiểm mắt chờ vòng tự thử chỉ tới lượt người sau lệnh này.
  const awaiting = () => JSON.parse(tf(`frontier "${lot}" --json`).out);
  assert.deepEqual(awaiting().awaitingSelfTest.map((x) => x.number), [2]);
  assert.equal(awaiting().selfTestDone, false);
  const done = sh(fill(command('thu-xong "<lô>"'), THU(lot)));
  assert.equal(done.status, 0, done.err + done.out);
  assert.equal(awaiting().selfTestDone, true);
  assert.deepEqual(awaiting().awaitingSelfTest, []);
  assert.deepEqual(awaiting().human.map((x) => x.number), [2]);
});

test('các lệnh của văn bản đỏ khi dùng sai: hỏng thiếu mã lỗi, đạt thiếu bằng chứng, chưa thử thiếu lý do, kịch bản không có trong lô, lượt thấp hơn lượt đã ghi', (t) => {
  const { lot } = makeRepo(t);
  const run = (needle, from, to, extra) => sh(fill(command(needle).replace(from, to), THU(lot, extra)));
  assert.notEqual(run('--ket-qua hong', ' --ma-loi "<mã-lỗi>"', '').status, 0, 'hỏng thiếu mã lỗi');
  assert.notEqual(run('--ket-qua dat', ' --bang-chung "<điều-đã-thấy>"', '').status, 0, 'đạt thiếu bằng chứng');
  assert.notEqual(run('--ket-qua chua-thu', ' --ly-do "<vì-sao-chưa-thử>"', '').status, 0, 'chưa thử thiếu lý do');
  assert.notEqual(run('--ket-qua hong', '', '', { '<tên-kịch-bản>': 'Kịch bản không có' }).status, 0, 'kịch bản không có trong lô');
  assert.equal(run('--ket-qua hong', '', '', { '<lượt>': '2' }).status, 0);
  assert.notEqual(run('--ket-qua hong', '', '', { '<lượt>': '1' }).status, 0, 'lượt thấp hơn lượt đã ghi');
  assert.equal(run('--ket-qua hong', '', '', { '<nguồn>': 'co-san', '<lượt>': '2' }).status, 0);
  assert.notEqual(run('--ket-qua hong', '', '', { '<nguồn>': 'la', '<lượt>': '2' }).status, 0, 'nguồn lạ');
});

test('mẫu ticket sửa có dòng phục vụ, và lỗi không thuộc lô ghi bằng lệnh ghi việc ngoài mục tiêu (không mở ticket), lệnh chạy thật', (t) => {
  const { lot } = makeRepo(t);
  // Mẫu ticket sửa khai dòng phục vụ lấy từ ticket gây lỗi; công cụ đọc ticket sinh từ mẫu nhận mã đó.
  assert.match(fixTicket(3), /\*\*Phục vụ:\*\* M1\n/);
  assert.match(VONG, /ticket sửa không phục vụ dòng mục tiêu nào thì không được mở/);
  // Luật: lỗi có sẵn và lỗi không rõ nguồn không thành ticket; ghi một dòng bằng lệnh con, danh sách đọc lại được.
  assert.match(VONG, /KHÔNG được mở thành ticket/);
  const r = sh(fill(command('ghi-ngoai-muc-tieu'), THU(lot, { '<NN>': '01', '<một dòng, tối đa 200 ký tự>': 'lỗi bảng điều khiển có sẵn ở trang duyệt' })));
  assert.equal(r.status, 0, r.err + r.out);
  const listed = tf(`doc-ngoai-muc-tieu "${lot}" --json`);
  assert.equal(listed.status, 0);
  const entries = JSON.parse(listed.out).entries;
  assert.deepEqual(entries.map((e) => [e.source, e.ticket, e.text]), [['vòng thử', 1, 'lỗi bảng điều khiển có sẵn ở trang duyệt']]);
  // Lệnh sai nguồn thì đỏ: lệnh trong văn bản có răng.
  const bad = sh(fill(command('ghi-ngoai-muc-tieu').replace('--nguon vong-thu', '--nguon la'), THU(lot, { '<NN>': '01', '<một dòng, tối đa 200 ký tự>': 'x' })));
  assert.notEqual(bad.status, 0);
});

test('mẫu ticket sửa trong văn bản: thiếu một trong hai dòng khai, thiếu sự kiện đã kiểm hay thiếu commit lúc kiểm thì kiem từ chối; giới hạn đếm theo mã lỗi gốc', (t) => {
  const { lot } = makeRepo(t);
  const check = () => tf(`kiem "${lot}"`);
  writeFix(lot, 3);
  assert.equal(check().status, 0, 'mẫu đủ thì qua');
  for (const drop of [['**Mã lỗi gốc:**'], ['Commit lúc kiểm:'], ['## Sự kiện đã kiểm']]) {
    writeFix(lot, 3, { drop });
    assert.equal(check().status, 1, `bỏ ${drop[0]} thì kiem phải từ chối`);
  }
  // Ticket sửa của mã khác không tính cho mã lỗi này.
  writeFix(lot, 3, { code: 'ma-khac' });
  const r = tf(`gioi-han-sua "${lot}" --ma-loi "duyet-loi-500" --json`);
  assert.equal(JSON.parse(r.out).count, 0);
  // Mẫu cũng có hai dòng khai theo đúng nhãn công cụ đọc: trạng thái sẵn sàng cho agent, không bị chặn (chạy ngay).
  const state = JSON.parse(tf(`frontier "${lot}" --json`).out);
  assert.ok(state.frontier.some((x) => x.number === 3), 'ticket sửa vào frontier ngay, không chờ người duyệt');
});

test('lệnh trong vòng tự thử không đọc hay in tệp tài khoản thử', () => {
  for (const block of fenced(VONG, 'sh')) {
    assert.doesNotMatch(block, /testEnv|\bcat\b|\.env\b|tai-khoan|password|mật khẩu/i, `khối lệnh đụng tới tài khoản thử: ${block}`);
  }
  assert.match(VONG, /Nội dung tệp không in ra, không chép vào báo cáo thử, ticket, lời giao việc, commit, bằng chứng hay lời nhắn/);
});

// ---------- Vị trí của mục trong lệnh: giữa bước 7 và bước 8, bước 3 dẫn vào, bước 8 chờ vòng xong ----------

test('mục vòng tự thử đứng giữa bước 7 và bước 8; các bước 1 đến 8 giữ nguyên; bước 3 dẫn vào vòng, bước 8 chỉ chạy khi vòng đã xong', () => {
  const heads = BEGIN.split('\n').filter((l) => /^## Bước \d+:/.test(l)).map((l) => l.replace(/^## (Bước \d+):.*/, '$1'));
  assert.deepEqual(heads, ['Bước 1', 'Bước 2', 'Bước 3', 'Bước 4', 'Bước 5', 'Bước 6', 'Bước 7', 'Bước 8']);
  assert.ok(BEGIN.indexOf('## Bước 7:') < BEGIN.indexOf(`## ${HEADING}`) && BEGIN.indexOf(`## ${HEADING}`) < BEGIN.indexOf('## Bước 8:'));
  const done = item(section(BEGIN, 'Bước 3'), 3);
  assert.match(done, /làm vòng tự thử cuối lô \(mục "Vòng tự thử cuối lô", đứng giữa bước 7 và bước 8\)/);
  assert.ok(done.indexOf('lượt kiểm đầy đủ cuối cùng xanh') < done.indexOf('vòng tự thử cuối lô') && done.indexOf('vòng tự thử cuối lô') < done.indexOf('sang bước 8'));
  assert.match(done, /Vòng tự thử viết thêm ticket sửa thì quay lại bước này để chạy chúng như mọi ticket/);
  assert.match(done, /Lô chỉ xong khi lượt kiểm đầy đủ cuối cùng xanh và vòng tự thử đã xong/);
  const s8 = section(BEGIN, 'Bước 8');
  assert.match(s8, /Khi frontier báo `done`, không còn agent nào chạy và vòng tự thử cuối lô đã xong/);
  assert.match(s8, /6\. Dòng cuối: `Bước tiếp theo: \/ticket-flow:review <thư mục lô>`/);
  // Mọi chỗ nhắc tên mục trỏ đúng mục còn tồn tại.
  for (const m of BEGIN.matchAll(/mục "(Vòng tự thử[^"]*)"/g)) assert.equal(m[1], HEADING);
});

test('giới hạn cứng cho phép đúng ba thứ của vòng tự thử ngoài tệp ticket: báo cáo thử, ticket sửa, mục bổ sung cuối spec (không sửa phần đã duyệt); báo cáo, spec và ticket không commit', () => {
  const limit = section(BEGIN, 'Giới hạn cứng');
  assert.match(limit, /ba thứ của vòng tự thử cuối lô: báo cáo thử do công cụ ghi cạnh các tệp ticket, ticket sửa mới viết cạnh chúng, và mục bổ sung thêm vào CUỐI `<workDir>\/<f>\/spec\.md` \(không sửa chữ nào đã có trong spec\)/);
  assert.match(limit, /Tệp ticket \(kể cả ticket sửa\), báo cáo thử, spec và tệp bản đồ cập nhật không commit/);
  assert.match(BEGIN, /Cuối lô còn vòng tự thử[^\n]*chỉ ticket sửa là tệp ticket, code sửa lỗi vẫn do agent làm qua ticket đó, người điều phối không tự sửa code/);
  assert.equal(lacking(limit, [{ label: 'x', tests: [/Không push/, /Không bỏ qua hook/] }]).length, 0);
});

// ---------- Tiêu chí 2: điều kiện bắt đầu, việc thử ngoài kịch bản, mục môi trường thử trống, đăng nhập, ghi dữ liệu ----------

const START_AND_OUTSIDE = [
  { label: 'điều kiện bắt đầu: không còn agent chạy, không ticket chờ gộp, lượt kiểm đầy đủ gần nhất xanh', tests: [/Bắt đầu khi bước 3 mục 3 cho phép/, /không còn agent nào chạy, không còn ticket chờ gộp, và lượt kiểm đầy đủ gần nhất xanh/] },
  { label: 'nhánh lô đỏ thì chưa vào vòng', tests: [/Nhánh lô đang đỏ thì chưa vào vòng này/] },
  { label: 'thử trên nhánh lô trong worktree lô, không trên nhánh đích', tests: [/Mọi việc thử chạy trên nhánh lô, trong worktree lô/, /không thử trên nhánh đích/] },
  { label: 'lấy danh sách kịch bản từ công cụ đọc lô', tests: [/Danh sách kịch bản lấy từ công cụ đọc lô/, /không tự đọc tệp ticket để dựng/] },
  { label: 'mở môi trường thử theo cấu hình, gói không dựng', tests: [/mục `testEnv` của cấu hình/, /Gói không dựng môi trường thử/, /chạy lệnh đó nền trong worktree lô/] },
  { label: 'chạy từng kịch bản rồi ghi kết quả ngay bằng công cụ', tests: [/Mỗi kịch bản: làm từng bước đúng thứ tự, so với `expected`/, /ghi NGAY kết quả bằng công cụ/] },
  { label: 'ngoài kịch bản: bảng điều khiển trình duyệt và yêu cầu mạng hỏng ở mỗi trang đã mở', tests: [/ở MỖI trang đã mở/, /lỗi trên bảng điều khiển trình duyệt và các yêu cầu mạng hỏng/] },
  { label: 'ngoài kịch bản: làm lại các bước gây lỗi cũ của ticket sửa lỗi', tests: [/Ticket sửa lỗi: làm lại đúng các bước gây lỗi cũ mà ticket ghi/, /xem lỗi cũ còn hay không/] },
  { label: 'ngoài kịch bản: việc không có giao diện thì chạy thật lệnh hoặc gọi thật cửa vào trên máy', tests: [/Việc không có giao diện/, /chạy thật lệnh hoặc gọi thật cửa vào đó trên máy này/, /không giả lập/] },
];

const EMPTY_ENV = [
  { label: 'mục môi trường thử trống thì chỉ làm phần không cần trình duyệt, ghi phần giao diện là chưa thử', tests: [/`testEnv\.target` trống thì repo chưa có môi trường thử/, /chỉ làm phần không cần trình duyệt và ghi phần giao diện là chưa thử/] },
  { label: 'không mở trình duyệt, không đoán địa chỉ, không dựng máy chủ', tests: [/Không mở trình duyệt, không đoán địa chỉ, không dựng máy chủ thay cho cấu hình/] },
  { label: 'kịch bản giao diện ghi chua-thu kèm lý do, không ghi dat', tests: [/ghi `chua-thu` với lý do nói rõ mục môi trường thử trống nên phần giao diện chưa thử/, /Không ghi `dat` cho kịch bản đó/] },
  { label: 'kịch bản chạy được bằng lệnh hay cửa vào vẫn chạy thật', tests: [/Kịch bản chạy được bằng lệnh hoặc cửa vào trên máy[^\n]*vẫn chạy thật/] },
  { label: 'nêu ở tổng kết rằng phần giao diện chưa thử', tests: [/Nêu ở tổng kết \(bước 8\) rằng phần giao diện chưa thử/] },
];

const LOGIN_RULE = [
  { label: 'theo quy tắc an toàn của phiên về mật khẩu và đăng nhập', tests: [/theo quy tắc an toàn của phiên về mật khẩu và đăng nhập/] },
  { label: 'người dùng tự đăng nhập thì người điều phối không tự đăng nhập mà dừng nhờ người dùng', tests: [/`testEnv\.login` là `người dùng tự đăng nhập`: người điều phối không tự đăng nhập/, /DỪNG, nêu vai trò và địa chỉ, nhờ người dùng đăng nhập/] },
  { label: 'tệp tài khoản thử chỉ dùng cho tài khoản thử, đúng địa chỉ, khi quy tắc phiên cho phép', tests: [/chỉ dùng để đăng nhập tài khoản thử vào đúng địa chỉ `testEnv\.target`, và chỉ khi quy tắc an toàn của phiên cho phép việc đó/] },
  { label: 'không in nội dung tệp tài khoản thử', tests: [/Nội dung tệp không in ra, không chép vào báo cáo thử, ticket, lời giao việc, commit, bằng chứng hay lời nhắn/] },
  { label: 'không tự đăng nhập được thì dừng nhờ người dùng, không tìm cách khác', tests: [/Không tự đăng nhập được[^\n]*: DỪNG và nhờ người dùng đăng nhập; KHÔNG tìm cách khác/] },
  { label: 'không đoán mật khẩu, không đọc cookie hay phiên đã lưu, không bỏ qua bước đăng nhập', tests: [/hông thử mật khẩu khác hay đoán mật khẩu/, /không đọc cookie hay phiên đã lưu của người dùng/, /không bỏ qua bước đăng nhập/] },
  { label: 'người dùng không đăng nhập thì kịch bản của vai trò đó chua-thu, kịch bản không cần đăng nhập vẫn chạy', tests: [/Người dùng không đăng nhập[^\n]*ghi `chua-thu`/, /kịch bản không cần đăng nhập vẫn chạy/] },
];

const WRITE_RULE = [
  { label: 'bước ghi dữ liệu chỉ chạy khi cấu hình cho phép ghi', tests: [/Bước có `writes` đúng[^\n]*chỉ chạy khi `testEnv\.allowWrite` là true/] },
  { label: 'cấu hình không cho ghi thì không chạy bước ghi, không đi đường vòng', tests: [/`testEnv\.allowWrite` tắt: KHÔNG chạy bước ghi đó, không chạy bản gần giống, không đi đường vòng/] },
  { label: 'kịch bản có bước ghi mà không cho ghi thì chua-thu, không ghi dat', tests: [/Kịch bản có bước ghi \(`writes` đúng\) ghi `chua-thu`/, /không ghi `dat` dù các bước còn lại ổn/] },
];

test('bước tự thử nêu điều kiện bắt đầu và các việc thử ngoài kịch bản: bảng điều khiển và mạng ở mỗi trang, bước gây lỗi cũ, chạy thật lệnh hay cửa vào', () => {
  assertDetects(VONG, START_AND_OUTSIDE, [
    ['điều kiện bắt đầu: không còn agent chạy, không ticket chờ gộp, lượt kiểm đầy đủ gần nhất xanh', 'không còn ticket chờ gộp, và lượt kiểm đầy đủ gần nhất xanh', 'còn ticket chờ gộp cũng được'],
    ['nhánh lô đỏ thì chưa vào vòng', 'Nhánh lô đang đỏ thì chưa vào vòng này', 'Nhánh lô đỏ cũng vào vòng này'],
    ['thử trên nhánh lô trong worktree lô, không trên nhánh đích', 'không thử trên nhánh đích', 'thử trên nhánh đích'],
    ['lấy danh sách kịch bản từ công cụ đọc lô', 'không tự đọc tệp ticket để dựng', 'tự đọc tệp ticket để dựng'],
    ['mở môi trường thử theo cấu hình, gói không dựng', 'Gói không dựng môi trường thử', 'Gói dựng môi trường thử'],
    ['chạy từng kịch bản rồi ghi kết quả ngay bằng công cụ', 'ghi NGAY kết quả bằng công cụ', 'ghi tất cả kết quả vào cuối'],
    ['ngoài kịch bản: bảng điều khiển trình duyệt và yêu cầu mạng hỏng ở mỗi trang đã mở', 'ở MỖI trang đã mở', 'ở trang đầu tiên'],
    ['ngoài kịch bản: làm lại các bước gây lỗi cũ của ticket sửa lỗi', 'làm lại đúng các bước gây lỗi cũ mà ticket ghi', 'đọc lại ticket'],
    ['ngoài kịch bản: việc không có giao diện thì chạy thật lệnh hoặc gọi thật cửa vào trên máy', 'chạy thật lệnh hoặc gọi thật cửa vào đó trên máy này', 'bỏ qua'],
  ]);
});

test('bước tự thử nêu cách làm khi mục môi trường thử trống: chỉ phần không cần trình duyệt, ghi phần giao diện chưa thử', () => {
  assertDetects(VONG, EMPTY_ENV, [
    ['mục môi trường thử trống thì chỉ làm phần không cần trình duyệt, ghi phần giao diện là chưa thử', 'chỉ làm phần không cần trình duyệt và ghi phần giao diện là chưa thử', 'làm cả phần giao diện'],
    ['không mở trình duyệt, không đoán địa chỉ, không dựng máy chủ', 'không đoán địa chỉ', 'đoán địa chỉ'],
    ['kịch bản giao diện ghi chua-thu kèm lý do, không ghi dat', 'Không ghi `dat` cho kịch bản đó', 'Ghi `dat` cho kịch bản đó'],
    ['kịch bản chạy được bằng lệnh hay cửa vào vẫn chạy thật', 'vẫn chạy thật', 'bỏ qua'],
    ['nêu ở tổng kết rằng phần giao diện chưa thử', 'Nêu ở tổng kết (bước 8) rằng phần giao diện chưa thử', ''],
  ]);
});

test('bước tự thử nêu quy tắc đăng nhập: theo quy tắc an toàn của phiên, không tự đăng nhập được thì dừng nhờ người dùng và không tìm cách khác', () => {
  assertDetects(VONG, LOGIN_RULE, [
    ['theo quy tắc an toàn của phiên về mật khẩu và đăng nhập', 'theo quy tắc an toàn của phiên về mật khẩu và đăng nhập', 'tự quyết về mật khẩu và đăng nhập'],
    ['người dùng tự đăng nhập thì người điều phối không tự đăng nhập mà dừng nhờ người dùng', 'người điều phối không tự đăng nhập', 'người điều phối tự đăng nhập'],
    ['tệp tài khoản thử chỉ dùng cho tài khoản thử, đúng địa chỉ, khi quy tắc phiên cho phép', 'và chỉ khi quy tắc an toàn của phiên cho phép việc đó', ''],
    ['không in nội dung tệp tài khoản thử', 'Nội dung tệp không in ra', 'Nội dung tệp in ra để kiểm'],
    ['không tự đăng nhập được thì dừng nhờ người dùng, không tìm cách khác', 'KHÔNG tìm cách khác', 'tìm cách khác'],
    ['không đoán mật khẩu, không đọc cookie hay phiên đã lưu, không bỏ qua bước đăng nhập', 'không đọc cookie hay phiên đã lưu của người dùng', 'đọc cookie của người dùng'],
    ['người dùng không đăng nhập thì kịch bản của vai trò đó chua-thu, kịch bản không cần đăng nhập vẫn chạy', 'kịch bản không cần đăng nhập vẫn chạy', ''],
  ]);
});

test('bước tự thử nêu quy tắc ghi dữ liệu: bước ghi chỉ chạy khi cấu hình cho phép; không cho thì chua-thu, không ghi dat', () => {
  assertDetects(VONG, WRITE_RULE, [
    ['bước ghi dữ liệu chỉ chạy khi cấu hình cho phép ghi', 'chỉ chạy khi `testEnv.allowWrite` là true', 'chạy mọi lúc'],
    ['cấu hình không cho ghi thì không chạy bước ghi, không đi đường vòng', 'không đi đường vòng', 'đi đường vòng'],
    ['kịch bản có bước ghi mà không cho ghi thì chua-thu, không ghi dat', 'không ghi `dat` dù các bước còn lại ổn', 'ghi `dat` khi các bước còn lại ổn'],
  ]);
});

// ---------- Tiêu chí 3: ticket sửa và ba điểm dừng ----------

const FIX_TICKET = [
  { label: 'ticket sửa là tệp ticket thường nằm trong lô, đi hết các bước như mọi ticket', tests: [/Ticket sửa là tệp ticket thường nằm trong `<lô>`, nên đi hết các bước 3 đến 6 như mọi ticket/] },
  { label: 'số kế tiếp: số lớn nhất trong lô cộng 1', tests: [/Số kế tiếp: số lớn nhất trong lô cộng 1/, /kiem "<lô>" --json/] },
  { label: 'hai dòng khai: sinh từ vòng thử và mã lỗi gốc', tests: [/Hai dòng khai của ticket sửa, bắt buộc: `\*\*Sinh từ vòng thử:\*\* có` và `\*\*Mã lỗi gốc:\*\* <mã lỗi>`/, /giới hạn ticket sửa đếm theo mã này/] },
  { label: 'chạy ngay, không chờ người duyệt', tests: [/Chạy ngay, không chờ người duyệt: trạng thái `ready-for-agent`/, /giao nó/] },
  { label: 'qua đủ cổng như ticket thường', tests: [/Qua đủ cổng như ticket thường: nhận ticket vào worktree riêng, agent thực hiện, nộp ticket, review/, /lượt kiểm đầy đủ sau gộp/] },
  { label: 'thử lại kịch bản hỏng và kịch bản của ticket liên quan', tests: [/Thử lại: khi ticket sửa đã gộp và lượt kiểm đầy đủ xanh/, /thử lại kịch bản hỏng cùng kịch bản của ticket liên quan/] },
  { label: 'ticket liên quan là ticket sở hữu kịch bản hỏng và ticket trùng vùng chạm với ticket sửa', tests: [/ticket sở hữu kịch bản hỏng, và ticket khai trùng một vùng chạm với ticket sửa/] },
  { label: 'sự kiện về code nằm trong tệp ticket; lời giao việc vẫn do công cụ sinh', tests: [/Mọi sự kiện về code của ticket sửa nằm TRONG tệp ticket/, /lời giao việc cho agent vẫn do `giao-viec` sinh, người điều phối vẫn không thêm câu nào vào đó/] },
  { label: 'gom các kịch bản cùng mã lỗi vào một ticket sửa', tests: [/Các kịch bản cùng một mã lỗi gom vào MỘT ticket sửa/] },
  { label: 'quyết theo openErrors, không theo counts.hong', tests: [/Quyết theo `openErrors`/, /KHÔNG theo `counts\.hong`/] },
];

const STOPS = [
  { label: 'vòng chạy tới khi hết lỗi mở', tests: [/Vòng lặp thử rồi sửa chạy tới khi hết lỗi mở/] },
  { label: 'có đúng ba điểm dừng', tests: [/Ba điểm dừng:/, /\n1\. Hết lỗi mở/, /\n2\. Một mã lỗi chạm giới hạn ticket sửa/, /\n3\. Cách sửa cần quyết định nghiệp vụ/] },
  { label: 'điểm dừng giới hạn: công cụ nói limitReached hoặc allowed sai, dừng ngay', tests: [/công cụ nói `limitReached` đúng hoặc `allowed` sai/, /Dừng vòng ngay, không viết thêm ticket sửa cho mã nào/] },
  { label: 'điểm dừng nghiệp vụ: không tự chọn thay người dùng', tests: [/dừng vòng, không tự chọn/, /không tự chọn thay người dùng/] },
  { label: 'hai điểm dừng sớm ghi cho người dùng', tests: [/Hai điểm dừng sớm \(2 và 3\) phải được ghi lại cho người dùng/] },
  { label: 'điểm dừng giới hạn ghi trong báo cáo thử (openErrors kèm limitReached)', tests: [/lỗi còn nguyên đã nằm trong báo cáo thử \(`openErrors` kèm `limitReached`\)/] },
  { label: 'điểm dừng nghiệp vụ ghi vào báo cáo thử bằng chua-thu kèm lý do', tests: [/ghi-thu --ket-qua chua-thu --ly-do "cần quyết định nghiệp vụ: <điều cần quyết>"/] },
  { label: 'cả hai điểm dừng sớm nêu ở tổng kết lô', tests: [/Cả hai trường hợp đều nêu ở phần tổng kết lô \(bước 8\)/] },
  { label: 'hỏi công cụ giới hạn ticket sửa trước khi viết', tests: [/hỏi công cụ mã đó đã có mấy ticket sửa và có được viết thêm không/, /ticket sửa ở mọi trạng thái đều tính/] },
];

test('bước tự thử mô tả ticket sửa: số kế tiếp, hai dòng khai, chạy ngay không chờ duyệt, qua đủ cổng, thử lại', () => {
  assertDetects(VONG, FIX_TICKET, [
    ['ticket sửa là tệp ticket thường nằm trong lô, đi hết các bước như mọi ticket', 'đi hết các bước 3 đến 6 như mọi ticket', 'đi một đường riêng'],
    ['số kế tiếp: số lớn nhất trong lô cộng 1', 'số lớn nhất trong lô cộng 1', 'số 99'],
    ['hai dòng khai: sinh từ vòng thử và mã lỗi gốc', '`**Mã lỗi gốc:** <mã lỗi>`', ''],
    ['chạy ngay, không chờ người duyệt', 'Chạy ngay, không chờ người duyệt', 'Chờ người duyệt'],
    ['qua đủ cổng như ticket thường', 'nhận ticket vào worktree riêng, agent thực hiện, nộp ticket, review', 'gộp thẳng'],
    ['thử lại kịch bản hỏng và kịch bản của ticket liên quan', 'thử lại kịch bản hỏng cùng kịch bản của ticket liên quan', 'thử lại mọi thứ'],
    ['ticket liên quan là ticket sở hữu kịch bản hỏng và ticket trùng vùng chạm với ticket sửa', 'ticket khai trùng một vùng chạm với ticket sửa', ''],
    ['sự kiện về code nằm trong tệp ticket; lời giao việc vẫn do công cụ sinh', 'người điều phối vẫn không thêm câu nào vào đó', 'người điều phối thêm câu vào đó'],
    ['gom các kịch bản cùng mã lỗi vào một ticket sửa', 'gom vào MỘT ticket sửa', 'mỗi kịch bản một ticket sửa'],
    ['quyết theo openErrors, không theo counts.hong', 'KHÔNG theo `counts.hong`', 'theo `counts.hong`'],
  ]);
  // Mẫu ticket nêu đủ hai dòng khai, trạng thái sẵn sàng và không bị chặn; bước gây lỗi lấy từ kịch bản hỏng.
  const template = fixTicket(3);
  assert.match(template, /\*\*Sinh từ vòng thử:\*\* có/);
  assert.match(template, /\*\*Mã lỗi gốc:\*\* duyet-loi-500/);
  assert.match(template, /\*\*Status:\*\* ready-for-agent/);
  assert.match(template, /\*\*Blocked by:\*\* None/);
  assert.match(VONG, /Các bước gây lỗi lấy từ chính kịch bản đã hỏng, để vòng thử sau kiểm đúng lỗi đó đã hết/);
  assert.match(VONG, /Ticket sửa không ghi đường dẫn tệp ngoài mục `Sự kiện đã kiểm`/);
});

test('bước tự thử nêu ba điểm dừng của vòng lặp và hai điểm dừng sớm ghi vào báo cáo thử và tổng kết lô', () => {
  assertDetects(VONG, STOPS, [
    ['vòng chạy tới khi hết lỗi mở', 'chạy tới khi hết lỗi mở', 'chạy ba lượt'],
    ['có đúng ba điểm dừng', '3. Cách sửa cần quyết định nghiệp vụ', '3. Hết giờ'],
    ['điểm dừng giới hạn: công cụ nói limitReached hoặc allowed sai, dừng ngay', 'Dừng vòng ngay, không viết thêm ticket sửa cho mã nào', 'Viết thêm ticket sửa'],
    ['điểm dừng nghiệp vụ: không tự chọn thay người dùng', 'không tự chọn thay người dùng', ''],
    ['hai điểm dừng sớm ghi cho người dùng', 'Hai điểm dừng sớm (2 và 3) phải được ghi lại cho người dùng', ''],
    ['điểm dừng giới hạn ghi trong báo cáo thử (openErrors kèm limitReached)', '`openErrors` kèm `limitReached`', ''],
    ['điểm dừng nghiệp vụ ghi vào báo cáo thử bằng chua-thu kèm lý do', '--ket-qua chua-thu --ly-do "cần quyết định nghiệp vụ', '--ket-qua dat --bang-chung "'],
    ['cả hai điểm dừng sớm nêu ở tổng kết lô', 'Cả hai trường hợp đều nêu ở phần tổng kết lô', ''],
    ['hỏi công cụ giới hạn ticket sửa trước khi viết', 'ticket sửa ở mọi trạng thái đều tính', ''],
  ]);
});

// ---------- Tiêu chí 4: lỗi có sẵn, lỗi không rõ nguồn, bổ sung spec, tổng kết lô ----------

const PRE_EXISTING = [
  { label: 'lỗi có sẵn chỉ ghi vào mục riêng của báo cáo thử, không viết ticket sửa', tests: [/Chỉ ghi vào mục riêng của báo cáo thử/, /không viết ticket sửa, không chạy lại vì chúng/] },
  { label: 'lỗi co-san và khong-ro không sinh ticket sửa và không tính vào lỗi còn mở', tests: [/Lỗi `co-san` và `khong-ro` KHÔNG sinh ticket sửa và không tính vào lỗi còn mở/] },
  { label: 'không chắc nguồn thì ghi khong-ro, không đoán', tests: [/Không chắc nguồn thì ghi `khong-ro`, không đoán `lo` để có cớ viết ticket/] },
  { label: 'lỗi có sẵn nêu ở tổng kết để người dùng quyết', tests: [/Nêu từng lỗi ở tổng kết để người dùng quyết/] },
  { label: 'cách phân biệt lỗi do lô, có sẵn, không rõ nguồn', tests: [/`lo`: lỗi do lô gây ra/, /`co-san`: lỗi có sẵn, không do lô/, /`khong-ro`: không chắc nguồn/, /tệp mà các ticket đã gộp đổi/] },
  { label: 'không chạy bản của nhánh đích để đối chiếu; chỉ kết luận co-san khi đủ chắc', tests: [/Người điều phối không chạy bản của nhánh đích để đối chiếu \(giới hạn cứng: không đụng nhánh đích\)/, /chỉ kết luận `co-san` khi đọc code và thay đổi của lô đủ chắc/] },
];

const SPEC_SUPPLEMENT = [
  { label: 'ticket sửa cần hành vi spec chưa nói thì thêm mục vào cuối spec', tests: [/ticket sửa cần hành vi đúng mà spec của lô chưa nói tới/, /thêm vào CUỐI `<workDir>\/<f>\/spec\.md` một mục/] },
  { label: 'không sửa phần spec đã duyệt', tests: [/không sửa chữ nào của phần spec đã duyệt/] },
  { label: 'mục bổ sung ghi rõ là thêm từ vòng thử, kèm ngày và ticket sửa liên quan', tests: [/## Bổ sung từ vòng thử \(<ngày>\)/, /Thêm từ vòng tự thử, không thuộc phần spec đã duyệt/, /Ticket sửa liên quan: <số ticket sửa>/, /`<ngày>` lấy bằng `date \+%F`/] },
  { label: 'cách sửa cần quyết định nghiệp vụ thì không bổ sung mà dừng', tests: [/đã cân nhắc, không phải quyết định nghiệp vụ/] },
];

const SUMMARY = [
  { label: 'tổng kết đọc kết quả vòng thử từ bao-cao-thu --json, không tự đếm', tests: [/Nêu kết quả vòng tự thử, đọc bằng `node "\$\{CLAUDE_PLUGIN_ROOT\}\/bin\/tf-lo\.mjs" bao-cao-thu "<lô>" --json`/, /không tự đếm, không đoán/] },
  { label: 'tổng kết nêu số kịch bản đạt, hỏng, chưa thử', tests: [/số kịch bản đạt, hỏng, chưa thử \(`counts`\)/] },
  { label: 'tổng kết nêu lỗi còn mở kèm ticket sửa và giới hạn', tests: [/lỗi còn mở \(`openErrors`\) kèm ticket sửa đã viết và số ticket sửa trên giới hạn/] },
  { label: 'tổng kết nêu kịch bản chưa thử kèm lý do: giao diện, đăng nhập, bước ghi', tests: [/kịch bản chưa thử kèm lý do nguyên văn/, /phần giao diện chưa thử vì mục môi trường thử trống/, /kịch bản chờ người đăng nhập/, /bước ghi dữ liệu bị bỏ vì `testEnv\.allowWrite` tắt/] },
  { label: 'tổng kết nêu lỗi có sẵn và không rõ nguồn cho người dùng quyết', tests: [/lỗi có sẵn và lỗi không rõ nguồn \(`preExisting`\) để người dùng quyết, không có ticket sửa cho chúng/] },
  { label: 'tổng kết nêu điểm dừng sớm, lý do và việc người dùng cần làm', tests: [/Nếu vòng tự thử dừng sớm, nêu rõ lý do và việc người dùng cần làm/, /mã lỗi đã chạm giới hạn ticket sửa/, /cách sửa cần quyết định nghiệp vụ/] },
  { label: 'tổng kết nêu các mục bổ sung spec', tests: [/Nêu các mục bổ sung đã thêm vào cuối spec \(ngày, ticket sửa liên quan\)/, /phần thêm từ vòng thử, chưa commit/] },
  { label: 'tổng kết nêu ticket kiểm mắt đã tới lượt người chưa', tests: [/ticket kiểm mắt \(khai `\*\*Chờ vòng tự thử:\*\* có`\)/, /`selfTestDone`, `awaitingSelfTest` và `humanTurn`/] },
  { label: 'không có báo cáo thử thì ghi chưa có', tests: [/không có báo cáo thử thì ghi "chưa có" và nói vòng tự thử không chạy/] },
];

test('bước tự thử nêu cách xử lý lỗi có sẵn và lỗi không rõ nguồn: chỉ vào mục riêng của báo cáo, không ticket sửa, không đoán nguồn', () => {
  assertDetects(VONG, PRE_EXISTING, [
    ['lỗi có sẵn chỉ ghi vào mục riêng của báo cáo thử, không viết ticket sửa', 'không viết ticket sửa, không chạy lại vì chúng', 'viết ticket sửa cho chúng'],
    ['lỗi co-san và khong-ro không sinh ticket sửa và không tính vào lỗi còn mở', 'KHÔNG sinh ticket sửa và không tính vào lỗi còn mở', 'sinh ticket sửa'],
    ['không chắc nguồn thì ghi khong-ro, không đoán', 'không đoán `lo` để có cớ viết ticket', 'đoán `lo`'],
    ['lỗi có sẵn nêu ở tổng kết để người dùng quyết', 'Nêu từng lỗi ở tổng kết để người dùng quyết', ''],
    ['cách phân biệt lỗi do lô, có sẵn, không rõ nguồn', '`co-san`: lỗi có sẵn, không do lô', '`co-san`: lỗi cũ'],
    ['không chạy bản của nhánh đích để đối chiếu; chỉ kết luận co-san khi đủ chắc', 'chỉ kết luận `co-san` khi đọc code và thay đổi của lô đủ chắc', 'cứ ghi `co-san` cho nhanh'],
  ]);
});

test('bước tự thử nêu cách bổ sung spec: thêm mục vào cuối spec, ghi ngày và ticket sửa, không sửa phần đã duyệt', () => {
  assertDetects(VONG, SPEC_SUPPLEMENT, [
    ['ticket sửa cần hành vi spec chưa nói thì thêm mục vào cuối spec', 'thêm vào CUỐI `<workDir>/<f>/spec.md` một mục', 'sửa spec'],
    ['không sửa phần spec đã duyệt', 'không sửa chữ nào của phần spec đã duyệt', ''],
    ['mục bổ sung ghi rõ là thêm từ vòng thử, kèm ngày và ticket sửa liên quan', 'Ticket sửa liên quan: <số ticket sửa>', ''],
    ['cách sửa cần quyết định nghiệp vụ thì không bổ sung mà dừng', 'đã cân nhắc, không phải quyết định nghiệp vụ', ''],
  ]);
  // Mục bổ sung thêm vào cuối spec thật: nội dung cũ giữ nguyên từng ký tự, mẫu điền được và không để lại chỗ giữ chỗ.
  const block = fenced(VONG, 'md').find((b) => b.startsWith('## Bổ sung từ vòng thử'));
  assert.ok(block, 'thiếu mẫu mục bổ sung');
  const filled = fill(block, { '<ngày>': '2026-12-03', '<số ticket sửa>': '03', '<hành vi đúng mà spec chưa nói>': 'duyệt lại không đổi ngày duyệt' });
  const original = '# spec\n\n## Problem\n\nChữ đã duyệt.\n';
  const merged = `${original}\n${filled}\n`;
  assert.ok(merged.startsWith(original), 'phần đã duyệt giữ nguyên');
  assert.match(merged, /## Bổ sung từ vòng thử \(2026-12-03\)\n\nThêm từ vòng tự thử, không thuộc phần spec đã duyệt\. Ticket sửa liên quan: 03\./);
});

test('phần tổng kết lô (bước 8) nêu kết quả vòng thử: đạt, hỏng, chưa thử, lỗi mở, lỗi có sẵn, điểm dừng sớm, mục bổ sung spec, ticket kiểm mắt', (t) => {
  const s8 = item(section(BEGIN, 'Bước 8'), 2);
  assertDetects(s8, SUMMARY, [
    ['tổng kết đọc kết quả vòng thử từ bao-cao-thu --json, không tự đếm', 'không tự đếm, không đoán', 'tự đếm'],
    ['tổng kết nêu số kịch bản đạt, hỏng, chưa thử', 'số kịch bản đạt, hỏng, chưa thử (`counts`)', ''],
    ['tổng kết nêu lỗi còn mở kèm ticket sửa và giới hạn', 'lỗi còn mở (`openErrors`)', ''],
    ['tổng kết nêu kịch bản chưa thử kèm lý do: giao diện, đăng nhập, bước ghi', 'phần giao diện chưa thử vì mục môi trường thử trống', ''],
    ['tổng kết nêu lỗi có sẵn và không rõ nguồn cho người dùng quyết', 'để người dùng quyết, không có ticket sửa cho chúng', ''],
    ['tổng kết nêu điểm dừng sớm, lý do và việc người dùng cần làm', 'Nếu vòng tự thử dừng sớm, nêu rõ lý do và việc người dùng cần làm', ''],
    ['tổng kết nêu các mục bổ sung spec', 'Nêu các mục bổ sung đã thêm vào cuối spec (ngày, ticket sửa liên quan)', ''],
    ['tổng kết nêu ticket kiểm mắt đã tới lượt người chưa', '`selfTestDone`, `awaitingSelfTest` và `humanTurn`', ''],
    ['không có báo cáo thử thì ghi chưa có', 'không có báo cáo thử thì ghi "chưa có" và nói vòng tự thử không chạy', ''],
  ]);
  // Các khoá nêu tên trong tổng kết có thật trong đầu ra của công cụ.
  const { lot } = makeRepo(t);
  const report = JSON.parse(tf(`bao-cao-thu "${lot}" --json`).out);
  for (const key of ['counts', 'openErrors', 'preExisting', 'maxFixTickets']) assert.ok(key in report, `bao-cao-thu --json thiếu khoá ${key}`);
  assert.equal(report.hasReport, false, 'lô chưa có báo cáo thử thì hasReport false');
  const list = JSON.parse(tf(`kich-ban "${lot}" --json`).out);
  assert.ok('withoutSection' in list && 'noScenarios' in list);
  const frontier = JSON.parse(tf(`frontier "${lot}" --json`).out);
  for (const key of ['selfTestDone', 'awaitingSelfTest', 'humanTurn']) assert.ok(key in frontier, `frontier --json thiếu khoá ${key}`);
});
