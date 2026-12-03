// Bỏ các tham số thời gian cũ của `bin/tf-lo.mjs`: lệnh `ghi` không còn nhận số giây từng chặng, thời gian chờ, tạm dừng,
// sự cố treo và danh sách loại trượt; lệnh `moc-lo` không còn nhận mốc epoch và số giây của lượt kiểm. Truyền một tham số đã bỏ
// thì lệnh thoát 2, lời báo nêu tên tham số và lệnh ghi mốc thay thế, không ghi tệp nào.
// Hiện trạng giữ: ghi kết quả không kèm số đo trên ticket không có sự kiện, và tổng hợp lô dạng cũ.
// Chạy công cụ bằng Node trên thư mục lô tạm, giờ cố định, không mạng, không git.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { formatMarks, updateMarks, writeResult } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const ticketFile = (n) => `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** dang-chay\n\n- [ ] một\n- [ ] hai\n`;

function makeBatch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-bo-tham-so-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, '01-a.md'), ticketFile('01'));
  fs.writeFileSync(path.join(dir, '02-b.md'), ticketFile('02'));
  return dir;
}

const read = (dir, name) => fs.readFileSync(path.join(dir, name), 'utf8');
const snapshot = (dir) => Object.fromEntries(fs.readdirSync(dir).map((n) => [n, read(dir, n)]));
/** Lời báo lỗi: đoạn đầu của stderr, trước phần cách dùng. */
const message = (r) => r.stderr.split('\n\n')[0];

// Mỗi tham số đã bỏ: [lệnh-con, tham số kèm giá trị, tên tham số, các từ lời báo phải nêu (tên lệnh thay thế)].
const REMOVED = [
  ['ghi', ['--tg-thuc-hien', '120'], '--tg-thuc-hien', ['mo-chang', 'dong-chang', 'thuc-hien']],
  ['ghi', ['--tg-test', '30'], '--tg-test', ['test']],
  ['ghi', ['--tg-review', '45'], '--tg-review', ['mo-chang', 'dong-chang', 'review']],
  ['ghi', ['--tg-gop', '10'], '--tg-gop', ['mo-chang', 'dong-chang', 'gop']],
  ['ghi', ['--tg-sua-lai', '200'], '--tg-sua-lai', ['mo-chang', 'dong-chang', 'sua-lai']],
  ['ghi', ['--tg-cho', '40'], '--tg-cho', ['mo-cho', 'dong-cho']],
  ['ghi', ['--tg-tam-dung', '900'], '--tg-tam-dung', ['tam-dung', 'chay-tiep']],
  ['ghi', ['--treo', '1,610'], '--treo', ['ghi-treo']],
  ['ghi', ['--truot', 'hook,xung-dot'], '--truot', ['ghi-truot']],
  ['moc-lo', ['--bat-dau', '1000'], '--bat-dau', ['bat-dau-lo']],
  ['moc-lo', ['--ket-thuc', '2000'], '--ket-thuc', ['gop-cuoi']],
  ['moc-lo', ['--kiem-day-du', '60,xanh'], '--kiem-day-du', ['bat-dau-kiem', 'ket-thuc-kiem']],
];

/** Lệnh gọi đúng một tham số đã bỏ trên lô tạm; `ghi` kèm trạng thái đạt. */
const callWith = (dir, command, args) =>
  command === 'ghi' ? run(['ghi', path.join(dir, '01-a.md'), '--trang-thai', 'dat', ...args]) : run(['moc-lo', dir, ...args]);

test('mỗi tham số đã bỏ của lệnh ghi và lệnh mốc lô: thoát 2, lời báo nêu tên tham số và lệnh thay thế, không ghi tệp nào', (t) => {
  for (const [command, args, name, instead] of REMOVED) {
    for (const form of [args, [`${args[0]}=${args[1]}`]]) {
      const dir = makeBatch(t);
      const before = snapshot(dir);
      const r = callWith(dir, command, form);
      assert.equal(r.code, 2, `${command} ${form.join(' ')}: ${r.stdout}${r.stderr}`);
      const said = message(r);
      assert.ok(said.includes(name), `${command} ${form.join(' ')}: lời báo không nêu ${name}: ${said}`);
      for (const word of instead) assert.ok(said.includes(word), `${command} ${name}: lời báo không nêu ${word}: ${said}`);
      assert.deepEqual(snapshot(dir), before, `${command} ${form.join(' ')} không được ghi tệp nào`);
    }
  }
});

test('tham số đã bỏ không kèm giá trị cũng bị báo đúng tên (không rơi vào lời báo chung)', (t) => {
  for (const [command, args, name, instead] of REMOVED) {
    const dir = makeBatch(t);
    const before = snapshot(dir);
    const r = callWith(dir, command, [args[0]]);
    assert.equal(r.code, 2, `${command} ${args[0]}`);
    const said = message(r);
    assert.ok(said.includes(name) && instead.every((w) => said.includes(w)), `${command} ${name}: ${said}`);
    assert.deepEqual(snapshot(dir), before);
  }
});

test('tham số đã bỏ vẫn bị từ chối khi giá trị sai và khi tệp mốc hay tệp số đo đã có: tệp giữ nguyên từng ký tự', (t) => {
  const dir = makeBatch(t);
  assert.equal(run(['bat-dau-lo', dir, '--gio', '100']).code, 0);
  assert.equal(run(['mo-chang', dir, '--ticket', '1', '--chang', 'thuc-hien', '--gio', '110']).code, 0);
  const before = snapshot(dir);
  for (const args of [
    ['ghi', path.join(dir, '01-a.md'), '--trang-thai', 'dat', '--tg-review=-3'],
    ['ghi', path.join(dir, '01-a.md'), '--trang-thai', 'dat', '--tg-gop', 'abc', '--sua', '0'],
    ['ghi', path.join(dir, '01-a.md'), '--trang-thai', 'dat', '--treo', 'abc'],
    ['ghi', path.join(dir, '01-a.md'), '--trang-thai', 'dat', '--truot', 'lười'],
    ['moc-lo', dir, '--bat-dau', '5', '--ket-thuc', '4'],
    ['moc-lo', dir, '--kiem-day-du', '30,vàng'],
  ]) {
    const r = run(args);
    assert.equal(r.code, 2, args.join(' '));
    assert.match(message(r), /đã bỏ/);
  }
  assert.deepEqual(snapshot(dir), before);
});

test('moc-lo không còn tuỳ chọn nào: gọi không tham số thoát 2 và chỉ sang các lệnh ghi mốc lô, không ghi tệp mốc', (t) => {
  const dir = makeBatch(t);
  const r = run(['moc-lo', dir]);
  assert.equal(r.code, 2, r.stdout + r.stderr);
  for (const word of ['bat-dau-lo', 'gop-cuoi', 'bat-dau-kiem', 'ket-thuc-kiem']) assert.ok(message(r).includes(word), word);
  assert.ok(!fs.existsSync(path.join(dir, 'moc-lo.json')));
});

test('cách dùng của công cụ (--help và phần cách dùng sau lời báo lỗi) không còn nhắc các tham số đã bỏ', (t) => {
  const dir = makeBatch(t);
  const help = run(['--help']);
  assert.equal(help.code, 0, help.stderr);
  const afterError = run(['ghi', path.join(dir, '01-a.md'), '--trang-thai', 'dat', '--tg-cho', '5']);
  const usageOnly = afterError.stderr.split('\n\n').slice(1).join('\n\n');
  assert.ok(usageOnly.includes('Lệnh-con:'), 'có phần cách dùng sau lời báo lỗi');
  const names = REMOVED.map(([, , name]) => name);
  for (const [where, text] of [['--help', help.stdout], ['cách dùng sau lỗi', usageOnly]]) {
    for (const name of names) {
      const re = new RegExp(`(?<![\\w-])${name.replace(/[-]/g, '\\-')}(?![\\w-])`);
      assert.ok(!re.test(text), `${where} còn nhắc ${name}`);
    }
    assert.ok(!/(?<![\w-])--tg-/.test(text), `${where} còn nhắc --tg-*`);
  }
  // Các tham số giữ vẫn có trong cách dùng.
  for (const keep of ['--trang-thai', '--sua', '--test', '--review', '--model', '--nhanh', '--ly-do', '--kiem-bang', '--muc-tieu', '--repo', '--tich-het', '--tich']) {
    assert.ok(help.stdout.includes(keep), `--help thiếu tham số giữ ${keep}`);
  }
});

// ---------------------------------------------------------------------------
// Hiện trạng giữ.

test('hiện trạng: ghi kết quả không kèm số đo trên ticket không có sự kiện trong tệp số đo vẫn ghi đủ các dòng còn lại và tích tiêu chí', (t) => {
  const dir = makeBatch(t);
  const file = path.join(dir, '01-a.md');
  const r = run([
    'ghi', file, '--trang-thai', 'dat', '--sua', '1', '--test', 'xanh', '--review', 'đạt', '--model', 'm', '--nhanh', 'ticket/x/01',
    '--kiem-bang', 'test liên quan', '--tich-het', '--json',
  ]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const json = JSON.parse(r.stdout);
  assert.equal(json.status, 'dat');
  assert.deepEqual(json.criteria, { done: 2, total: 2 });
  assert.equal(json.verifiedBy, 'test liên quan');
  assert.ok(!('durations' in json) && !('failures' in json));
  const text = read(dir, '01-a.md');
  assert.match(text, /\*\*Status:\*\* dat/);
  assert.equal(text.match(/- \[x\]/g).length, 2);
  assert.deepEqual(text.split('## Kết quả\n')[1].trim().split('\n').filter(Boolean), [
    '- Trạng thái: dat',
    '- Số lần sửa đã dùng: 1',
    '- Kết quả test: xanh',
    '- Nhận xét review: đạt',
    '- Model: m',
    '- Nhánh: ticket/x/01',
    '- Được kiểm bằng: test liên quan',
  ]);
  // Ghi lại lần hai vẫn đúng một mục kết quả; hỏng cần lý do.
  assert.equal(run(['ghi', file, '--trang-thai', 'hong', '--sua', '0', '--ly-do', 'không làm được']).code, 0);
  assert.equal(read(dir, '01-a.md').match(/^## Kết quả$/gm).length, 1);
});

/** Lô dạng cũ: mục kết quả ghi bằng dạng cũ (loại trượt không lý do, chặng test 0) và tệp mốc dạng có sẵn; không có tệp số đo. */
function makeOldBatch(t) {
  const dir = makeBatch(t);
  fs.writeFileSync(
    path.join(dir, '01-a.md'),
    writeResult(ticketFile('01'), {
      status: 'dat',
      fixAttempts: 1,
      test: 'xanh',
      durations: { implement: 300, test: 0, review: 100, merge: 5, fix: 100 },
      failures: ['review'],
      waitSeconds: 20,
      pausedSeconds: 60,
      hangs: { count: 1, seconds: 600 },
    }),
  );
  fs.writeFileSync(path.join(dir, '02-b.md'), writeResult(ticketFile('02'), { status: 'dat', fixAttempts: 0, durations: { implement: 200, test: 0 }, failures: [] }));
  const marks = updateMarks(null, { startedAt: 1000, finishedAt: 4600, addFullChecks: [{ seconds: 60, result: 'do' }, { seconds: 45, result: 'xanh' }] });
  assert.ok(marks.ok, marks.errors?.join('; '));
  fs.writeFileSync(path.join(dir, 'moc-lo.json'), formatMarks(marks.marks));
  return dir;
}

test('hiện trạng: tong-hop trên lô dạng cũ (mục kết quả cũ, tệp mốc có sẵn, không tệp số đo) cho các con số như trước', (t) => {
  const dir = makeOldBatch(t);
  const r = run(['tong-hop', dir, '--json']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const { summary, batch, tickets } = JSON.parse(r.stdout);
  assert.equal(summary.medianSeconds, 352.5);
  assert.equal(summary.meanSeconds, 352.5);
  assert.equal(summary.firstPass, 1);
  assert.deepEqual(summary.unmeasured, []);
  assert.equal(summary.failuresByKind.review, 1);
  assert.deepEqual(summary.failureReasons, [{ kind: 'review', reason: null, tickets: [1] }]);
  assert.equal(batch.batchSeconds, 3600);
  assert.equal(batch.fullCheckSeconds, 105);
  assert.equal(batch.waitSeconds, 20);
  assert.equal(batch.pausedSeconds, 60);
  assert.equal(batch.interruptionSeconds, null);
  assert.equal(batch.interruptionCount, null);
  assert.deepEqual(tickets.map((x) => x.timing.total), [505, 200]);
  const text = run(['tong-hop', dir]);
  assert.equal(text.code, 0, text.stderr);
  assert.match(text.stdout, /không có lý do/);
});

// ---------------------------------------------------------------------------
// Lệnh của tài liệu của gói không truyền tham số đã bỏ.

function markdownFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? markdownFiles(p) : e.name.endsWith('.md') ? [p] : [];
  });
}

/** Tham số đã bỏ mà dòng văn bản truyền cho lệnh ghi hay moc-lo của công cụ. */
function removedUsedIn(line) {
  const m = /tf-lo\.mjs"\s+(ghi|moc-lo)(\s[^`]*)?/.exec(line);
  if (!m) return [];
  return REMOVED.map(([, , name]) => name).filter((name) => new RegExp(`(?<![\\w-])${name.replace(/[-]/g, '\\-')}(?![\\w-])`).test(m[0]));
}

test('mọi lệnh tf-lo ghi hay moc-lo trong lệnh, kỹ năng và agent của gói không truyền tham số đã bỏ', () => {
  const files = ['commands', 'skills', 'agents'].flatMap((d) => markdownFiles(path.join(PACKAGE_ROOT, d)));
  assert.ok(files.length > 0);
  const problems = [];
  for (const file of files) {
    fs.readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        for (const name of removedUsedIn(line)) problems.push(`${path.relative(PACKAGE_ROOT, file)}:${i + 1}: ${name}`);
      });
  }
  assert.deepEqual(problems, []);
  // Hàm dò đỏ khi một dòng truyền tham số đã bỏ.
  assert.deepEqual(removedUsedIn('node "x/tf-lo.mjs" ghi f --trang-thai dat --treo 1,2 --tg-cho 3'), ['--tg-cho', '--treo']);
  assert.deepEqual(removedUsedIn('node "x/tf-lo.mjs" moc-lo d --bat-dau 1'), ['--bat-dau']);
  assert.deepEqual(removedUsedIn('node "x/tf-lo.mjs" ghi f --trang-thai dat --sua 1'), []);
});
