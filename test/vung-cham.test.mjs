// Vùng chạm và xếp lịch theo vùng: đọc ticket, frontier, lệnh kiem / frontier của bin/tf-lo.mjs.
// Dữ liệu cố định, dựng lô từ chuỗi hoặc thư mục tạm; không mạng, không git, không đồng hồ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { batchState, frontier, parseAreas, parseTicket, readBatch } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

/** Nội dung một ticket; `areas` là chuỗi sau "**Vùng chạm:**" (undefined = không có dòng này). */
const ticketText = (n, { areas, status = 'ready-for-agent', blocked = 'None' } = {}) =>
  `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n` +
  (areas === undefined ? '' : `**Vùng chạm:** ${areas}\n\n`) +
  `**Blocked by:** ${blocked}\n\n**Status:** ${status}\n\n- [ ] tiêu chí ${n}\n`;

/** Lô từ bảng { số: { areas, status, blocked } }; trả danh sách ticket (lô phải hợp lệ). */
function batch(spec) {
  const files = Object.entries(spec).map(([n, o]) => ({ name: `${n}-t.md`, content: ticketText(n, o) }));
  const b = readBatch(files);
  assert.deepEqual(b.errors, [], 'lô mẫu phải hợp lệ');
  return b.tickets;
}

const nums = (list) => list.map((x) => x.number);

function makeDir(t, spec) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-vung-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [n, o] of Object.entries(spec)) fs.writeFileSync(path.join(dir, `${n}-t.md`), ticketText(n, o));
  return dir;
}

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const json = (args) => {
  const r = run([...args, '--json']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  return JSON.parse(r.stdout);
};

// ---------------------------------------------------------------------------
// Tiêu chí 1: đọc dòng khai vùng.

test('đọc ticket: dòng "**Vùng chạm:**" trả đúng danh sách tên vùng, giữ cách viết, bỏ trùng và tên trống', () => {
  const { ticket, errors } = parseTicket('02-a.md', ticketText('02', { areas: 'đọc ticket,  frontier , công cụ  đọc lô,, Frontier' }));
  assert.deepEqual(errors, []);
  assert.deepEqual(ticket.areas, ['đọc ticket', 'frontier', 'công cụ đọc lô']);
});

test('đọc ticket: không có dòng khai vùng thì danh sách rỗng và không bị coi là lỗi', () => {
  const { ticket, errors } = parseTicket('02-a.md', ticketText('02'));
  assert.deepEqual(ticket.areas, []);
  assert.deepEqual(errors, []);
  assert.equal(readBatch([{ name: '02-a.md', content: ticketText('02') }]).ok, true);
});

test('đọc ticket: "không có", None, trống, gạch ngang là danh sách rỗng; nhãn tiếng Anh và dạng danh sách dòng vẫn đọc được', () => {
  for (const raw of ['không có', 'Không có', 'None', 'n/a', '', '-', '`không có`']) {
    assert.deepEqual(parseTicket('02-a.md', ticketText('02', { areas: raw })).ticket.areas, [], JSON.stringify(raw));
  }
  assert.deepEqual(parseAreas('- a\n- B'), ['a', 'B']);
  const english = '# 02: T\n\n**What to build:** x\n\n**Areas:** cấu hình, tài liệu\n\n- [ ] một\n';
  assert.deepEqual(parseTicket('02-a.md', english).ticket.areas, ['cấu hình', 'tài liệu']);
  const below = '# 02: T\n\n**What to build:** x\n\n## Vùng chạm\n\ncấu hình\n\n- [ ] một\n';
  assert.deepEqual(parseTicket('02-a.md', below).ticket.areas, ['cấu hình']);
});

test('đọc ticket: dòng khai vùng không lọt vào phần mô tả', () => {
  const { ticket } = parseTicket('02-a.md', ticketText('02', { areas: 'a, b' }));
  assert.equal(ticket.description, 'việc 02');
});

// ---------------------------------------------------------------------------
// Tiêu chí 2: frontier theo vùng.

test('frontier: ticket đang chạy ở vùng A, ba ticket chạy được (A, B, B), song song 3: chỉ nhận ticket B số nhỏ hơn', () => {
  const tickets = batch({
    '01': { areas: 'A', status: 'dang-chay' },
    '02': { areas: 'A' },
    '03': { areas: 'B' },
    '04': { areas: 'B' },
  });
  assert.deepEqual(nums(frontier(tickets, { parallel: 3 })), [3]);
  const state = batchState(tickets, { parallel: 3 });
  assert.deepEqual(nums(state.frontier), [3]);
  assert.deepEqual(state.held.map((h) => [h.ticket.number, h.conflicts]), [
    [2, [{ number: 1, areas: ['A'] }]],
    [4, [{ number: 3, areas: ['B'] }]],
  ]);
});

test('frontier: hai tên vùng chỉ khác hoa thường, dấu hoặc khoảng trắng thừa được coi là một', () => {
  for (const other of ['cấu hình', 'CẤU HÌNH', 'cau hinh', '  Cấu   Hình ', 'Cấu hình']) {
    const tickets = batch({ '01': { areas: 'Cấu hình', status: 'dang-chay' }, '02': { areas: other }, '03': { areas: 'khác' } });
    assert.deepEqual(nums(frontier(tickets, { parallel: 3 })), [3], `đụng với ${JSON.stringify(other)}`);
  }
  // Khác tên thật thì không đụng (bỏ dấu không làm hai từ khác nhau thành một).
  const tickets = batch({ '01': { areas: 'cấu hình', status: 'dang-chay' }, '02': { areas: 'cấu hình khác' } });
  assert.deepEqual(nums(frontier(tickets, { parallel: 3 })), [2]);
});

test('frontier: hai ticket cùng vùng trong một lượt thì chỉ nhận ticket số nhỏ; ticket bị giữ không chặn ticket sau', () => {
  const tickets = batch({
    '01': { areas: 'A', status: 'dang-chay' },
    '02': { areas: 'A, B' }, // đụng 01 → bị giữ, nên B vẫn còn trống cho 03
    '03': { areas: 'B' },
    '04': { areas: 'C' },
    '05': { areas: 'C' }, // đụng 04 đã nhận trong lượt
  });
  assert.deepEqual(nums(frontier(tickets, { parallel: 10 })), [3, 4]);
  const state = batchState(tickets, { parallel: 10 });
  assert.deepEqual(state.held.map((h) => h.ticket.number), [2, 5]);
  assert.deepEqual(state.held[1].conflicts, [{ number: 4, areas: ['C'] }]);
});

test('frontier: ticket đụng nhiều ticket thì nêu đủ từng ticket và vùng chung', () => {
  const tickets = batch({
    '01': { areas: 'A', status: 'dang-chay' },
    '02': { areas: 'B', status: 'dang-chay' },
    '03': { areas: 'a, b, c' },
  });
  const state = batchState(tickets, { parallel: 5 });
  assert.deepEqual(state.held[0].conflicts, [
    { number: 1, areas: ['a'] },
    { number: 2, areas: ['b'] },
  ]);
});

test('frontier: ticket không khai vùng không đụng ai, kể cả ticket đang chạy có khai vùng', () => {
  const tickets = batch({ '01': { areas: 'A', status: 'dang-chay' }, '02': {}, '03': {}, '04': { areas: 'không có' } });
  assert.deepEqual(nums(frontier(tickets, { parallel: 4 })), [2, 3, 4]);
  assert.deepEqual(batchState(tickets, { parallel: 4 }).held, []);
});

test('frontier: giới hạn song song giữ nguyên nghĩa; ticket không đụng nhưng hết chỗ không bị tính là bị giữ', () => {
  const tickets = batch({
    '01': { areas: 'A', status: 'dang-chay' },
    '02': { areas: 'A' },
    '03': { areas: 'B' },
    '04': { areas: 'C' },
  });
  const state = batchState(tickets, { parallel: 2 }); // 1 đang chạy → còn 1 chỗ
  assert.deepEqual(nums(state.frontier), [3]);
  assert.deepEqual(state.held.map((h) => h.ticket.number), [2]);
  assert.deepEqual(nums(state.runnable), [2, 3, 4]);
  assert.deepEqual(nums(frontier(tickets, { parallel: 1 })), [], 'không còn chỗ');
});

test('frontier: lô không khai vùng nào cho kết quả như trước (không có ticket bị giữ)', () => {
  const tickets = batch({ '01': {}, '02': {}, '03': {}, '04': {}, '05': { blocked: '01' } });
  assert.deepEqual(nums(frontier(tickets, { parallel: 3 })), [1, 2, 3]);
  const state = batchState(tickets, { parallel: 3 });
  assert.deepEqual(state.held, []);
  assert.deepEqual(nums(state.runnable), [1, 2, 3, 4]);
});

// ---------------------------------------------------------------------------
// Tiêu chí 3: lệnh frontier liệt kê ticket bị giữ (chữ và JSON).

test('lệnh frontier: liệt kê ticket bị giữ kèm số ticket nó đụng và tên vùng chung, ở dạng chữ và JSON', (t) => {
  const dir = makeDir(t, {
    '01': { areas: 'Cấu hình, tài liệu', status: 'dang-chay' },
    '02': { areas: 'cau hinh' },
    '03': { areas: 'bản đồ' },
    '04': { areas: 'Bản Đồ, tài liệu' },
  });
  const out = json(['frontier', dir]);
  // Giao từng ticket một: đã có ticket đang chạy thì frontier rỗng; ticket đụng ticket đang chạy vẫn nằm ở held.
  assert.deepEqual(nums(out.frontier), []);
  assert.deepEqual(
    out.held.map((h) => [h.number, h.status, h.conflicts]),
    [
      [2, 'ready-for-agent', [{ number: 1, areas: ['cau hinh'] }]],
      [4, 'ready-for-agent', [{ number: 1, areas: ['tài liệu'] }]],
    ],
  );

  const text = run(['frontier', dir]);
  assert.equal(text.code, 0, text.stderr);
  assert.match(text.stdout, /Bị giữ vì đụng vùng \(2\):/);
  assert.match(text.stdout, /02 {2}Ticket 02 {2}\| đụng 01 ở vùng cau hinh\n/);
  assert.match(text.stdout, /04 {2}Ticket 04 {2}\| đụng 01 ở vùng tài liệu\n/);
  assert.match(text.stdout, /\(\+1 ticket chạy được nữa, chờ chỗ trống\)/, 'chỉ ticket 03 chờ chỗ trống, ticket bị giữ không tính');
});

test('lệnh frontier: các khoá JSON hiện có giữ nguyên, thêm khoá held; lô không khai vùng cho held rỗng và không in mục bị giữ', (t) => {
  const dir = makeDir(t, { '01': {}, '02': {}, '03': { blocked: '01' } });
  const out = json(['frontier', dir]);
  assert.deepEqual(Object.keys(out), [
    'ok', 'dir', 'slots', 'frontier', 'runnable', 'running', 'held',
    'markBlocked', 'waiting', 'done', 'selfTestDone', 'awaitingSelfTest', 'human', 'humanTurn', 'summary',
  ]);
  assert.deepEqual(out.held, []);
  assert.deepEqual(nums(out.frontier), [1]);
  assert.doesNotMatch(run(['frontier', dir]).stdout, /Bị giữ/);
});

// ---------------------------------------------------------------------------
// Tiêu chí 4: lệnh kiem cảnh báo ticket sẵn sàng mà không khai vùng.

test('lệnh kiem: cảnh báo từng ticket sẵn sàng giao agent không khai vùng, mã thoát vẫn 0, ở dạng chữ và JSON', (t) => {
  const dir = makeDir(t, {
    '01': { areas: 'A' },
    '02': {},
    '03': { areas: 'không có' },
    '04': { status: 'dat' }, // không sẵn sàng → không cảnh báo
    '05': { status: 'can-nguoi' },
  });
  const text = run(['kiem', dir]);
  assert.equal(text.code, 0, text.stdout + text.stderr);
  assert.match(text.stdout, /Lô hợp lệ\./);
  // 2 cảnh báo vùng + 1 cảnh báo lô không có thẻ mục tiêu.
  assert.match(text.stdout, /Cảnh báo \(3/);
  const warnSection = text.stdout.slice(text.stdout.indexOf('Cảnh báo'));
  assert.match(warnSection, /02-t\.md\n\s+- .*Vùng chạm/);
  assert.match(warnSection, /03-t\.md\n\s+- .*Vùng chạm/);
  for (const n of ['01', '04', '05']) assert.doesNotMatch(warnSection, new RegExp(`${n}-t\\.md`));

  const machine = run(['kiem', dir, '--json']);
  assert.equal(machine.code, 0);
  const out = JSON.parse(machine.stdout);
  assert.equal(out.ok, true);
  assert.deepEqual(out.errors, []);
  assert.deepEqual(out.warnings.filter((w) => w.code !== 'khong-co-the').map((w) => [w.file, w.code]), [['02-t.md', 'thieu-vung'], ['03-t.md', 'thieu-vung']]);
  assert.deepEqual(out.tickets.map((x) => x.areas), [['A'], [], [], [], []]);
});

test('lệnh kiem: lô khai đủ vùng không có cảnh báo; cảnh báo không che lỗi (lô có lỗi vẫn thoát 1)', (t) => {
  const ok = makeDir(t, { '01': { areas: 'A' }, '02': { areas: 'B' } });
  const r = run(['kiem', ok]);
  assert.equal(r.code, 0);
  assert.doesNotMatch(r.stdout, /Vùng chạm/);
  assert.deepEqual(JSON.parse(run(['kiem', ok, '--json']).stdout).warnings.filter((w) => w.code !== 'khong-co-the'), []);

  const bad = makeDir(t, { '01': { blocked: '09' } });
  const x = run(['kiem', bad]);
  assert.equal(x.code, 1);
  assert.match(x.stdout, /không có ticket số 09/);
  assert.match(x.stdout, /Cảnh báo/);
});

test('lệnh kiem và frontier: hướng dẫn của CLI nhắc vùng chạm', () => {
  const help = run(['--help']).stdout;
  assert.match(help, /Vùng chạm/);
  assert.match(help, /held/);
});
