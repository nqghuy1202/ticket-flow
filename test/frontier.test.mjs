// Frontier của lô (lib/tickets/frontier.mjs): logic thuần, dựng lô từ chuỗi, không đụng đĩa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { batchState, blockedByBroken, frontier, readBatch, summarize, tickCriteria, writeResult } from '../lib/tickets/index.mjs';

/** Nội dung một ticket. */
const ticketText = (n, { blocked = 'None', status = 'ready-for-agent' } = {}) =>
  `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** ${blocked}\n\n**Status:** ${status}\n\n- [ ] tiêu chí ${n}\n`;

/**
 * Lô từ bảng { số: { blocked, status } }; trả danh sách ticket (lô phải hợp lệ).
 * @param {Record<string, { blocked?: string, status?: string }>} spec
 */
function batch(spec) {
  const files = Object.entries(spec).map(([n, o]) => ({ name: `${n}-t.md`, content: ticketText(n, o) }));
  const b = readBatch(files);
  assert.deepEqual(b.errors, [], 'lô mẫu phải hợp lệ');
  return b.tickets;
}

const nums = (tickets) => tickets.map((t) => t.number);

// ---------------------------------------------------------------------------
// Tiêu chí 1: chuỗi thẳng, hình thoi, lô nhiều ticket không bị chặn.

test('chuỗi thẳng 01 → 02 → 03: mỗi lúc chỉ ticket kế tiếp chạy được', () => {
  const chain = (s1, s2, s3) =>
    batch({ '01': { status: s1 }, '02': { blocked: '01', status: s2 }, '03': { blocked: '02', status: s3 } });
  assert.deepEqual(nums(frontier(chain('ready-for-agent', 'ready-for-agent', 'ready-for-agent'))), [1]);
  assert.deepEqual(nums(frontier(chain('dat', 'ready-for-agent', 'ready-for-agent'))), [2]);
  assert.deepEqual(nums(frontier(chain('dat', 'dat', 'ready-for-agent'))), [3]);
  assert.deepEqual(nums(frontier(chain('dat', 'dat', 'dat'))), []);
});

test('hình thoi 01 → (02, 03) → 04: 02 và 03 chạy cùng lúc, 04 chờ cả hai đạt', () => {
  const diamond = (s1, s2, s3) =>
    batch({
      '01': { status: s1 },
      '02': { blocked: '01', status: s2 },
      '03': { blocked: '01', status: s3 },
      '04': { blocked: '02, 03' },
    });
  assert.deepEqual(nums(frontier(diamond('ready-for-agent', 'ready-for-agent', 'ready-for-agent'))), [1]);
  assert.deepEqual(nums(frontier(diamond('dat', 'ready-for-agent', 'ready-for-agent'), { parallel: 3 })), [2, 3]);
  assert.deepEqual(nums(frontier(diamond('dat', 'dat', 'ready-for-agent'))), [3]);
  assert.deepEqual(nums(frontier(diamond('dat', 'dat', 'dat'))), [4]);
});

test('lô nhiều ticket không bị chặn: tất cả chạy được, sắp theo số, cắt theo giới hạn (mặc định một ticket)', () => {
  const tickets = batch({ '05': {}, '02': {}, '04': {}, '01': {}, '03': {} });
  assert.deepEqual(nums(frontier(tickets, { parallel: 10 })), [1, 2, 3, 4, 5]);
  assert.deepEqual(nums(frontier(tickets, { parallel: 3 })), [1, 2, 3]);
  assert.deepEqual(nums(frontier(tickets)), [1], 'mặc định giao từng ticket một');
});

test('ticket cần người, đạt, hỏng, bị chặn không bao giờ vào frontier; chặn bởi ticket cần người thì chờ', () => {
  const tickets = batch({
    '01': { status: 'can-nguoi' },
    '02': { status: 'dat' },
    '03': { status: 'bi-chan' },
    '04': { blocked: '01' },
    '05': {},
  });
  assert.deepEqual(nums(frontier(tickets, { parallel: 5 })), [5]);
  const state = batchState(tickets, { parallel: 5 });
  assert.deepEqual(state.waiting.map((w) => [w.ticket.number, w.waitingOn]), [[4, [1]]]);
});

// ---------------------------------------------------------------------------
// Tiêu chí 2: giới hạn song song 1 và 3, có tính ticket đang chạy.

test('giới hạn song song 1: chỉ một ticket; đã có một ticket đang chạy thì không thêm', () => {
  const free = batch({ '01': {}, '02': {}, '03': {} });
  assert.deepEqual(nums(frontier(free, { parallel: 1 })), [1]);
  const busy = batch({ '01': { status: 'dang-chay' }, '02': {}, '03': {} });
  assert.deepEqual(nums(frontier(busy, { parallel: 1 })), []);
});

test('giới hạn song song 3: trừ số đang chạy; đang chạy vượt giới hạn thì trả rỗng (không âm)', () => {
  const tickets = batch({ '01': { status: 'dang-chay' }, '02': {}, '03': {}, '04': {}, '05': {} });
  assert.deepEqual(nums(frontier(tickets, { parallel: 3 })), [2, 3]);
  const two = batch({ '01': { status: 'dang-chay' }, '02': { status: 'dang-chay' }, '03': {}, '04': {} });
  assert.deepEqual(nums(frontier(two, { parallel: 3 })), [3]);
  const over = batch({ '01': { status: 'dang-chay' }, '02': { status: 'dang-chay' }, '03': {} });
  assert.deepEqual(nums(frontier(over, { parallel: 1 })), []);
  const state = batchState(over, { parallel: 1 });
  assert.equal(state.slots, 0);
  assert.deepEqual(nums(state.runnable), [3], 'vẫn biết ticket chạy được, chỉ chưa có chỗ');
});

test('giới hạn song song sai thì ném lỗi', () => {
  const tickets = batch({ '01': {} });
  for (const parallel of [0, -1, 1.5, '3', null]) assert.throws(() => frontier(tickets, { parallel }), RangeError);
});

// ---------------------------------------------------------------------------
// Tiêu chí 3: ticket hỏng chặn mọi ticket phụ thuộc (trực tiếp và gián tiếp); ticket không phụ thuộc vẫn chạy.

test('ticket hỏng: phụ thuộc trực tiếp và gián tiếp bị chặn kèm số ticket hỏng gốc; ticket độc lập vẫn chạy', () => {
  // 01 hỏng; 02 chặn bởi 01; 03 chặn bởi 02 (gián tiếp); 04 chặn bởi 03; 05 độc lập; 06 chặn bởi 05.
  const tickets = batch({
    '01': { status: 'hong' },
    '02': { blocked: '01' },
    '03': { blocked: '02' },
    '04': { blocked: '03' },
    '05': { status: 'dat' },
    '06': { blocked: '05' },
    '07': {},
  });
  const blocked = blockedByBroken(tickets);
  assert.deepEqual(
    blocked.map((b) => [b.ticket.number, b.roots]),
    [
      [2, [1]],
      [3, [1]],
      [4, [1]],
    ],
  );
  assert.match(blocked[1].reason, /ticket hỏng 01/);
  assert.deepEqual(nums(frontier(tickets, { parallel: 3 })), [6, 7]);
  const state = batchState(tickets);
  assert.deepEqual(state.waiting, [], 'ticket bị chặn bởi ticket hỏng không nằm ở danh sách chờ');
  assert.equal(state.done, false);
});

test('chuỗi gián tiếp vẫn nhận ra khi ticket giữa đã ghi bi-chan; hai ticket hỏng gốc đều được nêu', () => {
  const tickets = batch({
    '01': { status: 'hong' },
    '02': { blocked: '01', status: 'bi-chan' },
    '03': { status: 'hong' },
    '04': { blocked: '02, 03' },
  });
  assert.deepEqual(blockedByBroken(tickets).map((b) => [b.ticket.number, b.roots]), [[4, [1, 3]]]);
  assert.match(blockedByBroken(tickets)[0].reason, /01, 03/);
});

test('chuỗi dừng ở ticket đã đạt: ticket sau một ticket đạt không bị coi là chặn bởi ticket hỏng', () => {
  const tickets = batch({ '01': { status: 'hong' }, '02': { blocked: '01', status: 'dat' }, '03': { blocked: '02' } });
  assert.deepEqual(blockedByBroken(tickets), []);
  assert.deepEqual(nums(frontier(tickets)), [3]);
});

test('lô đã xong khi không còn gì chạy được và không còn gì đang chạy, kèm tổng kết theo trạng thái', () => {
  const finished = batch({
    '01': { status: 'dat' },
    '02': { status: 'hong' },
    '03': { blocked: '02', status: 'bi-chan' },
    '04': { status: 'can-nguoi' },
  });
  const state = batchState(finished);
  assert.equal(state.done, true);
  assert.deepEqual(state.summary, { 'ready-for-agent': 0, 'dang-chay': 0, dat: 1, hong: 1, 'bi-chan': 1, 'can-nguoi': 1 });

  assert.equal(batchState(batch({ '01': { status: 'dang-chay' } })).done, false, 'còn ticket đang chạy');
  assert.equal(batchState(batch({ '01': {} })).done, false, 'còn ticket chạy được');
  // Còn ticket chưa ghi bi-chan nhưng không chạy được: lô vẫn xong, danh sách nên ghi bi-chan báo phần còn lại.
  const pending = batchState(batch({ '01': { status: 'hong' }, '02': { blocked: '01' } }));
  assert.equal(pending.done, true);
  assert.deepEqual(pending.markBlocked.map((b) => b.ticket.number), [2]);
});

test('tổng kết đếm riêng ticket có trạng thái không hợp lệ', () => {
  assert.deepEqual(summarize([{ status: 'dat' }, { status: null }]), {
    'ready-for-agent': 0,
    'dang-chay': 0,
    dat: 1,
    hong: 0,
    'bi-chan': 0,
    'can-nguoi': 0,
    'khong-hop-le': 1,
  });
});

// ---------------------------------------------------------------------------
// Tiêu chí 4: ghi kết quả rồi đọc lại, frontier tiếp tục đúng (chạy lại sau khi ngắt).

test('mô phỏng một lô qua nhiều lần ngắt: mỗi lần chỉ đọc lại nội dung tệp, frontier vẫn đúng', () => {
  // Hình thoi + một ticket độc lập + một ticket phụ thuộc ticket sẽ hỏng.
  const files = new Map([
    ['01-a.md', ticketText('01')],
    ['02-b.md', ticketText('02', { blocked: '01' })],
    ['03-c.md', ticketText('03', { blocked: '01' })],
    ['04-d.md', ticketText('04', { blocked: '02, 03' })],
    ['05-e.md', ticketText('05')],
  ]);
  /** "Phiên mới": đọc lại toàn bộ lô từ nội dung tệp, không giữ gì trong bộ nhớ. */
  const reread = () => {
    const b = readBatch([...files].map(([name, content]) => ({ name, content })));
    assert.deepEqual(b.errors, []);
    return b.tickets;
  };
  const write = (name, input, tickAll = false) => {
    let text = writeResult(files.get(name), input);
    if (tickAll) text = tickCriteria(text, 'all');
    files.set(name, text);
  };

  let state = batchState(reread(), { parallel: 2 });
  assert.deepEqual(nums(state.frontier), [1, 5]);
  write('01-a.md', { status: 'dang-chay', branch: 'lo/01' });
  write('05-e.md', { status: 'dang-chay', branch: 'lo/05' });

  // Ngắt khi cả hai đang chạy: phiên mới thấy hai ticket đang chạy, không giao thêm.
  state = batchState(reread(), { parallel: 2 });
  assert.deepEqual(nums(state.running), [1, 5]);
  assert.deepEqual(nums(state.frontier), []);

  write('01-a.md', { status: 'dat', fixAttempts: 0, test: 'xanh', review: 'đạt', model: 'm', branch: 'lo/01' }, true);
  state = batchState(reread(), { parallel: 2 });
  assert.deepEqual(nums(state.frontier), [2], 'còn một chỗ vì 05 vẫn đang chạy');
  assert.deepEqual(nums(state.runnable), [2, 3]);

  write('05-e.md', { status: 'dat', model: 'm' }, true);
  write('02-b.md', { status: 'dang-chay' });
  state = batchState(reread(), { parallel: 2 });
  assert.deepEqual(nums(state.frontier), [3]);

  write('02-b.md', { status: 'hong', fixAttempts: 2, reason: 'test đỏ sau 2 lần sửa' });
  write('03-c.md', { status: 'dat' }, true);
  state = batchState(reread(), { parallel: 2 });
  assert.deepEqual(nums(state.frontier), []);
  assert.deepEqual(state.markBlocked.map((b) => [b.ticket.number, b.roots]), [[4, [2]]]);
  assert.equal(state.done, true);

  write('04-d.md', { status: 'bi-chan', reason: state.markBlocked[0].reason });
  state = batchState(reread(), { parallel: 2 });
  assert.equal(state.done, true);
  assert.deepEqual(state.markBlocked, [], 'ghi bi-chan rồi thì không báo lại');
  assert.deepEqual(state.summary, { 'ready-for-agent': 0, 'dang-chay': 0, dat: 3, hong: 1, 'bi-chan': 1, 'can-nguoi': 0 });
  for (const [, text] of files) assert.equal(text.match(/^## Kết quả$/gm)?.length, 1);
});
