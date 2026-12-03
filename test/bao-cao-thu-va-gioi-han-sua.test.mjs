// Báo cáo thử của lô (lệnh-con ghi-thu, thu-xong, bao-cao-thu), giới hạn ticket sửa (gioi-han-sua), dòng khai của ticket sửa
// sinh từ vòng thử và của ticket kiểm mắt chờ vòng tự thử, và frontier: chạy `bin/tf-lo.mjs` như tiến trình con trên lô tạm.
// Không mạng, không git, không đồng hồ (số lượt thử do test truyền vào).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { addRun, fixTicketLimit, parseReport, readBatch, summarizeReport } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function makeDir(t, spec) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-bao-cao-thu-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(spec)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  return dir;
}

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const json = (args) => {
  const r = run([...args, '--json']);
  return { code: r.code, out: r.stdout ? JSON.parse(r.stdout) : null, stderr: r.stderr };
};

/** Ticket; `head` là các dòng khai thêm, `body` là phần sau tiêu chí (vd mục kịch bản). */
const ticket = (n, { status = 'ready-for-agent', head = '', body = '' } = {}) =>
  `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** ${status}\n\n${head}- [ ] một tiêu chí\n\n${body}`;

const scenarios = (...names) =>
  `## Kịch bản thử\n\n${names.map((name) => `### ${name}\n1. Mở trang\n**Kết quả mong đợi:** thấy kết quả của ${name}\n`).join('\n')}`;

const fixHead = (code) => `**Sinh từ vòng thử:** có\n\n**Mã lỗi gốc:** ${code}\n\n`;

const REPORT = (dir) => path.join(dir, 'bao-cao-thu.json');

/** Lô có hai ticket với ba kịch bản: 01 {Tạo, Sửa}, 02 {Xoá}. */
const baseBatch = () => ({
  '01-a.md': ticket('01', { status: 'dat', body: scenarios('Tạo bản ghi', 'Sửa bản ghi') }),
  '02-b.md': ticket('02', { status: 'dat', body: scenarios('Xoá bản ghi') }),
});

const write = (dir, ticketNo, name, result, luot, extra = []) =>
  run(['ghi-thu', dir, '--ticket', String(ticketNo), '--kich-ban', name, '--ket-qua', result, '--luot', String(luot), ...extra]);

// ---------------------------------------------------------------------------
// Tiêu chí 1: ghi rồi tổng hợp; số tính theo lượt thử mới nhất; hỏng thiếu mã lỗi thì lệnh ghi thoát lỗi.

test('ghi-thu rồi bao-cao-thu: số đạt, hỏng, chưa thử tính theo lượt thử mới nhất của từng kịch bản', (t) => {
  const dir = makeDir(t, baseBatch());
  // Tạo: lượt 1 hỏng, lượt 2 đạt => đạt. Sửa: lượt 1 đạt, lượt 2 hỏng => hỏng. Xoá: chưa có dòng nào => chưa thử.
  assert.equal(write(dir, 1, 'Tạo bản ghi', 'hong', 1, ['--ma-loi', 'luu-khong-hien']).code, 0);
  assert.equal(write(dir, 1, 'Tạo bản ghi', 'dat', 2, ['--bang-chung', 'bản ghi hiện ở đầu danh sách']).code, 0);
  assert.equal(write(dir, 1, 'Sửa bản ghi', 'dat', 1, ['--bang-chung', 'tên mới hiện']).code, 0);
  assert.equal(write(dir, 1, 'Sửa bản ghi', 'hong', 2, ['--ma-loi', 'sua-mat-du-lieu', '--bang-chung', 'trường ghi chú trống']).code, 0);

  const r = json(['bao-cao-thu', dir]);
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(r.out.counts, { dat: 1, hong: 1, chuaThu: 1, total: 3 });
  assert.equal(r.out.hasReport, true);
  const byName = Object.fromEntries(r.out.scenarios.map((s) => [s.name, s]));
  assert.equal(byName['Tạo bản ghi'].result, 'dat');
  assert.equal(byName['Tạo bản ghi'].attempt, 2);
  assert.equal(byName['Sửa bản ghi'].result, 'hong');
  assert.equal(byName['Xoá bản ghi'].result, 'chua-thu');
  assert.equal(byName['Xoá bản ghi'].recorded, false);
  // Lượt 1 hỏng của "Tạo" đã được lượt 2 đạt đóng lại: chỉ còn lỗi của "Sửa".
  assert.deepEqual(r.out.openErrors.map((e) => e.code), ['sua-mat-du-lieu']);
  assert.match(run(['bao-cao-thu', dir]).stdout, /1 đạt, 1 hỏng, 1 chưa thử/);
});

test('ghi-thu: kết quả hỏng thiếu mã lỗi thì thoát 2 và không ghi gì; mã lỗi trắng cũng vậy', (t) => {
  const dir = makeDir(t, baseBatch());
  for (const extra of [[], ['--ma-loi', '   ']]) {
    const r = write(dir, 1, 'Tạo bản ghi', 'hong', 1, extra);
    assert.equal(r.code, 2, r.stdout + r.stderr);
    assert.match(r.stderr, /mã lỗi/);
  }
  assert.equal(fs.existsSync(REPORT(dir)), false, 'không được tạo báo cáo khi ghi bị từ chối');
  // Ghi hợp lệ rồi ghi sai: tệp báo cáo giữ nguyên.
  assert.equal(write(dir, 1, 'Tạo bản ghi', 'dat', 1, ['--bang-chung', 'ok']).code, 0);
  const before = fs.readFileSync(REPORT(dir), 'utf8');
  assert.equal(write(dir, 1, 'Sửa bản ghi', 'hong', 1).code, 2);
  assert.equal(fs.readFileSync(REPORT(dir), 'utf8'), before);
});

test('ghi-thu: từ chối đầu vào sai (kết quả lạ, lượt không hợp lệ hoặc thấp hơn lượt đã ghi, đạt thiếu bằng chứng, chưa thử thiếu lý do, tuỳ chọn không hợp chỗ)', (t) => {
  const dir = makeDir(t, baseBatch());
  assert.equal(write(dir, 1, 'Tạo bản ghi', 'dat', 2, ['--bang-chung', 'ok']).code, 0);
  const bad = [
    write(dir, 1, 'Tạo bản ghi', 'tot', 3, ['--bang-chung', 'x']), // kết quả lạ
    write(dir, 1, 'Tạo bản ghi', 'dat', 0, ['--bang-chung', 'x']), // lượt 0
    write(dir, 1, 'Tạo bản ghi', 'dat', 1, ['--bang-chung', 'x']), // thấp hơn lượt 2 đã ghi
    write(dir, 1, 'Sửa bản ghi', 'dat', 1), // đạt thiếu bằng chứng
    write(dir, 1, 'Sửa bản ghi', 'chua-thu', 1), // chưa thử thiếu lý do
    write(dir, 1, 'Sửa bản ghi', 'dat', 1, ['--bang-chung', 'x', '--ma-loi', 'a']), // mã lỗi khi đạt
    write(dir, 1, 'Sửa bản ghi', 'hong', 1, ['--ma-loi', 'a', '--nguon', 'la']), // nguồn lạ
    write(dir, 1, 'Sửa bản ghi', 'dat', 1, ['--bang-chung', 'x', '--nguon', 'co-san']), // nguồn khi đạt
    run(['ghi-thu', dir, '--ticket', 'x', '--kich-ban', 'Tạo bản ghi', '--ket-qua', 'dat', '--luot', '1', '--bang-chung', 'x']),
    run(['ghi-thu', dir, '--ticket', '1', '--kich-ban', 'Tạo bản ghi', '--ket-qua', 'dat']), // thiếu --luot
  ];
  bad.forEach((r, i) => assert.equal(r.code, 2, `ca ${i}: ${r.stdout}${r.stderr}`));
  assert.equal(parseReport(fs.readFileSync(REPORT(dir), 'utf8')).report.runs.length, 1, 'chỉ dòng hợp lệ đầu tiên được ghi');
  // Lượt bằng nhau được ghi (dòng sau thắng).
  assert.equal(write(dir, 1, 'Tạo bản ghi', 'hong', 2, ['--ma-loi', 'a']).code, 0);
  assert.equal(json(['bao-cao-thu', dir]).out.scenarios.find((s) => s.name === 'Tạo bản ghi').result, 'hong');
});

test('ghi-thu: ticket hay kịch bản không có trong lô thì thoát 2; tên kịch bản so không phân biệt hoa thường và dấu', (t) => {
  const dir = makeDir(t, baseBatch());
  const noTicket = write(dir, 9, 'Tạo bản ghi', 'dat', 1, ['--bang-chung', 'x']);
  assert.equal(noTicket.code, 2);
  assert.match(noTicket.stderr, /không có ticket số 09/);
  const noScenario = write(dir, 1, 'Kịch bản bịa', 'dat', 1, ['--bang-chung', 'x']);
  assert.equal(noScenario.code, 2);
  assert.match(noScenario.stderr, /Tạo bản ghi/, 'nêu các kịch bản có');
  assert.equal(fs.existsSync(REPORT(dir)), false);
  assert.equal(write(dir, 1, 'TAO BAN GHI', 'dat', 1, ['--bang-chung', 'x']).code, 0);
  assert.equal(parseReport(fs.readFileSync(REPORT(dir), 'utf8')).report.runs[0].scenario, 'Tạo bản ghi', 'ghi theo tên trong ticket');
});

test('bao-cao-thu: chưa có báo cáo thì mọi kịch bản chưa thử; báo cáo hỏng thì thoát 2; lô có lỗi thì thoát 1; ghi không ghi đè báo cáo hỏng', (t) => {
  const dir = makeDir(t, baseBatch());
  const none = json(['bao-cao-thu', dir]);
  assert.equal(none.code, 0);
  assert.equal(none.out.hasReport, false);
  assert.deepEqual(none.out.counts, { dat: 0, hong: 0, chuaThu: 3, total: 3 });
  assert.match(run(['bao-cao-thu', dir]).stdout, /Chưa có báo cáo thử/);

  fs.writeFileSync(REPORT(dir), '{ không phải json');
  assert.equal(run(['bao-cao-thu', dir]).code, 2);
  const w = write(dir, 1, 'Tạo bản ghi', 'dat', 1, ['--bang-chung', 'x']);
  assert.equal(w.code, 2);
  assert.equal(fs.readFileSync(REPORT(dir), 'utf8'), '{ không phải json', 'không ghi đè báo cáo hỏng');

  const broken = makeDir(t, { '01-a.md': ticket('01', { head: '**Sinh từ vòng thử:** có\n\n' }) });
  assert.equal(run(['bao-cao-thu', broken]).code, 1);
});

// ---------------------------------------------------------------------------
// Tiêu chí 2: lỗi có sẵn / không rõ nguồn ở mục riêng, không tính vào lỗi còn mở.

test('lỗi có sẵn và không rõ nguồn nằm ở mục riêng, không tính vào lỗi còn mở của lô', (t) => {
  const dir = makeDir(t, baseBatch());
  assert.equal(write(dir, 1, 'Tạo bản ghi', 'hong', 1, ['--ma-loi', 'loi-cua-lo', '--bang-chung', 'nút lưu không bấm được']).code, 0);
  assert.equal(write(dir, 1, 'Sửa bản ghi', 'hong', 1, ['--ma-loi', 'loi-co-san', '--nguon', 'co-san', '--bang-chung', 'có cả trên nhánh đích']).code, 0);
  assert.equal(write(dir, 2, 'Xoá bản ghi', 'hong', 1, ['--ma-loi', 'loi-la', '--nguon', 'khong-ro']).code, 0);

  const r = json(['bao-cao-thu', dir]);
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(r.out.openErrors.map((e) => e.code), ['loi-cua-lo'], 'chỉ lỗi do lô gây ra là lỗi còn mở');
  assert.deepEqual(r.out.preExisting.map((e) => [e.code, e.origin, e.ticket, e.name]), [
    ['loi-co-san', 'co-san', 1, 'Sửa bản ghi'],
    ['loi-la', 'khong-ro', 2, 'Xoá bản ghi'],
  ]);
  assert.equal(r.out.counts.hong, 3, 'kịch bản hỏng vì lỗi có sẵn vẫn là kịch bản hỏng');

  const text = run(['bao-cao-thu', dir]).stdout;
  const open = text.slice(text.indexOf('Lỗi còn mở'), text.indexOf('Lỗi có sẵn'));
  assert.match(open, /loi-cua-lo/);
  assert.doesNotMatch(open, /loi-co-san|loi-la/);
  const pre = text.slice(text.indexOf('Lỗi có sẵn'));
  assert.match(pre, /loi-co-san \(có sẵn\)/);
  assert.match(pre, /loi-la \(không rõ nguồn\)/);
  assert.doesNotMatch(pre, /loi-cua-lo/);
});

test('lỗi còn mở gom theo mã lỗi (không phân biệt hoa thường), kèm ticket sửa đã có và cờ chạm giới hạn', (t) => {
  const dir = makeDir(t, {
    ...baseBatch(),
    '03-sua.md': ticket('03', { status: 'dat', head: fixHead('Luu-Khong-Hien') }),
    '04-sua.md': ticket('04', { head: fixHead('LƯU-KHÔNG-HIỆN') }),
  });
  assert.equal(write(dir, 1, 'Tạo bản ghi', 'hong', 1, ['--ma-loi', 'luu-khong-hien']).code, 0);
  assert.equal(write(dir, 1, 'Sửa bản ghi', 'hong', 1, ['--ma-loi', 'LUU-KHONG-HIEN']).code, 0);
  const r = json(['bao-cao-thu', dir, '--sua-toi-da', '2']);
  assert.equal(r.out.openErrors.length, 1);
  const e = r.out.openErrors[0];
  assert.equal(e.scenarios.length, 2);
  assert.deepEqual(e.fixTickets, [3, 4]);
  assert.equal(e.limitReached, true);
  assert.equal(json(['bao-cao-thu', dir, '--sua-toi-da', '3']).out.openErrors[0].limitReached, false);
});

// ---------------------------------------------------------------------------
// Tiêu chí 3: giới hạn ticket sửa theo mã lỗi.

const fixBatch = (count, code = 'luu-khong-hien') =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [`0${i + 1}-sua.md`, ticket(`0${i + 1}`, { head: fixHead(code) })]));

test('gioi-han-sua: dưới giới hạn mặc định (3) thì được viết thêm, chạm giới hạn thì không', (t) => {
  const two = json(['gioi-han-sua', makeDir(t, fixBatch(2)), '--ma-loi', 'luu-khong-hien']);
  assert.equal(two.code, 0, two.stderr);
  assert.equal(two.out.allowed, true);
  assert.equal(two.out.count, 2);
  assert.equal(two.out.limit, 3);
  assert.deepEqual(two.out.fixTickets, [1, 2]);

  const dir3 = makeDir(t, fixBatch(3));
  const three = json(['gioi-han-sua', dir3, '--ma-loi', 'luu-khong-hien']);
  assert.equal(three.code, 0);
  assert.equal(three.out.allowed, false);
  assert.equal(three.out.count, 3);
  assert.match(run(['gioi-han-sua', dir3, '--ma-loi', 'luu-khong-hien']).stdout, /KHÔNG được viết thêm/);
  assert.match(run(['gioi-han-sua', makeDir(t, fixBatch(2)), '--ma-loi', 'luu-khong-hien']).stdout, /^Được viết thêm/);
});

test('gioi-han-sua: mã lỗi chưa có ticket sửa nào thì được viết thêm; mã khác không bị đếm; so mã không phân biệt hoa thường và dấu', (t) => {
  const dir = makeDir(t, { ...fixBatch(3), '04-khac.md': ticket('04', { head: fixHead('loi-khac') }), '05-thuong.md': ticket('05') });
  const unseen = json(['gioi-han-sua', dir, '--ma-loi', 'chua-tung-thay']);
  assert.deepEqual([unseen.out.count, unseen.out.allowed], [0, true]);
  const other = json(['gioi-han-sua', dir, '--ma-loi', 'loi-khac']);
  assert.deepEqual([other.out.count, other.out.allowed, other.out.fixTickets], [1, true, [4]]);
  const folded = json(['gioi-han-sua', dir, '--ma-loi', ' LƯU-KHÔNG-HIỆN ']);
  assert.deepEqual([folded.out.count, folded.out.allowed], [3, false], 'bỏ dấu và hoa thường thì trùng mã "luu-khong-hien"');
});

test('gioi-han-sua: giới hạn lấy từ --sua-toi-da, từ maxFixTickets của cấu hình repo (--repo hoặc repo chứa lô), không thì mặc định', (t) => {
  const dir = makeDir(t, fixBatch(2));
  const ask = (...extra) => json(['gioi-han-sua', dir, '--ma-loi', 'luu-khong-hien', ...extra]).out;
  assert.deepEqual([ask().limit, ask().allowed], [3, true]);
  assert.deepEqual([ask('--sua-toi-da', '2').limit, ask('--sua-toi-da', '2').allowed], [2, false]);
  const strict = makeDir(t, { '.claude/ticket-flow.json': JSON.stringify({ maxFixTickets: 2 }) });
  const viaConfig = ask('--repo', strict);
  assert.deepEqual([viaConfig.limit, viaConfig.allowed], [2, false]);
  assert.match(viaConfig.limitSource, /ticket-flow\.json/);
  const loose = makeDir(t, { '.claude/ticket-flow.json': JSON.stringify({ maxFixTickets: 5 }) });
  assert.deepEqual([ask('--repo', loose).limit, ask('--repo', loose).allowed], [5, true]);
  // --sua-toi-da thắng cấu hình.
  assert.equal(ask('--repo', loose, '--sua-toi-da', '1').limit, 1);
  // Repo chứa lô (có .git là tệp hoặc thư mục).
  const inRepo = makeDir(t, {
    '.git': 'gitdir: ../x\n',
    '.claude/ticket-flow.json': JSON.stringify({ maxFixTickets: 2 }),
    ...Object.fromEntries(Object.entries(fixBatch(2)).map(([k, v]) => [`lo/${k}`, v])),
  });
  assert.equal(json(['gioi-han-sua', path.join(inRepo, 'lo'), '--ma-loi', 'luu-khong-hien']).out.allowed, false);
  // Giới hạn sai.
  assert.equal(run(['gioi-han-sua', dir, '--ma-loi', 'a', '--sua-toi-da', '0']).code, 2);
  const badConfig = makeDir(t, { '.claude/ticket-flow.json': JSON.stringify({ maxFixTickets: 0 }) });
  assert.equal(run(['gioi-han-sua', dir, '--ma-loi', 'a', '--repo', badConfig]).code, 2);
});

test('gioi-han-sua: thiếu mã lỗi hỏi thì thoát 2', (t) => {
  const dir = makeDir(t, fixBatch(1));
  assert.equal(run(['gioi-han-sua', dir]).code, 2);
  assert.equal(run(['gioi-han-sua', dir, '--ma-loi', '  ']).code, 2);
});

test('ticket sửa thiếu mã lỗi gốc là lỗi của lô: kiem, gioi-han-sua, frontier thoát 1 kèm mã lỗi thieu-ma-loi-goc', (t) => {
  const dir = makeDir(t, { ...fixBatch(1), '02-thieu.md': ticket('02', { head: '**Sinh từ vòng thử:** có\n\n' }) });
  for (const args of [['kiem', dir], ['gioi-han-sua', dir, '--ma-loi', 'luu-khong-hien'], ['frontier', dir], ['bao-cao-thu', dir]]) {
    const r = json(args);
    assert.equal(r.code, 1, `${args[0]}: ${r.stderr}`);
    assert.ok(r.out.errors.some((e) => e.code === 'thieu-ma-loi-goc' && e.file === '02-thieu.md'), `${args[0]}: ${JSON.stringify(r.out.errors)}`);
  }
  // Mã lỗi gốc trống cũng là thiếu.
  const blank = makeDir(t, { '01-a.md': ticket('01', { head: '**Sinh từ vòng thử:** có\n\n**Mã lỗi gốc:**\n\n' }) });
  assert.ok(json(['kiem', blank]).out.errors.some((e) => e.code === 'thieu-ma-loi-goc'));
});

test('dòng khai của ticket sửa: có mã mà không khai sinh từ vòng thử, giá trị có/không sai là lỗi lô; khai đủ thì đọc đúng', (t) => {
  const onlyCode = json(['kiem', makeDir(t, { '01-a.md': ticket('01', { head: '**Mã lỗi gốc:** abc\n\n' }) })]);
  assert.equal(onlyCode.code, 1);
  assert.ok(onlyCode.out.errors.some((e) => e.code === 'thieu-sinh-tu-vong-thu'));
  const denied = json(['kiem', makeDir(t, { '01-a.md': ticket('01', { head: '**Sinh từ vòng thử:** không\n\n**Mã lỗi gốc:** abc\n\n' }) })]);
  assert.ok(denied.out.errors.some((e) => e.code === 'thieu-sinh-tu-vong-thu'));
  const weird = json(['kiem', makeDir(t, { '01-a.md': ticket('01', { head: '**Sinh từ vòng thử:** có thể\n\n**Mã lỗi gốc:** abc\n\n' }) })]);
  assert.deepEqual(weird.out.errors.map((e) => e.code), ['sinh-tu-vong-thu-la']);

  const ok = json(['kiem', makeDir(t, { '01-a.md': ticket('01', { head: fixHead('`Luu-Khong-Hien`') }), '02-b.md': ticket('02', { head: '**From test round:** yes\n\n**Origin error:** x-1\n\n' }), '03-c.md': ticket('03', { head: '**Sinh từ vòng thử:** không\n\n' }) })]);
  assert.equal(ok.code, 0, JSON.stringify(ok.out.errors));
  const [a, b, c] = ok.out.tickets;
  assert.deepEqual([a.fromTestRound, a.originError], [true, 'Luu-Khong-Hien']);
  assert.deepEqual([b.fromTestRound, b.originError], [true, 'x-1']);
  assert.deepEqual([c.fromTestRound, c.originError], [false, null]);
  // Ticket cũ không khai gì: không lỗi, giá trị mặc định.
  const old = json(['kiem', makeDir(t, { '01-a.md': ticket('01') })]);
  assert.equal(old.code, 0);
  assert.deepEqual([old.out.tickets[0].fromTestRound, old.out.tickets[0].originError, old.out.tickets[0].awaitsSelfTest], [false, null, false]);
});

// ---------------------------------------------------------------------------
// Tiêu chí 4: ticket kiểm mắt chờ vòng tự thử và frontier.

const eyeTicket = (n, extra = '') => ticket(n, { status: 'can-nguoi', head: `**Chờ vòng tự thử:** có\n\n${extra}` });

test('frontier: trước khi báo cáo thử ghi vòng thử xong, lô chưa tới phần của người; sau khi ghi xong ticket kiểm mắt là cần người', (t) => {
  const dir = makeDir(t, { '01-a.md': ticket('01', { status: 'dat', body: scenarios('Tạo bản ghi') }), '02-mat.md': eyeTicket('02') });

  const before = json(['frontier', dir]);
  assert.equal(before.code, 0, before.stderr);
  assert.equal(before.out.humanTurn, false);
  assert.equal(before.out.selfTestDone, false);
  assert.deepEqual(before.out.awaitingSelfTest.map((x) => x.number), [2]);
  assert.deepEqual(before.out.human, [], 'chưa phải ticket cần người');
  assert.deepEqual(before.out.frontier, [], 'can-nguoi không bao giờ vào frontier');
  const textBefore = run(['frontier', dir]).stdout;
  assert.match(textBefore, /chờ vòng tự thử/);
  assert.match(textBefore, /chưa tới phần của người/);
  assert.doesNotMatch(textBefore, /Tới phần của người\./);

  // Ghi kết quả từng kịch bản chưa đủ: phải ghi vòng thử xong.
  assert.equal(write(dir, 1, 'Tạo bản ghi', 'dat', 1, ['--bang-chung', 'ok']).code, 0);
  assert.equal(json(['frontier', dir]).out.humanTurn, false, 'có kết quả nhưng chưa ghi xong vòng thử');

  assert.equal(run(['thu-xong', dir, '--luot', '1']).code, 0);
  const after = json(['frontier', dir]);
  assert.equal(after.out.selfTestDone, true);
  assert.deepEqual(after.out.awaitingSelfTest, []);
  assert.deepEqual(after.out.human.map((x) => x.number), [2]);
  assert.equal(after.out.humanTurn, true);
  const textAfter = run(['frontier', dir]).stdout;
  assert.match(textAfter, /Cần người \(1\)/);
  assert.match(textAfter, /Tới phần của người\./);
  assert.doesNotMatch(textAfter, /chờ vòng tự thử/);
});

test('frontier: còn ticket của agent chạy được thì chưa tới lượt người dù vòng thử đã xong; ticket cần người không khai chờ thì tới lượt ngay', (t) => {
  const dir = makeDir(t, { '01-a.md': ticket('01'), '02-mat.md': eyeTicket('02') });
  assert.equal(run(['thu-xong', dir, '--luot', '1']).code, 0);
  const busy = json(['frontier', dir]).out;
  assert.deepEqual(busy.frontier.map((x) => x.number), [1]);
  assert.equal(busy.humanTurn, false, 'agent còn việc');
  assert.deepEqual(busy.human.map((x) => x.number), [2]);

  // Ticket cần người thường (không khai chờ vòng tự thử): không bị giữ, không cần báo cáo.
  const plain = makeDir(t, { '01-a.md': ticket('01', { status: 'dat' }), '02-nguoi.md': ticket('02', { status: 'can-nguoi' }) });
  const p = json(['frontier', plain]).out;
  assert.deepEqual([p.awaitingSelfTest, p.human.map((x) => x.number), p.humanTurn], [[], [2], true]);

  // Ticket khai "không chờ" cũng không bị giữ; chờ nhưng đã đạt thì không là ticket cần người.
  const no = makeDir(t, { '01-a.md': ticket('01', { status: 'can-nguoi', head: '**Chờ vòng tự thử:** không\n\n' }) });
  assert.deepEqual(json(['frontier', no]).out.awaitingSelfTest, []);
  const done = makeDir(t, { '01-a.md': ticket('01', { status: 'dat', head: '**Chờ vòng tự thử:** có\n\n' }) });
  const d = json(['frontier', done]).out;
  assert.deepEqual([d.awaitingSelfTest, d.human, d.humanTurn], [[], [], false]);
});

test('frontier: nhãn tiếng Anh nhận được; giá trị có/không sai là lỗi lô; báo cáo hỏng tính là chưa xong và báo reportError', (t) => {
  const en = makeDir(t, { '01-a.md': ticket('01', { status: 'can-nguoi', head: '**Awaits self-test:** yes\n\n' }) });
  assert.deepEqual(json(['frontier', en]).out.awaitingSelfTest.map((x) => x.number), [1]);

  const bad = makeDir(t, { '01-a.md': ticket('01', { status: 'can-nguoi', head: '**Chờ vòng tự thử:** có lẽ\n\n' }) });
  const r = json(['kiem', bad]);
  assert.equal(r.code, 1);
  assert.deepEqual(r.out.errors.map((e) => e.code), ['cho-vong-thu-la']);

  const corrupt = makeDir(t, { '01-a.md': eyeTicket('01'), 'bao-cao-thu.json': 'hỏng' });
  const c = json(['frontier', corrupt]);
  assert.equal(c.code, 0);
  assert.equal(c.out.humanTurn, false);
  assert.ok(c.out.reportError.includes('bao-cao-thu.json'));
  assert.match(run(['frontier', corrupt]).stdout, /Báo cáo thử không đọc được/);
});

test('thu-xong: ghi lại lượt đã có không đổi gì; lượt sai hoặc thiếu thì thoát 2; không phải tệp ticket nên không làm lô hỏng', (t) => {
  const dir = makeDir(t, baseBatch());
  assert.equal(run(['thu-xong', dir]).code, 2);
  assert.equal(run(['thu-xong', dir, '--luot', '0']).code, 2);
  assert.equal(fs.existsSync(REPORT(dir)), false);
  assert.equal(run(['thu-xong', dir, '--luot', '2']).code, 0);
  assert.equal(run(['thu-xong', dir, '--luot', '2']).code, 0);
  assert.equal(run(['thu-xong', dir, '--luot', '3']).code, 0);
  assert.deepEqual(parseReport(fs.readFileSync(REPORT(dir), 'utf8')).report.doneRounds, [2, 3]);
  const r = json(['bao-cao-thu', dir]);
  assert.deepEqual([r.out.roundDone, r.out.doneRounds], [true, [2, 3]]);
  assert.equal(json(['kiem', dir]).code, 0, 'tệp báo cáo không bị đọc như ticket');
  assert.match(run(['bao-cao-thu', dir]).stdout, /Vòng thử: đã ghi xong \(lượt 2, 3\)/);
});

// ---------------------------------------------------------------------------
// Logic thuần.

test('logic thuần: summarizeReport, fixTicketLimit và addRun không đụng đĩa', () => {
  const { tickets } = readBatch(
    Object.entries({
      '01-a.md': ticket('01', { body: scenarios('A', 'B') }),
      '02-sua.md': ticket('02', { head: fixHead('e1') }),
    }).map(([name, content]) => ({ name, content })),
  );
  assert.deepEqual(fixTicketLimit(tickets, 'E1', 2), { code: 'E1', count: 1, limit: 2, fixTickets: [2], allowed: true });
  assert.equal(fixTicketLimit(tickets, 'e1', 1).allowed, false);

  let report = null;
  for (const input of [
    { ticket: 1, scenario: 'A', result: 'hong', attempt: 1, errorCode: 'e1' },
    { ticket: 1, scenario: 'A', result: 'dat', attempt: 2, evidence: 'ok' },
    { ticket: 1, scenario: 'B', result: 'hỏng', attempt: 1, errorCode: 'e2', origin: 'khong-ro-nguon' },
  ]) {
    const added = addRun(report, input);
    assert.equal(added.ok, true, JSON.stringify(added));
    report = added.report;
  }
  const summary = summarizeReport(tickets, report, { maxFixTickets: 3 });
  assert.deepEqual(summary.counts, { dat: 1, hong: 1, chuaThu: 0, total: 2 });
  assert.deepEqual(summary.openErrors, []);
  assert.deepEqual(summary.preExisting.map((e) => [e.code, e.origin]), [['e2', 'khong-ro']]);
  assert.equal(addRun(report, { ticket: 1, scenario: 'A', result: 'dat', attempt: 1, evidence: 'x' }).ok, false, 'lượt thấp hơn bị từ chối');
});
