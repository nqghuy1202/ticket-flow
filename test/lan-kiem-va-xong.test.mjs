// Công cụ `tf-lan` (ticket 02): kiem-day-du và xong. Chạy CLI thật trên repo git tạm, giờ truyền bằng --gio.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildCommands } from '../lib/lan/kiem.mjs';
import { failedCommits, isStopped, missingForDone, openFindings } from '../lib/lan/dieu-kien.mjs';
import { commitIn, ghiReview, git, lan, logEvents, logText, setupLane, T0, xongMoc } from './ho-tro-lan.mjs';

const OK_CMD = 'node -e "process.exit(0)"';
const RED_CMD = 'node -e "process.exit(3)"';
const kinds = (s, loai) => logEvents(s).filter((e) => e.loai === loai);
const kiem = (s, gio, extra = []) => lan(['kiem-day-du', s.dir, '--thu-muc-khoa', s.locks, '--cho-toi-da', '5', '--gio', String(gio), ...extra]);
const xong = (s, gio) => lan(['xong', s.dir, '--gio', String(gio)]);

/** Làn 1 mốc đã báo xong ở một commit; trả commit đó. */
function laneWithMilestone(t, config) {
  const s = setupLane(t, { count: 1, config });
  s.c1 = commitIn(s);
  assert.equal(xongMoc(s, 'M1', T0 + 10).code, 0);
  return s;
}

// ---- Tiêu chí 4: lượt kiểm chạy đủ danh sách lệnh, giữ chỗ hàng đợi, gắn kết quả với commit, không bao giờ ghi xanh khi có lệnh lỗi

test('buildCommands: fullCheckCommands, trống thì testCommand, cộng hookChecks chưa có, bỏ trùng', () => {
  assert.deepEqual(buildCommands({ fullCheckCommands: ['npm run lint', 'npm test'], testCommand: 'npm t', repo: { hookChecks: ['npm test', 'npm run tsc'] } }), ['npm run lint', 'npm test', 'npm run tsc']);
  assert.deepEqual(buildCommands({ fullCheckCommands: [], testCommand: 'npm test', repo: { hookChecks: ['npm test', 'npm run lint'] } }), ['npm test', 'npm run lint']);
  assert.deepEqual(buildCommands({ fullCheckCommands: [], testCommand: '', repo: { hookChecks: [] } }), []);
});

test('kiem-day-du: chạy đủ mọi lệnh (test và hook) trong worktree, ghi kết quả xanh gắn với commit hiện tại', (t) => {
  const s = laneWithMilestone(t, { testCommand: 'node -e "process.exit(0);"', repo: { hookChecks: [OK_CMD] } });
  const r = kiem(s, T0 + 20);
  assert.equal(r.code, 0, r.out);
  const ev = kinds(s, 'kiem');
  assert.equal(ev.length, 1);
  assert.equal(ev[0].commit, s.c1);
  assert.equal(ev[0].ketQua, 'xanh');
  assert.equal(ev[0].lenh.length, 2);
  assert.ok(ev[0].lenh.every((l) => l.ketQua === 'xanh' && fs.existsSync(l.nhatKy)));
});

test('kiem-day-du: lệnh chạy trong worktree của làn và giữ chỗ hàng đợi trong lúc chạy, trả chỗ sau đó', (t) => {
  const s = setupLane(t, { count: 1 });
  const script = path.join(s.base, 'kiem-cho.cjs');
  fs.writeFileSync(script, "process.exit(process.cwd() === process.argv[2] && process.getBuiltinModule('node:fs').existsSync(process.argv[3]) ? 0 : 9);\n");
  fs.writeFileSync(path.join(s.main, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', testCommand: '', fullCheckCommands: [`node ${script} ${s.worktree} ${path.join(s.locks, 'cho-0')}`] }));
  // cấu hình được đọc từ checkout chính
  s.c1 = commitIn(s);
  assert.equal(xongMoc(s, 'M1', T0 + 10).code, 0);
  const r = kiem(s, T0 + 20);
  assert.equal(r.code, 0, r.out);
  assert.equal(fs.existsSync(path.join(s.locks, 'cho-0')), false);
});

test('kiem-day-du: chỗ hàng đợi đang bị giữ thì chờ hết hạn thoát 75, không chạy lệnh và không ghi kết quả', (t) => {
  const s = laneWithMilestone(t, { fullCheckCommands: [OK_CMD] });
  fs.mkdirSync(s.locks, { recursive: true });
  fs.writeFileSync(path.join(s.locks, 'cho-0'), `${process.pid}\n`);
  const r = lan(['kiem-day-du', s.dir, '--thu-muc-khoa', s.locks, '--cho-toi-da', '1', '--gio', String(T0 + 20)]);
  assert.equal(r.code, 75);
  assert.equal(kinds(s, 'kiem').length, 0);
});

test('kiem-day-du: lệnh không tồn tại và lệnh có nháy không đóng ghi đỏ, nêu tên lệnh, không bao giờ xanh', (t) => {
  for (const [name, cmd, reason] of [
    ['không tồn tại', 'lenh-khong-ton-tai-xyz --flag', /không chạy được/],
    ['nháy không đóng', 'node -e "process.exit(0)', /nháy không đóng/],
  ]) {
    const s = laneWithMilestone(t, { fullCheckCommands: [cmd] });
    const r = kiem(s, T0 + 20);
    assert.equal(r.code, 1, name);
    assert.match(r.out, new RegExp(cmd.split(' ')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), name);
    assert.match(r.out, reason, name);
    assert.deepEqual(kinds(s, 'kiem').map((e) => e.ketQua), ['do'], name);
    const done = xong(s, T0 + 30);
    assert.equal(done.code, 1, name);
    assert.equal(kinds(s, 'xong').length, 0);
  }
});

test('kiem-day-du: lệnh chạy bằng danh sách tham số, không qua shell (phần sau dấu ; không chạy như lệnh)', (t) => {
  const s = setupLane(t, { count: 1 });
  const marker = path.join(s.base, 'da-chay.txt');
  fs.writeFileSync(path.join(s.main, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', testCommand: '', fullCheckCommands: [`node -e "process.exit(0)" ; touch ${marker}`] }));
  s.c1 = commitIn(s);
  assert.equal(xongMoc(s, 'M1', T0 + 10).code, 0);
  const r = kiem(s, T0 + 20);
  assert.equal(r.code, 0, r.out);
  assert.equal(fs.existsSync(marker), false, 'touch không được chạy như lệnh shell');
});

test('kiem-day-du: lệnh thoát khác 0 thì ghi đỏ, nêu mã thoát và tên lệnh', (t) => {
  const s = laneWithMilestone(t, { fullCheckCommands: [RED_CMD] });
  const r = kiem(s, T0 + 20);
  assert.equal(r.code, 1);
  assert.match(r.out, /đỏ: node -e "process\.exit\(3\)" \(mã thoát 3\)/);
  const ev = kinds(s, 'kiem')[0];
  assert.equal(ev.ketQua, 'do');
  assert.equal(ev.lenh[0].ma, 3);
});

test('kiem-day-du: repo không có lệnh kiểm nào thoát 1 nói không có gì để kiểm, không ghi; xong không coi là xanh', (t) => {
  const s = laneWithMilestone(t, {});
  const r = kiem(s, T0 + 20);
  assert.equal(r.code, 1);
  assert.match(r.out, /không có gì để kiểm/);
  assert.equal(kinds(s, 'kiem').length, 0);
  assert.equal(ghiReview(s, 'cuoi', s.c1, 'dat', T0 + 25).code, 0);
  const done = xong(s, T0 + 30);
  assert.equal(done.code, 1);
  assert.match(done.out, /chưa có lượt kiểm đầy đủ/);
});

test('kiem-day-du: chạy lần lượt dừng ở lệnh đỏ đầu tiên và báo một lệnh; chạy cùng lúc (laneParallelChecks) báo cả hai lệnh đỏ', (t) => {
  const red1 = 'node -e "process.exit(4)"';
  const red2 = 'node -e "process.exit(5)"';
  const seq = laneWithMilestone(t, { fullCheckCommands: [red1, red2] });
  const a = kiem(seq, T0 + 20);
  assert.equal(a.code, 1);
  assert.equal(kinds(seq, 'kiem')[0].lenh.length, 1);
  assert.match(a.out, /mã thoát 4/);
  assert.doesNotMatch(a.out, /mã thoát 5/);
  assert.match(a.out, /Chưa chạy \(dừng ở lệnh đỏ đầu tiên\): node -e "process\.exit\(5\)"/);

  const par = laneWithMilestone(t, { fullCheckCommands: [red1, red2], laneParallelChecks: true });
  const b = kiem(par, T0 + 20);
  assert.equal(b.code, 1);
  assert.equal(kinds(par, 'kiem')[0].lenh.length, 2);
  assert.match(b.out, /mã thoát 4/);
  assert.match(b.out, /mã thoát 5/);
});

test('kiem-day-du: có commit mới trong lúc kiểm thì kết quả không có hiệu lực, không ghi, nêu lý do', (t) => {
  const s = setupLane(t, { count: 1 });
  fs.writeFileSync(path.join(s.main, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', testCommand: '', fullCheckCommands: ['git commit --allow-empty -q -m trong-luc-kiem'] }));
  s.c1 = commitIn(s);
  assert.equal(xongMoc(s, 'M1', T0 + 10).code, 0);
  const r = kiem(s, T0 + 20);
  assert.equal(r.code, 1);
  assert.match(r.out, /không có hiệu lực: có commit mới trong lúc kiểm/);
  assert.equal(kinds(s, 'kiem').length, 0);
});

test('kiem-day-du: worktree bẩn trong lúc kiểm thì kết quả không có hiệu lực, không ghi; bẩn từ trước thì từ chối', (t) => {
  const s = setupLane(t, { count: 1 });
  const dirtier = path.join(s.base, 'lam-ban.mjs');
  fs.writeFileSync(dirtier, "import { writeFileSync } from 'node:fs';\nwriteFileSync('rac.txt', '1');\n");
  fs.writeFileSync(path.join(s.main, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', testCommand: '', fullCheckCommands: [`node ${dirtier}`] }));
  s.c1 = commitIn(s);
  assert.equal(xongMoc(s, 'M1', T0 + 10).code, 0);
  const r = kiem(s, T0 + 20);
  assert.equal(r.code, 1);
  assert.match(r.out, /không có hiệu lực: worktree thành 1 tệp thay đổi/);
  assert.equal(kinds(s, 'kiem').length, 0);
  const again = kiem(s, T0 + 30);
  assert.equal(again.code, 1);
  assert.match(again.out, /worktree còn 1 tệp thay đổi chưa commit/);
});

// ---- Tiêu chí 5: làn chỉ xong khi đủ bốn điều kiện trên cùng commit; commit mới làm mất hiệu lực kết quả cũ

test('xong: thiếu mọi điều kiện thì nêu hết một lần, thoát 1, không ghi', (t) => {
  const s = setupLane(t, { count: 2, config: { fullCheckCommands: [OK_CMD] } });
  commitIn(s);
  assert.equal(xongMoc(s, 'M1', T0 + 10).code, 0);
  fs.writeFileSync(path.join(s.worktree, 'chua.txt'), 'x');
  const r = xong(s, T0 + 20);
  assert.equal(r.code, 1);
  assert.match(r.out, /còn thiếu 4 điều/);
  assert.match(r.out, /mốc chưa xong: M2/);
  assert.match(r.out, /worktree còn 1 tệp thay đổi chưa commit/);
  assert.match(r.out, /chưa có lượt kiểm đầy đủ/);
  assert.match(r.out, /chưa có kết luận cuối đạt/);
  assert.equal(kinds(s, 'xong').length, 0);
});

test('kịch bản: hai mốc, review trượt rồi đạt, kiểm xanh, kết luận cuối đạt thì xong kèm số phút, đạt đích', (t) => {
  const s = setupLane(t, { count: 2, sensitive: [], config: { fullCheckCommands: [OK_CMD] } });
  const c1 = commitIn(s);
  assert.equal(xongMoc(s, 'M1', T0 + 60).code, 0);
  assert.equal(ghiReview(s, 'M1', c1, 'truot', T0 + 90, 'Thiếu ca rỗng.\n').code, 0);
  const c2 = commitIn(s, 'sua');
  const m2 = xongMoc(s, 'M2', T0 + 200);
  assert.equal(m2.code, 0);
  assert.match(m2.out, /Thiếu ca rỗng\./);
  assert.equal(xong(s, T0 + 210).code, 1);
  assert.equal(kiem(s, T0 + 220).code, 0);
  assert.equal(ghiReview(s, 'M1', c1, 'dat', T0 + 230).code, 0);
  assert.equal(ghiReview(s, 'cuoi', c2, 'dat', T0 + 240).code, 0);
  const done = xong(s, T0 + 600);
  assert.equal(done.code, 0, done.out);
  assert.match(done.out, /Làn xong ở commit [0-9a-f]{7}: 10 phút/);
  assert.match(done.out, /đạt đích 20 phút/);
  assert.equal(kinds(s, 'xong').length, 1);
  assert.equal(kinds(s, 'xong')[0].commit, c2);
});

test('xong: kiểm xanh và review đạt ở commit A rồi thêm commit B thì từ chối, nêu cần kiểm lại và review lại', (t) => {
  const s = setupLane(t, { count: 1, config: { fullCheckCommands: [OK_CMD] } });
  const a = commitIn(s);
  assert.equal(xongMoc(s, 'M1', T0 + 10).code, 0);
  assert.equal(kiem(s, T0 + 20).code, 0);
  assert.equal(ghiReview(s, 'cuoi', a, 'dat', T0 + 30).code, 0);
  const b = commitIn(s, 'them');
  const r = xong(s, T0 + 40);
  assert.equal(r.code, 1);
  assert.match(r.out, new RegExp(`commit ${b.slice(0, 7)}`));
  assert.match(r.out, /cần kiểm lại/);
  assert.match(r.out, /cần review lại/);
  assert.equal(kinds(s, 'xong').length, 0);
  // kiểm và review lại trên B thì xong
  assert.equal(kiem(s, T0 + 50).code, 0);
  assert.equal(ghiReview(s, 'cuoi', b, 'dat', T0 + 60).code, 0);
  assert.equal(xong(s, T0 + 70).code, 0);
});

test('xong: kết luận cuối trượt hoặc lượt kiểm đỏ trên commit hiện tại thì từ chối; worktree bẩn cũng từ chối', (t) => {
  const s = setupLane(t, { count: 1, config: { fullCheckCommands: [OK_CMD] } });
  const a = commitIn(s);
  assert.equal(xongMoc(s, 'M1', T0 + 10).code, 0);
  assert.equal(kiem(s, T0 + 20).code, 0);
  assert.equal(ghiReview(s, 'cuoi', a, 'truot', T0 + 30, 'Hỏng luồng chính.\n').code, 0);
  const r = xong(s, T0 + 40);
  assert.equal(r.code, 1);
  assert.match(r.out, /kết luận cuối trên commit [0-9a-f]{7} trượt/);
  assert.equal(ghiReview(s, 'cuoi', a, 'dat', T0 + 50).code, 0);
  fs.writeFileSync(path.join(s.worktree, 'bẩn.txt'), 'x');
  assert.match(xong(s, T0 + 60).out, /worktree còn 1 tệp/);
  fs.rmSync(path.join(s.worktree, 'bẩn.txt'));
  assert.equal(xong(s, T0 + 70).code, 0);
});

test('xong: gọi lại sau khi đã xong không ghi lần hai', (t) => {
  const s = setupLane(t, { count: 1, config: { fullCheckCommands: [OK_CMD] } });
  const a = commitIn(s);
  assert.equal(xongMoc(s, 'M1', T0 + 10).code, 0);
  assert.equal(kiem(s, T0 + 20).code, 0);
  assert.equal(ghiReview(s, 'cuoi', a, 'dat', T0 + 30).code, 0);
  assert.equal(xong(s, T0 + 40).code, 0);
  const before = logText(s);
  assert.equal(xong(s, T0 + 50).code, 0);
  assert.equal(logText(s), before);
});

// ---- Tiêu chí 6: vượt giới hạn lần sửa thì làn dừng và bảo hỏi người dùng

test('giới hạn 2 lần sửa, ba commit liên tiếp kiểm đỏ: sau commit thứ ba làn dừng, kiem-day-du và xong từ chối và bảo hỏi người dùng', (t) => {
  const s = setupLane(t, { count: 1, config: { fullCheckCommands: [RED_CMD], maxFixAttempts: 2 } });
  commitIn(s);
  assert.equal(xongMoc(s, 'M1', T0 + 10).code, 0);
  const first = kiem(s, T0 + 20);
  assert.equal(first.code, 1);
  assert.doesNotMatch(first.out, /Làn dừng/);
  commitIn(s);
  const second = kiem(s, T0 + 30);
  assert.doesNotMatch(second.out, /Làn dừng/);
  commitIn(s);
  const third = kiem(s, T0 + 40);
  assert.equal(third.code, 1);
  assert.match(third.out, /Làn dừng: đã trượt 3 lần, vượt giới hạn 2/);
  assert.match(third.out, /Hỏi người dùng/);
  const logBefore = logText(s);
  const fourth = kiem(s, T0 + 50);
  assert.equal(fourth.code, 1);
  assert.match(fourth.out, /Làn dừng/);
  const blocked = xong(s, T0 + 60);
  assert.equal(blocked.code, 1);
  assert.match(blocked.out, /Hỏi người dùng/);
  assert.equal(logText(s), logBefore);
});

test('lần trượt: một commit vừa kiểm đỏ vừa kết luận cuối trượt chỉ tính một lần; kết luận cuối trượt cũng làm làn dừng khi vượt giới hạn', (t) => {
  const events = [
    { gio: 1, loai: 'kiem', commit: 'aaa', ketQua: 'do' },
    { gio: 2, loai: 'review', moc: 'cuoi', commit: 'aaa', ketLuan: 'truot', phatHien: 'x' },
    { gio: 3, loai: 'kiem', commit: 'aaa', ketQua: 'do' },
    { gio: 4, loai: 'kiem', commit: 'bbb', ketQua: 'xanh' },
    { gio: 5, loai: 'review', moc: 'cuoi', commit: 'bbb', ketLuan: 'truot', phatHien: 'y' },
  ];
  assert.deepEqual(failedCommits(events), ['aaa', 'bbb']);
  assert.equal(isStopped(events, 2), false);
  assert.equal(isStopped(events, 1), true);
  assert.equal(isStopped(events, 0), true);
  // ghi-review trượt kết luận cuối ở lượt thứ ba thì làn dừng (qua CLI)
  const s = setupLane(t, { count: 1, config: { fullCheckCommands: [OK_CMD], maxFixAttempts: 1 } });
  const a = commitIn(s);
  assert.equal(xongMoc(s, 'M1', T0 + 10).code, 0);
  assert.equal(ghiReview(s, 'cuoi', a, 'truot', T0 + 20, 'Sai.\n').code, 0);
  const b = commitIn(s);
  const r = ghiReview(s, 'cuoi', b, 'truot', T0 + 30, 'Vẫn sai.\n');
  assert.match(r.out, /Làn dừng/);
  assert.equal(kiem(s, T0 + 40).code, 1);
});

test('missingForDone và openFindings: phát hiện đã xử lý khi có lượt đọc đạt sau đó của mốc ấy hoặc kết luận cuối đạt', () => {
  const t = (moc, ketLuan, idx) => ({ gio: idx, loai: 'review', moc, commit: 'c', ketLuan, phatHien: ketLuan === 'truot' ? `lỗi ${moc}` : '' });
  assert.equal(openFindings([t('M1', 'truot', 1)]).length, 1);
  assert.equal(openFindings([t('M1', 'truot', 1), t('M2', 'dat', 2)]).length, 1);
  assert.equal(openFindings([t('M1', 'truot', 1), t('M1', 'dat', 2)]).length, 0);
  assert.equal(openFindings([t('M1', 'truot', 1), t('M2', 'truot', 2), t('cuoi', 'dat', 3)]).length, 0);
  assert.equal(openFindings([t('M1', 'dat', 1), t('M1', 'truot', 2)]).length, 1);
  assert.deepEqual(missingForDone({ events: [], codes: ['M1'], head: 'abcdef1234', dirtyCount: 0 }).length, 3);
});

test('đầu vào: lệnh không nhận mã mốc hay commit ngoài mẫu và không chạy git với chúng (git trong worktree không đổi)', (t) => {
  const s = laneWithMilestone(t, { fullCheckCommands: [OK_CMD] });
  const head = git(s.worktree, 'rev-parse', 'HEAD');
  const bad = lan(['ghi-review', s.dir, '--moc', 'M1', '--commit', '--all', '--ket-luan', 'dat']);
  assert.equal(bad.code, 2);
  const bad2 = lan(['ghi-review', s.dir, '--moc', 'M1', '--commit', '$(touch pwned)', '--ket-luan', 'dat']);
  assert.equal(bad2.code, 2);
  assert.equal(fs.existsSync(path.join(s.worktree, 'pwned')), false);
  assert.equal(git(s.worktree, 'rev-parse', 'HEAD'), head);
});
