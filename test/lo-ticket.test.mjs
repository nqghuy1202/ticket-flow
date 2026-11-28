// Module logic ticket (lib/tickets): đọc ticket, đọc lô, báo lỗi lô. Chỉ truyền chuỗi, không đụng đĩa.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_STATUS,
  TICKET_STATUSES,
  findResultSection,
  normalizeStatus,
  parseBlockedBy,
  parseTicket,
  readBatch,
} from '../lib/tickets/index.mjs';

/** Dựng nội dung ticket nhãn tiếng Anh. */
const en = ({ n, title = `Ticket ${n}`, blocked = 'None (can start immediately)', status = 'ready-for-agent', criteria = ['- [ ] tiêu chí'], tail = '' }) =>
  `# ${n}: ${title}\n\n**What to build:** Làm việc ${n}.\n\n**Blocked by:** ${blocked}\n\n**Status:** ${status}\n\n${criteria.join('\n')}\n${tail}`;

const file = (name, content) => ({ name, content });

/** Lỗi theo (tệp, mã). */
const errorsOf = (batch, fileName, code) => batch.errors.filter((e) => e.file === fileName && e.code === code);

function assertError(batch, fileName, code, pattern) {
  const hit = errorsOf(batch, fileName, code).find((e) => !pattern || pattern.test(e.message));
  assert.ok(hit, `mong có lỗi ${code} ở ${fileName}${pattern ? ` khớp ${pattern}` : ''}; nhận: ${JSON.stringify(batch.errors, null, 2)}`);
}

// ---------------------------------------------------------------------------
// Tiêu chí 1: đọc đúng ticket nhãn tiếng Anh và ticket nhãn tiếng Việt.

const EN_TICKET = `# 02: Đọc lô ticket

**What to build:** Đưa một thư mục ticket vào, nhận lại danh sách.

Đoạn mô tả thứ hai, có "Status: x" trong câu mà không phải nhãn.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Đọc ticket nhãn tiếng Anh
- [x] Báo lỗi lô
`;

const VI_TICKET = `# 7: Lệnh bắt đầu

**Mô tả:** Giao từng ticket cho agent.

**Bị chặn bởi:** 01, 03 (tính frontier), 5

**Trạng thái:** dang-chay

* [X] Tiêu chí đã tích
* [ ] Tiêu chí chưa tích
`;

test('đọc ticket mẫu nhãn tiếng Anh: số, tiêu đề, mô tả, bị chặn bởi, trạng thái, tiêu chí', () => {
  const { ticket, errors } = parseTicket('02-doc-lo.md', EN_TICKET);
  assert.deepEqual(errors, []);
  assert.equal(ticket.file, '02-doc-lo.md');
  assert.equal(ticket.number, 2);
  assert.equal(ticket.title, 'Đọc lô ticket');
  assert.equal(
    ticket.description,
    'Đưa một thư mục ticket vào, nhận lại danh sách.\n\nĐoạn mô tả thứ hai, có "Status: x" trong câu mà không phải nhãn.',
  );
  assert.deepEqual(ticket.blockedBy, [1]);
  assert.equal(ticket.status, 'ready-for-agent');
  assert.deepEqual(
    ticket.criteria.map(({ text, done }) => ({ text, done })),
    [
      { text: 'Đọc ticket nhãn tiếng Anh', done: false },
      { text: 'Báo lỗi lô', done: true },
    ],
  );
  assert.equal(ticket.result, null);
});

test('đọc ticket mẫu nhãn tiếng Việt, tham chiếu chặn kèm chữ và số không đệm', () => {
  const { ticket, errors } = parseTicket('07-bat-dau.md', VI_TICKET);
  assert.deepEqual(errors, []);
  assert.equal(ticket.number, 7);
  assert.equal(ticket.title, 'Lệnh bắt đầu');
  assert.equal(ticket.description, 'Giao từng ticket cho agent.');
  assert.deepEqual(ticket.blockedBy, [1, 3, 5]);
  assert.equal(ticket.status, 'dang-chay');
  assert.deepEqual(ticket.criteria.map((c) => c.done), [true, false]);
});

test('nhãn ở dạng đề mục và danh sách chặn gạch đầu dòng', () => {
  const text = '# 04: Đề mục\n\n## What to build\n\nMô tả dài.\nDòng hai.\n\n## Blocked by\n\n- Blocked by #2\n- 3\n\n## Status\n\nready-for-human\n\n## Acceptance criteria\n\n- [ ] một\n';
  const { ticket, errors } = parseTicket('04-de-muc.md', text);
  assert.deepEqual(errors, []);
  assert.equal(ticket.description, 'Mô tả dài.\nDòng hai.');
  assert.deepEqual(ticket.blockedBy, [2, 3]);
  assert.equal(ticket.status, 'can-nguoi');
  assert.equal(ticket.criteria.length, 1);
});

test('"None" và các biến thể, "Không", trống nghĩa là không bị chặn', () => {
  for (const raw of ['None', 'None (can start immediately)', 'None - can start immediately', 'none', 'Không', 'không (bắt đầu ngay)', '', '—']) {
    assert.deepEqual(parseBlockedBy(raw), { refs: [], bad: [] }, `"${raw}"`);
  }
  assert.deepEqual(parseBlockedBy('01, 03 (tiêu đề, có phẩy)'), { refs: [1, 3], bad: [] });
  assert.deepEqual(parseBlockedBy('1'), { refs: [1], bad: [] });
  assert.deepEqual(parseBlockedBy('01, cái gì đó').bad, ['cái gì đó']);
});

// Hồi quy (review lần 1): không được bỏ im lặng số thứ hai trong một mục chặn.
test('tách tham chiếu chặn theo phẩy, and, và, &, ;, /, khoảng trắng; số trong ngoặc không tính', () => {
  const cases = {
    '01 and 09': [1, 9],
    '01 04': [1, 4],
    '03 và 01': [3, 1],
    '03 va 01': [3, 1],
    '01 & 02': [1, 2],
    '#1 and #3': [1, 3],
    '01; 02 / 03': [1, 2, 3],
    '01 AND 02, 04': [1, 2, 4],
    '01, 03 (tiêu đề có số 5)': [1, 3],
    'Bị chặn bởi 02 và 04': [2, 4],
    '- 01 và 02\n- 03': [1, 2, 3],
    '01 tính frontier': [1],
  };
  for (const [raw, refs] of Object.entries(cases)) {
    assert.deepEqual(parseBlockedBy(raw), { refs, bad: [] }, `"${raw}"`);
  }
});

test('phần chặn không hiểu được mà còn số đứng riêng thì báo lỗi, không bỏ im lặng', () => {
  assert.deepEqual(parseBlockedBy('01 tiêu đề 5'), { refs: [], bad: ['01 tiêu đề 5'] });
  assert.deepEqual(parseBlockedBy('02, xem 07'), { refs: [2], bad: ['xem 07'] });
  const batch = readBatch([file('01-a.md', en({ n: '01' })), file('02-b.md', en({ n: '02', blocked: '01 tiêu đề 5' }))]);
  assertError(batch, '02-b.md', 'tham-chieu-chan', /01 tiêu đề 5/);
});

test('vòng phụ thuộc và số không tồn tại viết bằng "và"/khoảng trắng/and vẫn bị bắt', () => {
  const batch = readBatch([
    file('01-a.md', en({ n: '01' })),
    file('03-c.md', en({ n: '03', blocked: '01 04' })),
    file('04-d.md', en({ n: '04', blocked: '03 và 01' })),
    file('05-e.md', en({ n: '05', blocked: '01 and 09' })),
  ]);
  assert.equal(batch.ok, false);
  assertError(batch, '03-c.md', 'vong-phu-thuoc', /03 → 04 → 03/);
  assertError(batch, '04-d.md', 'vong-phu-thuoc', /03 → 04 → 03/);
  assertError(batch, '05-e.md', 'chan-khong-ton-tai', /09/);
});

test('bộ trạng thái chuẩn, bí danh, có dấu hay không dấu; bỏ trống là ready-for-agent', () => {
  assert.deepEqual([...TICKET_STATUSES], ['ready-for-agent', 'dang-chay', 'dat', 'hong', 'bi-chan', 'can-nguoi']);
  assert.equal(DEFAULT_STATUS, 'ready-for-agent');
  for (const s of TICKET_STATUSES) assert.equal(normalizeStatus(s), s);
  assert.equal(normalizeStatus('ready-for-human'), 'can-nguoi');
  assert.equal(normalizeStatus('`dat`'), 'dat');
  assert.equal(normalizeStatus('Đang chạy'), 'dang-chay');
  assert.equal(normalizeStatus('hỏng'), 'hong');
  assert.equal(normalizeStatus('bi-chan (bởi 03)'), 'bi-chan');
  assert.equal(normalizeStatus('bị chặn bởi ticket hỏng'), 'bi-chan');
  assert.equal(normalizeStatus(''), 'ready-for-agent');
  assert.equal(normalizeStatus(undefined), 'ready-for-agent');
  assert.equal(normalizeStatus('xong'), null);

  const noStatus = parseTicket('05-x.md', '# 05: X\n\n**What to build:** x\n\n- [ ] a\n');
  assert.equal(noStatus.ticket.status, 'ready-for-agent');
  const emptyStatus = parseTicket('05-x.md', '# 05: X\n\n**Status:**\n\n- [ ] a\n');
  assert.equal(emptyStatus.ticket.status, 'ready-for-agent');
});

test('mục "## Kết quả" cuối tệp không được tính vào trường hay tiêu chí', () => {
  const text = en({
    n: '03',
    status: 'dat',
    criteria: ['- [x] một', '- [ ] hai'],
    tail: '\n## Kết quả\n\n**Trạng thái:** hong\n\n**Status:** xyz\n\n- [ ] không phải tiêu chí\n',
  });
  const { ticket, errors } = parseTicket('03-x.md', text);
  assert.deepEqual(errors, []);
  assert.equal(ticket.status, 'dat');
  assert.equal(ticket.criteria.length, 2);
  const section = findResultSection(text);
  assert.ok(section);
  assert.equal(text.split('\n')[section.start], '## Kết quả');
  assert.deepEqual(ticket.result, section);
});

test('xuống dòng CRLF và số ticket lấy từ tên tệp khi tiêu đề không có số', () => {
  const { ticket, errors } = parseTicket('09-crlf.md', '# Không số\r\n\r\n**Status:** dat\r\n\r\n- [x] xong\r\n');
  assert.deepEqual(errors, []);
  assert.equal(ticket.number, 9);
  assert.equal(ticket.title, 'Không số');
  assert.equal(ticket.status, 'dat');
});

test('lô hợp lệ: chỉ lấy tệp NN-*.md, bỏ qua spec; ticket cần người không cần tiêu chí', () => {
  const batch = readBatch([
    file('spec.md', '# Spec\n\n**Status:** ready-for-agent\n'),
    file('02-b.md', en({ n: '02', blocked: '01' })),
    file('01-a.md', en({ n: '01' })),
    file('03-c.md', en({ n: '03', blocked: '1, 2', status: 'ready-for-human', criteria: [] })),
  ]);
  assert.deepEqual(batch.errors, []);
  assert.equal(batch.ok, true);
  assert.deepEqual(batch.tickets.map((t) => t.number), [1, 2, 3]);
});

// ---------------------------------------------------------------------------
// Tiêu chí 2: thiếu tiêu chí, chặn tới số không có, vòng phụ thuộc, trùng số (và trạng thái sai).

test('lỗi khi ticket sẵn sàng cho agent không có tiêu chí (kể cả trạng thái bỏ trống)', () => {
  const batch = readBatch([
    file('01-a.md', en({ n: '01', criteria: [] })),
    file('02-b.md', en({ n: '02', status: '', criteria: [] })),
    file('03-c.md', en({ n: '03', status: 'can-nguoi', criteria: [] })),
  ]);
  assert.equal(batch.ok, false);
  assertError(batch, '01-a.md', 'thieu-tieu-chi');
  assertError(batch, '02-b.md', 'thieu-tieu-chi');
  assert.deepEqual(errorsOf(batch, '03-c.md', 'thieu-tieu-chi'), []);
});

test('lỗi khi tham chiếu chặn tới số không có trong lô', () => {
  const batch = readBatch([file('01-a.md', en({ n: '01' })), file('02-b.md', en({ n: '02', blocked: '01, 07' }))]);
  assert.equal(batch.ok, false);
  assertError(batch, '02-b.md', 'chan-khong-ton-tai', /07/);
  assert.equal(batch.errors.length, 1);
});

test('lỗi khi có vòng phụ thuộc: hai ticket, ba ticket, ticket tự chặn mình', () => {
  const batch = readBatch([
    file('01-a.md', en({ n: '01', blocked: '02' })),
    file('02-b.md', en({ n: '02', blocked: '01' })),
    file('03-c.md', en({ n: '03', blocked: '05' })),
    file('04-d.md', en({ n: '04', blocked: '03' })),
    file('05-e.md', en({ n: '05', blocked: '04' })),
    file('06-f.md', en({ n: '06', blocked: '06' })),
    file('07-g.md', en({ n: '07', blocked: '01' })),
  ]);
  assert.equal(batch.ok, false);
  assertError(batch, '01-a.md', 'vong-phu-thuoc', /01 → 02 → 01/);
  assertError(batch, '02-b.md', 'vong-phu-thuoc', /01 → 02 → 01/);
  for (const f of ['03-c.md', '04-d.md', '05-e.md']) assertError(batch, f, 'vong-phu-thuoc', /03 → 05 → 04 → 03/);
  assertError(batch, '06-f.md', 'vong-phu-thuoc', /06 → 06/);
  // 07 phụ thuộc vào vòng nhưng không nằm trong vòng.
  assert.deepEqual(errorsOf(batch, '07-g.md', 'vong-phu-thuoc'), []);
});

test('hình thoi không phải vòng phụ thuộc', () => {
  const batch = readBatch([
    file('01-a.md', en({ n: '01' })),
    file('02-b.md', en({ n: '02', blocked: '01' })),
    file('03-c.md', en({ n: '03', blocked: '01' })),
    file('04-d.md', en({ n: '04', blocked: '02, 03' })),
  ]);
  assert.deepEqual(batch.errors, []);
});

test('lỗi khi hai ticket trùng số, báo ở cả hai tệp', () => {
  const batch = readBatch([file('02-a.md', en({ n: '02' })), file('02-b.md', en({ n: '2' }))]);
  assert.equal(batch.ok, false);
  assertError(batch, '02-a.md', 'trung-so', /02-b\.md/);
  assertError(batch, '02-b.md', 'trung-so', /02-a\.md/);
});

test('lỗi khi trạng thái không hợp lệ, kèm số dòng', () => {
  const batch = readBatch([file('01-a.md', en({ n: '01', status: 'xong-roi' }))]);
  assert.equal(batch.ok, false);
  assertError(batch, '01-a.md', 'trang-thai', /xong-roi/);
  assert.equal(errorsOf(batch, '01-a.md', 'trang-thai')[0].line, 7);
});

test('lỗi khi thư mục không có tệp ticket nào', () => {
  const batch = readBatch([file('spec.md', '# Spec\n')]);
  assert.equal(batch.ok, false);
  assert.equal(batch.errors[0].code, 'lo-rong');
});

// ---------------------------------------------------------------------------
// Tiêu chí 3: lô nhiều lỗi thì báo đủ mọi lỗi kèm tên tệp, không dừng ở lỗi đầu.

test('lô nhiều lỗi báo đủ mọi lỗi, mỗi lỗi kèm tên tệp, nhóm theo tệp', () => {
  const batch = readBatch([
    file('01-a.md', en({ n: '01', criteria: [], status: 'lung-tung' })),
    file('02-b.md', en({ n: '02', blocked: '09, 03' })),
    file('03-c.md', en({ n: '03', blocked: '02' })),
    file('04-d.md', en({ n: '04', criteria: [] })),
    file('04-e.md', en({ n: '04' })),
  ]);
  assert.equal(batch.ok, false);
  const got = batch.errors.map((e) => `${e.file} ${e.code}`).sort();
  assert.deepEqual(got, [
    '01-a.md trang-thai',
    '02-b.md chan-khong-ton-tai',
    '02-b.md vong-phu-thuoc',
    '03-c.md vong-phu-thuoc',
    '04-d.md thieu-tieu-chi',
    '04-d.md trung-so',
    '04-e.md trung-so',
  ]);
  for (const e of batch.errors) {
    assert.ok(e.file && e.message, `lỗi phải có tên tệp và lời báo: ${JSON.stringify(e)}`);
  }
  // Sắp theo tệp để người đọc thấy theo từng tệp.
  const files = batch.errors.map((e) => e.file);
  assert.deepEqual(files, [...files].sort());
});

// ---------------------------------------------------------------------------
// Tiêu chí 5 (phần logic): module là logic thuần, nhận chuỗi, không nạp mô-đun đĩa, git hay mạng.

test('module lib/tickets chỉ nạp tệp tương đối, không nạp node:fs, node:child_process hay mạng', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { PACKAGE_ROOT } = await import('../lib/check/index.mjs');
  const { importSpecifiers } = await import('../lib/check/rules/khong-mang-khong-thu-vien.mjs');
  const dir = path.join(PACKAGE_ROOT, 'lib', 'tickets');
  const names = fs.readdirSync(dir).filter((n) => n.endsWith('.mjs'));
  assert.ok(names.length > 0);
  for (const name of names) {
    for (const { specifier } of importSpecifiers(fs.readFileSync(path.join(dir, name), 'utf8'))) {
      assert.ok(specifier.startsWith('./'), `${name} nạp "${specifier}"; logic ticket chỉ được nạp tệp tương đối`);
    }
  }
});
