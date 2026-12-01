// Kiểm cấu trúc phần số đo của lệnh /review (commands/review.md): lấy số đo và phần tổng hợp từ
// lệnh dòng lệnh lô (`tf-lo tong-hop`), bảng thời gian từng ticket, so với mục tiêu 5 đến 7 phút,
// ticket thiếu số đo ghi "chưa có".
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { FAILURE_KINDS, PHASES } from '../lib/tickets/metrics.mjs';

const FILE = 'commands/review.md';
const ctx = createContext(PACKAGE_ROOT);
const fm = parseFrontmatter(ctx.read(FILE));
assert.ok(fm.ok, fm.error);
const body = fm.body;

/** Phần thân từ tiêu đề `## <đầu>` tới tiêu đề `## ` kế tiếp. */
function section(heading) {
  const lines = body.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Mục báo cáo đánh số `N. **<tiêu đề>…` trong bước 7, tới mục đánh số kế tiếp. */
function reportItem(title) {
  const s7 = section('Bước 7');
  const lines = s7.split('\n');
  const start = lines.findIndex((l) => /^\d+\. /.test(l) && l.includes(`**${title}`));
  assert.ok(start !== -1, `báo cáo thiếu mục "${title}"`);
  const end = lines.findIndex((l, i) => i > start && /^\d+\. /.test(l));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

function runTfLo(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  return spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs'), ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
}

// Tiêu chí 1: số đo và phần tổng hợp lấy từ lệnh dòng lệnh lô, không tự tính.
test('lệnh đọc số đo và phần tổng hợp bằng tf-lo tong-hop --json, không tự tính', () => {
  const s3 = section('Bước 3');
  assert.ok(s3.includes('node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" tong-hop <thư mục lô> --json'));
  const rules = body.slice(0, body.indexOf('## '));
  assert.match(rules, /lấy nguyên từ lệnh dòng lệnh của gói/);
  assert.match(rules, /không tự cộng, không tự tính trung bình, trung vị hay tỉ lệ/);
  assert.match(s3, /nguồn duy nhất của mọi số đo/);
  assert.match(s3, /không tự tính lại/);
  // Lệnh vẫn chỉ đọc: không gọi lệnh-con ghi.
  assert.ok(!body.includes('tf-lo.mjs" ghi'), 'không được gọi tf-lo ghi');
});

test('khoá JSON lệnh dựa vào có thật trong đầu ra tong-hop (timing, failures, summary)', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-so-do-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const ticket = (n, extra) => `# ${n}: T\n\n**What to build:** x\n\n**Blocked by:** None\n\n**Status:** dat\n\n- [x] một\n\n## Kết quả\n\n- Trạng thái: dat\n${extra}`;
  fs.writeFileSync(path.join(dir, '01-a.md'), ticket('01', '- Thời gian (giây): thực hiện 100, test 20, review 30, gộp 10, sửa lại 40, tổng 200\n- Các lần trượt: hook\n'));
  fs.writeFileSync(path.join(dir, '02-b.md'), ticket('02', ''));
  const r = runTfLo(['tong-hop', dir, '--json']);
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  const s3 = section('Bước 3');
  const [t1, t2] = out.tickets;
  for (const key of ['number', 'file', 'status', 'timing', 'failures']) assert.ok(key in t1, `tong-hop --json thiếu ${key}`);
  for (const [key] of PHASES) assert.ok(key in t1.timing, `timing thiếu chặng ${key}`);
  assert.ok('total' in t1.timing);
  for (const key of [...PHASES.map(([k]) => k), 'total', 'timing', 'failures']) assert.ok(s3.includes(`\`${key}\``), `bước 3 thiếu khoá: ${key}`);
  // `merge-check` do ticket 06 thêm vào công cụ; lệnh xem lô nêu nó ở ticket sau, nên chưa bắt buộc ở đây.
  for (const [key] of FAILURE_KINDS.filter(([k]) => k !== 'merge-check')) assert.ok(s3.includes(`\`${key}\``), `bước 3 thiếu loại lý do: ${key}`);
  for (const key of Object.keys(out.summary)) assert.ok(s3.includes(`\`${key}\``), `bước 3 thiếu khoá summary: ${key}`);
  // Ticket thiếu số đo: đúng như lệnh mô tả.
  assert.equal(t2.timing, null);
  assert.equal(t2.failures, null);
  assert.deepEqual(out.summary.unmeasured, [2]);
});

// Tiêu chí 2: bảng thời gian từng ticket và phần tổng hợp so với mục tiêu 5 đến 7 phút.
test('báo cáo có bảng thời gian từng ticket đủ cột chặng, tổng và số lần trượt kèm loại', () => {
  const item = reportItem('Bảng thời gian từng ticket');
  const header = item.split('\n').find((l) => l.trim().startsWith('| Số |'));
  assert.ok(header, 'thiếu bảng thời gian');
  for (const [, label] of PHASES) assert.ok(header.toLowerCase().includes(label), `bảng thiếu cột chặng ${label}`);
  assert.match(header, /Tổng/);
  assert.match(header, /Số lần trượt \(loại\)/);
  assert.match(item, /số lấy nguyên từ `tong-hop`/);
});

test('báo cáo có phần tổng hợp của lô đủ bốn số liệu, so với mục tiêu 5 đến 7 phút (300 đến 420 giây)', () => {
  const item = reportItem('Tổng hợp của lô');
  assert.match(item, /từ `summary` của `tong-hop`, không tự tính/);
  assert.match(item, /trung bình và trung vị/);
  assert.match(item, /tỉ lệ đạt ngay lượt đầu/);
  assert.match(item, /số lần trượt theo loại/);
  assert.match(item, /so với mục tiêu: ticket nhỏ đạt ngay lượt đầu trong 5 đến 7 phút \(300 đến 420 giây\)/);
  assert.match(item, /dưới 300 là nhanh hơn mục tiêu/);
  assert.match(item, /từ 300 đến 420 là nằm trong mục tiêu/);
  assert.match(item, /trên 420 là chậm hơn mục tiêu/);
  assert.match(item, /không kết luận đạt hay trượt mục tiêu khi chưa có số/);
});

test('hai mục số đo đứng sau bảng từng ticket và trước nhận định code thật', () => {
  const s7 = section('Bước 7');
  const at = (h) => s7.indexOf(h);
  const order = ['**Bảng từng ticket**', '**Bảng thời gian từng ticket**', '**Tổng hợp của lô**', '**Nhận định code thật**', '**Đã kiểm / Không kiểm được:**'].map(at);
  assert.ok(order.every((i) => i !== -1), `báo cáo thiếu mục: ${order}`);
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'thứ tự mục báo cáo sai');
});

// Tiêu chí 3: ticket thiếu số đo ghi "chưa có".
test('lệnh nói ticket thiếu số đo ghi "chưa có", không đoán, không điền 0, không đưa vào phép tính', () => {
  const s3 = section('Bước 3');
  assert.match(s3, /Thiếu số đo thì ghi "chưa có", không đoán/);
  assert.match(s3, /`unmeasured`/);
  assert.match(s3, /không điền 0 hay số ước lượng/i);
  assert.match(s3, /không đưa ticket thiếu số đo vào bất kỳ phép tính nào/);
  assert.match(reportItem('Bảng thời gian từng ticket'), /Ô thiếu số đo ghi "chưa có", không đoán/);
  assert.match(reportItem('Tổng hợp của lô'), /`null` thì ghi "chưa có"/);
});

test('lô có lỗi thì tong-hop thoát 1 và lệnh ghi điều đó vào "Không kiểm được"', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-so-do-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, '01-a.md'), '# 01: A\n\n**What to build:** x\n\n**Blocked by:** 99\n\n**Status:** ready-for-agent\n\n- [ ] một\n');
  assert.equal(runTfLo(['tong-hop', dir]).status, 1);
  assert.match(section('Bước 3'), /`tong-hop` \(chỉ đọc; lô có lỗi thì thoát 1/);
  assert.match(reportItem('Đã kiểm / Không kiểm được'), /không tính frontier và `tong-hop`/);
});

test('xem một ticket thì phần tổng hợp vẫn là của cả lô, không tính lại', () => {
  assert.match(section('Bước 2'), /phần tổng hợp của lô vẫn là của cả lô \(ghi rõ điều đó\), không tính lại/);
});
