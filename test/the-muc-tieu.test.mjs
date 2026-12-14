// Thẻ mục tiêu: đọc thẻ, dấu vân tay, so với tệp duyệt, đọc dòng phục vụ (logic thuần, gọi code thật).
import test from 'node:test';
import assert from 'node:assert/strict';
import { formatApproval, goalApprovalState, goalCardFingerprint, parseGoalCard } from '../lib/tickets/muc-tieu.mjs';
import { parseServes, parseTicket } from '../lib/tickets/ticket.mjs';

const CARD = `# Mục tiêu lô: thử

## Vấn đề cần giải quyết
AI dẫn lô đi lệch.

## Làm gì
- M1: lô bám mục tiêu.
- M2: context sạch.

## Kết quả mong muốn
- (a) có thẻ.

## Ngoài phạm vi
Mọi thứ khác.
`;

test('thẻ đủ bốn mục với M1 và M2 cho danh sách mã M1, M2 và phần ngoài phạm vi', () => {
  const r = parseGoalCard(CARD);
  assert.equal(r.ok, true);
  assert.deepEqual(r.codes, ['M1', 'M2']);
  assert.equal(r.outOfScope, 'Mọi thứ khác.');
});

test('thẻ thiếu một mục: lỗi nêu đúng mục thiếu', () => {
  const r = parseGoalCard(CARD.replace('## Ngoài phạm vi\nMọi thứ khác.\n', ''));
  assert.equal(r.ok, false);
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0].message, /thiếu mục "Ngoài phạm vi"/);
});

test('mục "Làm gì" không có dòng mã: lỗi', () => {
  const r = parseGoalCard(CARD.replace(/- M1:.*\n- M2:.*\n/, '- làm việc gì đó\n'));
  assert.equal(r.ok, false);
  assert.match(r.errors[0].message, /không có dòng mục tiêu/);
});

test('hai dòng trùng mã: lỗi nêu mã trùng', () => {
  const r = parseGoalCard(CARD.replace('- M2:', '- M1:'));
  assert.equal(r.ok, false);
  assert.match(r.errors.map((e) => e.message).join('\n'), /trùng M1/);
});

test('thẻ rỗng là thẻ sai dạng', () => {
  for (const text of ['', '  \n\n']) {
    const r = parseGoalCard(text);
    assert.equal(r.ok, false);
    assert.match(r.errors[0].message, /thẻ rỗng/);
    assert.equal(r.errors[0].code, 'the-sai-dang');
  }
});

test('tệp duyệt: khớp, đổi một ký tự, hỏng, thiếu dấu vân tay, không có tệp', () => {
  const ok = formatApproval(CARD);
  assert.equal(goalApprovalState(CARD, ok), 'da-duyet');
  assert.equal(goalApprovalState(CARD.replace('sạch', 'sách'), ok), 'da-doi');
  assert.equal(goalApprovalState(CARD, 'không phải json {'), 'chua-duyet');
  assert.equal(goalApprovalState(CARD, '{}'), 'chua-duyet');
  assert.equal(goalApprovalState(CARD, '[]'), 'chua-duyet');
  assert.equal(goalApprovalState(CARD, '{"dauVanTay": 5}'), 'chua-duyet');
  assert.equal(goalApprovalState(CARD, null), 'chua-duyet');
});

test('dấu vân tay ổn định và nhạy với nội dung', () => {
  assert.equal(goalCardFingerprint(CARD), goalCardFingerprint(CARD.replace(/\n/g, '\r\n')));
  assert.notEqual(goalCardFingerprint(CARD), goalCardFingerprint(`${CARD}x`));
});

test('dòng phục vụ: m1,  M1 đọc thành một mã M1; nội dung không phải mã là giá trị lạ', () => {
  assert.deepEqual(parseServes('m1,  M1'), { codes: ['M1'], bad: [] });
  assert.deepEqual(parseServes(' M2 , m1 '), { codes: ['M2', 'M1'], bad: [] });
  assert.deepEqual(parseServes('mọi thứ'), { codes: [], bad: ['mọi thứ'] });
});

test('parseTicket đọc dòng Phục vụ; ticket cũ không có dòng cho serves null', () => {
  const base = '# 01: Việc\n\n**What to build:** x\n\n';
  const tail = '**Blocked by:** None\n\n**Status:** ready-for-agent\n\n- [ ] a\n';
  assert.deepEqual(parseTicket('01-a.md', `${base}**Phục vụ:** m1,  M1\n\n${tail}`).ticket.serves, ['M1']);
  assert.equal(parseTicket('01-a.md', base + tail).ticket.serves, null);
  const bad = parseTicket('01-a.md', `${base}**Phục vụ:** mọi thứ\n\n${tail}`);
  assert.equal(bad.errors.find((e) => e.code === 'ma-phuc-vu-la').message.includes('"mọi thứ"'), true);
});

test('dấu vân tay là sha256 chuẩn (so với node:crypto)', async () => {
  const { createHash } = await import('node:crypto');
  for (const text of ['', 'abc', CARD, 'x'.repeat(200), 'Tiếng Việt có dấu']) {
    assert.equal(goalCardFingerprint(text), createHash('sha256').update(text.replace(/\r\n?/g, '\n').trim()).digest('hex'));
  }
});
