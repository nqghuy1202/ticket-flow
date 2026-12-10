// Tài liệu và bản kê của bản 0.7.0: phiên bản, mục của hướng dẫn, không còn chữ cũ, bản đồ hệ thống của gói, liên kết nội bộ.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PACKAGE_ROOT, checkPackage, formatProblems } from '../lib/check/index.mjs';

const read = (rel) => fs.readFileSync(path.join(PACKAGE_ROOT, rel), 'utf8');
const guide = read('docs/huong-dan.md');
const readme = read('README.md');

/** Phần của một mục `## <tiêu đề>` tới mục `## ` kế tiếp. */
function section(text, title) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.trim() === `## ${title}` || l.trim() === `### ${title}`);
  assert.ok(start >= 0, `hướng dẫn thiếu mục "${title}"`);
  const out = [];
  for (let i = start + 1; i < lines.length && !/^## /.test(lines[i]); i++) out.push(lines[i]);
  return out.join('\n');
}

function listMarkdown(dir) {
  const out = [];
  for (const e of fs.readdirSync(path.join(PACKAGE_ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) out.push(...listMarkdown(rel));
    else if (e.name.endsWith('.md')) out.push(rel);
  }
  return out;
}

// ---------- Tiêu chí 1: phiên bản 0.7.0 ở bản kê gói và phần giới thiệu ----------

// Từ bản 0.8.0 số phiên bản cụ thể do tai-lieu-ban-0-8-0 khoá; ở đây chỉ giữ ý: hai nơi khớp nhau và không cũ hơn 0.7.0.
test('bản kê gói và dòng phiên bản của README cùng một số, không cũ hơn 0.7.0', () => {
  const manifest = JSON.parse(read('.claude-plugin/plugin.json'));
  const line = readme.split('\n').find((l) => l.startsWith('**Phiên bản hiện tại:**'));
  assert.ok(line, 'README thiếu dòng phiên bản');
  assert.ok(line.startsWith(`**Phiên bản hiện tại:** ${manifest.version} `), `README và bản kê lệch phiên bản (${manifest.version})`);
  const [major, minor] = manifest.version.split('.').map(Number);
  assert.ok(major > 0 || minor >= 7, `phiên bản ${manifest.version} cũ hơn 0.7.0`);
  const market = JSON.parse(read('.claude-plugin/marketplace.json'));
  for (const p of market.plugins ?? []) if (typeof p.version === 'string') assert.equal(p.version, manifest.version);
});

// ---------- Tiêu chí 2: hướng dẫn có mục cho từng điều ----------

const REQUIRED = [
  ['Đường nhanh và đường đầy đủ của chặng suy nghĩ', [/Đường nhanh/, /Đường đầy đủ/, /không có spec/]],
  ['Chia ticket theo chức năng', [/mỗi chức năng một ticket/i, /vùng chạm rời nhau/]],
  ['Chạy song song, mỗi ticket một worktree', [/`parallel`/, /nhan-ticket/, /nop-ticket/, /worktree riêng/]],
  ['Hai cách review', [/`ca-lo`/, /`tung-ticket`/, /`batchReviewThreshold`/]],
  // Bản 0.7.0 chỉ có một lượt cuối lô; bản 0.8.0 đổi tên mục và cho lượt kiểm chạy theo `fullCheckTiming` (câu "hàng đợi" vẫn đúng).
  ['Hai lớp kiểm của mỗi ticket', [/hàng đợi/, /`fullCheckTiming`/]],
  ['Hàng đợi lệnh nặng toàn máy', [/xep-hang/, /`heavySlots`/, /không phải `parallel`/, /queueWaitSeconds/, /khoá của tiến trình đã chết/i]],
  ['Năm trường cấu hình mới', [/`batchTargetSeconds`/, /`batchReviewThreshold`/, /`parallel`/, /`heavySlots`/, /`repo\.lightCommitGate`/]],
  ['Cổng commit nhẹ ở repo đích', [/`repo\.lightCommitGate`/, /ticket\/\*/, /git rev-parse --abbrev-ref HEAD/]],
  ['Chuyển từ 0.6.0 lên 0.7.0', [/\/ticket-flow:setup/, /lightCommitGate/, /7365/]],
];

for (const [title, patterns] of REQUIRED) {
  test(`hướng dẫn có mục "${title}" nêu đủ ý chính`, () => {
    const s = section(guide, title);
    for (const re of patterns) assert.match(s, re, `mục "${title}" thiếu ${re}`);
  });
}

test('phần giới thiệu của hướng dẫn và README nhắc bản 0.7 và trỏ tới các mục mới', () => {
  assert.match(guide, /Từ bản 0\.7 gói đặt đích cho cả lô/);
  assert.match(readme, /Lô cỡ hai chức năng trong 10 phút \(bản 0\.7\.0\)/);
  assert.match(readme, /chuyển từ 0\.6\.0 lên 0\.7\.0/);
});

test('bảng cấu hình của hướng dẫn có hàng cho năm khoá của bản 0.7.0 và nói fullCheckTiming có tác dụng (từ bản 0.8.0)', () => {
  for (const key of ['batchTargetSeconds', 'batchReviewThreshold', 'parallel', 'heavySlots', 'repo.lightCommitGate']) {
    assert.match(guide, new RegExp(`^\\| \`${key.replace('.', '\\.')}\` \\|`, 'm'), `bảng thiếu hàng ${key}`);
  }
  assert.match(guide, /^\| `fullCheckTiming` \| Thời điểm lượt kiểm đầy đủ[^\n]*Trường có tác dụng từ bản 0\.8/m);
});

// ---------- Tiêu chí 3: không còn chữ cũ ở lệnh, agent, skill và tài liệu ----------

const STALE = [
  [/\b300\b/, 'ngưỡng 300'],
  [/\b420\b/, 'ngưỡng 420'],
  [/5 đến 7 phút/, '5 đến 7 phút'],
  [/một thư mục, (lần lượt|tuần tự)/i, 'một thư mục, lần lượt'],
  [/đúng một thư mục làm việc/, 'cả lô một thư mục'],
  [/worktree (lần lượt|theo từng ticket)/, 'worktree lần lượt theo ticket'],
  [/ngân sách/i, 'ngân sách theo ticket'],
  [/10 phút theo ticket/, '10 phút theo ticket'],
];

test('quét văn bản: lệnh, agent, skill, tài liệu và README không còn chữ cũ', () => {
  const files = [...listMarkdown('commands'), ...listMarkdown('agents'), ...listMarkdown('skills'), ...listMarkdown('docs'), 'README.md'];
  assert.ok(files.length > 10);
  const hits = [];
  for (const f of files) {
    const lines = read(f).split('\n');
    lines.forEach((line, i) => {
      for (const [re, label] of STALE) if (re.test(line)) hits.push(`${f}:${i + 1}: ${label}`);
    });
  }
  assert.deepEqual(hits, []);
});

test('bộ quét bắt được chữ cũ (kiểm chính bộ quét)', () => {
  for (const [sample, label] of [
    ['ngưỡng 300 giây', 'ngưỡng 300'],
    ['mục tiêu 5 đến 7 phút', '5 đến 7 phút'],
    ['Một thư mục, tuần tự', 'một thư mục, lần lượt'],
    ['ngân sách 10 phút', 'ngân sách theo ticket'],
  ]) assert.ok(STALE.some(([re, l]) => l === label && re.test(sample)), sample);
});

// ---------- Tiêu chí 4: bản đồ hệ thống của gói ----------

test('lệnh đọc bản đồ của công cụ thoát 0 trên bản đồ của gói và in các vùng đã đổi', () => {
  const r = spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs'), 'ban-do', path.join(PACKAGE_ROOT, 'docs', 'ban-do-he-thong.md'), '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  const names = out.areas.map((a) => a.name);
  for (const n of ['Bản kê gói', 'Lệnh', 'Agent', 'Skill', 'Công cụ dòng lệnh', 'Cấu hình', 'Lô ticket', 'Tài liệu']) assert.ok(names.includes(n), `thiếu vùng ${n}`);
});

test('bản đồ của gói: tệp chính và tệp test của các vùng đều có thật, mô tả nêu luồng mới', () => {
  const r = spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs'), 'ban-do', path.join(PACKAGE_ROOT, 'docs', 'ban-do-he-thong.md'), '--json'], { encoding: 'utf8' });
  const { areas } = JSON.parse(r.stdout);
  for (const a of areas) {
    for (const f of a.mainFiles ?? []) assert.ok(fs.existsSync(path.join(PACKAGE_ROOT, f)), `${a.name}: tệp chính ${f} không có`);
    for (const m of (a.testCommand ?? '').matchAll(/test\/[\w.*-]+\.test\.mjs/g)) {
      const p = m[0];
      if (p.includes('*')) continue;
      assert.ok(fs.existsSync(path.join(PACKAGE_ROOT, p)), `${a.name}: tệp test ${p} không có`);
    }
  }
  const tools = areas.find((x) => x.name === 'Công cụ dòng lệnh');
  for (const t of ['tf-lo-nhan-ticket', 'tf-lo-nop-ticket', 'tf-lo-xep-hang']) assert.match(tools.testCommand, new RegExp(t));
  assert.ok(tools.paths.includes('lib/queue/'));
  assert.match(areas.find((x) => x.name === 'Lệnh').description, /đường nhanh/);
  assert.match(areas.find((x) => x.name === 'Agent').conventions, /worktree riêng/);
});

// ---------- Tiêu chí 5: liên kết nội bộ và bộ kiểm của gói ----------

test('bộ kiểm của gói xanh (gồm quy tắc liên kết nội bộ)', async () => {
  const problems = await checkPackage(PACKAGE_ROOT);
  assert.equal(problems.length, 0, formatProblems(problems));
});

test('mọi liên kết nội bộ của README và hướng dẫn trỏ tới tệp có thật', () => {
  for (const [file, text] of [['README.md', readme], ['docs/huong-dan.md', guide]]) {
    for (const m of text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
      const target = m[1];
      if (/^[a-z]+:/i.test(target)) continue;
      const abs = path.resolve(path.dirname(path.join(PACKAGE_ROOT, file)), target);
      assert.ok(fs.existsSync(abs), `${file}: liên kết ${target} không có tệp`);
    }
  }
});
