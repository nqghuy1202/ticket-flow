// Phát hiện kẹt: chuẩn hoá dấu (`lib/tickets/stuck.mjs`), đếm trong tệp số đo (`addStuck`) và lệnh-con `phat-hien-ket` của
// `bin/tf-lo.mjs`. Dữ liệu cố định trong test; không mạng, không git, không đồng hồ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import {
  MAX_SIGNATURE_LENGTH,
  NUDGE_MESSAGES,
  TIMELINE_FILE,
  addStuck,
  normalizeSignature,
  parseTimeline,
  formatTimeline,
} from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const ticketFile = (n) => `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** dang-chay\n\n- [ ] một\n`;

/** Lô tạm có ticket 01 và 02. */
function makeBatch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-ket-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, '01-a.md'), ticketFile('01'));
  fs.writeFileSync(path.join(dir, '02-b.md'), ticketFile('02'));
  return dir;
}

// Đường dẫn tuyệt đối dựng từ các phần (không viết nguyên đường dẫn của máy trong tệp test).
const abs = (...parts) => `/${parts.join('/')}`;
const read = (dir, name) => fs.readFileSync(path.join(dir, name), 'utf8');
const snapshot = (dir) => Object.fromEntries(fs.readdirSync(dir).map((n) => [n, read(dir, n)]));
const ok = (r) => assert.equal(r.code, 0, r.stdout + r.stderr);
const message = (r) => r.stderr.split('\n\n')[0];
const stuck = (dir, ticket, sig, ...more) => run(['phat-hien-ket', dir, '--ticket', String(ticket), `--dau=${sig}`, ...more, '--json']);
const answerOf = (r) => {
  ok(r);
  return JSON.parse(r.stdout);
};

function assertRejected(dir, r, pattern) {
  const before = snapshot(dir);
  assert.equal(r.code, 2, r.stdout + r.stderr);
  if (pattern) assert.match(message(r), pattern);
  assert.deepEqual(snapshot(dir), before);
}

// --- Tiêu chí 1: chuẩn hoá dấu ------------------------------------------------------------------------------------

test('normalizeSignature: cùng lỗi khác số dòng, đường dẫn tạm, mã commit hay dấu thời gian cho cùng một dấu', () => {
  const a = `2026-12-07T10:20:30.123Z hook failed: eslint error at ${abs('private', 'tmp', 'ticket-flow-abc123', 'lib', 'a.mjs')}:12:5 no-unused-vars (commit 9a48881)`;
  const b = `2026-12-08 01:02:03 +0700  hook failed: eslint error at ${abs('var', 'folders', 'xx', 'T', 'ticket-flow-zzz999', 'lib', 'a.mjs')}:98:1 no-unused-vars (commit deadbee1)`;
  assert.equal(normalizeSignature(a), normalizeSignature(b));
  assert.equal(normalizeSignature(a), 'hook failed: eslint error at no-unused-vars (commit )');
  assert.notEqual(normalizeSignature('hook failed: lint'), normalizeSignature('hook failed: typecheck'));
});

test('normalizeSignature: khoảng trắng, xuống dòng và ký tự điều khiển thành một khoảng trắng', () => {
  assert.equal(normalizeSignature('  lỗi\n\n   hook\t\x1b[31mđỏ\x1b[0m\x07 '), 'lỗi hook đỏ');
});

test('normalizeSignature: chỉ còn số, đường dẫn, thời gian hay khoảng trắng thì rỗng; không phải chuỗi thì rỗng', () => {
  assert.equal(normalizeSignature(''), '');
  assert.equal(normalizeSignature('   \n\t'), '');
  assert.equal(normalizeSignature('12:30:45 /tmp/x/y.log 123 456'), '');
  assert.equal(normalizeSignature(undefined), '');
  assert.equal(normalizeSignature(42), '');
});

test('normalizeSignature: dấu rất dài chỉ giữ đoạn đầu có độ dài cố định, phần đuôi khác nhau vẫn cùng dấu', () => {
  const head = 'x'.repeat(MAX_SIGNATURE_LENGTH);
  const a = normalizeSignature(`${head} đuôi một`);
  const b = normalizeSignature(`${head} đuôi hai khác hẳn`);
  assert.equal([...a].length, MAX_SIGNATURE_LENGTH);
  assert.equal(a, b);
  assert.equal(normalizeSignature('đ'.repeat(MAX_SIGNATURE_LENGTH + 50)).length, MAX_SIGNATURE_LENGTH);
});

// --- Tiêu chí 2: luật trả lời cho dạng lỗi ------------------------------------------------------------------------

/** Ghi lần lượt các dấu, trả danh sách câu trả lời; số đo nối từ kết quả lần trước. */
function feed(signatures, input = {}) {
  let timeline = null;
  const out = [];
  for (const signature of signatures) {
    const r = addStuck(timeline, { ticket: 1, signature, ...input }, [1, 2]);
    assert.equal(r.ok, true, JSON.stringify(r));
    timeline = r.timeline;
    out.push(r);
  }
  return { timeline, out };
}

test('addStuck dạng lỗi: lần 1-2 tiếp tục, lần 3 nhắc kèm câu mẫu, các lần sau đánh dấu cho người; không bao giờ dừng', () => {
  const sigs = [1, 2, 3, 4, 5, 6].map((n) => `hook failed at line ${n} in /tmp/run-${n}/a.mjs`);
  const { out, timeline } = feed(sigs);
  assert.deepEqual(out.map((r) => r.answer), ['tiep-tuc', 'tiep-tuc', 'nhac', 'danh-dau', 'danh-dau', 'danh-dau']);
  assert.deepEqual(out.map((r) => r.count), [1, 2, 3, 4, 5, 6]);
  assert.equal(out[2].message, NUDGE_MESSAGES.error);
  assert.equal(out[0].message, null);
  assert.equal(out[3].message, null);
  assert.ok(out.every((r) => !/dung/.test(r.answer.replace('tiep-tuc', ''))));
  assert.deepEqual({ n: timeline.tickets[1].stuck.nudges, f: timeline.tickets[1].stuck.flags }, { n: 1, f: 3 });
});

test('addStuck: dấu khác nhau đếm riêng, ticket khác đếm riêng', () => {
  let timeline = null;
  const step = (ticket, signature) => {
    const r = addStuck(timeline, { ticket, signature }, [1, 2]);
    assert.equal(r.ok, true);
    timeline = r.timeline;
    return r.answer;
  };
  assert.equal(step(1, 'lỗi A'), 'tiep-tuc');
  assert.equal(step(1, 'lỗi B'), 'tiep-tuc');
  assert.equal(step(2, 'lỗi A'), 'tiep-tuc');
  assert.equal(step(1, 'lỗi A'), 'tiep-tuc');
  assert.equal(step(1, 'lỗi A'), 'nhac');
  assert.equal(step(2, 'lỗi A'), 'tiep-tuc');
  assert.equal(step(1, 'lỗi B'), 'tiep-tuc');
});

test('addStuck: dạng lỗi và dạng báo cáo cùng dấu vẫn đếm riêng', () => {
  let timeline = null;
  const seen = [];
  for (const form of ['error', 'report', 'error']) {
    const r = addStuck(timeline, { ticket: 1, form, signature: 'cùng nội dung' }, [1]);
    assert.equal(r.ok, true);
    seen.push([r.answer, r.count]);
    timeline = r.timeline;
  }
  assert.deepEqual(seen, [['tiep-tuc', 1], ['tiep-tuc', 1], ['tiep-tuc', 2]]);
});

// --- Tiêu chí 3: dạng báo cáo gửi lặp ------------------------------------------------------------------------------

test('addStuck dạng báo cáo: lần 1 tiếp tục, lần 2 nhắc dừng gửi kèm câu mẫu, lần 3 đánh dấu; không dừng agent', () => {
  const { out } = feed(['Đã xong ticket, commit abc1234', 'Đã xong ticket, commit abc1234', 'Đã xong ticket, commit abc1234'], { form: 'report' });
  assert.deepEqual(out.map((r) => r.answer), ['tiep-tuc', 'nhac', 'danh-dau']);
  assert.equal(out[1].message, NUDGE_MESSAGES.report);
  assert.notEqual(NUDGE_MESSAGES.report, NUDGE_MESSAGES.error);
  assert.match(NUDGE_MESSAGES.report, /gửi/);
});

// --- Tiêu chí 4: đếm lưu trong tệp số đo; từ chối thoát 2 không ghi -------------------------------------------------

test('addStuck: đếm tiếp từ số đo đã lưu (qua JSON) sau khi phiên bị ngắt, không đếm lại từ đầu', () => {
  const first = feed(['lỗi X', 'lỗi X']);
  const reloaded = parseTimeline(formatTimeline(first.timeline));
  assert.equal(reloaded.ok, true);
  const third = addStuck(reloaded.timeline, { ticket: 1, signature: 'lỗi X' }, [1]);
  assert.equal(third.answer, 'nhac');
  assert.equal(third.count, 3);
});

test('addStuck: ticket lạ, dấu rỗng sau chuẩn hoá, dạng lạ đều từ chối và không trả số đo mới', () => {
  assert.match(addStuck(null, { ticket: 9, signature: 'lỗi' }, [1]).errors.join(), /ticket không có trong lô/);
  assert.match(addStuck(null, { ticket: 1, signature: '12:30 /tmp/a 123' }, [1]).errors.join(), /dấu rỗng/);
  assert.match(addStuck(null, { ticket: 1, signature: '   ' }, [1]).errors.join(), /dấu rỗng/);
  assert.match(addStuck(null, { ticket: 1, form: 'la', signature: 'lỗi' }, [1]).errors.join(), /dạng dấu không có/);
  assert.equal(addStuck(null, { ticket: 9, signature: 'lỗi' }, [1]).timeline, undefined);
});

test('validateTimeline từ chối sổ kẹt sai cấu trúc (đếm 0, nudged sai kiểu, dấu trùng)', () => {
  const base = { tickets: { 1: { phases: {}, stuck: { signatures: [{ form: 'error', sig: 'a', count: 1, nudged: false }], nudges: 0, flags: 0 } } } };
  assert.equal(parseTimeline(JSON.stringify(base)).ok, true);
  const bad = (patch) => {
    const copy = JSON.parse(JSON.stringify(base));
    Object.assign(copy.tickets[1].stuck.signatures[0], patch);
    return parseTimeline(JSON.stringify(copy));
  };
  assert.equal(bad({ count: 0 }).ok, false);
  assert.equal(bad({ nudged: 'có' }).ok, false);
  assert.equal(bad({ sig: '' }).ok, false);
  assert.equal(bad({ form: 'x' }).ok, false);
  const dup = JSON.parse(JSON.stringify(base));
  dup.tickets[1].stuck.signatures.push({ form: 'error', sig: 'a', count: 2, nudged: false });
  assert.equal(parseTimeline(JSON.stringify(dup)).ok, false);
});

// --- Lệnh-con: kịch bản "cùng lỗi hook ba lần rồi bốn lần" ------------------------------------------------------------

test('lệnh phat-hien-ket: cùng lỗi hook khác số dòng ba rồi bốn lần, tiếp tục, tiếp tục, nhắc, đánh dấu; giay-chang có một nhắc và một đánh dấu', (t) => {
  const dir = makeBatch(t);
  const sig = (n) => `husky - pre-commit hook failed: lint error at ${abs('private', 'tmp', `ticket-flow-x${n}`, 'lib', 'a.mjs')}:${10 * n}:3 (exit code 1) 2026-12-0${n}T10:00:0${n}Z`;
  const answers = [1, 2, 3, 4].map((n) => answerOf(stuck(dir, 1, sig(n))));
  assert.deepEqual(answers.map((a) => a.answer), ['tiep-tuc', 'tiep-tuc', 'nhac', 'danh-dau']);
  assert.deepEqual(answers.map((a) => a.count), [1, 2, 3, 4]);
  assert.equal(answers[2].message, NUDGE_MESSAGES.error);
  assert.ok(answers.every((a) => a.answer !== 'dung'));
  const m = answerOf(run(['giay-chang', dir, '--ticket', '1', '--json']));
  assert.deepEqual(m.stuck, { nudges: 1, flags: 1 });
  const text = run(['giay-chang', dir, '--ticket', '1']);
  ok(text);
  assert.match(text.stdout, /phát hiện kẹt: 1 lần nhắc, 1 lần đánh dấu/);
  // Ticket 02 không có gì: không in dòng kẹt.
  const other = run(['giay-chang', dir, '--ticket', '2']);
  ok(other);
  assert.doesNotMatch(other.stdout, /phát hiện kẹt/);
  assert.equal(answerOf(run(['giay-chang', dir, '--ticket', '2', '--json'])).stuck, null);
});

test('lệnh phat-hien-ket: dạng báo cáo nhắc ở lần thứ hai, in câu nhắc mẫu trong chữ', (t) => {
  const dir = makeBatch(t);
  assert.equal(answerOf(stuck(dir, 2, 'Báo cáo: xong', '--dang', 'bao-cao')).answer, 'tiep-tuc');
  const second = run(['phat-hien-ket', dir, '--ticket', '2', '--dau=Báo cáo: xong', '--dang', 'bao-cao']);
  ok(second);
  assert.match(second.stdout, /Trả lời: nhac/);
  assert.ok(second.stdout.includes(NUDGE_MESSAGES.report));
});

test('lệnh phat-hien-ket: chạy lại (tiến trình mới) đếm tiếp từ tệp số đo', (t) => {
  const dir = makeBatch(t);
  answerOf(stuck(dir, 1, 'lỗi test 5'));
  const file = path.join(dir, TIMELINE_FILE);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).tickets[1].stuck.signatures[0].count, 1);
  answerOf(stuck(dir, 1, 'lỗi test 6'));
  assert.equal(answerOf(stuck(dir, 1, 'lỗi test 7')).answer, 'nhac');
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).tickets[1].stuck.signatures[0].count, 3);
});

test('lệnh phat-hien-ket: dấu rỗng, ticket lạ, dạng lạ, thiếu --dau thoát 2 và không ghi', (t) => {
  const dir = makeBatch(t);
  assertRejected(dir, stuck(dir, 1, '  12:30:00 /tmp/a/b 99 '), /dấu rỗng/);
  assertRejected(dir, stuck(dir, 7, 'lỗi'), /ticket không có trong lô/);
  assertRejected(dir, stuck(dir, 1, 'lỗi', '--dang', 'la'), /dạng dấu không có/);
  assertRejected(dir, run(['phat-hien-ket', dir, '--ticket', '1']), /--dau/);
  assert.equal(fs.existsSync(path.join(dir, TIMELINE_FILE)), false);
});

test('lệnh phat-hien-ket: tệp số đo hỏng thoát 2, nêu lỗi, không ghi đè', (t) => {
  const dir = makeBatch(t);
  fs.writeFileSync(path.join(dir, TIMELINE_FILE), '{ không phải json');
  assertRejected(dir, stuck(dir, 1, 'lỗi'), /không đọc được, không ghi đè/);
  assert.equal(read(dir, TIMELINE_FILE), '{ không phải json');
});

test('lệnh phat-hien-ket: dấu rất dài chỉ lưu đoạn đầu có độ dài cố định', (t) => {
  const dir = makeBatch(t);
  const r = answerOf(stuck(dir, 1, `${'a'.repeat(MAX_SIGNATURE_LENGTH + 500)} đuôi`));
  assert.equal([...r.signature].length, MAX_SIGNATURE_LENGTH);
  const saved = JSON.parse(read(dir, TIMELINE_FILE)).tickets[1].stuck.signatures[0].sig;
  assert.equal([...saved].length, MAX_SIGNATURE_LENGTH);
});

// --- Tiêu chí 5: mục kết quả do lệnh ghi viết -------------------------------------------------------------------------

test('lệnh ghi: mục kết quả có số lần nhắc và đánh dấu khi lớn hơn 0', (t) => {
  const dir = makeBatch(t);
  for (let n = 1; n <= 4; n++) answerOf(stuck(dir, 1, `lỗi lặp ${n}`));
  ok(run(['ghi', path.join(dir, '01-a.md'), '--trang-thai', 'dat', '--sua', '0']));
  const section = read(dir, '01-a.md').split('## Kết quả\n')[1];
  assert.match(section, /^- Phát hiện kẹt: 1 lần nhắc, 1 lần đánh dấu$/m);
});

test('lệnh ghi: chỉ có lần tiếp tục (không nhắc, không đánh dấu) thì mục kết quả không có dòng kẹt', (t) => {
  const dir = makeBatch(t);
  answerOf(stuck(dir, 1, 'lỗi lặp'));
  ok(run(['ghi', path.join(dir, '01-a.md'), '--trang-thai', 'dat', '--sua', '0']));
  assert.doesNotMatch(read(dir, '01-a.md'), /Phát hiện kẹt/);
});
