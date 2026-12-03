// Nội dung lệnh xem kết quả lô (commands/review.md) về số đo ở mức cả lô: tổng thời gian lô, phần làm,
// phần chờ, phần tạm dừng, thời gian các lượt kiểm đầy đủ và danh sách ticket vượt mục tiêu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';

const ctx = createContext(PACKAGE_ROOT);
const fm = parseFrontmatter(ctx.read('commands/review.md'));
assert.ok(fm.ok, fm.error);
const body = fm.body;

function section(heading) {
  const lines = body.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${heading}`));
  assert.ok(start !== -1, `thiếu mục "## ${heading}"`);
  const end = lines.findIndex((l, i) => i > start && l.startsWith('## '));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

function reportItem(title) {
  const lines = section('Bước 7').split('\n');
  const start = lines.findIndex((l) => /^\d+\. /.test(l) && l.includes(`**${title}`));
  assert.ok(start !== -1, `báo cáo thiếu mục "${title}"`);
  const end = lines.findIndex((l, i) => i > start && /^\d+\. /.test(l));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

test('báo cáo yêu cầu hiện tổng thời gian lô, phần làm, phần chờ, phần tạm dừng, lượt kiểm đầy đủ và danh sách ticket vượt mục tiêu', () => {
  const item = reportItem('Tổng hợp của lô');
  assert.match(item, /\*\*Số đo cả lô\*\* \(từ `batch` của `tong-hop`, không tự cộng, không tự tính\)/);
  assert.match(item, /\*\*tổng thời gian lô\*\* \(`batchSeconds`, theo đồng hồ/);
  assert.match(item, /\*\*phần làm\*\* \(`workSeconds`\)/);
  assert.match(item, /\*\*phần chờ\*\* \(`waitSeconds`\)/);
  assert.match(item, /\*\*phần tạm dừng\*\* \(`pausedSeconds`\)/);
  assert.match(item, /chờ và tạm dừng ghi riêng, không nằm trong phần làm/);
  assert.match(item, /\*\*thời gian các lượt kiểm đầy đủ\*\*[^\n]*không phải thời gian của ticket nào/);
  assert.match(item, /\*\*danh sách ticket vượt mục tiêu\*\* \(`overTarget`/);
  assert.match(item, /chặng dài nhất/);
  assert.match(item, /không ticket nào bị dừng hay bị coi là trượt vì vượt/);
  assert.match(item, /`null` thì ghi "không có"[^\n]*không điền 0/);
});

test('mục tổng hợp cả lô nằm trong mục tổng hợp của lô, sau bảng thời gian và trước nhận định code thật', () => {
  const s7 = section('Bước 7');
  const order = ['**Bảng thời gian từng ticket**', '**Tổng hợp của lô**', '**Số đo cả lô**', '**Nhận định code thật**'].map((h) => s7.indexOf(h));
  assert.ok(order.every((i) => i !== -1), `báo cáo thiếu mục: ${order}`);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});

test('số đo cả lô lấy từ khoá batch của tong-hop: mọi khoá của batch, marks và extra có trong bước 3 và có thật trong đầu ra', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-review-lo-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(
    path.join(dir, '01-a.md'),
    '# 01: A\n\n**What to build:** x\n\n**Blocked by:** None\n\n**Status:** dat\n\n- [x] một\n\n## Kết quả\n\n- Trạng thái: dat\n- Thời gian (giây): thực hiện 500, tổng 500\n- Chờ và tạm dừng (giây): chờ 1, tạm dừng 2\n',
  );
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const tfLo = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
  // Mốc lô ghi bằng các lệnh ghi mốc (giờ cố định): bắt đầu 1, một lượt kiểm xanh dài 3 giây, gộp ticket cuối 9.
  for (const args of [['bat-dau-lo', '--gio', '1'], ['bat-dau-kiem', '--gio', '2'], ['ket-thuc-kiem', '--ket-qua', 'xanh', '--gio', '5'], ['gop-cuoi', '--gio', '9']]) {
    const mark = spawnSync(process.execPath, [tfLo, args[0], dir, ...args.slice(1)], { cwd: os.tmpdir(), env, encoding: 'utf8' });
    assert.equal(mark.status, 0, mark.stderr);
  }
  const r = spawnSync(process.execPath, [tfLo, 'tong-hop', dir, '--json'], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  const s3 = section('Bước 3');
  for (const key of [...Object.keys(out.batch), ...Object.keys(out.tickets[0].extra), 'batch', 'marks', 'marksError', 'extra']) {
    assert.ok(s3.includes(`\`${key}\``), `bước 3 thiếu khoá: ${key}`);
  }
  for (const key of ['seconds', 'result', 'phase', 'total', 'target']) assert.ok(s3.includes(`\`${key}\``), `bước 3 thiếu khoá: ${key}`);
  assert.ok(s3.includes('`moc-lo.json`'), 'bước 3 phải nói mốc lô nằm ở tệp moc-lo.json');
  // Lệnh vẫn chỉ đọc: không gọi lệnh-con ghi (kể cả moc-lo).
  assert.ok(!body.includes('tf-lo.mjs" moc-lo'), 'không được gọi tf-lo moc-lo');
  assert.ok(!body.includes('tf-lo.mjs" ghi'), 'không được gọi tf-lo ghi');
});
