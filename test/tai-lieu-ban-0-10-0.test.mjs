// Tài liệu và bản kê của bản 0.10.0 ("lệnh kiểm nặng chạy một lần mỗi lô"): mục bản 0.10.0 và mục chuyển từ 0.9.0 của hướng dẫn,
// phiên bản khớp ba nơi, bản đồ hệ thống đọc được bằng công cụ thật, liên kết nội bộ trỏ tới tệp có thật.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const read = (rel) => fs.readFileSync(path.join(PACKAGE_ROOT, rel), 'utf8');
const readme = read('README.md');
const guide = read('docs/huong-dan.md');
const TF_LO = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

/** Phần của một mục `## <tiêu đề>` tới mục `## ` kế tiếp (bỏ qua dòng trong khối code). */
function section(text, title) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.trim() === `## ${title}`);
  assert.ok(start >= 0, `thiếu mục "${title}"`);
  const out = [];
  let fenced = false;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^```/.test(lines[i])) fenced = !fenced;
    if (!fenced && /^## /.test(lines[i])) break;
    out.push(lines[i]);
  }
  return out.join('\n');
}

function assertAll(text, checks, label) {
  for (const [name, re] of checks) assert.match(text, re, `${label}: thiếu ý "${name}"`);
}

// ---------- Tiêu chí 1: mục 0.10.0 nêu đủ bảy điểm và mục chuyển từ 0.9.0 ----------

const SEVEN = [
  ['hook nặng làm lô chậm', /hook[^\n]*nặng[^\n]*chậm|chậm[^\n]*hook nặng/i],
  ['bật cổng nhẹ bằng lệnh thiết lập', /tf-config\.mjs"? cong-nhe/],
  ['xem, duyệt, ghi, gỡ', /--ghi[\s\S]*--go|--go[\s\S]*--ghi/],
  ['ca công cụ từ chối ghi và sửa tay', /từ chối[\s\S]*sửa (hook )?(bằng )?tay/i],
  ['lệnh bù cuối lô', /lệnh bù/i],
  ['bộ test tích luỹ và giới hạn đã biết', /bộ test tích luỹ[\s\S]*giới hạn đã biết|giới hạn đã biết[\s\S]*bộ test tích luỹ/i],
  ['khối số đo lệnh nặng', /`heavy`|số đo lệnh nặng/],
  ['ngưỡng gợi ý 20%', /20%/],
  ['cảnh báo đầu lô', /cảnh báo đầu lô/i],
  ['lệnh chạy lô không sửa hay bỏ qua hook', /không bao giờ sửa hay bỏ qua hook/],
  ['không sửa hook khi chưa được duyệt', /chưa được (bạn )?duyệt/],
];

test('hướng dẫn có mục bản 0.10.0 nêu đủ bảy điểm, ngưỡng 20% và cam kết không sửa hook khi chưa duyệt', () => {
  assertAll(section(guide, 'Kiểm nặng một lần mỗi lô (bản 0.10.0)'), SEVEN, 'mục bản 0.10.0');
});

test('hướng dẫn có mục "Chuyển từ 0.9.0": không có trường cấu hình mới, cấu hình cũ chạy như cũ cho tới khi bật cổng nhẹ', () => {
  const text = section(guide, 'Chuyển từ 0.9.0');
  assertAll(
    text,
    [
      ['không có trường mới', /không có trường cấu hình mới/],
      ['chạy như cũ', /như cũ/],
      ['bật cổng nhẹ', /cổng nhẹ/],
    ],
    'mục chuyển từ 0.9.0',
  );
});

test('mục bản 0.10.0 đỏ khi thiếu một điểm: bộ kiểm nhận ra văn bản cụt', () => {
  const cut = section(guide, 'Kiểm nặng một lần mỗi lô (bản 0.10.0)').replace(/20%/g, '');
  assert.throws(() => assertAll(cut, SEVEN, 'văn bản cụt'));
});

// ---------- Tiêu chí 2: phiên bản ----------

test('bản kê gói, dòng phiên bản tiếng Việt và tiếng Anh của README khớp nhau và không cũ hơn 0.10.0 (số hiện hành do các test phát hành khoá)', () => {
  const version = JSON.parse(read('.claude-plugin/plugin.json')).version;
  const [major, minor] = version.split('.').map(Number);
  assert.ok(major > 0 || minor >= 10, `phiên bản ${version} cũ hơn 0.10.0`);
  const vi = readme.split('\n').find((l) => l.startsWith('**Phiên bản hiện tại:**'));
  assert.ok((vi ?? '').startsWith(`**Phiên bản hiện tại:** ${version} `));
  const en = readme.split('\n').find((l) => l.startsWith('**Current version:**'));
  assert.ok((en ?? '').startsWith(`**Current version:** ${version} `));
  const market = JSON.parse(read('.claude-plugin/marketplace.json'));
  for (const p of market.plugins ?? []) if (typeof p.version === 'string') assert.equal(p.version, version);
});

test('README cả hai ngôn ngữ có đoạn ngắn về lệnh kiểm nặng chạy một lần mỗi lô', () => {
  assert.match(section(readme, 'Kiểm nặng một lần mỗi lô (bản 0.10.0)'), /một lần mỗi lô/);
  assert.match(section(readme, 'Heavy checks once per batch (0.10.0)'), /once per batch/i);
});

// ---------- Tiêu chí 3: bản đồ hệ thống ----------

test('bản đồ hệ thống nêu lệnh-con, luật và số đo mới ở đúng vùng, công cụ đọc bản đồ vẫn đọc được, ghi commit mới', () => {
  const r = spawnSync(process.execPath, [TF_LO, 'ban-do', path.join(PACKAGE_ROOT, 'docs', 'ban-do-he-thong.md'), '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const { areas, commit } = JSON.parse(r.stdout);
  const area = (n) => areas.find((a) => a.name === n);
  assert.match(commit ?? '', /^[0-9a-f]{7,40}$/);
  assert.notEqual(commit, '0c976046bbe0', 'commit của bản đồ chưa đổi');
  assert.match(area('Lệnh').description, /cổng commit nhẹ/);
  assert.match(area('Agent').description, /không chạy lệnh nặng/);
  assert.match(area('Công cụ dòng lệnh').description, /cong-nhe/);
  assert.match(area('Cấu hình').description, /soạn bản sửa hook/);
  assert.match(area('Lô ticket').description, /lệnh bù/);
  assert.match(area('Lô ticket').description, /bộ test tích luỹ/);
  assert.match(area('Lô ticket').description, /số đo lệnh nặng/);
  assert.match(area('Tài liệu').description, /luồng 0\.10\.0/);
  assert.match(area('Tài liệu').description, /chuyển từ 0\.9\.0/);
  for (const a of areas) for (const f of a.mainFiles ?? []) assert.ok(fs.existsSync(path.join(PACKAGE_ROOT, f)), `${a.name}: tệp chính ${f} không có`);
});

// ---------- Tiêu chí 4: liên kết nội bộ ----------

/** Đích liên kết nội bộ (bỏ phần #neo, bỏ liên kết ngoài và neo trần) của một tệp Markdown. */
function internalLinks(rel) {
  const text = read(rel).replace(/^```[\s\S]*?^```/gm, '');
  const out = [];
  for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = m[1].split('#')[0];
    if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
    out.push(path.normalize(path.join(path.dirname(rel), target)));
  }
  return out;
}

test('mọi liên kết nội bộ của các tài liệu đã sửa trỏ tới tệp có thật', () => {
  let total = 0;
  for (const rel of ['README.md', 'docs/huong-dan.md', 'docs/ban-do-he-thong.md']) {
    for (const target of internalLinks(rel)) {
      total++;
      assert.ok(fs.existsSync(path.join(PACKAGE_ROOT, target)), `${rel}: liên kết tới ${target} không có tệp`);
    }
  }
  assert.ok(total > 0, 'phải có liên kết nội bộ để kiểm');
});
