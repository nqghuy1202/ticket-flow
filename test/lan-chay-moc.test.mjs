// Công cụ `tf-lan` (ticket 02): xong-moc, cho, ghi-review. Chạy CLI thật trên repo git tạm, giờ truyền bằng --gio.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { commitIn, ghiReview, git, lan, lanAsync, logEvents, logText, setupLane, T0, xongMoc } from './ho-tro-lan.mjs';

const kinds = (s, loai) => logEvents(s).filter((e) => e.loai === loai);

// ---- Tiêu chí 1: báo xong mốc đúng điều kiện thì ghi một lần; mọi ca sai bị từ chối mà không ghi

test('xong-moc: chưa có commit mới thoát 1, không ghi sự kiện', (t) => {
  const s = setupLane(t);
  const before = logText(s);
  const r = xongMoc(s, 'M1', T0 + 10);
  assert.equal(r.code, 1);
  assert.match(r.out, /chưa có commit mới/);
  assert.equal(logText(s), before);
});

test('xong-moc: còn thay đổi chưa commit (tệp mới và tệp sửa) thoát 1, nêu lý do, không ghi', (t) => {
  const s = setupLane(t);
  commitIn(s);
  fs.writeFileSync(path.join(s.worktree, 'chua-commit.txt'), 'x\n');
  const before = logText(s);
  const r = xongMoc(s, 'M1', T0 + 10);
  assert.equal(r.code, 1);
  assert.match(r.out, /1 tệp thay đổi chưa commit/);
  assert.equal(logText(s), before);
});

test('xong-moc: sai thứ tự thoát 1 và nêu mốc cần báo; mã không có trên trang thoát 1', (t) => {
  const s = setupLane(t, { count: 3 });
  commitIn(s);
  const before = logText(s);
  const skip = xongMoc(s, 'M2', T0 + 10);
  assert.equal(skip.code, 1);
  assert.match(skip.out, /sai thứ tự, mốc cần báo tiếp theo là M1/);
  const unknown = xongMoc(s, 'M9', T0 + 10);
  assert.equal(unknown.code, 1);
  assert.match(unknown.out, /không có mốc này/);
  assert.equal(logText(s), before);
});

test('xong-moc: mã mốc sai mẫu (chèn lệnh) thoát 2 trước khi đụng git, không ghi', (t) => {
  const s = setupLane(t);
  commitIn(s);
  const before = logText(s);
  for (const bad of ['M1;touch x', '--upload-pack=x', 'm1', 'M1 M2']) {
    const r = lan(['xong-moc', s.dir, '--moc', bad, '--gio', String(T0 + 10)]);
    assert.equal(r.code, 2, bad);
  }
  assert.equal(logText(s), before);
});

test('xong-moc: trang đổi sau duyệt thoát 1, bảo duyệt lại, không ghi', (t) => {
  const s = setupLane(t);
  commitIn(s);
  fs.appendFileSync(s.page, '\nĐổi sau duyệt.\n');
  const before = logText(s);
  const r = xongMoc(s, 'M1', T0 + 10);
  assert.equal(r.code, 1);
  assert.match(r.out, /trang đã đổi sau khi duyệt/);
  assert.equal(logText(s), before);
});

test('xong-moc: đúng điều kiện ghi một sự kiện kèm commit; báo lặp ở đúng commit đó không ghi lần hai và in lại phát hiện còn mở', (t) => {
  const s = setupLane(t, { count: 3 });
  const c1 = commitIn(s);
  const first = xongMoc(s, 'M1', T0 + 10);
  assert.equal(first.code, 0);
  assert.match(first.out, /Đã ghi mốc M1/);
  assert.deepEqual(kinds(s, 'xong-moc').map((e) => [e.ma, e.commit]), [['M1', c1]]);

  // reviewer trượt mốc M1 (mốc không nhạy cảm nên agent đã đi tiếp được); phát hiện in ở lần báo mốc sau
  assert.equal(ghiReview(s, 'M1', c1, 'truot', T0 + 20, 'Thiếu kiểm đầu vào rỗng.\n').code, 0);
  const c2 = commitIn(s);
  const second = xongMoc(s, 'M2', T0 + 30);
  assert.equal(second.code, 0);
  assert.match(second.out, /Phát hiện review chưa xử lý \(1\)/);
  assert.match(second.out, /\[M1 @[0-9a-f]{7}\] Thiếu kiểm đầu vào rỗng\./);

  const before = logText(s);
  const again = xongMoc(s, 'M2', T0 + 40);
  assert.equal(again.code, 0);
  assert.match(again.out, /không ghi lần hai/);
  assert.match(again.out, /Thiếu kiểm đầu vào rỗng\./);
  assert.equal(logText(s), before);
  assert.deepEqual(kinds(s, 'xong-moc').map((e) => e.commit), [c1, c2]);
});

test('xong-moc: ghi mốc cuối thì ghi thêm sự kiện xong hết mốc đúng một lần', (t) => {
  const s = setupLane(t, { count: 2 });
  commitIn(s);
  assert.equal(xongMoc(s, 'M1', T0 + 10).code, 0);
  assert.equal(kinds(s, 'het-moc').length, 0);
  commitIn(s);
  assert.equal(xongMoc(s, 'M2', T0 + 20).code, 0);
  assert.equal(xongMoc(s, 'M2', T0 + 30).code, 0);
  assert.equal(kinds(s, 'het-moc').length, 1);
});

// ---- Ca hỏng của ghi-review: không ghi

test('ghi-review: lượt trượt không có tệp phát hiện, tệp không có, tệp rỗng thoát 1 và không ghi', (t) => {
  const s = setupLane(t);
  const c1 = commitIn(s);
  assert.equal(xongMoc(s, 'M1', T0 + 10).code, 0);
  const before = logText(s);
  const base = ['ghi-review', s.dir, '--moc', 'M1', '--commit', c1, '--ket-luan', 'truot', '--gio', String(T0 + 20)];
  const none = lan(base);
  assert.equal(none.code, 1);
  assert.match(none.out, /phải có --phat-hien/);
  const missing = lan([...base, '--phat-hien', path.join(s.base, 'khong-co.txt')]);
  assert.equal(missing.code, 1);
  fs.writeFileSync(path.join(s.base, 'rong.txt'), ' \n\n');
  const empty = lan([...base, '--phat-hien', path.join(s.base, 'rong.txt')]);
  assert.equal(empty.code, 1);
  assert.match(empty.out, /rỗng/);
  assert.equal(logText(s), before);
});

test('ghi-review: commit không thuộc nhánh làn (của nhánh đích, không có, sai mẫu) thoát và không ghi', (t) => {
  const s = setupLane(t);
  const c1 = commitIn(s);
  assert.equal(xongMoc(s, 'M1', T0 + 10).code, 0);
  const before = logText(s);
  const mainHead = git(s.main, 'rev-parse', 'main');
  const onMain = ghiReview(s, 'M1', mainHead, 'dat', T0 + 20);
  assert.equal(onMain.code, 1);
  assert.match(onMain.out, /đã có sẵn ở nhánh đích/);
  // commit chỉ có ở nhánh khác của repo, không nằm trong lịch sử của làn
  git(s.main, 'checkout', '-q', '-b', 'khac');
  fs.writeFileSync(path.join(s.main, 'b.txt'), 'b\n');
  git(s.main, 'add', 'b.txt');
  git(s.main, 'commit', '-q', '-m', 'khac');
  const other = git(s.main, 'rev-parse', 'HEAD');
  git(s.main, 'checkout', '-q', 'main');
  const foreign = ghiReview(s, 'M1', other, 'dat', T0 + 20);
  assert.equal(foreign.code, 1);
  assert.match(foreign.out, /không thuộc nhánh của làn/);
  assert.equal(ghiReview(s, 'M1', 'abcdef1', 'dat', T0 + 20).code, 1);
  assert.equal(ghiReview(s, 'M1', 'HEAD;ls', 'dat', T0 + 20).code, 2);
  assert.equal(ghiReview(s, 'M1', `${c1}`, 'tam-duoc', T0 + 20).code, 2);
  assert.equal(logText(s), before);
  // đúng commit thì ghi
  assert.equal(ghiReview(s, 'M1', c1, 'dat', T0 + 20).code, 0);
  assert.equal(kinds(s, 'review').length, 1);
});

test('ghi-review: mốc chưa báo xong thoát 1, không ghi', (t) => {
  const s = setupLane(t);
  const c1 = commitIn(s);
  const before = logText(s);
  const r = ghiReview(s, 'M1', c1, 'dat', T0 + 10);
  assert.equal(r.code, 1);
  assert.match(r.out, /chưa được báo xong/);
  assert.equal(logText(s), before);
});

// ---- Tiêu chí 2: mốc nhạy cảm chặn mốc sau cho tới khi có lượt đọc đạt

test('mốc nhạy cảm: hết hạn chờ thoát 75, mốc sau vẫn bị từ chối; ghi đọc đạt rồi gọi lại thì thoát 0, không ghi mốc lần hai', (t) => {
  const s = setupLane(t, { count: 2, sensitive: [1] });
  const c1 = commitIn(s);
  const first = xongMoc(s, 'M1', T0 + 10, ['--cho-toi-da', '0']);
  assert.equal(first.code, 75);
  assert.match(first.out, /chưa có kết luận review/);
  assert.equal(kinds(s, 'xong-moc').length, 1);

  commitIn(s);
  const blocked = xongMoc(s, 'M2', T0 + 20, ['--cho-toi-da', '0']);
  assert.equal(blocked.code, 1);
  assert.match(blocked.out, /mốc nhạy cảm M1 chưa có lượt đọc đạt/);
  assert.equal(kinds(s, 'xong-moc').length, 1);

  // M1 ở commit c1 nhưng HEAD đã là commit mới: báo lại M1 không có phát hiện trượt thì bị từ chối, nên review đúng c1 rồi đi tiếp
  assert.equal(ghiReview(s, 'M1', c1, 'dat', T0 + 30).code, 0);
  assert.equal(xongMoc(s, 'M2', T0 + 40).code, 0);
  assert.deepEqual(kinds(s, 'xong-moc').map((e) => e.ma), ['M1', 'M2']);
});

test('mốc nhạy cảm: gọi lại sau 75 ở đúng commit rồi có lượt đọc đạt thì thoát 0 và không ghi mốc lần hai', (t) => {
  const s = setupLane(t, { count: 2, sensitive: [1] });
  const c1 = commitIn(s);
  assert.equal(xongMoc(s, 'M1', T0 + 10, ['--cho-toi-da', '0']).code, 75);
  assert.equal(ghiReview(s, 'M1', c1, 'dat', T0 + 20).code, 0);
  const again = xongMoc(s, 'M1', T0 + 30, ['--cho-toi-da', '0']);
  assert.equal(again.code, 0);
  assert.match(again.out, /Review mốc M1: đạt/);
  assert.equal(kinds(s, 'xong-moc').length, 1);
});

test('mốc nhạy cảm: lệnh đang chờ thoát 0 ngay khi reviewer ghi đạt; trượt thì thoát 1 kèm phát hiện, sửa rồi báo lại ghi commit mới và chờ lượt đọc mới', async (t) => {
  const s = setupLane(t, { count: 2, sensitive: [1] });
  const c1 = commitIn(s);
  const waiting = lanAsync(['xong-moc', s.dir, '--moc', 'M1', '--cho-toi-da', '30', '--gio', String(T0 + 10)]);
  await new Promise((resolve) => setTimeout(resolve, 1200));
  assert.equal(ghiReview(s, 'M1', c1, 'truot', T0 + 20, 'Quyền chưa kiểm ở đường dẫn xoá.\n').code, 0);
  const failed = await waiting;
  assert.equal(failed.code, 1);
  assert.match(failed.out, /Review mốc M1: trượt/);
  assert.match(failed.out, /Quyền chưa kiểm ở đường dẫn xoá\./);

  // báo lại khi chưa có commit mới: từ chối
  assert.equal(xongMoc(s, 'M1', T0 + 25, ['--cho-toi-da', '0']).code, 1);
  const c1b = commitIn(s, 'sua-quyen');
  const waiting2 = lanAsync(['xong-moc', s.dir, '--moc', 'M1', '--cho-toi-da', '30', '--gio', String(T0 + 30)]);
  await new Promise((resolve) => setTimeout(resolve, 1200));
  assert.equal(ghiReview(s, 'M1', c1b, 'dat', T0 + 40).code, 0);
  const passed = await waiting2;
  assert.equal(passed.code, 0);
  assert.deepEqual(kinds(s, 'xong-moc').map((e) => [e.ma, e.commit]), [['M1', c1], ['M1', c1b]]);
  // phát hiện đã xử lý nhờ lượt đọc đạt sau đó: mốc sau không còn thấy phát hiện cũ
  commitIn(s);
  const next = xongMoc(s, 'M2', T0 + 50);
  assert.equal(next.code, 0);
  assert.match(next.out, /Phát hiện review chưa xử lý: 0/);
});

// ---- Tiêu chí 3: lệnh chờ trả đúng sự kiện kế tiếp, chỉ báo chạm đích một lần (ví dụ đã chốt)

function seqOf(r) {
  return JSON.parse(r.out).soThuTu;
}
const cho = (s, sau, gio, extra = []) => lan(['cho', s.dir, '--sau', String(sau), '--gio', String(gio), '--cho-toi-da', '0', '--json', ...extra]);

test('ví dụ đã chốt: 4 mốc, đích 20 phút, phút 20 mới xong 3 mốc: báo chạm đích một lần (3 xong, 1 còn lại), lần sau không báo lại', (t) => {
  const s = setupLane(t, { count: 4 });
  for (const [i, code] of ['M1', 'M2', 'M3'].entries()) {
    commitIn(s);
    assert.equal(xongMoc(s, code, T0 + 100 * (i + 1)).code, 0);
  }
  // đọc lần lượt ba sự kiện xong mốc
  let seq = 0;
  for (const code of ['M1', 'M2', 'M3']) {
    const r = cho(s, seq, T0 + 1200);
    assert.equal(r.code, 0);
    assert.equal(JSON.parse(r.out).suKien.ma, code);
    seq = seqOf(r);
  }
  const hit = cho(s, seq, T0 + 1200);
  assert.equal(hit.code, 0);
  const data = JSON.parse(hit.out);
  assert.equal(data.suKien.loai, 'cham-dich');
  assert.deepEqual(data.suKien.xong, ['M1', 'M2', 'M3']);
  assert.deepEqual(data.suKien.conLai, ['M4']);
  assert.match(data.text, /3 mốc xong \(M1, M2, M3\), 1 mốc còn lại \(M4\)/);
  assert.equal(kinds(s, 'cham-dich').length, 1);

  const again = cho(s, data.soThuTu, T0 + 1300);
  assert.equal(again.code, 75);
  assert.equal(kinds(s, 'cham-dich').length, 1);
  // gọi lại từ số thứ tự cũ (phiên bị ngắt) vẫn thấy sự kiện đã ghi, không ghi thêm
  const replay = cho(s, seq, T0 + 1300);
  assert.equal(JSON.parse(replay.out).suKien.loai, 'cham-dich');
  assert.equal(kinds(s, 'cham-dich').length, 1);
});

test('cho: chưa tới đích và chưa có sự kiện thì thoát 75 không ghi gì; tới đích rồi thì thời gian chờ người dùng được trừ ra', (t) => {
  const s = setupLane(t, { count: 4 });
  const before = logText(s);
  assert.equal(cho(s, 0, T0 + 1199).code, 75);
  assert.equal(logText(s), before);
  assert.equal(lan(['hoi', s.dir, '--cau', 'chọn cách nào?', '--gio', String(T0 + 100)]).code, 0);
  const asked = cho(s, 0, T0 + 150);
  assert.equal(JSON.parse(asked.out).suKien.loai, 'hoi');
  assert.equal(lan(['tra-loi', s.dir, '--noi-dung', 'cách A', '--gio', String(T0 + 700)]).code, 0);
  // 1300 giây trôi qua nhưng 600 giây là chờ người dùng: mới dùng 700, chưa tới đích
  assert.equal(cho(s, JSON.parse(asked.out).soThuTu, T0 + 1300).code, 75);
  assert.equal(kinds(s, 'cham-dich').length, 0);
});

test('cho: trả lần lượt xong mốc, xong mốc, xong hết mốc đúng thứ tự', (t) => {
  const s = setupLane(t, { count: 2 });
  commitIn(s);
  assert.equal(xongMoc(s, 'M1', T0 + 10).code, 0);
  commitIn(s);
  assert.equal(xongMoc(s, 'M2', T0 + 20).code, 0);
  const order = [];
  let seq = 0;
  for (;;) {
    const r = cho(s, seq, T0 + 30);
    if (r.code !== 0) break;
    const d = JSON.parse(r.out);
    order.push(d.suKien.loai === 'xong-moc' ? d.suKien.ma : d.suKien.loai);
    seq = d.soThuTu;
  }
  assert.deepEqual(order, ['M1', 'M2', 'het-moc']);
});

test('phiên bị ngắt: gọi lại xong-moc và cho đọc đúng trạng thái từ nhật ký rồi đi tiếp', (t) => {
  const s = setupLane(t, { count: 3 });
  const c1 = commitIn(s);
  assert.equal(xongMoc(s, 'M1', T0 + 10).code, 0);
  // phiên khác (tiến trình mới) báo lặp: không ghi, nhận đúng mốc đã ghi
  const again = xongMoc(s, 'M1', T0 + 20);
  assert.equal(again.code, 0);
  assert.match(again.out, /không ghi lần hai/);
  commitIn(s);
  assert.equal(xongMoc(s, 'M2', T0 + 30).code, 0);
  assert.deepEqual(kinds(s, 'xong-moc').map((e) => e.ma), ['M1', 'M2']);
  assert.equal(kinds(s, 'xong-moc')[0].commit, c1);
  const r = cho(s, 0, T0 + 40);
  assert.equal(JSON.parse(r.out).suKien.ma, 'M1');
});

// ---- Đầu ra thường (không --json) của cho phải nêu số thứ tự để gọi lần sau

const choThuong = (s, sau, gio) => lan(['cho', s.dir, '--sau', String(sau), '--gio', String(gio), '--cho-toi-da', '0']);

test('cho: đầu ra thường có sự kiện nêu số thứ tự khớp soThuTu của bản --json; gửi lặp trả đúng sự kiện và số cũ', (t) => {
  const s = setupLane(t, { count: 2 });
  commitIn(s);
  assert.equal(xongMoc(s, 'M1', T0 + 10).code, 0);
  const json = JSON.parse(cho(s, 0, T0 + 30).out);
  const plain = choThuong(s, 0, T0 + 30);
  assert.equal(plain.code, 0);
  assert.match(plain.out, /M1/);
  assert.ok(plain.out.includes(`cho --sau ${json.soThuTu}`), plain.out);
  assert.equal(choThuong(s, 0, T0 + 30).out, plain.out);
});

test('cho: hết hạn chờ thoát 75, đầu ra thường nêu số thứ tự cũ; nhật ký chỉ có duyệt cũng vậy', (t) => {
  const s = setupLane(t, { count: 2 });
  const empty = choThuong(s, 0, T0 + 30);
  assert.equal(empty.code, 75);
  assert.ok(`${empty.out}${empty.err}`.includes('cho --sau 0'));
  commitIn(s);
  assert.equal(xongMoc(s, 'M1', T0 + 10).code, 0);
  const seq = JSON.parse(cho(s, 0, T0 + 30).out).soThuTu;
  const r = choThuong(s, seq, T0 + 30);
  assert.equal(r.code, 75);
  assert.ok(`${r.out}${r.err}`.includes(`cho --sau ${seq}`));
});
