// Lệnh `ghi-truot` của `bin/tf-lo.mjs`: ghi một lần trượt (loại và lý do một dòng) của một ticket vào tệp số đo của lô, và
// lệnh chỉ đọc `giay-chang` in lại danh sách lần trượt. Chạy công cụ bằng Node trên thư mục lô tạm; giờ truyền cố định.
// Không mạng, không git, không so với đồng hồ thật.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { FAILURE_KIND_NAMES, TIMELINE_FILE, addFailure } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const ticketFile = (n) => `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** dang-chay\n\n- [ ] một\n`;

/** Lô tạm có ticket 01 và 02. */
function makeBatch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-truot-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, '01-a.md'), ticketFile('01'));
  fs.writeFileSync(path.join(dir, '02-b.md'), ticketFile('02'));
  return dir;
}

const snapshot = (dir) => Object.fromEntries(fs.readdirSync(dir).map((n) => [n, fs.readFileSync(path.join(dir, n), 'utf8')]));
const ok = (r) => assert.equal(r.code, 0, r.stdout + r.stderr);
// Lý do bắt đầu bằng "-" phải viết dính liền `--ly-do=…` (bộ đọc tham số của Node coi giá trị đó là tuỳ chọn); còn lại để rời.
const failure = (dir, ticket, kind, reason) =>
  run(['ghi-truot', dir, '--ticket', String(ticket), '--loai', kind, ...(reason.startsWith('-') ? [`--ly-do=${reason}`] : ['--ly-do', reason])]);
const measures = (dir, ticket) => {
  const r = run(['giay-chang', dir, '--ticket', String(ticket), '--json']);
  ok(r);
  return JSON.parse(r.stdout);
};

/** Lời báo lỗi: phần đầu của stderr, trước đoạn cách dùng (cách dùng liệt kê mọi lệnh-con nên không được đưa vào so khớp). */
const message = (r) => r.stderr.split('\n\n')[0];

/** Từ chối kiểu gọi sai: thoát 2 và thư mục lô không đổi (kể cả không tạo tệp số đo). */
function assertRejected(dir, r, pattern) {
  const before = snapshot(dir);
  assert.equal(r.code, 2, r.stdout + r.stderr);
  if (pattern) assert.match(message(r), pattern);
  assert.deepEqual(snapshot(dir), before);
}

// ---------------------------------------------------------------------------
// Tiêu chí 1: ghi nhiều lần trượt rồi lệnh chỉ đọc in lại đúng thứ tự, đúng loại, nguyên văn lý do.

test('kịch bản: ghi review rồi xung-dot "không rõ (phiên trước bị ngắt)", lý do rỗng bị từ chối, chỉ đọc in hai lần trượt đúng thứ tự', (t) => {
  const dir = makeBatch(t);
  const first = 'thiếu test cho ca rỗng; tiêu chí 2 chưa có bằng chứng';
  const second = 'không rõ (phiên trước bị ngắt)';
  ok(failure(dir, 1, 'review', first));
  ok(failure(dir, 1, 'xung-dot', second));
  const before = snapshot(dir);
  const empty = failure(dir, 1, 'hook', '');
  assert.equal(empty.code, 2);
  assert.deepEqual(snapshot(dir), before);

  const m = measures(dir, 1);
  assert.deepEqual(
    m.failures.map(({ kind, reason }) => [kind, reason]),
    [['review', first], ['conflict', second]],
  );
  const text = run(['giay-chang', dir, '--ticket', '1']).stdout;
  assert.ok(text.includes(`1. review: ${first}\n`), text);
  assert.ok(text.includes(`2. xung-dot: ${second}\n`), text);
  assert.ok(text.indexOf(first) < text.indexOf(second));
  assert.ok(text.indexOf('lần trượt') < text.indexOf('tài liệu cần cập nhật'), 'dòng lần trượt nằm trước dòng tài liệu');
});

test('lý do có dấu phẩy, chấm phẩy, ngoặc, nháy, dấu bằng và dấu gạch được đọc lại nguyên văn (cả JSON lẫn văn bản)', (t) => {
  const dir = makeBatch(t);
  const reasons = ['test đỏ: a, b; c (d) [e] {f}', '"nháy kép" và \'nháy đơn\' và a=b - c', '- đầu dòng giống mục danh sách', '  có khoảng trắng hai đầu  '];
  for (const reason of reasons) ok(failure(dir, 1, 'test', reason));
  assert.deepEqual(measures(dir, 1).failures.map((f) => f.reason), reasons);
  const text = run(['giay-chang', dir, '--ticket', '1']).stdout;
  reasons.forEach((reason, i) => assert.ok(text.includes(`${i + 1}. test: ${reason}\n`), reason));
});

test('gửi lặp cùng loại và cùng lý do ghi thành hai lần trượt; ticket khác không bị lẫn', (t) => {
  const dir = makeBatch(t);
  ok(failure(dir, 1, 'review', 'thiếu test'));
  ok(failure(dir, 1, 'review', 'thiếu test'));
  ok(failure(dir, 2, 'hook', 'hook chặn'));
  assert.equal(measures(dir, 1).failures.length, 2);
  assert.deepEqual(measures(dir, 2).failures.map((f) => [f.kind, f.reason]), [['hook', 'hook chặn']]);
});

test('ticket chưa có lần trượt nào in "chưa ghi" và JSON failures là null, không phải danh sách rỗng', (t) => {
  const dir = makeBatch(t);
  ok(failure(dir, 1, 'test', 'x'));
  assert.equal(measures(dir, 2).failures, null);
  assert.match(run(['giay-chang', dir, '--ticket', '2']).stdout, /lần trượt: chưa ghi\n/);
});

test('mọi tên loại trượt (khoá tiếng Anh, tên không dấu, tên có dấu) được nhận và ghi thành khoá chuẩn', (t) => {
  const dir = makeBatch(t);
  const pairs = [['hook', 'hook'], ['test', 'test'], ['review', 'review'], ['xung-dot', 'conflict'], ['thieu-commit', 'no-commit'], ['kiem-dot-gop', 'merge-check'], ['conflict', 'conflict'], ['xung đột', 'conflict'], ['kiểm đợt gộp', 'merge-check']];
  for (const [typed] of pairs) ok(failure(dir, 1, typed, `lý do ${typed}`));
  assert.deepEqual(measures(dir, 1).failures.map((f) => f.kind), pairs.map(([, key]) => key));
  assert.deepEqual(new Set(FAILURE_KIND_NAMES), new Set(pairs.slice(0, 6).map(([typed]) => typed)));
});

test('thứ tự ghi được giữ khi xen với lệnh ghi mốc khác, và lần trượt sống sót qua bat-dau-phien', (t) => {
  const dir = makeBatch(t);
  ok(failure(dir, 1, 'review', 'một'));
  ok(run(['mo-chang', dir, '--ticket', '1', '--chang', 'thuc-hien', '--gio', '100']));
  ok(failure(dir, 1, 'hook', 'hai'));
  ok(run(['bat-dau-phien', dir, '--gio', '500']));
  ok(failure(dir, 1, 'test', 'ba'));
  assert.deepEqual(measures(dir, 1).failures.map((f) => f.reason), ['một', 'hai', 'ba']);
});

// ---------------------------------------------------------------------------
// Tiêu chí 2: lý do rỗng, có xuống dòng hay ký tự điều khiển, dài hơn 200 ký tự bị từ chối và tệp không đổi;
// đúng 200 ký tự có dấu tiếng Việt được nhận.

test('lý do rỗng hoặc chỉ có khoảng trắng bị từ chối, tệp không đổi (cả khi chưa có tệp số đo)', (t) => {
  const dir = makeBatch(t);
  for (const reason of ['', ' ', '   ', ' ', '　']) {
    assertRejected(dir, failure(dir, 1, 'review', reason), /lý do/);
  }
  assert.equal(fs.existsSync(path.join(dir, TIMELINE_FILE)), false);
  ok(failure(dir, 1, 'review', 'có một lần'));
  for (const reason of ['', '  ']) assertRejected(dir, failure(dir, 1, 'review', reason), /lý do/);
  assert.equal(measures(dir, 1).failures.length, 1);
});

test('lý do thiếu hẳn --ly-do hoặc --loai bị từ chối, tệp không đổi', (t) => {
  const dir = makeBatch(t);
  assertRejected(dir, run(['ghi-truot', dir, '--ticket', '1', '--loai', 'review']), /--ly-do/);
  assertRejected(dir, run(['ghi-truot', dir, '--ticket', '1', '--ly-do', 'x']), /--loai/);
  assertRejected(dir, run(['ghi-truot', dir, '--loai', 'review', '--ly-do', 'x']), /--ticket/);
});

test('lý do có xuống dòng hay ký tự điều khiển bị từ chối, tệp không đổi', (t) => {
  const dir = makeBatch(t);
  ok(failure(dir, 1, 'test', 'hợp lệ trước'));
  const bad = ['một\nhai', 'một\r\nhai', 'một\rhai', '\nđầu', 'cuối\n', 'tab\tgiữa', 'esc\u001b[31m', 'del\u007f', 'nel\u0085', 'ls ', 'ps ', 'c1\u009b'];
  for (const reason of bad) assertRejected(dir, failure(dir, 1, 'review', reason), /xuống dòng|điều khiển/);
  assert.deepEqual(measures(dir, 1).failures.map((f) => f.reason), ['hợp lệ trước']);
});

test('lý do dài 201 ký tự bị từ chối kèm độ dài và tệp không đổi; đúng 200 ký tự được nhận', (t) => {
  const dir = makeBatch(t);
  const r201 = failure(dir, 1, 'review', 'a'.repeat(201));
  assertRejected(dir, r201, /201/);
  assert.match(message(r201), /200/);
  ok(failure(dir, 1, 'review', 'a'.repeat(200)));
  assert.equal(measures(dir, 1).failures[0].reason, 'a'.repeat(200));
});

test('độ dài đếm theo ký tự, không theo byte: 200 ký tự tiếng Việt có dấu được nhận (600 byte), 201 bị từ chối', (t) => {
  const dir = makeBatch(t);
  const vi200 = 'ệ'.repeat(200);
  assert.ok(Buffer.byteLength(vi200) > 200);
  ok(failure(dir, 1, 'review', vi200));
  assert.equal(measures(dir, 1).failures[0].reason, vi200);
  assertRejected(dir, failure(dir, 1, 'review', 'ệ'.repeat(201)), /201/);
  const mixed = 'Thiếu test cho ca rỗng và các ca biên của tiêu chí số hai; '.repeat(3).slice(0, 200);
  ok(failure(dir, 2, 'test', mixed));
  assert.equal(measures(dir, 2).failures[0].reason, mixed);
});

test('ký tự ngoài mặt phẳng cơ bản (emoji) đếm là một ký tự', (t) => {
  const dir = makeBatch(t);
  ok(failure(dir, 1, 'review', '😀'.repeat(200)));
  assertRejected(dir, failure(dir, 1, 'review', '😀'.repeat(201)), /201/);
});

// ---------------------------------------------------------------------------
// Tiêu chí 3: loại trượt lạ và ticket không có trong lô bị từ chối với mã gọi sai (thoát 2).

test('loại trượt ngoài danh sách bị từ chối, nêu danh sách loại hợp lệ, tệp không đổi', (t) => {
  const dir = makeBatch(t);
  ok(failure(dir, 1, 'review', 'có trước'));
  for (const kind of ['lạ', '', 'Review2', 'timeout', 'test,review']) {
    const r = failure(dir, 1, kind, 'lý do');
    assertRejected(dir, r, /loại/);
    for (const name of FAILURE_KIND_NAMES) assert.ok(message(r).includes(name), `${kind}: thiếu ${name} trong ${message(r)}`);
  }
  assert.equal(measures(dir, 1).failures.length, 1);
});

test('ticket không có trong lô (số lạ, 0, âm, chữ) bị từ chối với mã gọi sai và tệp không đổi', (t) => {
  const dir = makeBatch(t);
  assertRejected(dir, failure(dir, 3, 'review', 'x'), /ticket không có trong lô/);
  assertRejected(dir, failure(dir, 99, 'review', 'x'), /ticket không có trong lô/);
  for (const bad of ['0', '-1', 'abc', '1.5', '']) assertRejected(dir, failure(dir, bad, 'review', 'x'));
  assert.equal(fs.existsSync(path.join(dir, TIMELINE_FILE)), false);
});

test('tệp số đo hỏng thì từ chối và không ghi đè', (t) => {
  const dir = makeBatch(t);
  fs.writeFileSync(path.join(dir, TIMELINE_FILE), '{ không phải json');
  assertRejected(dir, failure(dir, 1, 'review', 'x'), /số đo/);
});

test('tệp số đo có lần trượt sai (loại lạ, lý do rỗng, nhiều dòng, quá dài) bị báo lỗi kèm tên trường, không ghi đè', (t) => {
  const bads = [
    [{ kind: 'lạ', reason: 'x' }, /failures\[0\]\.kind/],
    [{ kind: 'review', reason: '' }, /failures\[0\]\.reason/],
    [{ kind: 'review', reason: 'a\nb' }, /failures\[0\]\.reason/],
    [{ kind: 'review', reason: 'a'.repeat(201) }, /failures\[0\]\.reason/],
    [{ kind: 'review' }, /failures\[0\]\.reason/],
    [{ kind: 'review', reason: 'x', thua: 1 }, /failures\[0\]\.thua/],
  ];
  for (const [entry, pattern] of bads) {
    const dir = makeBatch(t);
    fs.writeFileSync(path.join(dir, TIMELINE_FILE), JSON.stringify({ tickets: { 1: { phases: {}, failures: [entry] } } }));
    const r = run(['giay-chang', dir, '--ticket', '1']);
    assert.equal(r.code, 2);
    assert.match(message(r), pattern);
    assertRejected(dir, failure(dir, 1, 'review', 'x'), pattern);
  }
});

// ---------------------------------------------------------------------------
// Hàm thuần: nhận số đo hiện có, không sửa đầu vào.

test('addFailure là hàm thuần: không sửa số đo đầu vào, trả số đo mới có lần trượt', () => {
  const existing = { tickets: { 1: { phases: {}, failures: [{ kind: 'test', reason: 'cũ' }] } } };
  const snap = JSON.stringify(existing);
  const r = addFailure(existing, { ticket: 1, kind: 'xung đột', reason: 'mới' }, [1, 2]);
  assert.equal(r.ok, true);
  assert.equal(JSON.stringify(existing), snap);
  assert.deepEqual(r.timeline.tickets[1].failures, [{ kind: 'test', reason: 'cũ' }, { kind: 'conflict', reason: 'mới' }]);
  assert.equal(addFailure(null, { ticket: 3, kind: 'test', reason: 'x' }, [1, 2]).ok, false);
  // Ký tự rỗng NUL không truyền được qua tham số dòng lệnh của hệ điều hành nên kiểm ở hàm thuần.
  assert.equal(addFailure(null, { ticket: 1, kind: 'test', reason: 'nul\u0000' }, [1]).ok, false);
  assert.equal(addFailure(null, { ticket: 1, kind: 'test', reason: 5 }, [1]).ok, false);
});
