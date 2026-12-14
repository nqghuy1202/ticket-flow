// Thẻ mục tiêu trong `tf-lo kiem` và `tf-lo duyet-muc-tieu`: chạy CLI thật trên lô tạm, không mạng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const CARD = '# Mục tiêu\n\n## Vấn đề cần giải quyết\nA.\n\n## Làm gì\n- M1: một.\n- M2: hai.\n\n## Kết quả mong muốn\n- (a) x\n\n## Ngoài phạm vi\nKhông.\n';

const ticket = (n, serves) =>
  `# ${n}: Việc ${n}\n\n**What to build:** x\n\n${serves === null ? '' : `**Phục vụ:** ${serves}\n\n`}**Blocked by:** None\n\n**Status:** ready-for-agent\n\n**Vùng chạm:** a${n}\n\n- [ ] một tiêu chí\n`;

/** Lô tạm: base/muc-tieu.md (nếu có) và base/issues/NN-….md. */
function setup(t, { card = CARD, tickets = [ticket('01', 'M1'), ticket('02', 'M2')] } = {}) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-muctieu-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const dir = path.join(base, 'issues');
  fs.mkdirSync(dir);
  if (card !== null) fs.writeFileSync(path.join(base, 'muc-tieu.md'), card);
  tickets.forEach((text, i) => fs.writeFileSync(path.join(dir, `${String(i + 1).padStart(2, '0')}-viec.md`), text));
  return { base, dir, card: path.join(base, 'muc-tieu.md'), approval: path.join(base, 'muc-tieu.duyet.json') };
}

function run(...args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
const kiem = (dir) => {
  const r = run('kiem', dir, '--json');
  return { ...r, json: JSON.parse(r.out) };
};
const codes = (list) => list.map((e) => e.code);

test('thẻ chưa duyệt: kiem thoát 1 kèm hướng dẫn duyệt; duyệt xong thì thoát 0 và JSON có mã', (t) => {
  const s = setup(t);
  const before = kiem(s.dir);
  assert.equal(before.code, 1);
  assert.ok(codes(before.json.errors).includes('the-chua-duyet'));
  assert.match(before.json.errors.find((e) => e.code === 'the-chua-duyet').message, /duyet-muc-tieu/);
  const duyet = run('duyet-muc-tieu', s.card);
  assert.equal(duyet.code, 0, duyet.err);
  assert.ok(fs.existsSync(s.approval));
  const after = kiem(s.dir);
  assert.equal(after.code, 0, after.out);
  assert.deepEqual(after.json.goalCodes, ['M1', 'M2']);
  assert.deepEqual(after.json.tickets.map((x) => x.serves), [['M1'], ['M2']]);
  assert.deepEqual(after.json.warnings, []);
});

test('kịch bản: sửa một chữ của thẻ sau khi duyệt thì kiem thoát 1 nêu thẻ đã đổi', (t) => {
  const s = setup(t);
  assert.equal(run('duyet-muc-tieu', s.card).code, 0);
  assert.equal(kiem(s.dir).code, 0);
  fs.writeFileSync(s.card, CARD.replace('một.', 'mốt.'));
  const r = kiem(s.dir);
  assert.equal(r.code, 1);
  const e = r.json.errors.find((x) => x.code === 'the-da-doi');
  assert.ok(e);
  assert.match(e.message, /duyet-muc-tieu/);
  assert.equal(run('duyet-muc-tieu', s.card).code, 0);
  assert.equal(kiem(s.dir).code, 0);
});

test('tệp duyệt hỏng: lỗi thẻ chưa duyệt, không văng lỗi lạ', (t) => {
  const s = setup(t);
  for (const body of ['không phải json', '{}']) {
    fs.writeFileSync(s.approval, body);
    const r = kiem(s.dir);
    assert.equal(r.code, 1);
    assert.ok(codes(r.json.errors).includes('the-chua-duyet'));
  }
});

test('duyệt lặp trên thẻ không đổi: thoát 0, tệp duyệt giữ nguyên', (t) => {
  const s = setup(t);
  assert.equal(run('duyet-muc-tieu', s.card).code, 0);
  const first = fs.readFileSync(s.approval, 'utf8');
  const old = new Date(2020, 0, 1);
  fs.utimesSync(s.approval, old, old);
  assert.equal(run('duyet-muc-tieu', s.card).code, 0);
  assert.equal(fs.readFileSync(s.approval, 'utf8'), first);
  assert.equal(fs.statSync(s.approval).mtimeMs, old.getTime());
});

test('duyệt thẻ sai dạng: không ghi gì, thoát 1 nêu mục thiếu; thẻ rỗng cũng vậy', (t) => {
  const s = setup(t, { card: CARD.replace('## Kết quả mong muốn\n- (a) x\n\n', '') });
  const r = run('duyet-muc-tieu', s.card);
  assert.equal(r.code, 1);
  assert.match(r.out, /thiếu mục "Kết quả mong muốn"/);
  assert.equal(fs.existsSync(s.approval), false);
  fs.writeFileSync(s.card, '');
  assert.equal(run('duyet-muc-tieu', s.card).code, 1);
  assert.equal(fs.existsSync(s.approval), false);
  const k = kiem(s.dir);
  assert.equal(k.code, 1);
  assert.ok(codes(k.json.errors).includes('the-sai-dang'));
  assert.equal(codes(k.json.warnings).includes('khong-co-the'), false);
});

test('duyệt với đường dẫn không phải tệp: thoát 2', (t) => {
  const s = setup(t);
  assert.equal(run('duyet-muc-tieu', s.dir).code, 2);
  assert.equal(run('duyet-muc-tieu', path.join(s.base, 'khong-co.md')).code, 2);
});

test('ticket thiếu dòng phục vụ hoặc ghi M3 khi thẻ chỉ có M1, M2: lỗi lô, thoát 1', (t) => {
  const s = setup(t, { tickets: [ticket('01', 'M1'), ticket('02', null), ticket('03', 'M3')] });
  assert.equal(run('duyet-muc-tieu', s.card).code, 0);
  const r = kiem(s.dir);
  assert.equal(r.code, 1);
  assert.deepEqual(r.json.errors.map((e) => [e.file, e.code]), [['02-viec.md', 'thieu-phuc-vu'], ['03-viec.md', 'phuc-vu-ngoai-the']]);
  assert.match(r.json.errors[1].message, /M3/);
});

test('dòng phục vụ viết thường, thừa khoảng trắng, trùng: đọc thành M1; giá trị lạ: lỗi nêu giá trị', (t) => {
  const s = setup(t, { tickets: [ticket('01', 'm1,  M1'), ticket('02', 'mọi thứ')] });
  assert.equal(run('duyet-muc-tieu', s.card).code, 0);
  const r = kiem(s.dir);
  assert.deepEqual(r.json.tickets[0].serves, ['M1']);
  const e = r.json.errors.find((x) => x.code === 'ma-phuc-vu-la');
  assert.equal(r.code, 1);
  assert.match(e.message, /mọi thứ/);
});

test('lô không có thẻ: thoát 0 kèm đúng một cảnh báo, ticket cũ không có dòng phục vụ vẫn đọc được', (t) => {
  const s = setup(t, { card: null, tickets: [ticket('01', null), ticket('02', null)] });
  const r = kiem(s.dir);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(codes(r.json.warnings), ['khong-co-the']);
  assert.deepEqual(r.json.goalCodes, []);
});

test('ngưỡng 8: lô 9 tệp ticket có cảnh báo vượt ngưỡng, lô 8 tệp thì không', (t) => {
  const many = (n) => Array.from({ length: n }, (_, i) => ticket(String(i + 1).padStart(2, '0'), 'M1'));
  const nine = kiem(setup(t, { card: null, tickets: many(9) }).dir);
  assert.equal(nine.code, 0);
  assert.ok(codes(nine.json.warnings).includes('qua-nhieu-ticket'));
  const eight = kiem(setup(t, { card: null, tickets: many(8) }).dir);
  assert.equal(codes(eight.json.warnings).includes('qua-nhieu-ticket'), false);
});
