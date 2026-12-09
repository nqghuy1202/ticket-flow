// Loại việc của ticket và mục bắt buộc theo loại: chạy `bin/tf-lo.mjs kiem` như tiến trình con trên lô tạm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

/** Thư mục lô tạm (ngoài mọi repo git) với các tệp cho trước; tự xoá khi test xong. */
function makeBatchDir(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-loai-viec-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), content);
  return dir;
}

function kiem(dir) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, 'kiem', dir, '--json'], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stderr: r.stderr, out: r.stdout ? JSON.parse(r.stdout) : null };
}

const FACTS = '## Sự kiện đã kiểm\n\n- Có 3 lệnh-con trong `bin/tf-lo.mjs`.\n- Commit lúc kiểm: 9a46010\n';

/** Dựng ticket; `extra` là phần mục thêm, `kind` null thì không có dòng loại việc. */
function ticket(n, { kind = null, extra = '' } = {}) {
  return (
    `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n` +
    (kind === null ? '' : `**Loại việc:** ${kind}\n\n`) +
    `**Blocked by:** None\n\n**Status:** ready-for-agent\n\n` +
    `${extra}\n- [ ] một tiêu chí\n`
  );
}

const EX = '## Ví dụ đã chốt\n\n- Lô rỗng: lệnh kiểm thoát 1.\n\n';
const KEEP ='## Hiện trạng phải giữ\n\n- Lệnh kiem thoát 1 khi lô lỗi\n';
const CASES = '## Ca hỏng\n\n| Ca | Mong đợi |\n| --- | --- |\n| tệp rỗng | báo lỗi, thoát 1 |\n';
const LIST = '## Danh sách\n\nSố lượng: 2\n\n- trang a\n- trang b\n';

/** Mã lỗi (và tệp) của một lô. */
const codesOf = (out) => out.errors.map((e) => `${e.file}:${e.code}`);

// Tiêu chí 1: ticket khai từng loại việc và đủ mục thì qua; đầu ra máy đọc có loại việc của từng ticket.
test('ticket khai đủ năm loại việc và đủ mục bắt buộc thì qua, JSON có loại việc từng ticket', (t) => {
  const dir = makeBatchDir(t, {
    '01-them-moi.md': ticket('01', { kind: 'thêm mới', extra: FACTS }),
    '02-chuyen-doi.md': ticket('02', { kind: 'chuyển đổi', extra: KEEP + FACTS }),
    '03-logic.md': ticket('03', { kind: 'logic', extra: CASES + EX + FACTS }),
    '04-ra-toan-bo.md': ticket('04', { kind: 'rà toàn bộ', extra: LIST + FACTS }),
    '05-tai-lieu.md': ticket('05', { kind: 'tài liệu' }),
  });
  const r = kiem(dir);
  assert.equal(r.code, 0, JSON.stringify(r.out?.errors));
  assert.equal(r.out.ok, true);
  assert.deepEqual(r.out.errors, []);
  assert.deepEqual(
    r.out.tickets.map((x) => [x.number, x.kind]),
    [[1, 'them-moi'], [2, 'chuyen-doi'], [3, 'logic'], [4, 'ra-toan-bo'], [5, 'tai-lieu']],
  );
});

test('loại việc nhận cả dạng không dấu, dạng có gạch nối và ghi chú trong ngoặc', (t) => {
  const dir = makeBatchDir(t, {
    '01-a.md': ticket('01', { kind: 'chuyen-doi (giữ nguyên hành vi)', extra: KEEP + FACTS }),
    '02-b.md': ticket('02', { kind: '`ra toan bo`', extra: LIST + FACTS }),
  });
  const r = kiem(dir);
  assert.equal(r.code, 0, JSON.stringify(r.out?.errors));
  assert.deepEqual(r.out.tickets.map((x) => x.kind), ['chuyen-doi', 'ra-toan-bo']);
});

test('mục có đề mục con và bảng ca hỏng vẫn được tính là có nội dung', (t) => {
  const dir = makeBatchDir(t, {
    '01-a.md': ticket('01', { kind: 'logic', extra: EX + '## Ca hỏng\n\n### Đầu vào\n\n- rỗng: báo lỗi\n\n## Sự kiện đã kiểm\n\n### Chung\n\nCommit lúc kiểm: 9a46010abc\n' }),
  });
  const r = kiem(dir);
  assert.equal(r.code, 0, JSON.stringify(r.out?.errors));
});

// Tiêu chí 2: thiếu mục hiện trạng / ca hỏng / danh sách / số lượng: thoát lỗi, mỗi trường hợp một mã riêng kèm tên tệp.
test('ticket chuyển đổi, logic, rà toàn bộ thiếu mục bắt buộc: thoát 1, mỗi trường hợp một mã lỗi kèm tên tệp', (t) => {
  const dir = makeBatchDir(t, {
    '01-chuyen-doi.md': ticket('01', { kind: 'chuyển đổi', extra: FACTS }),
    '02-logic.md': ticket('02', { kind: 'logic', extra: EX + FACTS }),
    '03-rtb-thieu-danh-sach.md': ticket('03', { kind: 'rà toàn bộ', extra: FACTS }),
    '04-rtb-thieu-so-luong.md': ticket('04', { kind: 'rà toàn bộ', extra: '## Danh sách\n\n- trang a\n- trang b\n\n' + FACTS }),
  });
  const r = kiem(dir);
  assert.equal(r.code, 1);
  assert.equal(r.out.ok, false);
  assert.deepEqual(codesOf(r.out), [
    '01-chuyen-doi.md:thieu-hien-trang',
    '02-logic.md:thieu-ca-hong',
    '03-rtb-thieu-danh-sach.md:thieu-danh-sach',
    '04-rtb-thieu-so-luong.md:thieu-so-luong',
  ]);
});

test('mục có đề mục nhưng không có nội dung (rỗng, "Không có", bảng chỉ có tiêu đề) vẫn là thiếu', (t) => {
  const dir = makeBatchDir(t, {
    '01-a.md': ticket('01', { kind: 'chuyển đổi', extra: '## Hiện trạng phải giữ\n\nKhông có\n\n' + FACTS }),
    '02-b.md': ticket('02', { kind: 'logic', extra: EX + '## Ca hỏng\n\n| Ca | Mong đợi |\n| --- | --- |\n\n' + FACTS }),
    '03-c.md': ticket('03', { kind: 'rà toàn bộ', extra: '## Danh sách\n\nSố lượng: 3\n\n' + FACTS }),
  });
  const r = kiem(dir);
  assert.equal(r.code, 1);
  assert.deepEqual(codesOf(r.out), ['01-a.md:thieu-hien-trang', '02-b.md:thieu-ca-hong', '03-c.md:thieu-danh-sach']);
});

test('nhãn dạng đậm ("**Hiện trạng phải giữ:** …") cũng được nhận như đề mục', (t) => {
  const dir = makeBatchDir(t, {
    '01-a.md': ticket('01', { kind: 'chuyển đổi', extra: '**Hiện trạng phải giữ:** kiem thoát 1 khi lô lỗi\n\n**Sự kiện đã kiểm:** commit 9a46010\n' }),
  });
  const r = kiem(dir);
  assert.equal(r.code, 0, JSON.stringify(r.out?.errors));
});

// Tiêu chí 3: Sự kiện đã kiểm.
test('ticket có khai loại việc (không phải tài liệu) thiếu mục "Sự kiện đã kiểm" hoặc mục không ghi commit thì lỗi', (t) => {
  const dir = makeBatchDir(t, {
    '01-them-moi-thieu-muc.md': ticket('01', { kind: 'thêm mới' }),
    '02-them-moi-thieu-commit.md': ticket('02', { kind: 'thêm mới', extra: '## Sự kiện đã kiểm\n\n- Có 3 lệnh-con trong `bin/tf-lo.mjs`.\n' }),
    '03-chuyen-doi-thieu-muc.md': ticket('03', { kind: 'chuyển đổi', extra: KEEP }),
    '04-logic-commit-khong-phai-ma-bam.md': ticket('04', { kind: 'logic', extra: CASES + EX + '## Sự kiện đã kiểm\n\nCommit lúc kiểm: chưa có\n' }),
  });
  const r = kiem(dir);
  assert.equal(r.code, 1);
  assert.deepEqual(codesOf(r.out), [
    '01-them-moi-thieu-muc.md:thieu-su-kien',
    '02-them-moi-thieu-commit.md:su-kien-thieu-commit',
    '03-chuyen-doi-thieu-muc.md:thieu-su-kien',
    '04-logic-commit-khong-phai-ma-bam.md:su-kien-thieu-commit',
  ]);
});

test('ticket loại tài liệu không cần mục "Sự kiện đã kiểm"', (t) => {
  const dir = makeBatchDir(t, { '01-tai-lieu.md': ticket('01', { kind: 'tài liệu' }) });
  const r = kiem(dir);
  assert.equal(r.code, 0, JSON.stringify(r.out?.errors));
  assert.equal(r.out.tickets[0].kind, 'tai-lieu');
});

// Tiêu chí 4: ticket cũ chạy như trước; giá trị lạ là lỗi.
test('ticket không có dòng loại việc vẫn qua như trước, kind là null, dù có hay không có các mục kia', (t) => {
  const dir = makeBatchDir(t, {
    '01-cu.md': ticket('01'),
    '02-cu-co-muc.md': ticket('02', { extra: KEEP }),
  });
  const r = kiem(dir);
  assert.equal(r.code, 0, JSON.stringify(r.out?.errors));
  assert.deepEqual(r.out.errors, []);
  assert.deepEqual(r.out.tickets.map((x) => x.kind), [null, null]);
});

test('giá trị loại việc lạ (hoặc trống) là lỗi loai-viec-la kèm tên tệp và số dòng', (t) => {
  const dir = makeBatchDir(t, {
    '01-la.md': ticket('01', { kind: 'sửa lỗi', extra: FACTS }),
    '02-trong.md': ticket('02', { kind: '', extra: FACTS }),
  });
  const r = kiem(dir);
  assert.equal(r.code, 1);
  assert.deepEqual(codesOf(r.out), ['01-la.md:loai-viec-la', '02-trong.md:loai-viec-la']);
  assert.ok(r.out.errors[0].line > 0);
  assert.match(r.out.errors[0].message, /sửa lỗi/);
  assert.equal(r.out.tickets[0].kind, null);
});

test('lỗi loại việc nằm cùng các lỗi lô khác của cùng tệp, không che nhau', (t) => {
  const dir = makeBatchDir(t, {
    '01-a.md': ticket('01', { kind: 'logic' }).replace('**Blocked by:** None', '**Blocked by:** 09'),
  });
  const r = kiem(dir);
  assert.equal(r.code, 1);
  assert.deepEqual(codesOf(r.out).sort(), ['01-a.md:chan-khong-ton-tai', '01-a.md:thieu-ca-hong', '01-a.md:thieu-su-kien', '01-a.md:thieu-vi-du']);
});

test('đầu ra văn bản của kiem nêu loại việc của ticket đã khai', (t) => {
  const dir = makeBatchDir(t, { '01-a.md': ticket('01', { kind: 'thêm mới', extra: FACTS }), '02-b.md': ticket('02') });
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, 'kiem', dir], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const lines = r.stdout.split('\n');
  assert.match(lines.find((l) => l.includes('Ticket 01')), /loại: them-moi/);
  assert.doesNotMatch(lines.find((l) => l.includes('Ticket 02')), /loại:/);
});
