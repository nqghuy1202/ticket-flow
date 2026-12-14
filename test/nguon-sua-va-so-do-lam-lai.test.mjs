// Dòng "Nguồn sửa" của ticket và các số đo làm lại của lệnh `tong-hop`: số ticket sửa theo nguồn, giây làm lại,
// hook mỗi commit so với mục tiêu ticket (mặc định 180), review cả lô chia đều cho ticket.
// Gọi code thật: đọc ticket bằng readBatch, tổng hợp bằng công cụ dòng lệnh trên lô tạm; giờ truyền cố định, không mạng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { DEFAULTS } from '../lib/config/index.mjs';
import { fixTicketLimit } from '../lib/tickets/test-report.mjs';
import { overTarget, reviewSharePerTicket } from '../lib/tickets/metrics.mjs';
import { readBatch } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}
const ok = (args) => {
  const r = run(args);
  assert.equal(r.code, 0, `${args.join(' ')}: ${r.stdout}${r.stderr}`);
  return r;
};

/** Tệp ticket: `lines` là các dòng khai thêm; `result` là các dòng số đo trong mục kết quả (không có thì chưa xong). */
function ticket(n, { lines = '', result = null } = {}) {
  const status = result === null ? 'dang-chay' : 'dat';
  const tail = result === null ? '' : `\n## Kết quả\n\n- Trạng thái: dat\n${result}\n`;
  return { name: `${n}-t.md`, content: `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** ${status}\n\n${lines}\n- [ ] một\n${tail}` };
}

function makeDir(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-nguon-sua-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const f of files) fs.writeFileSync(path.join(dir, f.name), f.content);
  return dir;
}

function makeRepo(t, config) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-nguon-sua-repo-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.claude'));
  fs.writeFileSync(path.join(root, '.claude/ticket-flow.json'), JSON.stringify({ targetBranch: 'main', ...config }));
  return root;
}

const read = (files) => readBatch(files.map((f) => ({ name: f.name, content: f.content })), { maxCriteria: 10 });
const summary = (dir, extra = []) => JSON.parse(ok(['tong-hop', dir, '--json', ...extra]).stdout);

// ---------------------------------------------------------------------------
// Tiêu chí 1: đọc dòng "Nguồn sửa".

test('Nguồn sửa: cả dạng có dấu và không dấu của bốn giá trị được đọc là ticket sửa đúng nguồn', () => {
  const cases = [
    ['**Nguồn sửa:** vòng thử\n**Mã lỗi gốc:** E1', 'vong-thu'],
    ['**Nguon sua:** vong-thu\n**Mã lỗi gốc:** E1', 'vong-thu'],
    ['**Nguồn sửa:** ghi chú review', 'ghi-chu-review'],
    ['**Nguon sua:** ghi-chu-review', 'ghi-chu-review'],
    ['**Nguồn sửa:** người dùng báo', 'nguoi-dung-bao'],
    ['**Nguon sua:** nguoi-dung-bao', 'nguoi-dung-bao'],
    ['**Nguồn sửa:** nhánh lô cũ', 'nhanh-lo-cu'],
    ['**Nguon sua:** nhanh-lo-cu', 'nhanh-lo-cu'],
  ];
  for (const [lines, want] of cases) {
    const b = read([ticket('01', { lines })]);
    assert.equal(b.ok, true, `${lines}: ${JSON.stringify(b.errors)}`);
    assert.equal(b.tickets[0].fixSource, want, lines);
  }
  const plain = read([ticket('01')]);
  assert.equal(plain.tickets[0].fixSource, null);
});

test('Nguồn sửa: ticket cũ khai "Sinh từ vòng thử: có" được đọc là nguồn vòng thử', () => {
  const b = read([ticket('01', { lines: '**Sinh từ vòng thử:** có\n**Mã lỗi gốc:** E1' })]);
  assert.equal(b.ok, true, JSON.stringify(b.errors));
  assert.equal(b.tickets[0].fixSource, 'vong-thu');
});

test('Nguồn sửa: giá trị lạ, nguồn vòng thử thiếu mã lỗi gốc, hai dòng mâu thuẫn đều là lỗi lô nêu ticket', () => {
  const strange = read([ticket('03', { lines: '**Nguồn sửa:** ma quỷ' })]);
  assert.equal(strange.ok, false);
  assert.match(JSON.stringify(strange.errors), /03-t\.md/);
  assert.match(strange.errors.map((e) => e.message).join('\n'), /ma quỷ/);

  const noOrigin = read([ticket('01', { lines: '**Nguồn sửa:** vòng thử' })]);
  assert.equal(noOrigin.ok, false);
  assert.ok(noOrigin.errors.some((e) => e.code === 'thieu-ma-loi-goc'), JSON.stringify(noOrigin.errors));

  const clash = read([ticket('01', { lines: '**Sinh từ vòng thử:** có\n**Mã lỗi gốc:** E1\n**Nguồn sửa:** người dùng báo' })]);
  assert.equal(clash.ok, false);
  const msg = clash.errors.map((e) => e.message).join('\n');
  assert.match(msg, /Sinh từ vòng thử/);
  assert.match(msg, /Nguồn sửa/);
});

test('lệnh kiểm thoát 1 với giá trị Nguồn sửa lạ và thoát 0 với giá trị hợp lệ', (t) => {
  const bad = makeDir(t, [ticket('01'), ticket('02', { lines: '**Nguồn sửa:** ma quỷ' })]);
  const r = run(['kiem', bad]);
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /02-t\.md/);
  assert.match(r.stdout, /ma quỷ/);
  const good = makeDir(t, [ticket('01', { lines: '**Nguồn sửa:** ghi chú review' })]);
  assert.equal(run(['kiem', good]).code, 0);
});

// ---------------------------------------------------------------------------
// Tiêu chí 2: số ticket sửa theo nguồn; giới hạn ticket sửa theo mã lỗi gốc giữ nguyên.

/** Lô mười ticket cho agent; 08, 09, 10 là ticket sửa. Phần làm: bảy ticket thường 5224 giây, ba ticket sửa 2637, 829, 366. */
function tenTicketBatch(extra = {}) {
  const normal = [700, 700, 700, 724, 800, 800, 800];
  const files = normal.map((sec, i) =>
    ticket(String(i + 1).padStart(2, '0'), { result: `- Thời gian (giây): thực hiện ${sec}, sửa lại 0, tổng ${sec}\n- Số đo lượt agent: commit 2, giây hook 512` }),
  );
  files.push(ticket('08', { lines: '**Nguồn sửa:** vòng thử\n**Mã lỗi gốc:** E1', result: '- Thời gian (giây): thực hiện 2637, tổng 2637' }));
  files.push(ticket('09', { lines: '**Nguồn sửa:** nhánh lô cũ', result: '- Thời gian (giây): thực hiện 829, tổng 829' }));
  files.push(ticket('10', { lines: '**Nguồn sửa:** ghi chú review', result: '- Thời gian (giây): thực hiện 366, tổng 366' }));
  return { files, ...extra };
}

test('tong-hop: ticket sửa 3/10, theo nguồn 1, 1, 1 và người dùng báo 0, cả dạng chữ lẫn JSON', (t) => {
  const dir = makeDir(t, tenTicketBatch().files);
  const out = summary(dir);
  assert.equal(out.rework.fixCount, 3);
  assert.equal(out.rework.agentCount, 10);
  assert.deepEqual(out.rework.bySource, { 'vong-thu': 1, 'ghi-chu-review': 1, 'nguoi-dung-bao': 0, 'nhanh-lo-cu': 1 });
  const text = ok(['tong-hop', dir]).stdout;
  assert.match(text, /Ticket sửa: 3\/10; theo nguồn: vòng thử 1, ghi chú review 1, người dùng báo 0, nhánh lô cũ 1\./);
});

test('tong-hop: ticket cần người không tính vào tổng ticket cho agent', (t) => {
  const human = ticket('02');
  human.content = human.content.replace('**Status:** dang-chay', '**Status:** can-nguoi');
  const dir = makeDir(t, [ticket('01', { lines: '**Nguồn sửa:** người dùng báo' }), human]);
  const out = summary(dir);
  assert.equal(out.rework.agentCount, 1);
  assert.equal(out.rework.fixCount, 1);
});

test('giới hạn ticket sửa theo mã lỗi gốc đếm ticket khai cũ và ticket khai Nguồn sửa vòng thử, không đếm nguồn khác', () => {
  const b = read([
    ticket('01', { lines: '**Sinh từ vòng thử:** có\n**Mã lỗi gốc:** E1' }),
    ticket('02', { lines: '**Nguồn sửa:** vòng thử\n**Mã lỗi gốc:** E1' }),
    ticket('03', { lines: '**Nguồn sửa:** ghi chú review' }),
    ticket('04', { lines: '**Nguồn sửa:** vòng thử\n**Mã lỗi gốc:** E2' }),
  ]);
  assert.equal(b.ok, true, JSON.stringify(b.errors));
  const r = fixTicketLimit(b.tickets, 'E1', 2);
  assert.deepEqual(r.fixTickets, [1, 2]);
  assert.equal(r.allowed, false);
  assert.equal(fixTicketLimit(b.tickets, 'E2', 2).count, 1);
});

// ---------------------------------------------------------------------------
// Tiêu chí 3: giây làm lại và tỉ lệ.

test('tong-hop: giây làm lại 3832 và tỉ lệ 42% trên phần làm 9056', (t) => {
  const dir = makeDir(t, tenTicketBatch().files);
  const out = summary(dir);
  assert.equal(out.rework.reworkSeconds, 3832);
  assert.equal(out.rework.workSeconds, 9056);
  assert.equal(out.rework.reworkRate, 0.42);
  assert.match(ok(['tong-hop', dir]).stdout, /Giây làm lại: 3\.832 giây \(42% phần làm của lô\)\./);
});

test('tong-hop: lô không có ticket sửa thì giây làm lại chỉ gồm các chặng sửa lại của ticket thường', (t) => {
  const dir = makeDir(t, [
    ticket('01', { result: '- Thời gian (giây): thực hiện 100, sửa lại 50, tổng 150' }),
    ticket('02', { result: '- Thời gian (giây): thực hiện 200, tổng 200' }),
  ]);
  const out = summary(dir);
  assert.equal(out.rework.fixCount, 0);
  assert.equal(out.rework.reworkSeconds, 50);
  assert.equal(out.rework.reworkRate, 0.14);
});

test('tong-hop: lô chưa có ticket nào xong ghi "chưa có" và thoát 0', (t) => {
  const dir = makeDir(t, [ticket('01'), ticket('02', { lines: '**Nguồn sửa:** người dùng báo' })]);
  const out = summary(dir);
  assert.equal(out.rework.reworkSeconds, null);
  assert.equal(out.rework.reworkRate, null);
  assert.equal(out.rework.hook.medianPerCommit, null);
  assert.equal(out.rework.fixCount, 1);
  const r = ok(['tong-hop', dir]);
  assert.match(r.stdout, /Giây làm lại: chưa có\./);
  assert.match(r.stdout, /Hook mỗi commit: chưa có\./);
});

test('tong-hop: phần làm bằng 0 thì giây làm lại là 0 và tỉ lệ ghi "chưa có", không chia cho 0', (t) => {
  const dir = makeDir(t, [ticket('01', { result: '- Thời gian (giây): thực hiện 0, tổng 0' })]);
  const out = summary(dir);
  assert.equal(out.rework.reworkSeconds, 0);
  assert.equal(out.rework.reworkRate, null);
  assert.match(ok(['tong-hop', dir]).stdout, /Giây làm lại: 0 giây \(tỉ lệ trên phần làm: chưa có\)\./);
});

test('tong-hop gọi lặp: chỉ đọc, kết quả giống nhau', (t) => {
  const dir = makeDir(t, tenTicketBatch().files);
  const a = ok(['tong-hop', dir]).stdout;
  const b = ok(['tong-hop', dir]).stdout;
  assert.equal(a, b);
});

// ---------------------------------------------------------------------------
// Tiêu chí 4: mục tiêu 180; review cả lô chia đều.

test('mặc định mục tiêu thời gian ticket là 180', () => {
  assert.equal(DEFAULTS.ticketTargetSeconds, 180);
});

test('ticket 110 + 60 giây không vượt 180; 130 + 70 vượt 20', () => {
  const target = DEFAULTS.ticketTargetSeconds;
  assert.equal(overTarget({ implement: 110, review: 60 }, target), null);
  const over = overTarget({ implement: 130, review: 70 }, target);
  assert.equal(over.total - over.target, 20);
});

test('review cả lô 150 giây, 3 ticket: mỗi ticket nhận 50 giây khi so với mục tiêu', () => {
  assert.equal(reviewSharePerTicket([{ seconds: 150 }], 3), 50);
  assert.equal(reviewSharePerTicket([{ seconds: 100 }, { seconds: 50 }], 3), 50);
  assert.equal(reviewSharePerTicket([], 3), 0);
  assert.equal(reviewSharePerTicket([{ seconds: 150 }], 0), 0);
  // 140 tự nó không vượt 180, cộng phần review chia đều 50 thì vượt 10.
  assert.equal(overTarget({ implement: 140 }, 180), null);
  assert.equal(overTarget({ implement: 140 }, 180, 50).total, 190);
});

test('tong-hop: lô ba ticket dùng review cả lô, mỗi ticket nhận 50 giây và ticket 140 giây thành vượt', (t) => {
  const files = ['01', '02', '03'].map((n) => ticket(n, { result: '- Thời gian (giây): thực hiện 140, tổng 140' }));
  const dir = makeDir(t, files);
  ok(['bat-dau-review-lo', dir, '--gio', '1000']);
  ok(['ket-thuc-review-lo', dir, '--gio', '1150']);
  const out = summary(dir);
  assert.equal(out.rework.reviewSharePerTicket, 50);
  assert.deepEqual(out.rework.ticketsOver.map((o) => [o.number, o.total, o.target]), [[1, 190, 180], [2, 190, 180], [3, 190, 180]]);
  assert.match(ok(['tong-hop', dir]).stdout, /Review cả lô chia đều: 50 giây mỗi ticket/);
});

// ---------------------------------------------------------------------------
// Tiêu chí 5: hook mỗi commit.

const hookTicket = (n, turns) => ticket(n, { result: `- Thời gian (giây): thực hiện 100, tổng 100\n- Số đo lượt agent: ${turns}` });

test('tong-hop: trung vị hook mỗi commit 256 vượt mục tiêu 180, repo chưa khai cổng nhẹ thì có gợi ý; ticket 0 commit không vào phép tính', (t) => {
  const dir = makeDir(t, [
    hookTicket('01', 'commit 2, giây hook 512'),
    hookTicket('02', 'commit 1, giây hook 256'),
    hookTicket('03', 'commit 0, giây hook 9999'),
    ticket('04', { result: '- Thời gian (giây): thực hiện 100, tổng 100' }),
  ]);
  const out = summary(dir);
  assert.equal(out.rework.hook.count, 2);
  assert.equal(out.rework.hook.medianPerCommit, 256);
  assert.equal(out.rework.hook.targetSeconds, 180);
  assert.equal(out.rework.hook.overTarget, true);
  assert.equal(out.rework.hook.suggestLightGate, true);
  const text = ok(['tong-hop', dir]).stdout;
  assert.match(text, /Hook mỗi commit: trung vị 256 giây, mục tiêu ticket 180 giây \(dài hơn mục tiêu; 2 ticket có đủ số\)\./);
  assert.match(text, /Gợi ý: bật cổng commit nhẹ/);
});

test('tong-hop: trung vị 100 giây và hook 10% thời gian thực hiện không có gợi ý', (t) => {
  const dir = makeDir(t, [ticket('01', { result: '- Thời gian (giây): thực hiện 1000, tổng 1000\n- Số đo lượt agent: commit 1, giây hook 100' })]);
  const out = summary(dir);
  assert.equal(out.rework.hook.medianPerCommit, 100);
  assert.equal(out.rework.hook.overTarget, false);
  assert.equal(out.rework.hook.suggestLightGate, false);
  assert.doesNotMatch(ok(['tong-hop', dir]).stdout, /Gợi ý: bật cổng commit nhẹ/);
});

test('tong-hop: repo đã khai cổng nhẹ thì không in gợi ý dù trung vị vượt; mục tiêu lấy từ cấu hình repo', (t) => {
  const dir = makeDir(t, [hookTicket('01', 'commit 1, giây hook 256')]);
  const light = makeRepo(t, { repo: { lightCommitGate: true } });
  const outLight = summary(dir, ['--repo', light]);
  assert.equal(outLight.rework.hook.overTarget, true);
  assert.equal(outLight.rework.hook.suggestLightGate, false);
  assert.doesNotMatch(ok(['tong-hop', dir, '--repo', light]).stdout, /Gợi ý: bật cổng commit nhẹ/);
  const slow = makeRepo(t, { ticketTargetSeconds: 300 });
  const outSlow = summary(dir, ['--repo', slow]);
  assert.equal(outSlow.rework.hook.targetSeconds, 300);
  assert.equal(outSlow.rework.hook.overTarget, false);
});
