// Lệnh xem kết quả lô (commands/review.md) đọc phần tổng hợp của báo cáo thử.
// Tiêu chí hành vi: lệnh `bao-cao-thu` lấy ra từ chính văn bản lệnh, thay chỗ giữ chỗ bằng thư mục lô tạm rồi chạy thật
// như tiến trình con, trên lô tạm có báo cáo thử và trên lô tạm không có. Tiêu chí nói về văn bản của lệnh (phần báo cáo,
// luật chỉ đọc, dòng "Bước tiếp theo") được kiểm bằng nội dung văn bản. Không mạng, không git, không đồng hồ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const ctx = createContext(PACKAGE_ROOT);
const fm = parseFrontmatter(ctx.read('commands/review.md'));
assert.ok(fm.ok, fm.error);
const body = fm.body;

function section(heading) {
  const lines = body.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

function reportItem(title) {
  const lines = section('Bước 7').split('\n');
  const start = lines.findIndex((l) => /^\d+\. /.test(l) && l.includes(`**${title}`));
  assert.ok(start !== -1, `báo cáo thiếu mục "${title}"`);
  const end = lines.findIndex((l, i) => i > start && /^\d+\. /.test(l));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

/** Công cụ của gói chạy trực tiếp (chỉ để dựng lô tạm có báo cáo thử). */
function tfLo(args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env: cleanEnv(), encoding: 'utf8' });
  assert.equal(r.status, 0, `${args.join(' ')}: ${r.stderr}${r.stdout}`);
}

/** Lệnh `bao-cao-thu` đúng như viết trong khối lệnh của bước 3 của commands/review.md. */
function commandFromText() {
  const lines = section('Bước 3')
    .split('\n')
    .filter((l) => /^node "\$\{CLAUDE_PLUGIN_ROOT\}\/bin\/tf-lo\.mjs" bao-cao-thu /.test(l));
  assert.equal(lines.length, 1, `bước 3 phải có đúng một lệnh bao-cao-thu: ${lines}`);
  assert.ok(lines[0].includes('<thư mục lô>'), 'lệnh phải dùng chỗ giữ chỗ <thư mục lô>');
  return lines[0];
}

/** Chạy lệnh lấy từ văn bản: thay chỗ giữ chỗ bằng thư mục lô tạm, `${CLAUDE_PLUGIN_ROOT}` do shell mở ra. */
function runCommandFromText(dir) {
  const cmd = commandFromText().replaceAll('<thư mục lô>', `'${dir}'`);
  const r = spawnSync('sh', ['-c', cmd], { cwd: os.tmpdir(), env: { ...cleanEnv(), CLAUDE_PLUGIN_ROOT: PACKAGE_ROOT }, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr, out: r.stdout ? JSON.parse(r.stdout) : null };
}

const scenarios = (...names) =>
  `## Kịch bản thử\n\n${names.map((name) => `### ${name}\n1. Mở trang\n**Kết quả mong đợi:** thấy kết quả của ${name}\n`).join('\n')}`;
const ticket = (n, { status = 'dat', head = '', body: rest = '' } = {}) =>
  `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** ${status}\n\n${head}- [ ] một tiêu chí\n\n${rest}`;

/** Lô tạm: 01 {Tạo, Sửa}, 02 {Xoá, Lọc}, 03 là ticket sửa của mã lỗi luu-khong-hien. */
function makeBatch(t, { withReport }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-review-thu-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, '01-a.md'), ticket('01', { body: scenarios('Tạo bản ghi', 'Sửa bản ghi') }));
  fs.writeFileSync(path.join(dir, '02-b.md'), ticket('02', { body: scenarios('Xoá bản ghi', 'Lọc bản ghi') }));
  fs.writeFileSync(path.join(dir, '03-sua.md'), ticket('03', { head: '**Sinh từ vòng thử:** có\n\n**Mã lỗi gốc:** luu-khong-hien\n\n' }));
  if (withReport) {
    tfLo(['ghi-thu', dir, '--ticket', '1', '--kich-ban', 'Tạo bản ghi', '--ket-qua', 'hong', '--luot', '1', '--ma-loi', 'luu-khong-hien', '--bang-chung', 'nút lưu không bấm được']);
    tfLo(['ghi-thu', dir, '--ticket', '1', '--kich-ban', 'Sửa bản ghi', '--ket-qua', 'dat', '--luot', '1', '--bang-chung', 'tên mới hiện']);
    tfLo(['ghi-thu', dir, '--ticket', '2', '--kich-ban', 'Xoá bản ghi', '--ket-qua', 'hong', '--luot', '1', '--ma-loi', 'loi-co-san', '--nguon', 'co-san', '--bang-chung', 'có cả trên nhánh đích']);
    tfLo(['ghi-thu', dir, '--ticket', '2', '--kich-ban', 'Lọc bản ghi', '--ket-qua', 'chua-thu', '--luot', '1', '--ly-do', 'hết giờ thử']);
    tfLo(['thu-xong', dir, '--luot', '1']);
  }
  return dir;
}

/** Ảnh chụp mọi tệp trong thư mục (tên và nội dung), để chứng minh lệnh không ghi gì. */
function snapshot(dir) {
  const out = {};
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out[path.relative(dir, p)] = fs.readFileSync(p, 'utf8');
    }
  };
  walk(dir);
  return out;
}

// ---------------------------------------------------------------------------
// Tiêu chí 1: lệnh bao-cao-thu trong văn bản lệnh chạy thật trên lô có và không có báo cáo thử.

test('lệnh bao-cao-thu lấy từ văn bản commands/review.md chạy thật trên lô tạm có báo cáo thử: đủ số, lỗi còn mở kèm ticket sửa, lỗi có sẵn, vòng thử', (t) => {
  const dir = makeBatch(t, { withReport: true });
  const r = runCommandFromText(dir);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.out.ok, true);
  assert.equal(r.out.hasReport, true);
  assert.deepEqual(r.out.counts, { dat: 1, hong: 2, chuaThu: 1, total: 4 });
  assert.deepEqual(r.out.openErrors.map((e) => [e.code, e.fixTickets, e.scenarios.map((s) => s.name)]), [['luu-khong-hien', [3], ['Tạo bản ghi']]]);
  assert.deepEqual(r.out.preExisting.map((e) => [e.code, e.origin]), [['loi-co-san', 'co-san']]);
  assert.equal(r.out.roundDone, true);
  assert.deepEqual(r.out.doneRounds, [1]);
  const notTried = r.out.scenarios.find((s) => s.name === 'Lọc bản ghi');
  assert.equal(notTried.result, 'chua-thu');
  assert.equal(notTried.reason, 'hết giờ thử');
});

test('lệnh bao-cao-thu lấy từ văn bản chạy thật trên lô tạm không có báo cáo thử: hasReport false, mọi kịch bản chưa thử, không lỗi nào', (t) => {
  const dir = makeBatch(t, { withReport: false });
  const r = runCommandFromText(dir);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.out.hasReport, false);
  assert.deepEqual(r.out.counts, { dat: 0, hong: 0, chuaThu: 4, total: 4 });
  assert.deepEqual(r.out.openErrors, []);
  assert.deepEqual(r.out.preExisting, []);
  assert.equal(r.out.roundDone, false);
  assert.ok(r.out.scenarios.every((s) => s.result === 'chua-thu' && s.recorded === false));
});

test('mọi khoá JSON của bao-cao-thu mà bước 3 nhắc có thật trong đầu ra thật, và ngược lại các khoá chính của đầu ra đều được nhắc', (t) => {
  const withReport = runCommandFromText(makeBatch(t, { withReport: true })).out;
  const s3 = section('Bước 3');
  const part = s3.slice(s3.indexOf('`bao-cao-thu` (chỉ đọc'));
  assert.ok(part.length > 100, 'thiếu đoạn mô tả bao-cao-thu trong bước 3');
  const keys = ['hasReport', 'counts', 'dat', 'hong', 'chuaThu', 'total', 'openErrors', 'code', 'scenarios', 'fixTickets', 'fixCount', 'limitReached', 'preExisting', 'origin', 'maxFixTickets', 'maxFixTicketsSource', 'roundDone', 'doneRounds'];
  for (const key of keys) assert.ok(part.includes(`\`${key}\``) || part.includes(`\`${key}[]\``), `bước 3 thiếu khoá: ${key}`);
  for (const key of ['hasReport', 'counts', 'openErrors', 'preExisting', 'maxFixTickets', 'maxFixTicketsSource', 'roundDone', 'doneRounds', 'scenarios']) assert.ok(key in withReport, `đầu ra thiếu khoá: ${key}`);
  for (const key of ['dat', 'hong', 'chuaThu', 'total']) assert.ok(key in withReport.counts, `counts thiếu khoá: ${key}`);
  for (const key of ['code', 'scenarios', 'fixTickets', 'fixCount', 'limitReached']) assert.ok(key in withReport.openErrors[0], `openErrors thiếu khoá: ${key}`);
  assert.ok('origin' in withReport.preExisting[0]);
});

// ---------------------------------------------------------------------------
// Tiêu chí 2: nội dung báo cáo có phần kết quả vòng thử, "chưa có" khi không có báo cáo thử.

test('báo cáo có mục "Kết quả vòng thử" với số đạt, hỏng, chưa thử, lỗi còn mở kèm ticket sửa, lỗi có sẵn và lý do dừng sớm', () => {
  const item = reportItem('Kết quả vòng thử');
  assert.match(item, /từ `bao-cao-thu`, không tự đếm, không đoán/);
  assert.match(item, /\*\*số kịch bản đạt, hỏng, chưa thử\*\* \(`counts\.dat`, `counts\.hong`, `counts\.chuaThu`/);
  assert.match(item, /\*\*lỗi còn mở\*\* \(`openErrors`\)/);
  assert.match(item, /\*\*ticket sửa đã xử lý\*\* nó \(`fixTickets`/);
  assert.match(item, /\*\*lỗi có sẵn hoặc không rõ nguồn\*\* \(`preExisting`\)/);
  assert.match(item, /không tính vào lỗi còn mở/);
  assert.match(item, /\*\*lý do vòng thử dừng sớm\*\*/);
  assert.match(item, /không đọc ra thì nói rõ không đọc ra lý do, không đoán/);
});

test('lô không có báo cáo thử thì phần kết quả vòng thử ghi "chưa có", không đoán', () => {
  const item = reportItem('Kết quả vòng thử');
  assert.match(item, /`hasReport` là `false`\): ghi "chưa có" cho cả phần này/);
  assert.match(section('Bước 3'), /`hasReport`: `false` là lô không có báo cáo thử\. Khi đó phần kết quả vòng thử ghi "chưa có"[^\n]*không đoán/);
  assert.match(body, /Lô không có báo cáo thử thì ghi "chưa có", không đoán/);
  assert.match(reportItem('Đã kiểm / Không kiểm được'), /lô không có báo cáo thử hoặc báo cáo thử hỏng \(kết quả vòng thử là "chưa có"\)/);
});

test('mục "Kết quả vòng thử" nằm sau tổng hợp của lô và trước nhận định code thật; lô có lỗi hay báo cáo hỏng thì không điền số', () => {
  const s7 = section('Bước 7');
  const order = ['**Tổng hợp của lô**', '**Kết quả vòng thử**', '**Nhận định code thật**', '**Đã kiểm / Không kiểm được:**', '**Bước tiếp theo**'].map((h) => s7.indexOf(h));
  assert.ok(order.every((i) => i !== -1), `báo cáo thiếu mục: ${order}`);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.match(reportItem('Kết quả vòng thử'), /báo cáo thử hỏng \(`bao-cao-thu` thoát 2\) hay lô có lỗi \(thoát 1\): ghi lý do không có số và không điền số nào/);
  assert.match(section('Bước 3'), /Mã thoát 2: báo cáo thử hỏng hoặc không đọc được; nêu đúng thông báo lỗi, không đoán/);
});

test('xem một ticket thì kết quả vòng thử vẫn là của cả lô', () => {
  assert.match(section('Bước 2'), /phần kết quả vòng thử cũng vẫn là của cả lô/);
  assert.match(reportItem('Kết quả vòng thử'), /luôn là của cả lô, kể cả khi người dùng chỉ hỏi một ticket/);
});

test('lý do dừng sớm chỉ nêu điều đọc được từ báo cáo thử, không đoán', () => {
  const s3 = section('Bước 3');
  assert.match(s3, /Báo cáo thử không có trường riêng cho lý do vòng thử dừng sớm/);
  assert.match(s3, /`limitReached` đúng là dừng vì chạm giới hạn ticket sửa/);
  assert.match(s3, /kịch bản `chua-thu` kèm `reason` thì nêu nguyên văn lý do/);
  assert.match(s3, /`roundDone` sai thì vòng thử chưa ghi xong/);
  assert.match(s3, /ghi "không đọc ra lý do dừng sớm trong báo cáo thử", không đoán/);
});

// ---------------------------------------------------------------------------
// Tiêu chí 3: vẫn chỉ đọc; "Bước tiếp theo" không coi lô là ổn khi còn lỗi mở từ vòng thử.

test('chạy lệnh bao-cao-thu lấy từ văn bản không đổi một tệp nào trong lô, có hay không có báo cáo thử', (t) => {
  for (const withReport of [true, false]) {
    const dir = makeBatch(t, { withReport });
    const before = snapshot(dir);
    assert.equal(runCommandFromText(dir).code, 0);
    assert.deepEqual(snapshot(dir), before, `lô ${withReport ? 'có' : 'không có'} báo cáo thử bị đổi sau khi chạy lệnh`);
    assert.equal(fs.existsSync(path.join(dir, 'bao-cao-thu.json')), withReport, 'lệnh không được tạo hay xoá báo cáo thử');
  }
});

test('văn bản lệnh không gọi lệnh-con ghi nào của tf-lo, kể cả lệnh ghi báo cáo thử', () => {
  const called = [...body.matchAll(/tf-lo\.mjs"?\s+([a-z][a-z0-9-]*)/g)].map((m) => m[1]);
  assert.ok(called.includes('bao-cao-thu'));
  for (const name of called) assert.ok(!['ghi', 'ghi-thu', 'thu-xong', 'moc-lo'].includes(name), `lệnh xem kết quả lô không được gọi lệnh ghi: ${name}`);
  assert.match(section('Bước 3'), /lệnh này không ghi kết quả thử và không ghi vòng thử xong/);
  assert.match(body, /lệnh này không ghi, không bổ sung, không sửa báo cáo thử/);
});

test('dòng "Bước tiếp theo": còn lỗi mở từ vòng thử thì không phải ổn mà là hỏng hoặc thiếu; lỗi có sẵn không chặn ổn nhưng vẫn được nêu', () => {
  const next = section('Bước 8');
  const lines = next.split('\n');
  const ok = lines.find((l) => l.startsWith('- **Ổn**'));
  const broken = lines.find((l) => l.startsWith('- **Hỏng hoặc thiếu**'));
  assert.ok(ok && broken);
  assert.match(ok, /vòng thử không còn lỗi mở: `openErrors` của `bao-cao-thu` rỗng/);
  assert.match(ok, /còn lỗi mở, hoặc báo cáo thử hỏng nên không biết còn lỗi mở hay không, thì KHÔNG phải ổn, thuộc trường hợp "Hỏng hoặc thiếu"/);
  assert.match(ok, /lỗi có sẵn hoặc không rõ nguồn không chặn ổn nhưng vẫn nêu trong báo cáo/);
  assert.match(broken, /lỗi còn mở từ vòng thử trong `openErrors`/);
  assert.match(broken, /`Bước tiếp theo: \/ticket-flow:start <mô tả việc sửa>`/);
  assert.match(broken, /`limitReached` là `true` thì nói rõ mã lỗi đã chạm giới hạn ticket sửa/);
  // Thứ tự ưu tiên giữ nguyên: hỏng hoặc thiếu vẫn đứng trước "ổn".
  const order = /thứ tự ưu tiên: ([^.]+)\./.exec(next)[1].split('→').map((s) => s.trim());
  assert.ok(order.indexOf('hỏng hoặc thiếu') < order.indexOf('ổn'));
});
