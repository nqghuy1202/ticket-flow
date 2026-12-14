// Tài liệu và bản kê của bản 0.9.0 ("giữ mục tiêu và context sạch"): phiên bản khớp ba nơi, mục bản 0.9.0 và mục chuyển từ 0.8.0
// ở README (hai ngôn ngữ) và hướng dẫn, bản đồ hệ thống. Phiên bản và danh sách trường được kiểm bằng cách đọc tệp khai và chạy công cụ thật.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { DEFAULTS } from '../lib/config/index.mjs';

const read = (rel) => fs.readFileSync(path.join(PACKAGE_ROOT, rel), 'utf8');
const readme = read('README.md');
const guide = read('docs/huong-dan.md');
const TF_LO = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

/** Phần của một mục `## <tiêu đề>` tới mục `## ` kế tiếp. */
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

// ---------- Tiêu chí 3: phiên bản ----------

test('bản kê gói, dòng phiên bản tiếng Việt và dòng "Current version" của README cùng khớp nhau và không cũ hơn 0.9.0 (số hiện hành do tai-lieu-ban-0-10-0 khoá)', () => {
  const manifest = JSON.parse(read('.claude-plugin/plugin.json'));
  const [major, minor] = manifest.version.split('.').map(Number);
  assert.ok(major > 0 || minor >= 9, `phiên bản ${manifest.version} cũ hơn 0.9.0`);
  const vi = readme.split('\n').find((l) => l.startsWith('**Phiên bản hiện tại:**'));
  assert.ok((vi ?? '').startsWith(`**Phiên bản hiện tại:** ${manifest.version} `));
  const en = readme.split('\n').find((l) => l.startsWith('**Current version:**'));
  assert.ok((en ?? '').startsWith(`**Current version:** ${manifest.version} `));
  const market = JSON.parse(read('.claude-plugin/marketplace.json'));
  for (const p of market.plugins ?? []) if (typeof p.version === 'string') assert.equal(p.version, manifest.version);
});

// ---------- Tiêu chí 4: mục bản 0.9.0 và mục chuyển từ 0.8.0 ----------

const FEATURES = [
  [/thẻ mục tiêu/i, /khoá|khóa/],
  [/dòng phục vụ|`\*\*Phục vụ:\*\*`/i],
  [/việc ngoài mục tiêu/i],
  [/lời giao/i, /báo cáo/i, /tệp/],
  [/log lượt kiểm|nhật ký lượt kiểm|log của lượt kiểm/i],
  [/mốc nghỉ sạch/i],
  [/số đo ký tự/i],
];

const FEATURES_EN = [
  [/goal card/i, /lock/i],
  [/serves/i],
  [/out-of-goal/i],
  [/assignment/i, /report/i, /file/i],
  [/check log/i],
  [/clean break/i],
  [/character/i],
];

function assertAll(text, groups, where) {
  for (const group of groups) for (const re of [group].flat()) assert.match(text, re, `${where} thiếu ${re}`);
}

test('README tiếng Việt có mục bản 0.9.0 nêu bảy ý chính', () => {
  assertAll(section(readme, 'Giữ mục tiêu và context sạch (bản 0.9.0)'), FEATURES, 'mục bản 0.9.0 của README');
});

test('README tiếng Anh có mục 0.9.0 nêu bảy ý chính', () => {
  assertAll(section(readme, 'Goals kept and context kept clean (0.9.0)'), FEATURES_EN, 'mục 0.9.0 tiếng Anh của README');
});

const MIGRATION = [/chỉ bị cảnh báo|chỉ cảnh báo/, /lô đang dở/, /`maxTickets`/, /`cleanBreakEvery`/, /`cleanBreakMode`/, /mặc định/, /muc-tieu\.md/, /duyet-muc-tieu/, /\*\*Phục vụ:\*\*/];
const MIGRATION_EN = [/only a warning/i, /in progress/i, /`maxTickets`/, /`cleanBreakEvery`/, /`cleanBreakMode`/, /default/i, /muc-tieu\.md/, /duyet-muc-tieu/, /\*\*Phục vụ:\*\*/];

test('README (tiếng Việt) có mục "Chuyển từ 0.8.0" nêu đủ ba ý: lô cũ chỉ cảnh báo, ba trường có mặc định, cách thêm thẻ', () => {
  assertAll(section(readme, 'Chuyển từ 0.8.0'), MIGRATION, 'mục chuyển của README');
});

test('README (tiếng Anh) có mục "Coming from 0.8.0" nêu đủ ba ý', () => {
  assertAll(section(readme, 'Coming from 0.8.0'), MIGRATION_EN, 'mục chuyển tiếng Anh của README');
});

test('hướng dẫn có mục bản 0.9.0 và mục "Chuyển từ 0.8.0" nêu đủ ba ý', () => {
  assertAll(section(guide, 'Chuyển từ 0.8.0'), MIGRATION, 'mục chuyển của hướng dẫn');
  assertAll(section(guide, 'Giữ mục tiêu và context sạch (bản 0.9.0)'), FEATURES, 'mục bản 0.9.0 của hướng dẫn');
});

test('mặc định của ba trường cấu hình nêu trong mục chuyển khớp mặc định thật của công cụ', () => {
  assert.equal(DEFAULTS.maxTickets, 8);
  assert.equal(DEFAULTS.cleanBreakEvery, 5);
  assert.equal(DEFAULTS.cleanBreakMode, 'nhac');
  for (const [name, text] of [['README', section(readme, 'Chuyển từ 0.8.0')], ['hướng dẫn', section(guide, 'Chuyển từ 0.8.0')]]) {
    assert.match(text, /`maxTickets`[^\n]*\b8\b/, `${name}: mặc định maxTickets`);
    assert.match(text, /`cleanBreakEvery`[^\n]*\b5\b/, `${name}: mặc định cleanBreakEvery`);
    assert.match(text, /`cleanBreakMode`[^\n]*`nhac`/, `${name}: mặc định cleanBreakMode`);
  }
});

test('lô đang dở không có thẻ: tf-lo kiem chỉ cảnh báo (thoát 0), đúng điều mục chuyển nói', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-tl-0-9-0-'));
  try {
    const dir = path.join(base, 'issues');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, '01-a.md'), '# 01: A\n\n**What to build:** x\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n**Vùng chạm:** a\n\n- [ ] một\n');
    const r = spawnSync(process.execPath, [TF_LO, 'kiem', dir, '--json'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const out = JSON.parse(r.stdout);
    assert.deepEqual(out.errors, []);
    assert.ok(out.warnings.length > 0, 'lô không thẻ phải có cảnh báo');
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});

// ---------- Tiêu chí 5: bản đồ hệ thống ----------

test('bản đồ hệ thống mô tả các vùng đã đổi của 0.9.0, ghi commit mới và mọi tệp chính tồn tại', () => {
  const r = spawnSync(process.execPath, [TF_LO, 'ban-do', path.join(PACKAGE_ROOT, 'docs', 'ban-do-he-thong.md'), '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const { areas, commit } = JSON.parse(r.stdout);
  const area = (n) => areas.find((a) => a.name === n);
  assert.match(commit ?? '', /^[0-9a-f]{7,40}$/);
  assert.notEqual(commit, '9ce96576bf3c', 'commit của bản đồ chưa đổi');
  assert.match(area('Lệnh').description, /đối chiếu mục tiêu/);
  assert.match(area('Lệnh').description, /số đo ký tự/);
  assert.match(area('Tài liệu').description, /luồng 0\.9\.0/);
  assert.match(area('Tài liệu').description, /chuyển từ 0\.8\.0/);
  for (const a of areas) for (const f of a.mainFiles ?? []) assert.ok(fs.existsSync(path.join(PACKAGE_ROOT, f)), `${a.name}: tệp chính ${f} không có`);
});
