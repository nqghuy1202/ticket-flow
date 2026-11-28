// Chạy bộ kiểm cấu trúc trên chính gói. Ticket sau thêm tệp vào gói thì được soát tự động ở đây.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PACKAGE_ROOT, checkPackage, formatProblems, listPackageFiles } from '../lib/check/index.mjs';

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(PACKAGE_ROOT, rel), 'utf8'));

test('gói hiện tại qua mọi quy tắc của bộ kiểm cấu trúc', async () => {
  const problems = await checkPackage(PACKAGE_ROOT);
  assert.equal(problems.length, 0, formatProblems(problems));
});

test('bản kê plugin tên ticket-flow, có mô tả, phiên bản, tác giả', () => {
  const m = readJson('.claude-plugin/plugin.json');
  assert.equal(m.name, 'ticket-flow');
  assert.ok(m.description && m.version && m.author?.name);
});

test('chợ plugin trỏ về chính gói ở gốc repo để cài từ GitHub', () => {
  const mk = readJson('.claude-plugin/marketplace.json');
  const entry = mk.plugins.find((p) => p.name === 'ticket-flow');
  assert.ok(entry, 'marketplace.json phải liệt kê ticket-flow');
  assert.equal(entry.source, './');
});

test('lệnh test là node --test và gói không khai thư viện nào', () => {
  const pkg = readJson('package.json');
  assert.equal(pkg.scripts.test, 'node --test');
  assert.equal(pkg.type, 'module');
  for (const key of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
    assert.equal(pkg[key], undefined, `package.json không được có ${key}`);
  }
  assert.ok(!fs.existsSync(path.join(PACKAGE_ROOT, 'package-lock.json')), 'không cần tệp khoá thư viện');
});

test('thư mục làm việc .scratch nằm ngoài phạm vi soát', () => {
  assert.ok(listPackageFiles(PACKAGE_ROOT).every((f) => !f.startsWith('.scratch/')));
});

test('có README nêu cách chạy bộ kiểm', () => {
  const readme = fs.readFileSync(path.join(PACKAGE_ROOT, 'README.md'), 'utf8');
  assert.match(readme, /node --test/);
});
