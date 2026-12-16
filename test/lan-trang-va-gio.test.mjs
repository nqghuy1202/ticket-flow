// Công cụ `tf-lan` (ticket 01): trang duyệt, trạng thái của làn và cách tính giờ.
// Chạy CLI thật trên repo git tạm (checkout chính có nhánh đích), không mạng, giờ truyền bằng --gio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { foldEvents, measure, parseLog } from '../lib/lan/trang-thai.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lan.mjs');
const FEATURE = 'tinh-nang';
const T0 = 32400; // 9:00
const GIT_ENV = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))),
  GIT_AUTHOR_NAME: 't',
  GIT_AUTHOR_EMAIL: 't@example.com',
  GIT_COMMITTER_NAME: 't',
  GIT_COMMITTER_EMAIL: 't@example.com',
  GIT_CONFIG_GLOBAL: os.devNull,
  GIT_CONFIG_SYSTEM: os.devNull,
};

function git(cwd, ...args) {
  const r = spawnSync('git', ['-C', cwd, ...args], { env: GIT_ENV, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

/** Trang đúng dạng với `count` mốc (mốc đầu nhạy cảm). `drop` bỏ một mục hoặc dòng để dựng ca sai. */
function pageText(count = 2, { omitSection = null, mutate = (s) => s } = {}) {
  const sections = ['Vấn đề', 'Kết quả mong muốn', 'Ví dụ đã chốt', 'Quyết định đã chốt', 'Ngoài phạm vi'];
  const parts = ['# Một làn thử', ''];
  for (const s of sections) if (s !== omitSection) parts.push(`## ${s}`, '', `Nội dung ${s}.`, '');
  parts.push('## Các mốc', '');
  for (let i = 1; i <= count; i += 1) parts.push(`### M${i}: Việc số ${i}`, '', `**Test chứng minh:** test/viec-${i}.test.mjs`, `**Nhạy cảm:** ${i === 1 ? 'có' : 'không'}`, '');
  return mutate(parts.join('\n'));
}

/** Repo tạm: base/repo (nhánh main, cấu hình, node_modules không theo dõi) và thư mục tính năng base/repo/.scratch/tinh-nang. */
function setup(t, { page = pageText(2), config = { targetBranch: 'main', testCommand: 'npm test', submitTestCommand: 'node --test' }, deps = true } = {}) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-lan-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const main = path.join(base, 'repo');
  fs.mkdirSync(path.join(main, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(main, '.gitignore'), 'node_modules\n.scratch\n');
  fs.writeFileSync(path.join(main, '.claude', 'ticket-flow.json'), JSON.stringify(config));
  fs.writeFileSync(path.join(main, 'a.txt'), 'a\n');
  git(main, 'init', '-q', '-b', 'main');
  git(main, 'add', '.');
  git(main, 'commit', '-q', '-m', 'init');
  if (deps) fs.mkdirSync(path.join(main, 'node_modules'));
  const dir = path.join(main, '.scratch', FEATURE);
  fs.mkdirSync(dir, { recursive: true });
  if (page !== null) fs.writeFileSync(path.join(dir, 'mot-lan.md'), page);
  const worktree = path.join(base, 'repo-worktrees', FEATURE, 'lan');
  return { base, main, dir, worktree, page: path.join(dir, 'mot-lan.md'), log: path.join(dir, 'mot-lan.su-kien.jsonl') };
}

function lan(args, { env = GIT_ENV } = {}) {
  const r = spawnSync(process.execPath, [CLI, ...args], { env, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
const json = (args) => {
  const r = lan([...args, '--json']);
  return { ...r, data: r.out.trim().startsWith('{') ? JSON.parse(r.out) : null };
};
const logText = (s) => (fs.existsSync(s.log) ? fs.readFileSync(s.log, 'utf8') : null);
const branches = (s) => git(s.main, 'branch', '--list', 'ticket/*');

// ---- Tiêu chí 1: trang đúng dạng được chấp nhận, mỗi ca sai bị từ chối kèm lý do riêng

test('kiem: trang đúng dạng thoát 0 và nói số mốc, cỡ việc', (t) => {
  const s = setup(t, { page: pageText(2) });
  const r = json(['kiem', s.dir]);
  assert.equal(r.code, 0);
  assert.equal(r.data.milestones, 2);
  assert.equal(r.data.size, 'vua');
});

const BAD_PAGES = [
  ['trang rỗng', () => '  \n', /trang rỗng/],
  ['thiếu mục "Ngoài phạm vi"', () => pageText(2, { omitSection: 'Ngoài phạm vi' }), /thiếu mục "Ngoài phạm vi"/],
  ['không có mốc', () => pageText(0), /không có mốc nào/],
  ['trùng mã mốc', () => pageText(2, { mutate: (s) => s.replace('### M2:', '### M1:') }), /mã mốc M1 bị trùng/],
  ['mốc thiếu test chứng minh', () => pageText(2, { mutate: (s) => s.replace('**Test chứng minh:** test/viec-2.test.mjs\n', '') }), /mốc M2 thiếu dòng "\*\*Test chứng minh/],
  ['mốc thiếu cờ nhạy cảm', () => pageText(2, { mutate: (s) => s.replace('**Nhạy cảm:** không\n', '') }), /mốc M2 thiếu dòng "\*\*Nhạy cảm/],
  ['mốc có cờ nhạy cảm ngoài có|không', () => pageText(2, { mutate: (s) => s.replace('**Nhạy cảm:** không', '**Nhạy cảm:** có thể') }), /mốc M2 thiếu dòng "\*\*Nhạy cảm/],
  ['6 mốc', () => pageText(6), /6 mốc, tối đa 5: tách thành hai việc/],
];
for (const [name, make, reason] of BAD_PAGES) {
  test(`kiem và duyet từ chối (${name}): thoát 1, nêu lỗi, duyet không ghi gì`, (t) => {
    const s = setup(t, { page: make() });
    const k = lan(['kiem', s.dir, '--gio', String(T0)]);
    assert.equal(k.code, 1);
    assert.match(k.out, reason);
    const d = lan(['duyet', s.dir, '--gio', String(T0)]);
    assert.equal(d.code, 1);
    assert.match(d.out, reason);
    assert.equal(logText(s), null, 'duyet không được tạo nhật ký');
  });
}

test('trang 5 mốc hợp lệ (việc vừa), 1 mốc hợp lệ (việc nhỏ)', (t) => {
  assert.equal(json(['kiem', setup(t, { page: pageText(5) }).dir]).data.size, 'vua');
  assert.equal(json(['kiem', setup(t, { page: pageText(1) }).dir]).data.size, 'nho');
});

// ---- Tiêu chí 2: duyệt, sửa trang rồi mở làn thì bị từ chối; duyệt lại thì mở được

test('nhan khi trang đổi sau duyệt: thoát 1, bảo duyệt lại, không tạo nhánh hay worktree; duyệt lại thì mở được', (t) => {
  const s = setup(t);
  assert.equal(lan(['duyet', s.dir, '--gio', String(T0)]).code, 0);
  fs.appendFileSync(s.page, '\nThêm một dòng.\n');
  const before = logText(s);
  const r = lan(['nhan', s.dir, '--checkout-chinh', s.main, '--gio', String(T0 + 10)]);
  assert.equal(r.code, 1);
  assert.match(r.out, /duyệt lại/);
  assert.equal(branches(s), '');
  assert.equal(fs.existsSync(s.worktree), false);
  assert.equal(logText(s), before);
  assert.equal(lan(['duyet', s.dir, '--gio', String(T0 + 20)]).code, 0);
  assert.equal(lan(['nhan', s.dir, '--checkout-chinh', s.main, '--gio', String(T0 + 30)]).code, 0);
  assert.equal(fs.existsSync(s.worktree), true);
});

test('nhan khi trang chưa duyệt: thoát 1, không tạo gì', (t) => {
  const s = setup(t);
  const r = lan(['nhan', s.dir, '--checkout-chinh', s.main]);
  assert.equal(r.code, 1);
  assert.equal(branches(s), '');
});

test('duyet lại trang không đổi không ghi gì; trang đổi trước khi mở worktree đặt lại giờ bắt đầu, sau khi mở giữ giờ cũ', (t) => {
  const s = setup(t);
  assert.equal(lan(['duyet', s.dir, '--gio', String(T0)]).code, 0);
  const first = logText(s);
  assert.equal(lan(['duyet', s.dir, '--gio', String(T0 + 50)]).code, 0);
  assert.equal(logText(s), first, 'duyệt lại trang không đổi không được ghi');

  fs.appendFileSync(s.page, '\nSửa lần một.\n');
  assert.equal(lan(['duyet', s.dir, '--gio', String(T0 + 100)]).code, 0);
  assert.equal(foldEvents(parseLog(logText(s))).batDau, T0 + 100, 'chưa mở worktree: đặt lại giờ bắt đầu');

  assert.equal(lan(['nhan', s.dir, '--checkout-chinh', s.main, '--gio', String(T0 + 110)]).code, 0);
  fs.appendFileSync(s.page, '\nSửa lần hai.\n');
  assert.equal(lan(['duyet', s.dir, '--gio', String(T0 + 200)]).code, 0);
  const state = foldEvents(parseLog(logText(s)));
  assert.equal(state.batDau, T0 + 100, 'đã mở worktree: giữ giờ bắt đầu cũ');
  // Dấu vân tay mới nên nhan chạy lại được trên trang đã duyệt lại.
  assert.equal(lan(['nhan', s.dir, '--checkout-chinh', s.main, '--gio', String(T0 + 210)]).code, 0);
});

// ---- Tiêu chí 3: mở làn tạo đúng nhánh, worktree, liên kết phụ thuộc và hai tệp lời giao; chạy lại không tạo thêm

test('nhan tạo nhánh ticket/<f>/lan cắt từ nhánh đích, worktree, liên kết phụ thuộc và hai tệp lời giao; chạy lại không tạo thêm', (t) => {
  const s = setup(t);
  lan(['duyet', s.dir, '--gio', String(T0)]);
  const r = json(['nhan', s.dir, '--checkout-chinh', s.main, '--gio', String(T0 + 5)]);
  assert.equal(r.code, 0, r.err + r.out);
  assert.equal(r.data.action, 'tao-moi');
  assert.equal(r.data.branch, `ticket/${FEATURE}/lan`);
  assert.equal(r.data.worktree, s.worktree);
  assert.equal(branches(s).replace(/^[*+]/, '').trim(),`ticket/${FEATURE}/lan`);
  assert.equal(git(s.worktree, 'rev-parse', '--abbrev-ref', 'HEAD'), `ticket/${FEATURE}/lan`);
  assert.equal(git(s.worktree, 'rev-parse', 'HEAD'), git(s.main, 'rev-parse', 'main'), 'cắt từ nhánh đích');
  assert.equal(fs.lstatSync(path.join(s.worktree, 'node_modules')).isSymbolicLink(), true);
  assert.equal(fs.realpathSync(path.join(s.worktree, 'node_modules')), fs.realpathSync(path.join(s.main, 'node_modules')));
  const impl = fs.readFileSync(r.data.files.implementer, 'utf8');
  const rev = fs.readFileSync(r.data.files.reviewer, 'utf8');
  for (const text of [impl, rev]) {
    assert.ok(text.includes(s.page), 'đường dẫn trang');
    assert.ok(text.includes(s.worktree), 'worktree');
    assert.ok(text.includes(`ticket/${FEATURE}/lan`), 'nhánh');
    assert.ok(text.includes(CLI), 'đường dẫn công cụ');
    assert.match(text, /node --test <tệp test của mốc>/);
    assert.match(text, /Ngôn ngữ commit.*en/);
    assert.match(text, /Cổng commit nhẹ/);
    assert.match(text, /Ghép code với tài liệu/);
  }

  const snapshot = { branches: branches(s), worktrees: git(s.main, 'worktree', 'list'), log: logText(s), impl, rev };
  const again = json(['nhan', s.dir, '--checkout-chinh', s.main, '--gio', String(T0 + 99)]);
  assert.equal(again.code, 0);
  assert.equal(again.data.action, 'da-co');
  assert.deepEqual({ branches: branches(s), worktrees: git(s.main, 'worktree', 'list'), log: logText(s), impl: fs.readFileSync(r.data.files.implementer, 'utf8'), rev: fs.readFileSync(r.data.files.reviewer, 'utf8') }, snapshot);
});

test('nhan thiếu --checkout-chinh: thoát 2', (t) => {
  const s = setup(t);
  lan(['duyet', s.dir, '--gio', String(T0)]);
  assert.equal(lan(['nhan', s.dir]).code, 2);
});

test('nhan: nhánh đích không có thì thoát 1 nêu nguyên nhân, không tạo gì', (t) => {
  const s = setup(t, { config: { targetBranch: 'khong-co', testCommand: 'npm test' } });
  lan(['duyet', s.dir, '--gio', String(T0)]);
  const r = lan(['nhan', s.dir, '--checkout-chinh', s.main, '--gio', String(T0 + 1)]);
  assert.equal(r.code, 1);
  assert.match(r.out, /nhánh đích không tồn tại: khong-co/);
  assert.equal(branches(s), '');
  assert.equal(fs.existsSync(s.worktree), false);
});

test('nhan: dựng phụ thuộc lỗi thì thoát 1 nêu nguyên nhân và không ghi sự kiện mở worktree', (t) => {
  const s = setup(t, { deps: false });
  lan(['duyet', s.dir, '--gio', String(T0)]);
  const before = logText(s);
  const r = lan(['nhan', s.dir, '--checkout-chinh', s.main, '--gio', String(T0 + 1)]);
  assert.equal(r.code, 1);
  assert.match(r.out, /node_modules/);
  assert.equal(logText(s), before);
});

for (const bad of ['a..b', '-xau', '.an']) {
  test(`tên tính năng ngoài mẫu (${bad}): thoát 2 và không chạy lệnh git nào`, (t) => {
    const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-lan-ten-')));
    t.after(() => fs.rmSync(base, { recursive: true, force: true }));
    const marker = path.join(base, 'git-da-chay');
    const shim = path.join(base, 'shim');
    fs.mkdirSync(shim);
    fs.writeFileSync(path.join(shim, 'git'), `#!/bin/sh\necho "$@" >> "${marker}"\nexit 1\n`, { mode: 0o755 });
    const dir = path.join(base, bad);
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'mot-lan.md'), pageText(2));
    const env = { ...GIT_ENV, PATH: `${shim}${path.delimiter}${process.env.PATH}` };
    for (const cmd of [['kiem'], ['duyet'], ['nhan', '--checkout-chinh', base]]) {
      const r = lan([cmd[0], dir, ...cmd.slice(1), '--gio', String(T0)], { env });
      assert.equal(r.code, 2, `${cmd[0]}: ${r.out}${r.err}`);
      assert.match(r.err, /tên tính năng ngoài mẫu/);
    }
    assert.equal(fs.existsSync(marker), false, 'không được chạy lệnh git nào');
    assert.equal(fs.existsSync(path.join(dir, 'mot-lan.su-kien.jsonl')), false);
  });
}

// ---- Tiêu chí 4: bốn ví dụ đã chốt cho ra đúng số phút và kết luận

const evs = (...list) => list.map(([gio, loai, extra]) => ({ gio, loai, ...extra }));
const verdict = (events, target) => {
  const m = measure(foldEvents(events), events.at(-1).gio, target);
  return { minutes: m.usedSeconds / 60, wait: m.waitSeconds / 60, pass: m.withinTarget };
};

test('ví dụ 1: việc vừa, đích 20 phút, duyệt 9:00, xong 9:20 là 20 phút, đạt', () => {
  assert.deepEqual(verdict(evs([T0, 'duyet', { dauVanTay: 'x' }], [T0 + 1200, 'xong']), 1200), { minutes: 20, wait: 0, pass: true });
});
test('ví dụ 2: duyệt 9:00, xong 9:21 là 21 phút, trượt', () => {
  assert.deepEqual(verdict(evs([T0, 'duyet', { dauVanTay: 'x' }], [T0 + 1260, 'xong']), 1200), { minutes: 21, wait: 0, pass: false });
});
test('ví dụ 3: duyệt 9:00, chờ người dùng 10 phút, xong 9:28 là 18 phút, đạt; chờ ghi riêng 10 phút', () => {
  const events = evs([T0, 'duyet', { dauVanTay: 'x' }], [T0 + 600, 'hoi', { cau: 'q' }], [T0 + 1200, 'tra-loi', { noiDung: 'a' }], [T0 + 1680, 'xong']);
  assert.deepEqual(verdict(events, 1200), { minutes: 18, wait: 10, pass: true });
});
test('ví dụ 4: 1 mốc là việc nhỏ đích 8 phút, 2 và 5 mốc là việc vừa đích 20 phút, 6 mốc bị từ chối (qua CLI, đích từ cấu hình)', (t) => {
  for (const [count, target] of [[1, 480], [2, 1200], [5, 1200]]) {
    const s = setup(t, { page: pageText(count) });
    lan(['duyet', s.dir, '--gio', String(T0)]);
    const r = json(['xem', s.dir, '--gio', String(T0)]);
    assert.equal(r.data.targetSeconds, target, `${count} mốc`);
  }
  assert.equal(lan(['duyet', setup(t, { page: pageText(6) }).dir, '--gio', String(T0)]).code, 1);
});

test('đích đổi được theo cấu hình của repo (laneSmallTargetSeconds, laneMediumTargetSeconds)', (t) => {
  const s = setup(t, { page: pageText(1), config: { targetBranch: 'main', laneSmallTargetSeconds: 720, laneMediumTargetSeconds: 1500 } });
  lan(['duyet', s.dir, '--gio', String(T0)]);
  assert.equal(json(['xem', s.dir, '--gio', String(T0)]).data.targetSeconds, 720);
});

// ---- Kịch bản: duyệt rồi mở làn, xem

test('kịch bản thử: kiem, duyet, nhan, nhan lại, xem nói 0/2 mốc xong và đích 20 phút; đúng một worktree và một nhánh', (t) => {
  const s = setup(t);
  assert.equal(lan(['kiem', s.dir]).code, 0);
  assert.equal(lan(['duyet', s.dir, '--gio', String(T0)]).code, 0);
  assert.equal(lan(['nhan', s.dir, '--checkout-chinh', s.main, '--gio', String(T0 + 1)]).code, 0);
  assert.equal(lan(['nhan', s.dir, '--checkout-chinh', s.main, '--gio', String(T0 + 2)]).code, 0);
  const r = lan(['xem', s.dir, '--gio', String(T0 + 3)]);
  assert.equal(r.code, 0);
  assert.match(r.out, /0\/2 mốc xong|Mốc xong: 0\/2/);
  assert.match(r.out, /Đích: 20 phút/);
  assert.equal(branches(s).split('\n').length, 1);
  assert.equal(git(s.main, 'worktree', 'list').split('\n').length, 2);
});

test('dòng "Công cụ:" của cả hai lời giao: gọi đúng thứ tự dòng đó chỉ với xem thì thoát 0 và nói Mốc xong: 0/2', (t) => {
  const s = setup(t);
  lan(['duyet', s.dir, '--gio', String(T0)]);
  const r = json(['nhan', s.dir, '--checkout-chinh', s.main, '--gio', String(T0 + 1)]);
  assert.equal(r.code, 0, r.err + r.out);
  for (const file of [r.data.files.implementer, r.data.files.reviewer]) {
    const line = fs.readFileSync(file, 'utf8').split('\n').find((l) => l.startsWith('- Công cụ:'));
    assert.ok(line, 'có dòng Công cụ');
    const m = line.match(/node (\S+) (<[^>]+>) (<[^>]+>)/);
    assert.ok(m, `dòng Công cụ có dạng node <công cụ> <a> <b>: ${line}`);
    const args = [m[2], m[3]].map((p) => (p === '<lệnh-con>' ? 'xem' : p === '<thư mục tính năng>' ? s.dir : p));
    const run = lan([...args, '--gio', String(T0 + 3)]);
    assert.equal(run.code, 0, run.err + run.out);
    assert.doesNotMatch(run.err + run.out, /Lệnh-con không có/);
    assert.match(run.out, /Mốc xong: 0\/2/);
  }
});

// ---- Tiêu chí 5: trạng thái tính lại từ nhật ký; nhật ký hỏng bị báo; ghi cùng lúc không mất dòng

test('trang 4 mốc: duyệt 32400, hỏi 33000, trả lời 33600, xem 34080 cho 1080 giây đã dùng, 600 giây chờ, trong đích 1200', (t) => {
  const s = setup(t, { page: pageText(4) });
  assert.equal(lan(['duyet', s.dir, '--gio', '32400']).code, 0);
  assert.equal(lan(['hoi', s.dir, '--cau', 'Chọn A hay B?', '--gio', '33000']).code, 0);
  const waiting = json(['xem', s.dir, '--gio', '33300']);
  assert.equal(waiting.data.waiting, true);
  assert.equal(waiting.data.waitSeconds, 300, 'khoảng chờ còn mở tính tới giờ xem');
  assert.equal(lan(['tra-loi', s.dir, '--noi-dung', 'Chọn A', '--gio', '33600']).code, 0);
  const r = json(['xem', s.dir, '--gio', '34080']);
  assert.equal(r.code, 0);
  assert.equal(r.data.usedSeconds, 1080);
  assert.equal(r.data.waitSeconds, 600);
  assert.equal(r.data.targetSeconds, 1200);
  assert.equal(r.data.withinTarget, true);
  assert.equal(r.data.waiting, false);
});

test('duyệt 32400 rồi xem 33600 thì trong đích, xem 33660 thì vượt đích', (t) => {
  const s = setup(t, { page: pageText(4) });
  lan(['duyet', s.dir, '--gio', '32400']);
  assert.equal(json(['xem', s.dir, '--gio', '33600']).data.withinTarget, true);
  const late = json(['xem', s.dir, '--gio', '33660']);
  assert.equal(late.data.withinTarget, false);
  assert.match(late.out, /vượt đích/);
});

test('xem trạng thái chỉ từ nhật ký: mốc xong ghi trong nhật ký được tính, phần còn lại là các mốc khác', (t) => {
  const s = setup(t, { page: pageText(3) });
  lan(['duyet', s.dir, '--gio', String(T0)]);
  fs.appendFileSync(s.log, `${JSON.stringify({ gio: T0 + 60, loai: 'xong-moc', ma: 'M2' })}\n`);
  const r = json(['xem', s.dir, '--gio', String(T0 + 120)]);
  assert.deepEqual(r.data.milestones, { total: 3, done: ['M2'], rest: ['M1', 'M3'] });
});

test('xem khi chưa duyệt: thoát 1', (t) => {
  assert.equal(lan(['xem', setup(t).dir]).code, 1);
});

test('nhật ký có dòng hỏng: thoát 2 nêu số dòng, không bỏ qua và không ghi đè', (t) => {
  const s = setup(t);
  lan(['duyet', s.dir, '--gio', String(T0)]);
  fs.appendFileSync(s.log, 'khong phai json\n');
  fs.appendFileSync(s.log, `${JSON.stringify({ gio: T0 + 5, loai: 'xong-moc', ma: 'M1' })}\n`);
  const before = logText(s);
  for (const args of [['xem', s.dir], ['hoi', s.dir, '--cau', 'q'], ['duyet', s.dir], ['tra-loi', s.dir, '--noi-dung', 'a']]) {
    const r = lan([...args, '--gio', String(T0 + 10)]);
    assert.equal(r.code, 2, args[0]);
    assert.match(r.err, /dòng 2/);
  }
  assert.equal(logText(s), before);
});

test('dòng nhật ký thiếu "gio" hay "loai" cũng là dòng hỏng, nêu đúng số dòng', () => {
  assert.throws(() => parseLog('{"gio":1,"loai":"duyet"}\n{"gio":2}\n'), /dòng 2/);
  assert.throws(() => parseLog('{"gio":"1","loai":"x"}\n'), /dòng 1/);
  assert.equal(parseLog('{"gio":1,"loai":"x"}\n\n').length, 1);
});

test('20 tiến trình cùng nối một sự kiện: nhật ký có đủ 20 dòng đọc được', async (t) => {
  const s = setup(t);
  fs.writeFileSync(s.log, `${JSON.stringify({ gio: 1, loai: 'duyet', dauVanTay: 'x' })}\n`);
  const lib = pathToFileURL(path.join(PACKAGE_ROOT, 'lib', 'lan', 'trang-thai.mjs')).href;
  const code = `import { appendEvent } from ${JSON.stringify(lib)}; appendEvent(process.env.DIR, { gio: 100, loai: 'thu', n: Number(process.env.N), pad: 'x'.repeat(2000) });`;
  const run = (n) =>
    new Promise((resolve) => {
      const p = spawn(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, DIR: s.dir, N: String(n) }, stdio: 'ignore' });
      p.on('close', resolve);
    });
  const codes = await Promise.all(Array.from({ length: 20 }, (_, n) => run(n)));
  assert.deepEqual(codes, Array(20).fill(0));
  const events = parseLog(logText(s));
  assert.equal(events.length, 21);
  assert.deepEqual(events.filter((e) => e.loai === 'thu').map((e) => e.n).sort((a, b) => a - b), Array.from({ length: 20 }, (_, n) => n));
});

// ---- Ca hỏng: hỏi, trả lời, giờ

test('hoi khi đang chờ và tra-loi khi không chờ: thoát 1, không ghi gì', (t) => {
  const s = setup(t);
  lan(['duyet', s.dir, '--gio', String(T0)]);
  assert.equal(lan(['tra-loi', s.dir, '--noi-dung', 'a', '--gio', String(T0 + 1)]).code, 1);
  assert.equal(lan(['hoi', s.dir, '--cau', 'q1', '--gio', String(T0 + 2)]).code, 0);
  const before = logText(s);
  assert.equal(lan(['hoi', s.dir, '--cau', 'q2', '--gio', String(T0 + 3)]).code, 1);
  assert.equal(logText(s), before);
  assert.equal(lan(['tra-loi', s.dir, '--noi-dung', 'a', '--gio', String(T0 + 4)]).code, 0);
  const closed = logText(s);
  assert.equal(lan(['tra-loi', s.dir, '--noi-dung', 'b', '--gio', String(T0 + 5)]).code, 1);
  assert.equal(logText(s), closed);
});

test('hoi hay tra-loi thiếu nội dung: thoát 2', (t) => {
  const s = setup(t);
  lan(['duyet', s.dir, '--gio', String(T0)]);
  assert.equal(lan(['hoi', s.dir]).code, 2);
  assert.equal(lan(['tra-loi', s.dir]).code, 2);
});

test('giờ truyền vào sớm hơn sự kiện cuối: thoát 2, không ghi gì (hoi, duyet, nhan)', (t) => {
  const s = setup(t);
  lan(['duyet', s.dir, '--gio', String(T0 + 100)]);
  const before = logText(s);
  assert.equal(lan(['hoi', s.dir, '--cau', 'q', '--gio', String(T0)]).code, 2);
  fs.appendFileSync(s.page, '\nđổi\n');
  assert.equal(lan(['duyet', s.dir, '--gio', String(T0)]).code, 2);
  assert.equal(logText(s), before);
  fs.writeFileSync(s.page, pageText(2));
  assert.equal(lan(['nhan', s.dir, '--checkout-chinh', s.main, '--gio', String(T0)]).code, 2);
  assert.equal(branches(s), '', 'không tạo nhánh khi giờ sai');
  assert.equal(logText(s), before);
});

test('--gio không phải số nguyên: thoát 2', (t) => {
  const s = setup(t);
  assert.equal(lan(['duyet', s.dir, '--gio', 'abc']).code, 2);
  assert.equal(logText(s), null);
});

// ---- Danh sách lệnh-con của cả lô

test('lệnh của nhóm chưa có tệp thoát 2 và nói chưa có trong bản này; lệnh lạ thoát 2', (t) => {
  const s = setup(t);
  const missing = [['xong-moc', 'lenh-chay'], ['cho', 'lenh-chay'], ['ghi-review', 'lenh-chay'], ['kiem-day-du', 'lenh-chay'], ['xong', 'lenh-chay'], ['ghi-loi', 'lenh-thu'], ['bang-thu', 'lenh-thu']].filter(
    ([, group]) => !fs.existsSync(path.join(PACKAGE_ROOT, 'lib', 'lan', `${group}.mjs`)),
  );
  for (const [name] of missing) {
    const r = lan([name, s.dir]);
    assert.equal(r.code, 2, name);
    assert.match(r.err, new RegExp(`Lệnh ${name} chưa có trong bản này`));
  }
  const unknown = lan(['khong-co', s.dir]);
  assert.equal(unknown.code, 2);
  assert.match(unknown.err, /không có/);
});

// ---- xem: phát hiện chưa xử lý tính cùng cách với xong-moc
const review = (gio, moc, ketLuan, phatHien = '') => `${JSON.stringify({ gio, loai: 'review', moc, commit: 'abcdef1234567', ketLuan, phatHien })}\n`;

test('xem: lượt đọc trượt M1 chưa có lượt đọc đạt thì in 1 kèm dòng phát hiện; thêm lượt đọc đạt thì in 0', (t) => {
  const s = setup(t);
  lan(['duyet', s.dir, '--gio', String(T0)]);
  fs.appendFileSync(s.log, `${JSON.stringify({ gio: T0 + 10, loai: 'xong-moc', ma: 'M1', commit: 'abcdef1234567' })}\n`);
  fs.appendFileSync(s.log, review(T0 + 20, 'M1', 'truot', 'thiếu kiểm đầu vào rỗng'));
  const r = json(['xem', s.dir, '--gio', String(T0 + 30)]);
  assert.match(r.data.text, /^Phát hiện chưa xử lý: 1$/m);
  assert.match(r.data.text, /- \[M1 @abcdef1\] thiếu kiểm đầu vào rỗng/);
  assert.equal(r.data.findingsOpen, 1);
  fs.appendFileSync(s.log, review(T0 + 40, 'M1', 'dat'));
  const after = json(['xem', s.dir, '--gio', String(T0 + 50)]);
  assert.match(after.data.text, /^Phát hiện chưa xử lý: 0$/m);
  assert.equal(after.data.findingsOpen, 0);
});

test('xem: làn chưa có lượt đọc nào thì in 0', (t) => {
  const s = setup(t);
  lan(['duyet', s.dir, '--gio', String(T0)]);
  const r = json(['xem', s.dir, '--gio', String(T0 + 5)]);
  assert.match(r.data.text, /^Phát hiện chưa xử lý: 0$/m);
  assert.equal(r.data.findingsOpen, 0);
});
