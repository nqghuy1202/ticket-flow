// Lệnh `bang-thu` và `ghi-loi` của `bin/tf-lan.mjs` (ticket 04) và phần logic thuần `lib/lan/bang-thu.mjs`.
// Chạy CLI thật trên thư mục tạm, giờ truyền bằng --gio, không mạng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { buildRow, collapseText, conclude } from '../lib/lan/bang-thu.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lan.mjs');
const T0 = 32400;

function run(args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

function pageText(count) {
  const parts = ['# Làn thử', ''];
  for (const s of ['Vấn đề', 'Kết quả mong muốn', 'Ví dụ đã chốt', 'Quyết định đã chốt', 'Ngoài phạm vi']) parts.push(`## ${s}`, '', `Nội dung ${s}.`, '');
  parts.push('## Các mốc', '');
  for (let i = 1; i <= count; i += 1) parts.push(`### M${i}: Việc ${i}`, '', `**Test chứng minh:** test/v${i}.test.mjs`, '**Nhạy cảm:** không', '');
  return parts.join('\n');
}

/** Gốc tạm; mỗi làn là một thư mục con. */
function root(t) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-thu-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  return base;
}

/**
 * Làn tạm. mocs: số mốc; minutes: số phút từ duyệt tới xong (null = chưa xong); chua = chưa duyệt.
 */
function lane(base, name, { mocs = 2, minutes = 10, wait = 0, chua = false, fails = 0 } = {}) {
  const dir = path.join(base, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'mot-lan.md'), pageText(mocs));
  const ev = [];
  if (!chua) {
    ev.push({ gio: T0, loai: 'duyet', dauVanTay: 'x' });
    if (wait > 0) ev.push({ gio: T0 + 60, loai: 'hoi', cau: 'q' }, { gio: T0 + 60 + wait * 60, loai: 'tra-loi', noiDung: 'a' });
    for (let i = 0; i < fails; i += 1) ev.push({ gio: T0 + 61 + wait * 60 + i, loai: 'kiem', ketQua: 'do', commit: `c${i}` });
    if (minutes !== null) ev.push({ gio: T0 + minutes * 60 + wait * 60 + 10, loai: 'xong' });
  }
  fs.writeFileSync(path.join(dir, 'mot-lan.su-kien.jsonl'), ev.map((e) => JSON.stringify(e)).join('\n') + (ev.length ? '\n' : ''));
  return dir;
}

const bang = (dir, ...more) => run(['bang-thu', dir, ...more.flatMap((d) => ['--them', d]), '--gio', String(T0 + 9999)]);
const logOf = (dir) => fs.readFileSync(path.join(dir, 'mot-lan.su-kien.jsonl'), 'utf8');

/** Ba việc chuẩn: 1 nhỏ (đích 8) và 2 vừa (đích 20). */
function three(base, { nho = 5, vua1 = 15, vua2 = 15 } = {}) {
  return [lane(base, 'a-nho', { mocs: 1, minutes: nho }), lane(base, 'b-vua', { mocs: 3, minutes: vua1 }), lane(base, 'c-vua', { mocs: 2, minutes: vua2 })];
}

test('ví dụ đã chốt: 2 việc đạt, 1 trễ, 0 lỗi nghiêm trọng là thắng', (t) => {
  const [a, b, c] = three(root(t), { vua2: 25 });
  const r = bang(a, b, c);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /Kết luận: thắng/);
  assert.match(r.out, /trễ/);
  assert.match(r.out, /loại nhỏ/);
  assert.match(r.out, /nhắc|Nhắc: tự xác nhận/i);
});

test('ví dụ đã chốt: 3 việc đạt, 1 lỗi nghiêm trọng là chưa thắng, dòng của việc đó hiện số 1', (t) => {
  const [a, b, c] = three(root(t));
  assert.match(bang(a, b, c).out, /Kết luận: thắng/);
  const w = run(['ghi-loi', b, '--mo-ta', 'mất dữ liệu', '--gio', String(T0 + 5000)]);
  assert.equal(w.code, 0, w.err);
  const r = bang(a, b, c);
  assert.match(r.out, /Kết luận: chưa thắng/);
  assert.match(r.out, /b-vua .*lỗi nghiêm trọng 1/);
  assert.match(r.out, /a-nho .*lỗi nghiêm trọng 0/);
});

test('dòng bảng có đủ tên, loại, đích, phút, phút chờ, lần trượt', (t) => {
  const base = root(t);
  const a = lane(base, 'a-nho', { mocs: 1, minutes: 5, wait: 2, fails: 2 });
  const line = bang(a).out.split('\n')[0];
  assert.equal(line, 'a-nho | loại nhỏ | đích 8 phút | 5.2 phút | chờ 2 phút | trượt 2 | lỗi nghiêm trọng 0 | đạt');
});

test('thiếu việc: chưa đủ dữ liệu và nêu còn thiếu 1 việc', (t) => {
  const base = root(t);
  const a = lane(base, 'a-nho', { mocs: 1 });
  const b = lane(base, 'b-vua', { mocs: 2 });
  const r = bang(a, b);
  assert.equal(r.code, 0);
  assert.match(r.out, /chưa đủ dữ liệu: còn thiếu 1 việc/);
});

test('sai cơ cấu (3 việc vừa): chưa đủ dữ liệu và nêu cơ cấu', (t) => {
  const base = root(t);
  const ds = ['a', 'b', 'c'].map((n) => lane(base, `v-${n}`, { mocs: 2 }));
  assert.match(bang(...ds).out, /chưa đủ dữ liệu: sai cơ cấu: cần 1 việc nhỏ và 2 việc vừa, đang có 0 nhỏ và 3 vừa/);
});

test('ca hỏng: làn chưa duyệt hoặc chưa xong vẫn có dòng chưa xong, không tính vào 3 việc', (t) => {
  const base = root(t);
  const [a, b, c] = three(base);
  const d = lane(base, 'd-chua-duyet', { mocs: 2, chua: true });
  const e = lane(base, 'e-chua-xong', { mocs: 2, minutes: null });
  const r = bang(a, b, c, d, e);
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /d-chua-duyet .*chưa xong/);
  assert.match(r.out, /e-chua-xong .*chưa xong/);
  assert.match(r.out, /Kết luận: thắng/);
});

test('ca hỏng: ghi lỗi cho làn chưa xong thoát 1, không ghi', (t) => {
  const base = root(t);
  for (const d of [lane(base, 'x-chua-xong', { minutes: null }), lane(base, 'y-chua-duyet', { chua: true })]) {
    const before = logOf(d);
    const r = run(['ghi-loi', d, '--mo-ta', 'lỗi', '--gio', String(T0 + 9000)]);
    assert.equal(r.code, 1);
    assert.equal(logOf(d), before);
  }
});

test('ca hỏng: mô tả rỗng hoặc chỉ khoảng trắng thoát 1, không ghi', (t) => {
  const d = lane(root(t), 'z-xong');
  const before = logOf(d);
  for (const desc of ['', '  \n ']) {
    const r = run(['ghi-loi', d, '--mo-ta', desc, '--gio', String(T0 + 9000)]);
    assert.equal(r.code, 1);
  }
  assert.equal(run(['ghi-loi', d, '--gio', String(T0 + 9000)]).code, 1);
  assert.equal(logOf(d), before);
});

test('ca hỏng: mô tả có xuống dòng được gộp thành một dòng trước khi ghi', (t) => {
  const d = lane(root(t), 'z-xong');
  const r = run(['ghi-loi', d, '--mo-ta', 'dòng một\n  dòng hai\r\ndòng ba', '--gio', String(T0 + 9000)]);
  assert.equal(r.code, 0, r.err);
  const lines = logOf(d).trim().split('\n');
  const last = JSON.parse(lines[lines.length - 1]);
  assert.equal(last.loai, 'loi-nghiem-trong');
  assert.equal(last.moTa, 'dòng một dòng hai dòng ba');
  assert.equal(collapseText('a\n\nb'), 'a b');
});

test('ca hỏng: cùng một thư mục truyền hai lần, kể cả qua đường dẫn khác, chỉ tính một lần và nêu đã bỏ trùng', (t) => {
  const base = root(t);
  const [a, b, c] = three(base);
  const alias = path.join(b, '..', 'b-vua');
  const r = bang(a, b, alias, b, c);
  assert.equal(r.code, 0, r.err);
  assert.equal(r.out.split('\n').filter((l) => l.startsWith('b-vua |')).length, 1);
  assert.match(r.out, /Đã bỏ trùng 2 thư mục/);
  assert.match(r.out, /Kết luận: thắng/);
});

test('ca hỏng: thư mục không có, trang hỏng hoặc nhật ký hỏng thoát 2, nêu thư mục, không in kết luận', (t) => {
  const base = root(t);
  const [a, b, c] = three(base);
  const missing = path.join(base, 'khong-co');
  const badPage = lane(base, 'trang-hong');
  fs.writeFileSync(path.join(badPage, 'mot-lan.md'), '# rỗng mục\n');
  const badLog = lane(base, 'nhat-ky-hong');
  fs.writeFileSync(path.join(badLog, 'mot-lan.su-kien.jsonl'), '{khong phai json\n');
  for (const d of [missing, badPage, badLog]) {
    const r = bang(a, b, c, d);
    assert.equal(r.code, 2, d);
    assert.ok(r.err.includes(d), `phải nêu ${d}: ${r.err}`);
    assert.doesNotMatch(r.out, /Kết luận/);
  }
});

test('ca hỏng: hơn 3 việc đã xong thì chưa đủ dữ liệu và bảo chọn đúng 3 việc', (t) => {
  const base = root(t);
  const [a, b, c] = three(base);
  const d = lane(base, 'd-vua', { mocs: 2 });
  const r = bang(a, b, c, d);
  assert.match(r.out, /Kết luận: chưa đủ dữ liệu: có 4 việc đã xong.*chọn đúng 3 việc/);
});

test('ghi-loi cho làn đã xong ghi đúng một sự kiện và hiện trong bảng', (t) => {
  const d = lane(root(t), 'z-xong', { mocs: 1 });
  const r = run(['ghi-loi', d, '--mo-ta', 'sai quyền', '--gio', String(T0 + 9000), '--json']);
  assert.equal(r.code, 0, r.err);
  assert.equal(JSON.parse(r.out).total, 1);
  assert.match(bang(d).out, /lỗi nghiêm trọng 1/);
});

test('cột trượt: kiểm đỏ ở commit A rồi xanh ở commit B là 1; một commit vừa đỏ vừa kết luận cuối trượt là 1; rỗng là 0', () => {
  const cfg = { laneSmallTargetSeconds: 480, laneMediumTargetSeconds: 1200 };
  const base = [{ gio: 0, loai: 'duyet', dauVanTay: 'x' }];
  const end = { gio: 600, loai: 'xong' };
  const fails = (mid) => buildRow({ name: 'a', events: [...base, ...mid, end], milestoneCount: 1, config: cfg, gio: 99999 }).fails;
  assert.equal(fails([{ gio: 10, loai: 'kiem', ketQua: 'do', commit: 'A' }, { gio: 20, loai: 'kiem', ketQua: 'xanh', commit: 'B' }]), 1);
  assert.equal(fails([{ gio: 10, loai: 'kiem', ketQua: 'do', commit: 'A' }, { gio: 20, loai: 'review', moc: 'cuoi', ketLuan: 'truot', commit: 'A' }]), 1);
  assert.equal(fails([]), 0);
});

test('logic thuần: conclude và buildRow', () => {
  const cfg = { laneSmallTargetSeconds: 480, laneMediumTargetSeconds: 1200 };
  const ev = (mins, serious = 0) => [
    { gio: 0, loai: 'duyet', dauVanTay: 'x' },
    { gio: mins * 60, loai: 'xong' },
    ...Array.from({ length: serious }, () => ({ gio: mins * 60, loai: 'loi-nghiem-trong', moTa: 'l' })),
  ];
  const row = (name, mocs, mins, serious) => buildRow({ name, events: ev(mins, serious), milestoneCount: mocs, config: cfg, gio: 99999 });
  assert.equal(row('a', 1, 8).met, true);
  assert.equal(row('a', 1, 9).met, false);
  assert.equal(conclude([row('a', 1, 5), row('b', 2, 20), row('c', 2, 21)]).verdict, 'thang');
  assert.equal(conclude([row('a', 1, 5), row('b', 2, 10), row('c', 2, 10, 1)]).verdict, 'chua-thang');
  assert.equal(conclude([row('a', 1, 5), row('b', 2, 30), row('c', 2, 30)]).verdict, 'chua-thang');
  assert.equal(conclude([row('a', 1, 5), row('b', 2, 10)]).verdict, 'chua-du-du-lieu');
});
