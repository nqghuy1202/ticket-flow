// Ghi trạng thái, mục kết quả và tích tiêu chí (lib/tickets/write.mjs): chuỗi vào → chuỗi ra.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTicket, tickCriteria, validateResult, writeResult } from '../lib/tickets/index.mjs';

const TICKET = `# 03: Tính frontier

**What to build:** Mô tả dòng một.

Mô tả dòng hai, có \`**Status:** giả\` trong câu.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] Tiêu chí một
- [x] Tiêu chí hai đã tích
- [ ] Tiêu chí ba
`;

const FULL = {
  status: 'dat',
  fixAttempts: 1,
  test: 'node --test: 42 đạt, 0 trượt',
  review: 'Đạt; nên đặt tên rõ hơn.',
  model: 'claude-sonnet-5-5',
  branch: 'lo/03',
};

/** Dòng của tệp, bỏ phần từ `## Kết quả` trở đi. */
const bodyLines = (text) => {
  const lines = text.split(/(?<=\n)/);
  const at = lines.findIndex((l) => /^## Kết quả\r?\n?$/.test(l));
  return at === -1 ? lines : lines.slice(0, at);
};

const countResults = (text) => text.split(/\r?\n/).filter((l) => /^#{2,6}\s+(Kết quả|Result|Results)\s*$/i.test(l)).length;

// ---------------------------------------------------------------------------
// Tiêu chí 5: ghi hai lần chỉ có một mục kết quả, phần còn lại của tệp không đổi.

test('ghi kết quả hai lần: đúng một mục kết quả, mọi dòng khác ngoài dòng trạng thái giữ nguyên từng ký tự', () => {
  const once = writeResult(TICKET, { status: 'dang-chay', branch: 'lo/03', model: 'claude-sonnet-5-5' });
  const twice = writeResult(once, FULL);
  assert.equal(countResults(once), 1);
  assert.equal(countResults(twice), 1);

  const before = bodyLines(TICKET);
  const after = bodyLines(twice);
  assert.equal(after.length, before.length + 1, 'thêm đúng một dòng trống ngăn trước mục kết quả');
  for (let i = 0; i < before.length; i++) {
    if (before[i].startsWith('**Status:**')) assert.equal(after[i], '**Status:** dat\n');
    else assert.equal(after[i], before[i], `dòng ${i + 1} phải giữ nguyên`);
  }
  assert.ok(twice.endsWith(
    '## Kết quả\n\n' +
      '- Trạng thái: dat\n' +
      '- Số lần sửa đã dùng: 1\n' +
      '- Kết quả test: node --test: 42 đạt, 0 trượt\n' +
      '- Nhận xét review: Đạt; nên đặt tên rõ hơn.\n' +
      '- Model: claude-sonnet-5-5\n' +
      '- Nhánh: lo/03\n',
  ), twice);
  assert.equal(writeResult(twice, FULL), twice, 'ghi lại cùng nội dung thì tệp không đổi');
});

test('tệp đọc lại đúng sau khi ghi: trạng thái mới, tiêu chí và trường cũ giữ nguyên, mục kết quả không lẫn vào tiêu chí', () => {
  const text = writeResult(TICKET, { ...FULL, review: 'Còn thiếu:\n- [ ] một tiêu chí giả\n**Status:** giả\n## đề mục giả' });
  const { ticket, errors } = parseTicket('03-t.md', text);
  const original = parseTicket('03-t.md', TICKET).ticket;
  assert.deepEqual(errors, []);
  assert.equal(ticket.status, 'dat');
  assert.deepEqual(ticket.blockedBy, [2]);
  assert.equal(ticket.description, original.description);
  assert.deepEqual(ticket.criteria, original.criteria);
  assert.equal(countResults(text), 1, 'dòng đề mục trong nhận xét bị thụt vào, không thành mục mới');
  assert.match(text, /\n- Nhận xét review: Còn thiếu:\n {4}- \[ \] một tiêu chí giả\n {4}\*\*Status:\*\* giả\n {4}## đề mục giả\n/);
});

test('thay mục kết quả ghi tay dạng danh sách đã có, không thêm mục thứ hai', () => {
  const manual = `${TICKET}\n## Kết quả\n\n- Trạng thái: dang-chay\n- Ghi chú tay: đang chờ\n`;
  const out = writeResult(manual, { status: 'hong', fixAttempts: 2, reason: 'test đỏ sau 2 lần sửa' });
  assert.equal(countResults(out), 1);
  assert.ok(out.startsWith(TICKET.replace('**Status:** ready-for-agent', '**Status:** hong')));
  assert.ok(out.endsWith('## Kết quả\n\n- Trạng thái: hong\n- Số lần sửa đã dùng: 2\n- Lý do: test đỏ sau 2 lần sửa\n'), out);
});

test('mục kết quả nằm giữa tệp được thay tại chỗ; phần sau nó giữ nguyên; mục kết quả thừa bị gộp về một', () => {
  const middle = `${TICKET}\n## Result\n\ncũ\n\n## Ghi chú\n\ngiữ nguyên\n`;
  const out = writeResult(middle, { status: 'dat' });
  assert.equal(countResults(out), 1);
  assert.ok(out.endsWith('## Kết quả\n\n- Trạng thái: dat\n\n## Ghi chú\n\ngiữ nguyên\n'), out);

  const doubled = `${TICKET}\n## Kết quả\n\n- Trạng thái: dat\n\n## Kết quả\n\n- Trạng thái: hong\n`;
  const merged = writeResult(doubled, { status: 'dat' });
  assert.equal(countResults(merged), 1);
  assert.ok(merged.endsWith('\n\n## Kết quả\n\n- Trạng thái: dat\n'), merged);
});

test('giữ CRLF, BOM và tệp không có xuống dòng cuối', () => {
  const crlf = `\uFEFF${TICKET.replace(/\n/g, '\r\n')}`;
  const out = writeResult(crlf, FULL);
  assert.ok(out.startsWith('\uFEFF# 03: Tính frontier\r\n'));
  assert.ok(!/[^\r]\n/.test(out), 'mọi dòng mới cũng dùng CRLF');
  assert.ok(out.includes('**Status:** dat\r\n'));
  assert.equal(countResults(writeResult(out, FULL)), 1);
  assert.equal(writeResult(out, FULL), out);

  const noFinal = TICKET.replace(/\n$/, '');
  const out2 = writeResult(noFinal, { status: 'dat' });
  assert.ok(out2.startsWith(noFinal.replace('ready-for-agent', 'dat')));
  assert.ok(out2.endsWith('- [ ] Tiêu chí ba\n\n## Kết quả\n\n- Trạng thái: dat\n'), out2);
});

test('giữ nguyên số dòng trống cuối tệp có sẵn trước mục kết quả mới', () => {
  const out = writeResult(`${TICKET}\n\n`, { status: 'dat' });
  assert.ok(out.endsWith('- [ ] Tiêu chí ba\n\n\n## Kết quả\n\n- Trạng thái: dat\n'), out);
});

test('đổi trạng thái ở mọi dạng dòng trạng thái: nhãn tiếng Việt, giá trị dòng dưới, đề mục, bỏ trống, không có dòng', () => {
  const vi = '# 07: Việt\n\n**Mô tả:** x\n\n**Trạng thái:** `đang chạy` (ghi chú)\n\n- [ ] một\n';
  assert.match(writeResult(vi, { status: 'dat' }), /^\*\*Trạng thái:\*\* dat$/m);

  const below = '# 07: Dưới\n\n**Status:**\n\n  ready-for-agent\n\n- [ ] một\n';
  assert.ok(writeResult(below, { status: 'dat' }).startsWith('# 07: Dưới\n\n**Status:**\n\n  dat\n\n- [ ] một\n'));

  const heading = '# 07: Đề mục\n\n## Status\n\nready-for-agent\n\n- [ ] một\n';
  assert.ok(writeResult(heading, { status: 'dat' }).startsWith('# 07: Đề mục\n\n## Status\n\ndat\n\n- [ ] một\n'));

  const empty = '# 07: Trống\n\n**Status:**\n\n- [ ] một\n';
  assert.ok(writeResult(empty, { status: 'dat' }).startsWith('# 07: Trống\n\n**Status:** dat\n\n- [ ] một\n'));

  const missing = '# 07: Không có\n\n**Bị chặn bởi:** Không\n\n- [ ] một\n';
  const added = writeResult(missing, { status: 'dang-chay' });
  assert.ok(added.startsWith('# 07: Không có\n\n**Trạng thái:** dang-chay\n\n**Bị chặn bởi:** Không\n\n- [ ] một\n'), added);
  for (const text of [vi, below, heading, empty, missing]) {
    assert.equal(parseTicket('07-t.md', writeResult(text, { status: 'hong', reason: 'x' })).ticket.status, 'hong');
  }
});

test('đầu vào sai bị từ chối: trạng thái lạ, hỏng hoặc bị chặn thiếu lý do, số lần sửa sai', () => {
  for (const input of [
    { status: 'xong-roi' },
    { status: '' },
    {},
    { status: 'hong' },
    { status: 'bi-chan', reason: '  ' },
    { status: 'dat', fixAttempts: -1 },
    { status: 'dat', fixAttempts: 1.5 },
  ]) {
    assert.equal(validateResult(input).ok, false, JSON.stringify(input));
    assert.throws(() => writeResult(TICKET, input), TypeError);
  }
  assert.deepEqual(validateResult({ status: 'đang chạy' }), { ok: true, result: { status: 'dang-chay' } }, 'nhận có dấu, ghi dạng chuẩn');
});

test('tích tiêu chí là thao tác riêng: ghi kết quả không tích; tích theo chỉ số hoặc tất cả, phần khác giữ nguyên', () => {
  assert.deepEqual(parseTicket('t.md', writeResult(TICKET, FULL)).ticket.criteria.map((c) => c.done), [false, true, false]);

  const one = tickCriteria(TICKET, [2]);
  assert.equal(one, TICKET.replace('- [ ] Tiêu chí ba', '- [x] Tiêu chí ba'));
  const all = tickCriteria(TICKET, 'all');
  assert.equal(all, TICKET.replace('- [ ] Tiêu chí một', '- [x] Tiêu chí một').replace('- [ ] Tiêu chí ba', '- [x] Tiêu chí ba'));
  assert.equal(tickCriteria(all, 'all'), all);
  assert.throws(() => tickCriteria(TICKET, [3]), RangeError);

  // Tiêu chí trong mục kết quả không bị tích.
  const withResult = writeResult(TICKET, { ...FULL, review: 'Ý:\n- [ ] gợi ý' });
  assert.match(tickCriteria(withResult, 'all'), / {4}- \[ \] gợi ý/);
});
