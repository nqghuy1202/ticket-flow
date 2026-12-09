// Tệp số đo của lô (`so-do-lo.json`) và các lệnh-con `mo-chang`, `dong-chang`, `giay-chang` của `bin/tf-lo.mjs`.
// Chạy công cụ bằng Node trên thư mục lô tạm; giờ luôn truyền cố định (`--gio`), trừ ca kiểm không truyền giờ.
// Không mạng, không git, không so với đồng hồ thật.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { TIMELINE_FILE, closePhase, openPhase, parseTimeline, phaseSeconds, readBatch } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const ticketFile = (n) => `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** dang-chay\n\n- [ ] một\n`;

/** Lô tạm có ticket 01 và 02. */
function makeBatch(t, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-so-do-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, '01-a.md'), ticketFile('01'));
  fs.writeFileSync(path.join(dir, '02-b.md'), ticketFile('02'));
  for (const [name, content] of Object.entries(extra)) fs.writeFileSync(path.join(dir, name), content);
  return dir;
}

const timelinePath = (dir) => path.join(dir, TIMELINE_FILE);
const readTimelineText = (dir) => (fs.existsSync(timelinePath(dir)) ? fs.readFileSync(timelinePath(dir), 'utf8') : null);
const open = (dir, ticket, phase, gio) => run(['mo-chang', dir, '--ticket', String(ticket), '--chang', phase, '--gio', String(gio)]);
const close = (dir, ticket, phase, gio) => run(['dong-chang', dir, '--ticket', String(ticket), '--chang', phase, '--gio', String(gio)]);
const seconds = (dir, ticket) => {
  const r = run(['giay-chang', dir, '--ticket', String(ticket), '--json']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  return JSON.parse(r.stdout).phases;
};

// ---------------------------------------------------------------------------
// Tiêu chí 1: mở rồi đóng một chặng với giờ cố định thì lệnh chỉ đọc in đúng số giây; nhiều lần thì cộng các khoảng.

test('kịch bản: mở 1000 đóng 1300 mở 2000 đóng 2100 chặng thực hiện thì chỉ đọc in 400 giây, chặng khác chưa có', (t) => {
  const dir = makeBatch(t);
  for (const r of [open(dir, 1, 'thuc-hien', 1000), close(dir, 1, 'thuc-hien', 1300), open(dir, 1, 'thuc-hien', 2000), close(dir, 1, 'thuc-hien', 2100)]) {
    assert.equal(r.code, 0, r.stdout + r.stderr);
  }
  assert.deepEqual(seconds(dir, 1), {
    implement: { seconds: 400, open: false },
    review: { seconds: null, open: false },
    merge: { seconds: null, open: false },
    fix: { seconds: null, open: false },
    notes: { seconds: null, open: false },
  });
  const text = run(['giay-chang', dir, '--ticket', '1']);
  assert.equal(text.code, 0, text.stderr);
  assert.match(text.stdout, /thực hiện: 400\n/);
  assert.match(text.stdout, /review: chưa có\n/);
  assert.match(text.stdout, /gộp: chưa có\n/);
  assert.match(text.stdout, /sửa lại: chưa có$/m);
});

test('các chặng và các ticket đo riêng nhau; đóng một lần ra đúng hiệu hai mốc', (t) => {
  const dir = makeBatch(t);
  for (const r of [
    open(dir, 1, 'review', 100),
    close(dir, 1, 'review', 145),
    open(dir, 1, 'sua-lai', 150),
    close(dir, 1, 'sua-lai', 350),
    open(dir, 1, 'gop', 400),
    close(dir, 1, 'gop', 410),
    open(dir, 2, 'thuc-hien', 0),
    close(dir, 2, 'thuc-hien', 7),
  ]) {
    assert.equal(r.code, 0, r.stdout + r.stderr);
  }
  const one = seconds(dir, 1);
  assert.deepEqual([one.implement.seconds, one.review.seconds, one.merge.seconds, one.fix.seconds], [null, 45, 10, 200]);
  assert.deepEqual(
    Object.values(seconds(dir, 2)).map((p) => p.seconds),
    [7, null, null, null, null],
  );
});

test('khoảng mở và đóng cùng giờ là 0 giây (đã đo, khác với chưa có); chặng đang mở chưa đóng thì chưa có và báo đang mở', (t) => {
  const dir = makeBatch(t);
  assert.equal(open(dir, 1, 'thuc-hien', 500).code, 0);
  assert.equal(close(dir, 1, 'thuc-hien', 500).code, 0);
  assert.equal(open(dir, 1, 'review', 600).code, 0);
  const p = seconds(dir, 1);
  assert.deepEqual(p.implement, { seconds: 0, open: false });
  assert.deepEqual(p.review, { seconds: null, open: true });
  assert.match(run(['giay-chang', dir, '--ticket', '1']).stdout, /review: chưa có \(đang mở\)/);
});

test('tệp số đo nằm cạnh các tệp ticket, không bị đọc lô nhầm là ticket, và không để lại tệp tạm', (t) => {
  const dir = makeBatch(t);
  assert.equal(open(dir, 1, 'thuc-hien', 10).code, 0);
  assert.equal(close(dir, 1, 'thuc-hien', 20).code, 0);
  assert.ok(fs.existsSync(timelinePath(dir)));
  assert.deepEqual(fs.readdirSync(dir).filter((n) => n.endsWith('.tf-tmp')), []);
  const files = fs.readdirSync(dir).map((name) => ({ name, content: fs.readFileSync(path.join(dir, name), 'utf8') }));
  const batch = readBatch(files);
  assert.equal(batch.ok, true, JSON.stringify(batch.errors));
  assert.equal(batch.tickets.length, 2);
  const lo = run(['kiem', dir]);
  assert.equal(lo.code, 0, lo.stdout + lo.stderr);
});

test('lệnh ghi mốc không đụng tệp ticket và tệp mốc của lô', (t) => {
  const dir = makeBatch(t, { 'moc-lo.json': '{"fullChecks":[]}\n' });
  const before = Object.fromEntries(fs.readdirSync(dir).map((n) => [n, fs.readFileSync(path.join(dir, n), 'utf8')]));
  assert.equal(open(dir, 2, 'review', 5).code, 0);
  assert.equal(close(dir, 2, 'review', 9).code, 0);
  for (const [name, content] of Object.entries(before)) assert.equal(fs.readFileSync(path.join(dir, name), 'utf8'), content, name);
});

// ---------------------------------------------------------------------------
// Tiêu chí 2: mọi ca từ chối thoát 2 (gọi sai) và tệp số đo không đổi.

/** Dựng lô có một khoảng đã đóng (ticket 1 thực hiện 1000-1300) và một khoảng đang mở (ticket 1 review từ 1400). */
function makeBatchWithState(t) {
  const dir = makeBatch(t);
  for (const r of [open(dir, 1, 'thuc-hien', 1000), close(dir, 1, 'thuc-hien', 1300), open(dir, 1, 'review', 1400)]) {
    assert.equal(r.code, 0, r.stdout + r.stderr);
  }
  return dir;
}

const REJECTIONS = [
  { name: 'mở một chặng đang mở', args: ['mo-chang', '--ticket', '1', '--chang', 'review', '--gio', '1500'], say: /ticket 1.*review.*đang mở/ },
  { name: 'đóng một chặng chưa mở', args: ['dong-chang', '--ticket', '1', '--chang', 'gop', '--gio', '1500'], say: /ticket 1.*gộp.*chưa mở/ },
  { name: 'đóng một chặng đã đóng', args: ['dong-chang', '--ticket', '1', '--chang', 'thuc-hien', '--gio', '1500'], say: /ticket 1.*thực hiện.*chưa mở/ },
  { name: 'đóng chặng của ticket chưa có chặng nào', args: ['dong-chang', '--ticket', '2', '--chang', 'review', '--gio', '1500'], say: /ticket 2.*chưa mở/ },
  { name: 'giờ đóng sớm hơn giờ mở của chính khoảng đó', args: ['dong-chang', '--ticket', '1', '--chang', 'review', '--gio', '1399'], say: /1399.*sớm hơn.*1400/ },
  { name: 'mở lại sớm hơn mốc đóng gần nhất của chặng', args: ['mo-chang', '--ticket', '1', '--chang', 'thuc-hien', '--gio', '1299'], say: /1299.*sớm hơn.*1300/ },
  { name: 'giờ có phần thập phân', args: ['mo-chang', '--ticket', '1', '--chang', 'gop', '--gio', '1.5'], say: /--gio.*1\.5/ },
  { name: 'giờ không phải số', args: ['mo-chang', '--ticket', '1', '--chang', 'gop', '--gio', 'abc'], say: /--gio.*abc/ },
  { name: 'giờ âm', args: ['mo-chang', '--ticket', '1', '--chang', 'gop', '--gio=-5'], say: /-5/ },
  { name: 'giờ rỗng', args: ['mo-chang', '--ticket', '1', '--chang', 'gop', '--gio', ''], say: /--gio/ },
  { name: 'giờ quá lớn để là số nguyên an toàn', args: ['mo-chang', '--ticket', '1', '--chang', 'gop', '--gio', '99999999999999999999'], say: /giờ/ },
  { name: 'ticket không có trong lô', args: ['mo-chang', '--ticket', '99', '--chang', 'review', '--gio', '1500'], say: /ticket không có trong lô: 99/ },
  { name: 'ticket không phải số', args: ['mo-chang', '--ticket', 'evil', '--chang', 'review', '--gio', '1500'], say: /--ticket.*evil/ },
  { name: 'ticket 0', args: ['mo-chang', '--ticket', '0', '--chang', 'review', '--gio', '1500'], say: /--ticket.*0/ },
  { name: 'chặng ngoài danh sách', args: ['mo-chang', '--ticket', '1', '--chang', 'deploy', '--gio', '1500'], say: /chặng không có: "deploy"/ },
  { name: 'chặng test (không ghi mốc)', args: ['mo-chang', '--ticket', '1', '--chang', 'test', '--gio', '1500'], say: /chặng không có: "test"/ },
  { name: 'tên chặng ghép vào khoá', args: ['mo-chang', '--ticket', '1', '--chang', '__proto__', '--gio', '1500'], say: /chặng không có: "__proto__"/ },
  { name: 'đóng với chặng lạ', args: ['dong-chang', '--ticket', '1', '--chang', 'xyz', '--gio', '1500'], say: /chặng không có: "xyz"/ },
  { name: 'thiếu --ticket', args: ['mo-chang', '--chang', 'review', '--gio', '1500'], say: /--ticket/ },
  { name: 'thiếu --chang', args: ['dong-chang', '--ticket', '1', '--gio', '1500'], say: /--chang/ },
];

for (const c of REJECTIONS) {
  test(`từ chối: ${c.name} thì thoát 2, nêu lý do và tệp số đo không đổi`, (t) => {
    const dir = makeBatchWithState(t);
    const before = readTimelineText(dir);
    const r = run([c.args[0], dir, ...c.args.slice(1)]);
    assert.equal(r.code, 2, r.stdout + r.stderr);
    assert.match(r.stderr, c.say);
    assert.equal(readTimelineText(dir), before);
    assert.deepEqual(fs.readdirSync(dir).filter((n) => n.endsWith('.tf-tmp')), []);
  });
}

test('từ chối trên lô chưa có tệp số đo thì không tạo tệp', (t) => {
  const dir = makeBatch(t);
  for (const r of [
    close(dir, 1, 'thuc-hien', 10),
    open(dir, 99, 'thuc-hien', 10),
    open(dir, 1, 'test', 10),
    run(['mo-chang', dir, '--ticket', '1', '--chang', 'thuc-hien', '--gio', 'x']),
  ]) {
    assert.equal(r.code, 2, r.stdout + r.stderr);
    assert.match(r.stderr, /chưa mở|không có trong lô|chặng không có|--gio/);
  }
  assert.equal(fs.existsSync(timelinePath(dir)), false);
  // Một lệnh hợp lệ sau đó vẫn tạo tệp, và tệp chỉ có đúng chặng đó.
  assert.equal(open(dir, 1, 'thuc-hien', 10).code, 0);
  assert.deepEqual(JSON.parse(readTimelineText(dir)), { tickets: { 1: { phases: { implement: [{ start: 10 }] } } } });
});

test('giá trị lạ không thành khoá mới trong tệp: sau các lần từ chối tệp chỉ có ticket và chặng đã mở hợp lệ', (t) => {
  const dir = makeBatchWithState(t);
  for (const args of [
    ['--ticket', '99', '--chang', 'review'],
    ['--ticket', '1', '--chang', 'lạ'],
    ['--ticket', '1', '--chang', 'constructor'],
  ]) {
    assert.equal(run(['mo-chang', dir, ...args, '--gio', '2000']).code, 2);
  }
  const data = JSON.parse(readTimelineText(dir));
  assert.deepEqual(Object.keys(data), ['tickets']);
  assert.deepEqual(Object.keys(data.tickets), ['1']);
  assert.deepEqual(Object.keys(data.tickets['1'].phases), ['implement', 'review']);
});

test('giay-chang từ chối ticket không có trong lô và thiếu --ticket bằng mã gọi sai', (t) => {
  const dir = makeBatch(t);
  const unknown = run(['giay-chang', dir, '--ticket', '7']);
  assert.equal(unknown.code, 2);
  assert.match(unknown.stderr, /ticket không có trong lô: 7/);
  assert.equal(run(['giay-chang', dir]).code, 2);
});

// ---------------------------------------------------------------------------
// Tiêu chí 3: tệp số đo hỏng làm lệnh thoát lỗi nêu tên trường và không bị ghi đè.

const CORRUPT = [
  { name: 'không phải JSON', content: '{không phải json', say: /không phải JSON/ },
  { name: 'JSON không phải đối tượng', content: '[1,2]\n', say: /phải là một đối tượng/ },
  { name: 'thiếu trường tickets', content: '{}\n', say: /thiếu trường tickets/ },
  { name: 'trường lạ ở gốc', content: '{"tickets":{},"x":1}\n', say: /trường lạ: x/ },
  { name: 'thiếu phases', content: '{"tickets":{"1":{}}}\n', say: /tickets\.1\.phases/ },
  { name: 'khoá ticket không phải số', content: '{"tickets":{"abc":{"phases":{}}}}\n', say: /tickets\.abc/ },
  { name: 'chặng lạ', content: '{"tickets":{"1":{"phases":{"deploy":[]}}}}\n', say: /tickets\.1\.phases\.deploy/ },
  { name: 'chặng không phải danh sách', content: '{"tickets":{"1":{"phases":{"review":{}}}}}\n', say: /tickets\.1\.phases\.review/ },
  { name: 'thiếu mốc mở', content: '{"tickets":{"1":{"phases":{"review":[{"end":5}]}}}}\n', say: /tickets\.1\.phases\.review\[0\]\.start/ },
  { name: 'mốc mở âm', content: '{"tickets":{"1":{"phases":{"review":[{"start":-1}]}}}}\n', say: /review\[0\]\.start.*-1/ },
  { name: 'mốc đóng âm', content: '{"tickets":{"1":{"phases":{"review":[{"start":1,"end":-3}]}}}}\n', say: /review\[0\]\.end.*-3/ },
  { name: 'mốc đóng sớm hơn mốc mở', content: '{"tickets":{"1":{"phases":{"review":[{"start":9,"end":4}]}}}}\n', say: /review\[0\]\.end.*sớm hơn/ },
  { name: 'mốc mở là chuỗi', content: '{"tickets":{"1":{"phases":{"review":[{"start":"9"}]}}}}\n', say: /review\[0\]\.start/ },
  { name: 'khoảng đang mở nằm giữa chặng', content: '{"tickets":{"1":{"phases":{"review":[{"start":1},{"start":2,"end":3}]}}}}\n', say: /review\[0\]\.end/ },
  { name: 'khoảng sau bắt đầu trước khoảng trước kết thúc', content: '{"tickets":{"1":{"phases":{"review":[{"start":1,"end":10},{"start":5,"end":6}]}}}}\n', say: /review\[1\]\.start/ },
];

for (const c of CORRUPT) {
  test(`tệp số đo hỏng (${c.name}): mọi lệnh thoát 2, nêu trường sai, tệp giữ nguyên`, (t) => {
    const dir = makeBatch(t, { [TIMELINE_FILE]: c.content });
    const attempts = [
      ['mo-chang', dir, '--ticket', '1', '--chang', 'thuc-hien', '--gio', '10'],
      ['dong-chang', dir, '--ticket', '1', '--chang', 'review', '--gio', '10'],
      ['giay-chang', dir, '--ticket', '1'],
    ];
    for (const args of attempts) {
      const r = run(args);
      assert.equal(r.code, 2, `${args[0]}: ${r.stdout}${r.stderr}`);
      assert.match(r.stderr, c.say, args[0]);
      assert.equal(readTimelineText(dir), c.content, `${args[0]} không được ghi đè`);
    }
    assert.deepEqual(fs.readdirSync(dir).filter((n) => n.endsWith('.tf-tmp')), []);
  });
}

// ---------------------------------------------------------------------------
// Ca "chưa có tệp số đo": lệnh mở tạo tệp; lệnh chỉ đọc in mọi chặng là chưa có, không in 0.

test('chưa có tệp số đo: giay-chang in chưa có cho mọi chặng, không in 0 và không tạo tệp', (t) => {
  const dir = makeBatch(t);
  const r = run(['giay-chang', dir, '--ticket', '2']);
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.stdout.match(/chưa có/g).length, 5);
  assert.doesNotMatch(r.stdout, /: 0\b/);
  assert.deepEqual(Object.values(seconds(dir, 2)).map((p) => p.seconds), [null, null, null, null, null]);
  assert.equal(fs.existsSync(timelinePath(dir)), false);
});

test('chưa có tệp số đo: mo-chang tạo tệp với mốc mở đúng giờ truyền vào', (t) => {
  const dir = makeBatch(t);
  assert.equal(open(dir, 1, 'thuc-hien', 1234).code, 0);
  assert.deepEqual(JSON.parse(readTimelineText(dir)), { tickets: { 1: { phases: { implement: [{ start: 1234 }] } } } });
});

// ---------------------------------------------------------------------------
// Tiêu chí 4: không truyền giờ cố định thì lệnh vẫn chạy và ghi mốc là số nguyên không âm (không so với đồng hồ).

test('không truyền --gio: mở và đóng vẫn chạy, mốc ghi là số nguyên không âm', (t) => {
  const dir = makeBatch(t);
  const o = run(['mo-chang', dir, '--ticket', '1', '--chang', 'thuc-hien']);
  assert.equal(o.code, 0, o.stderr);
  const c = run(['dong-chang', dir, '--ticket', '1', '--chang', 'thuc-hien']);
  assert.equal(c.code, 0, c.stderr);
  const [span] = JSON.parse(readTimelineText(dir)).tickets['1'].phases.implement;
  for (const v of [span.start, span.end]) assert.ok(Number.isSafeInteger(v) && v >= 0, `mốc phải là số nguyên không âm: ${v}`);
  const s = seconds(dir, 1).implement.seconds;
  assert.ok(Number.isSafeInteger(s) && s >= 0, `số giây phải là số nguyên không âm: ${s}`);
});

test('có --gio thì dùng đúng giờ đó (không xem đồng hồ): giờ 0 và giờ rất xa đều ghi nguyên', (t) => {
  const dir = makeBatch(t);
  assert.equal(open(dir, 1, 'thuc-hien', 0).code, 0);
  assert.equal(close(dir, 1, 'thuc-hien', 4102444800).code, 0);
  assert.deepEqual(JSON.parse(readTimelineText(dir)).tickets['1'].phases.implement, [{ start: 0, end: 4102444800 }]);
  assert.equal(seconds(dir, 1).implement.seconds, 4102444800);
});

// ---------------------------------------------------------------------------
// Phần logic thuần: nhận giờ làm đầu vào, không đụng đĩa, không sửa đầu vào.

test('logic thuần: openPhase/closePhase/phaseSeconds tính đúng và không sửa số đo đầu vào', () => {
  const known = [1, 2];
  const a = openPhase(null, { ticket: 1, phase: 'thuc-hien', at: 10 }, known);
  assert.equal(a.ok, true);
  const snapshot = JSON.stringify(a.timeline);
  const b = closePhase(a.timeline, { ticket: 1, phase: 'thuc-hien', at: 25 }, known);
  assert.equal(b.ok, true);
  assert.equal(JSON.stringify(a.timeline), snapshot, 'đầu vào không bị sửa');
  const c = openPhase(b.timeline, { ticket: 1, phase: 'implement', at: 30 }, known);
  const d = closePhase(c.timeline, { ticket: 1, phase: 'thực hiện', at: 35 }, known);
  assert.equal(phaseSeconds(d.timeline, 1).implement.seconds, 20);
  assert.equal(phaseSeconds(d.timeline, 2).implement.seconds, null);
  assert.equal(openPhase(d.timeline, { ticket: 3, phase: 'review', at: 1 }, known).ok, false);
  assert.equal(closePhase(d.timeline, { ticket: 1, phase: 'review', at: 1 }, known).ok, false);
});

test('logic thuần: parseTimeline nhận bản chuẩn và báo lỗi kèm đường dẫn trường', () => {
  assert.equal(parseTimeline('{"tickets":{"3":{"phases":{"fix":[{"start":1,"end":2}]}}}}').ok, true);
  const bad = parseTimeline('{"tickets":{"3":{"phases":{"fix":[{"start":5,"end":2}]}}}}');
  assert.equal(bad.ok, false);
  assert.match(bad.errors.join(';'), /tickets\.3\.phases\.fix\[0\]\.end/);
});
