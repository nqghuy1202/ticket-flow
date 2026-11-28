// Kiểm chính bộ kiểm cấu trúc bằng gói mẫu tạm: xanh khi đúng, đỏ khi sai.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkFixture, j } from '../lib/check/fixture.mjs';
import { parseFrontmatter } from '../lib/check/index.mjs';

const fm = (fields, body = 'Nội dung.') =>
  `---\n${Object.entries(fields).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n${body}\n`;

/** Có vấn đề của quy tắc `rule` ở tệp `file` (và khớp `pattern` nếu có). */
function assertProblem(problems, rule, file, pattern) {
  const hit = problems.find(
    (p) => p.rule === rule && p.file === file && (!pattern || pattern.test(p.message)),
  );
  assert.ok(hit, `mong có vấn đề [${rule}] ở ${file}${pattern ? ` khớp ${pattern}` : ''}; nhận: ${JSON.stringify(problems, null, 2)}`);
}

const VALID_PACKAGE = {
  'README.md': '# Gói\n\nXem [hướng dẫn](docs/huong-dan.md#cai-dat), [trang chủ](https://example.com), [neo](#goi).\n',
  'docs/huong-dan.md': '# Hướng dẫn\n\nQuay lại [README](../README.md).\n\n```md\n[không tính](khong-co.md)\n```\n\nCũng không tính `[x](khong-co.md)`.\n',
  'commands/chao.md': fm({ description: 'Chào người dùng', 'argument-hint': '[tên]', model: 'sonnet', effort: 'high' }),
  'skills/viet-spec/SKILL.md': fm({ name: 'viet-spec', description: '"Viết spec: từ hội thoại"' }),
  'skills/viet-spec/mau.md': 'Tệp phụ của skill, không cần phần đầu tệp.\n',
  'agents/thuc-hien.md': fm({ name: 'thuc-hien', description: '>\n  Agent thực hiện\n  một ticket', tools: '\n  - Read\n  - Edit' }),
  'lib/tinh.mjs': "import fs from 'node:fs';\nimport { x } from './khac.mjs';\nexport const y = fs && x;\n",
  'lib/khac.mjs': 'export const x = 1;\n',
  'package.json': JSON.stringify({ type: 'module', scripts: { test: 'node --test' } }),
};

// Tiêu chí 1: gói rỗng (chỉ bản kê) và gói mẫu đúng chuẩn đều xanh.
test('gói rỗng chỉ có bản kê thì xanh', async () => {
  assert.deepEqual(await checkFixture(), []);
});

test('gói mẫu có lệnh, skill, agent, tài liệu, mã đúng chuẩn thì xanh', async () => {
  assert.deepEqual(await checkFixture(VALID_PACKAGE), []);
});

// Tiêu chí 2: bản kê plugin.
test('đỏ khi thiếu bản kê plugin', async () => {
  const problems = await checkFixture({ '.claude-plugin/plugin.json': null });
  assertProblem(problems, 'ban-ke-plugin', '.claude-plugin/plugin.json', /thiếu bản kê/);
});

test('đỏ khi bản kê thiếu trường bắt buộc "name"', async () => {
  const problems = await checkFixture({ '.claude-plugin/plugin.json': JSON.stringify({ description: 'x', version: '1.0.0' }) });
  assertProblem(problems, 'ban-ke-plugin', '.claude-plugin/plugin.json', /"name"/);
});

test('đỏ khi "name" của bản kê không phải kebab-case', async () => {
  const problems = await checkFixture({ '.claude-plugin/plugin.json': JSON.stringify({ name: 'Ticket Flow' }) });
  assertProblem(problems, 'ban-ke-plugin', '.claude-plugin/plugin.json', /kebab-case/);
});

test('đỏ khi bản kê không phải JSON hợp lệ', async () => {
  const problems = await checkFixture({ '.claude-plugin/plugin.json': '{ name: ticket-flow' });
  assertProblem(problems, 'ban-ke-plugin', '.claude-plugin/plugin.json', /JSON/);
});

test('đỏ khi chợ plugin thiếu owner.name hoặc source', async () => {
  const problems = await checkFixture({
    '.claude-plugin/marketplace.json': JSON.stringify({ name: 'cho-mau', plugins: [{ name: 'goi-mau' }] }),
  });
  assertProblem(problems, 'ban-ke-plugin', '.claude-plugin/marketplace.json', /owner\.name/);
  assertProblem(problems, 'ban-ke-plugin', '.claude-plugin/marketplace.json', /source/);
});

test('đỏ khi đặt thư mục thành phần bên trong .claude-plugin/', async () => {
  const problems = await checkFixture({ '.claude-plugin/commands/chao.md': fm({ description: 'x' }) });
  assertProblem(problems, 'ban-ke-plugin', '.claude-plugin/commands/chao.md', /gốc gói/);
});

// Tiêu chí 3: phần đầu tệp của lệnh, skill, agent.
test('đỏ khi lệnh mẫu thiếu "description"', async () => {
  const problems = await checkFixture({ 'commands/chao.md': fm({ 'argument-hint': '[tên]' }) });
  assertProblem(problems, 'phan-dau-tep', 'commands/chao.md', /lệnh thiếu trường bắt buộc "description"/);
});

test('đỏ khi lệnh mẫu không có phần đầu tệp', async () => {
  const problems = await checkFixture({ 'commands/chao.md': '# Chào\n\nKhông có phần đầu tệp.\n' });
  assertProblem(problems, 'phan-dau-tep', 'commands/chao.md', /thiếu phần đầu tệp/);
});

test('đỏ khi phần đầu tệp không đóng', async () => {
  const problems = await checkFixture({ 'commands/chao.md': '---\ndescription: x\n' });
  assertProblem(problems, 'phan-dau-tep', 'commands/chao.md', /không có dòng --- đóng/);
});

test('đỏ khi skill mẫu thiếu "name"', async () => {
  const problems = await checkFixture({ 'skills/viet-spec/SKILL.md': fm({ description: 'Viết spec' }) });
  assertProblem(problems, 'phan-dau-tep', 'skills/viet-spec/SKILL.md', /skill thiếu trường bắt buộc "name"/);
});

test('đỏ khi skill mẫu thiếu "description"', async () => {
  const problems = await checkFixture({ 'skills/viet-spec/SKILL.md': fm({ name: 'viet-spec' }) });
  assertProblem(problems, 'phan-dau-tep', 'skills/viet-spec/SKILL.md', /skill thiếu trường bắt buộc "description"/);
});

test('đỏ khi thư mục skill thiếu SKILL.md hoặc skill là tệp lẻ', async () => {
  const problems = await checkFixture({ 'skills/viet-spec/mau.md': 'x\n', 'skills/le.md': fm({ name: 'le', description: 'x' }) });
  assertProblem(problems, 'phan-dau-tep', 'skills/viet-spec/', /thiếu SKILL\.md/);
  assertProblem(problems, 'phan-dau-tep', 'skills/le.md', /tệp lẻ/);
});

test('đỏ khi agent mẫu thiếu "name" hoặc "description"', async () => {
  const problems = await checkFixture({
    'agents/a.md': fm({ description: 'Agent a' }),
    'agents/b.md': fm({ name: 'b' }),
  });
  assertProblem(problems, 'phan-dau-tep', 'agents/a.md', /agent thiếu trường bắt buộc "name"/);
  assertProblem(problems, 'phan-dau-tep', 'agents/b.md', /agent thiếu trường bắt buộc "description"/);
});

test('đỏ khi "effort" không thuộc low|medium|high|xhigh|max', async () => {
  const problems = await checkFixture({ 'agents/a.md': fm({ name: 'a', description: 'x', effort: 'ultra' }) });
  assertProblem(problems, 'phan-dau-tep', 'agents/a.md', /"effort"/);
});

test('đọc phần đầu tệp: chuỗi có ngoặc, giá trị nhiều dòng, danh sách', () => {
  const r = parseFrontmatter('---\nname: "a: b"\ndescription: |\n  dòng 1\n  dòng 2\ntools:\n  - Read\n  - Grep\n---\nthân\n');
  assert.ok(r.ok);
  assert.equal(r.data.name, 'a: b');
  assert.equal(r.data.description, 'dòng 1 dòng 2');
  assert.equal(r.data.tools, 'Read Grep');
  assert.equal(r.body, 'thân\n');
});

// Tiêu chí 4: nội dung cấm và liên kết gãy.
test('đỏ khi tệp mẫu chứa đường dẫn tuyệt đối của máy', async () => {
  const cases = {
    'a.md': j('Chạy ', '/Us', 'ers/', 'ten-may/du-an/x.mjs', '\n'),
    'b.md': j('Xem ', '/ho', 'me/', 'nguoi-dung/repo', '\n'),
    'c.md': j('Mở ', 'C:\\', 'Us', 'ers\\', 'ten\\repo', '\n'),
    'd.md': j('Ở ', '~/', 'Docu', 'ments/', 'repo', '\n'),
  };
  const problems = await checkFixture(cases);
  for (const file of Object.keys(cases)) assertProblem(problems, 'noi-dung-cam', file, /đường dẫn tuyệt đối/);
});

test('đỏ khi tệp mẫu chứa tên dự án gốc, kể cả trong mã', async () => {
  const problems = await checkFixture({
    'commands/chao.md': fm({ description: 'Chào' }, j('Như ở dự án ', 'A', 'M', 'S', ' cũ.')),
    'lib/x.mjs': j("export const ten = '", 'A', 'M', 'S', "';\n"),
  });
  assertProblem(problems, 'noi-dung-cam', 'commands/chao.md', /tên dự án gốc/);
  assertProblem(problems, 'noi-dung-cam', 'lib/x.mjs', /tên dự án gốc/);
});

test('đỏ khi tệp mẫu nhắc phần mềm bảng ticket', async () => {
  const problems = await checkFixture({
    'a.md': j('Nhập vào ', 'B\u1EA3ng ticket ', 'AI', '.\n'),
    'b.md': j('Chạy ai-', 'ticket-', 'board.\n'),
  });
  assertProblem(problems, 'noi-dung-cam', 'a.md', /phần mềm bảng ticket/);
  assertProblem(problems, 'noi-dung-cam', 'b.md', /phần mềm bảng ticket/);
});

test('vi phạm báo kèm số dòng', async () => {
  const problems = await checkFixture({ 'a.md': j('dòng 1\ndòng 2 ', 'A', 'M', 'S', '\n') });
  const hit = problems.find((p) => p.file === 'a.md');
  assert.equal(hit.line, 2);
});

test('đỏ khi tệp mẫu có liên kết nội bộ gãy', async () => {
  const problems = await checkFixture({
    'README.md': 'Xem [hướng dẫn](docs/khong-co.md) và ![hình](hinh/khong-co.png).\n\n[tham chiếu]: docs/cung-khong-co.md\n',
    'docs/a.md': 'Ra ngoài [gói](../../ngoai.md).\n',
  });
  assertProblem(problems, 'lien-ket-noi-bo', 'README.md', /docs\/khong-co\.md/);
  assertProblem(problems, 'lien-ket-noi-bo', 'README.md', /hinh\/khong-co\.png/);
  assertProblem(problems, 'lien-ket-noi-bo', 'README.md', /docs\/cung-khong-co\.md/);
  assertProblem(problems, 'lien-ket-noi-bo', 'docs/a.md', /ra ngoài gói/);
});

test('thư mục .scratch và node_modules nằm ngoài phạm vi soát', async () => {
  const bad = j('/Us', 'ers/', 'x/y ', 'A', 'M', 'S', ' [gãy](khong-co.md)\n');
  const problems = await checkFixture({
    '.scratch/tinh-nang/spec.md': bad,
    'node_modules/goi/README.md': bad,
    'node_modules/goi/index.js': j("import x fr", "om 'lod", "ash';\n"),
  });
  assert.deepEqual(problems, []);
});

// Tiêu chí 5: không mạng, không thư viện.
test('đỏ khi package.json khai thư viện hoặc lệnh test không phải node --test', async () => {
  const problems = await checkFixture({
    'package.json': JSON.stringify({ scripts: { test: 'jest' }, devDependencies: { jest: '^30.0.0' } }),
  });
  assertProblem(problems, 'khong-mang-khong-thu-vien', 'package.json', /devDependencies/);
  assertProblem(problems, 'khong-mang-khong-thu-vien', 'package.json', /node --test/);
});

test('đỏ khi mã nạp thư viện ngoài, mô-đun mạng, hoặc gọi mạng', async () => {
  const problems = await checkFixture({
    'lib/a.mjs': j("import _ fr", "om 'lod", "ash';\n"),
    'lib/b.mjs': j("import http fr", "om 'node:", "https';\n"),
    'lib/c.mjs': j("const r = await fet", "ch('https://example.com');\n"),
  });
  assertProblem(problems, 'khong-mang-khong-thu-vien', 'lib/a.mjs', /mô-đun ngoài/);
  assertProblem(problems, 'khong-mang-khong-thu-vien', 'lib/b.mjs', /mô-đun mạng/);
  assertProblem(problems, 'khong-mang-khong-thu-vien', 'lib/c.mjs', /gọi mạng/);
});
