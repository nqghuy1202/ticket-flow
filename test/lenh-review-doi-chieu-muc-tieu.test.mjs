// Lời lệnh xem kết quả lô (commands/review.md) về mục "Đối chiếu mục tiêu", danh sách việc ngoài mục tiêu và số đo ký tự theo phiên.
// Phần lời lệnh kiểm bằng văn bản (tiêu chí nói về chính văn bản); mọi lệnh công cụ trong lời lệnh chạy thật trên lô tạm.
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
const TF_LO = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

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

test('báo cáo có mục "Đối chiếu mục tiêu" với ba loại kết luận cho dòng mục tiêu và dòng kết quả mong muốn', () => {
  const item = reportItem('Đối chiếu mục tiêu');
  assert.match(item, /mỗi dòng mục tiêu/);
  assert.match(item, /\*\*đạt\*\*[^\n]*số các ticket[^\n]*bằng chứng/);
  assert.match(item, /\*\*chưa đạt\*\*[^\n]*ticket chưa đạt[^\n]*phần còn thiếu/);
  assert.match(item, /\*\*không kiểm được\*\*[^\n]*lý do/);
  assert.match(item, /Kết quả mong muốn/);
  assert.match(item, /cùng ba loại/);
  assert.match(item, /\bserves\b/);
  assert.match(item, /`goalCodes`/);
});

test('lô không có thẻ: mục đối chiếu ghi đúng một câu "lô không có thẻ mục tiêu"', () => {
  const item = reportItem('Đối chiếu mục tiêu');
  assert.match(item, /đúng một câu "lô không có thẻ mục tiêu"/);
});

test('báo cáo in việc ngoài mục tiêu dưới đề mục riêng kèm câu nhắc ứng viên cho lô sau', () => {
  const item = reportItem('Việc ngoài mục tiêu');
  assert.match(item, /doc-ngoai-muc-tieu/);
  assert.match(item, /ứng viên cho lô sau, không phải việc dở của lô này/);
});

test('báo cáo in số đo ký tự theo phiên (mỗi phiên một dòng) kèm câu giới hạn', () => {
  const item = reportItem('Số đo ký tự theo phiên');
  assert.match(item, /`charSessions`/);
  assert.match(item, /mỗi phiên một dòng/);
  assert.match(item, /không gồm báo cáo của agent và lời lệnh, chỉ dùng để so giữa các lô/);
});

test('ba mục mới nằm sau phần số đo và trước kết quả vòng thử', () => {
  const s7 = section('Bước 7');
  const order = ['**Tổng hợp của lô**', '**Đối chiếu mục tiêu**', '**Việc ngoài mục tiêu**', '**Số đo ký tự theo phiên**', '**Kết quả vòng thử**'].map((h) => s7.indexOf(h));
  assert.ok(order.every((i) => i !== -1), `báo cáo thiếu mục: ${order}`);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});

test('bước 3 gọi doc-ngoai-muc-tieu và nhắc thẻ muc-tieu.md; lệnh vẫn chỉ đọc', () => {
  const s3 = section('Bước 3');
  assert.ok(s3.includes('tf-lo.mjs" doc-ngoai-muc-tieu <thư mục lô> --json'));
  assert.ok(s3.includes('muc-tieu.md'));
  assert.ok(!body.includes('tf-lo.mjs" ghi'), 'không được gọi tf-lo ghi*');
  assert.ok(!body.includes('ghi-ngoai-muc-tieu'), 'lệnh xem kết quả không được ghi việc ngoài mục tiêu');
});

// ---------- Chạy thật trên lô tạm ----------

const CARD = '# Mục tiêu\n\n## Vấn đề cần giải quyết\nA.\n\n## Làm gì\n- M1: một.\n- M2: hai.\n\n## Kết quả mong muốn\n- (a) x\n- (b) y\n\n## Ngoài phạm vi\nKhông.\n';
const ticket = (n, serves, status) =>
  `# ${n}: Việc ${n}\n\n**What to build:** x\n\n**Phục vụ:** ${serves}\n\n**Blocked by:** None\n\n**Status:** ${status}\n\n**Vùng chạm:** a${n}\n\n- [x] một tiêu chí\n`;

function lotTam(t) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-review-muctieu-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const dir = path.join(base, 'issues');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(base, 'muc-tieu.md'), CARD);
  fs.writeFileSync(path.join(dir, '01-a.md'), `${ticket('01', 'M1', 'dat')}\n## Kết quả\n\n- Trạng thái: dat\n- Thời gian (giây): thực hiện 100, tổng 100\n`);
  fs.writeFileSync(path.join(dir, '02-b.md'), ticket('02', 'M2', 'ready-for-agent'));
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const tf = (...args) => spawnSync(process.execPath, [TF_LO, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  assert.equal(tf('duyet-muc-tieu', path.join(base, 'muc-tieu.md')).status, 0);
  assert.equal(tf('ghi-ngoai-muc-tieu', dir, '--nguon', 'review', '--ticket', '1', '--mo-ta', 'đổi tên cột').status, 0);
  const log = [
    { at: 1, event: 'phien' },
    { at: 2, event: 'in', command: 'kiem', chars: 1000 },
    { at: 3, event: 'dat' },
    { at: 4, event: 'phien' },
    { at: 5, event: 'in', command: 'kiem', chars: 400 },
  ];
  fs.writeFileSync(path.join(dir, 'ky-tu-in.jsonl'), `${log.map((e) => JSON.stringify(e)).join('\n')}\n`);
  return { base, dir, tf };
}

/** Các dòng lệnh tf-lo trong khối sh của bước 3 (không kể ba lệnh cần tham số riêng của lô). */
function lenhBuoc3() {
  return [...section('Bước 3').matchAll(/node "\$\{CLAUDE_PLUGIN_ROOT\}\/bin\/tf-lo\.mjs" ([a-z-]+) <thư mục lô>([^\n]*)/g)].map((m) => ({ name: m[1], rest: m[2] }));
}

test('mọi lệnh tf-lo của bước 3 chạy được thật trên lô tạm có thẻ, việc ngoài mục tiêu và nhật ký ký tự', (t) => {
  const { dir, tf } = lotTam(t);
  const lenh = lenhBuoc3();
  assert.ok(lenh.some((l) => l.name === 'doc-ngoai-muc-tieu'));
  for (const { name, rest } of lenh) {
    const args = rest
      .replace(/<tính-năng>/g, 'tinh-nang')
      .replace(/<NN>/g, '01')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const r = tf(name, dir, ...args);
    assert.ok([0, 1].includes(r.status), `${name}: thoát ${r.status}: ${r.stderr}`);
    assert.doesNotMatch(r.stderr, /lệnh-con lạ|gọi sai/i, `${name} bị coi là gọi sai`);
  }
});

test('lô tạm: kiem cho goalCodes và serves; doc-ngoai-muc-tieu in việc đã ghi; tong-hop cho charSessions mỗi phiên một dòng', (t) => {
  const { dir, tf } = lotTam(t);
  const kiem = JSON.parse(tf('kiem', dir, '--json').stdout);
  assert.deepEqual(kiem.goalCodes, ['M1', 'M2']);
  assert.deepEqual(kiem.tickets.map((x) => x.serves), [['M1'], ['M2']]);
  const ngoai = JSON.parse(tf('doc-ngoai-muc-tieu', dir, '--json').stdout);
  assert.equal(ngoai.entries.length, 1);
  assert.match(ngoai.entries[0].text, /đổi tên cột/);
  const tong = JSON.parse(tf('tong-hop', dir, '--json').stdout);
  assert.deepEqual(tong.charSessions, [
    { session: 1, chars: 1000, passed: 1, average: 1000 },
    { session: 2, chars: 400, passed: 0, average: null },
  ]);
  const text = tf('tong-hop', dir).stdout;
  assert.equal(text.split('\n').filter((l) => /^Phiên \d+:/.test(l)).length, 2);
});

test('lời lệnh nêu đúng các khoá mà công cụ trả cho mục mới', (t) => {
  const { dir, tf } = lotTam(t);
  const tong = JSON.parse(tf('tong-hop', dir, '--json').stdout);
  const item = reportItem('Số đo ký tự theo phiên');
  for (const key of Object.keys(tong.charSessions[0])) assert.ok(item.includes(`\`${key}\``), `mục số đo ký tự thiếu khoá ${key}`);
  const ngoai = JSON.parse(tf('doc-ngoai-muc-tieu', dir, '--json').stdout);
  const out = reportItem('Việc ngoài mục tiêu');
  for (const key of ['source', 'ticket', 'text']) assert.ok(out.includes(`\`${key}\``) && key in ngoai.entries[0], `mục việc ngoài mục tiêu thiếu khoá ${key}`);
});
