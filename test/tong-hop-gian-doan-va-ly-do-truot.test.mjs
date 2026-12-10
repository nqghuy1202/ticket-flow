// Lệnh `tong-hop` của `bin/tf-lo.mjs` in thêm tổng gián đoạn, số lần lô bị ngắt và các lý do trượt nhóm theo loại (kèm số ticket);
// lệnh xem kết quả lô (commands/review.md) đưa các phần đó vào báo cáo, lấy nguyên từ `tong-hop`.
// Chạy công cụ bằng Node trên thư mục lô tạm, giờ truyền cố định, không mạng, không git.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { TIMELINE_FILE } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const ok = (r) => assert.equal(r.code, 0, r.stdout + r.stderr);
const ticketFile = (n) => `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** dang-chay\n\n- [ ] một\n`;

function makeDir(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-tong-hop-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), content);
  return dir;
}

const phase = (dir, command, ticket, name, at) => ok(run([command, dir, '--ticket', String(ticket), '--chang', name, '--gio', String(at)]));

/**
 * Lô tạm hai ticket ghi bằng đường mới: 01 đạt ngay (thực hiện 100); 02 bị ngắt 3000 giây giữa chặng thực hiện, trượt review
 * một lần có lý do, sửa lại 100, đạt (thực hiện 100, sửa lại 100, tổng 200). Trung vị và trung bình là 150.
 */
function makeBatchWithFailureAndInterruption(t) {
  const dir = makeDir(t, { '01-a.md': ticketFile('01'), '02-b.md': ticketFile('02') });
  ok(run(['bat-dau-phien', dir, '--gio', '1000']));
  phase(dir, 'mo-chang', 1, 'thuc-hien', 1000);
  phase(dir, 'dong-chang', 1, 'thuc-hien', 1100);
  ok(run(['ghi', path.join(dir, '01-a.md'), '--trang-thai', 'dat', '--sua', '0']));
  phase(dir, 'mo-chang', 2, 'thuc-hien', 1200);
  ok(run(['bat-dau-phien', dir, '--gio', '4200']));
  phase(dir, 'mo-chang', 2, 'thuc-hien', 4200);
  phase(dir, 'dong-chang', 2, 'thuc-hien', 4300);
  ok(run(['ghi-truot', dir, '--ticket', '2', '--loai', 'review', '--ly-do', 'thiếu test cho ca rỗng']));
  phase(dir, 'mo-chang', 2, 'sua-lai', 4300);
  phase(dir, 'dong-chang', 2, 'sua-lai', 4400);
  ok(run(['ghi', path.join(dir, '02-b.md'), '--trang-thai', 'dat', '--sua', '1']));
  return dir;
}

const tongHopJson = (dir) => {
  const r = run(['tong-hop', dir, '--json']);
  ok(r);
  return JSON.parse(r.stdout);
};

// ---------------------------------------------------------------------------
// Tiêu chí 1: lô tạm có trượt và có ngắt, cả dạng chữ lẫn JSON.

test('dạng chữ: có dòng lý do dưới loại review kèm ticket 02 và nguyên văn lý do, tổng gián đoạn 3000 giây, một lần lô bị ngắt', (t) => {
  const dir = makeBatchWithFailureAndInterruption(t);
  const r = run(['tong-hop', dir]);
  ok(r);
  assert.match(r.stdout, /Phần gián đoạn: 3\.000 giây; số lần lô bị ngắt: 1\./);
  assert.match(r.stdout, /^\s*review: thiếu test cho ca rỗng \(ticket 02\)$/m);
  // Dòng đếm theo loại giữ nguyên, và dòng phần làm/chờ/tạm dừng không đổi dạng.
  assert.match(r.stdout, /Số lần trượt theo loại \(tổng 1\): hook 0, test 0, review 1, xung đột 0, thiếu commit 0, kiểm đợt gộp 0\./);
  assert.match(r.stdout, /Phần làm: 300 giây; phần chờ: 0 giây; phần tạm dừng: 0 giây\./);
  // Trung bình và trung vị chỉ tính tổng năm chặng: 100 và 200, không gồm 3000 giây gián đoạn.
  assert.match(r.stdout, /trung bình 150 giây, trung vị 150 giây/);
});

test('JSON: batch có interruptionSeconds và interruptionCount, summary có failureReasons gom theo loại kèm danh sách ticket', (t) => {
  const dir = makeBatchWithFailureAndInterruption(t);
  const out = tongHopJson(dir);
  assert.equal(out.batch.interruptionSeconds, 3000);
  assert.equal(out.batch.interruptionCount, 1);
  assert.deepEqual(out.summary.failureReasons, [{ kind: 'review', reason: 'thiếu test cho ca rỗng', tickets: [2] }]);
  assert.equal(out.summary.meanSeconds, 150);
  assert.equal(out.summary.medianSeconds, 150);
  assert.equal(out.batch.workSeconds, 300);
  assert.deepEqual(out.summary.failuresByKind, { hook: 0, test: 0, review: 1, conflict: 0, 'no-commit': 0, 'merge-check': 0 });
});

test('cùng loại và cùng lý do ở hai ticket gộp thành một dòng kèm cả hai ticket; lý do khác loại tách dòng, theo thứ tự loại', (t) => {
  const dir = makeDir(t, {
    '01-a.md': `${ticketFile('01').replace('dang-chay', 'dat')}\n## Kết quả\n\n- Trạng thái: dat\n- Thời gian (giây): thực hiện 10, tổng 10\n- Các lần trượt: review (thiếu test), hook (lỗi lint)\n`,
    '02-b.md': `${ticketFile('02').replace('dang-chay', 'dat')}\n## Kết quả\n\n- Trạng thái: dat\n- Thời gian (giây): thực hiện 20, tổng 20\n- Các lần trượt: review (thiếu test)\n`,
  });
  const out = tongHopJson(dir);
  assert.deepEqual(out.summary.failureReasons, [
    { kind: 'hook', reason: 'lỗi lint', tickets: [1] },
    { kind: 'review', reason: 'thiếu test', tickets: [1, 2] },
  ]);
  const text = run(['tong-hop', dir]).stdout;
  assert.match(text, /^\s*hook: lỗi lint \(ticket 01\)$/m);
  assert.match(text, /^\s*review: thiếu test \(ticket 01, 02\)$/m);
  assert.ok(text.indexOf('hook: lỗi lint') < text.indexOf('review: thiếu test'));
});

test('lô có tệp số đo nhưng không bị ngắt: tổng gián đoạn và số lần là null (không phải 0), dòng chữ ghi "không có"', (t) => {
  const dir = makeDir(t, { '01-a.md': ticketFile('01') });
  ok(run(['bat-dau-phien', dir, '--gio', '1000']));
  phase(dir, 'mo-chang', 1, 'thuc-hien', 1000);
  phase(dir, 'dong-chang', 1, 'thuc-hien', 1100);
  ok(run(['ghi', path.join(dir, '01-a.md'), '--trang-thai', 'dat', '--sua', '0']));
  const out = tongHopJson(dir);
  assert.ok(fs.existsSync(path.join(dir, TIMELINE_FILE)));
  assert.equal(out.batch.interruptionCount, null);
  assert.equal(out.batch.interruptionSeconds, null);
  assert.match(run(['tong-hop', dir]).stdout, /Phần gián đoạn: không có; số lần lô bị ngắt: không có\./);
  assert.match(run(['tong-hop', dir]).stdout, /Lý do trượt theo loại: không có lần trượt nào\./);
});

test('tệp số đo hỏng: tong-hop vẫn chạy, bỏ qua gián đoạn (null) và nêu lỗi kèm tên trường', (t) => {
  const dir = makeBatchWithFailureAndInterruption(t);
  fs.writeFileSync(path.join(dir, TIMELINE_FILE), '{ không phải json');
  const r = run(['tong-hop', dir, '--json']);
  ok(r);
  const out = JSON.parse(r.stdout);
  assert.equal(out.batch.interruptionSeconds, null);
  assert.equal(out.batch.interruptionCount, null);
  assert.ok(out.timelineError && out.timelineError.includes(TIMELINE_FILE), out.timelineError);
  assert.match(run(['tong-hop', dir]).stdout, /Phần gián đoạn: không có; số lần lô bị ngắt: không có\./);
});

// ---------------------------------------------------------------------------
// Tiêu chí 2: lô dạng cũ.

const OLD = {
  '01-a.md': `${ticketFile('01').replace('dang-chay', 'dat')}\n## Kết quả\n\n- Trạng thái: dat\n- Thời gian (giây): thực hiện 100, test 20, tổng 120\n- Các lần trượt: không có\n`,
  '02-b.md': `${ticketFile('02').replace('dang-chay', 'dat')}\n## Kết quả\n\n- Trạng thái: dat\n- Thời gian (giây): thực hiện 100, test 40, review 30, sửa lại 130, tổng 300\n- Các lần trượt: hook, test\n`,
  '03-c.md': `${ticketFile('03').replace('dang-chay', 'hong')}\n## Kết quả\n\n- Trạng thái: hong\n- Thời gian (giây): thực hiện 200, sửa lại 130, tổng 330\n- Các lần trượt: review, xung đột, thiếu commit\n`,
};

test('lô dạng cũ (không tệp số đo, lần trượt không lý do): in "không có lý do" và "không có" cho gián đoạn, số khác như cũ', (t) => {
  const dir = makeDir(t, OLD);
  const r = run(['tong-hop', dir]);
  ok(r);
  assert.match(r.stdout, /^\s*hook: không có lý do \(ticket 02\)$/m);
  assert.match(r.stdout, /^\s*test: không có lý do \(ticket 02\)$/m);
  assert.match(r.stdout, /^\s*review: không có lý do \(ticket 03\)$/m);
  assert.match(r.stdout, /^\s*xung đột: không có lý do \(ticket 03\)$/m);
  assert.match(r.stdout, /^\s*thiếu commit: không có lý do \(ticket 03\)$/m);
  assert.match(r.stdout, /Phần gián đoạn: không có; số lần lô bị ngắt: không có\./);
  assert.doesNotMatch(r.stdout, /Phần gián đoạn: 0/);
  // Các số còn lại như cách tính hiện nay.
  assert.match(r.stdout, /Ticket đã xong: 3 \(có số đo: 3, chưa có số đo: 0\)\./);
  assert.match(r.stdout, /trung bình 250 giây, trung vị 300 giây/);
  assert.match(r.stdout, /Số lần trượt theo loại \(tổng 5\): hook 1, test 1, review 1, xung đột 1, thiếu commit 1, kiểm đợt gộp 0\./);
  assert.match(r.stdout, /Tổng thời gian lô \(theo đồng hồ\): không có\./);
  const out = JSON.parse(run(['tong-hop', dir, '--json']).stdout);
  assert.equal(out.batch.interruptionSeconds, null);
  assert.equal(out.batch.interruptionCount, null);
  assert.deepEqual(
    out.summary.failureReasons.map((f) => [f.kind, f.reason, f.tickets]),
    [['hook', null, [2]], ['test', null, [2]], ['review', null, [3]], ['conflict', null, [3]], ['no-commit', null, [3]]],
  );
});

// ---------------------------------------------------------------------------
// Tiêu chí 3: lệnh xem kết quả lô.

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

test('lời lệnh xem kết quả lô nhắc đủ mọi khoá của tong-hop mới (summary, batch, tickets) khi chạy thật trên lô tạm', (t) => {
  const dir = makeBatchWithFailureAndInterruption(t);
  const out = tongHopJson(dir);
  const s3 = section('Bước 3');
  const keys = [
    ...Object.keys(out.summary),
    ...Object.keys(out.batch),
    ...Object.keys(out.summary.failureReasons[0]),
    ...Object.keys(out.tickets[0]),
    'timelineError',
  ];
  for (const key of keys) assert.ok(s3.includes(`\`${key}\``), `bước 3 thiếu khoá: ${key}`);
  // Lô có lỗi tệp số đo hay tệp mốc vẫn có tên trường lỗi trong lời lệnh để báo vào "Không kiểm được".
  assert.ok(section('Bước 7').includes('timelineError') || s3.includes('timelineError'));
});

test('báo cáo yêu cầu hiện các lý do trượt nhóm theo loại và gián đoạn, lấy từ tong-hop, không tự đọc tay', () => {
  const item = reportItem('Tổng hợp của lô');
  assert.match(item, /\*\*Lý do trượt\*\* \(`failureReasons` của `summary`/);
  assert.match(item, /nhóm theo loại/);
  assert.match(item, /nguyên văn/);
  assert.match(item, /không có lý do/);
  assert.match(item, /không đọc tay/);
  assert.match(item, /\*\*gián đoạn\*\* \(`interruptionSeconds` và `interruptionCount`/);
  assert.match(item, /không nằm trong phần làm/);
  assert.match(item, /`null` thì ghi "không có"/);
  // Dòng cũ của mục tổng hợp vẫn còn.
  assert.match(item, /số lần trượt theo loại/);
});

test('lệnh xem kết quả lô vẫn chỉ đọc: không gọi lệnh ghi của công cụ', () => {
  assert.ok(!/tf-lo\.mjs" (ghi|ghi-truot|mo-chang|dong-chang|bat-dau-phien)/.test(body));
});
