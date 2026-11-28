// Kiểm cấu trúc lệnh thiết lập (commands/setup.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { CONFIG_FILE } from '../lib/config/index.mjs';

const FILE = 'commands/setup.md';
const ctx = createContext(PACKAGE_ROOT);
const CLI = 'node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs"';

// Tiêu chí 5: lệnh tồn tại, đủ phần đầu tệp, có bước trình đề xuất trước khi ghi.
test('lệnh thiết lập tồn tại và có description ở phần đầu tệp', () => {
  assert.ok(ctx.files.includes(FILE), `thiếu ${FILE}`);
  const fm = parseFrontmatter(ctx.read(FILE));
  assert.ok(fm.ok, fm.error);
  assert.ok(fm.data.description?.trim(), 'thiếu description');
  assert.ok(!fm.data['argument-hint'] || fm.data['argument-hint'].trim(), 'argument-hint không được trống');
});

test('lệnh thiết lập trình bản đề xuất, chờ duyệt, rồi mới ghi', () => {
  const body = parseFrontmatter(ctx.read(FILE)).body;
  const propose = body.indexOf(`${CLI} propose`);
  const approve = body.search(/chờ người dùng duyệt/);
  const write = body.indexOf(`${CLI} write`);
  assert.ok(propose !== -1, 'phải gọi tf-config propose');
  assert.ok(approve !== -1, 'phải có bước chờ người dùng duyệt');
  assert.ok(write !== -1, 'phải gọi tf-config write');
  assert.ok(propose < approve && approve < write, 'thứ tự phải là: đề xuất → duyệt → ghi');
  // Mọi lần gọi ghi đều nằm sau bước duyệt.
  assert.equal(body.slice(0, approve).includes(`${CLI} write`), false);
});

test('lệnh thiết lập gọi CLI qua CLAUDE_PLUGIN_ROOT và nêu các hành vi bắt buộc', () => {
  const text = ctx.read(FILE);
  const calls = text.match(/tf-config\.mjs"/g) ?? [];
  assert.ok(calls.length >= 3);
  assert.equal((text.match(/[^"/]bin\/tf-config\.mjs/g) ?? []).length, 0, 'gọi CLI phải qua "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs"');
  assert.ok(text.includes(CONFIG_FILE), 'nêu đúng tên tệp cấu hình');
  assert.match(text, /cổng kiểm của mỗi ticket chỉ còn bước review/);
  assert.match(text, /không commit/i);
  assert.match(text, /giá trị cũ .*là mặc định/);
  for (const what of ['nhánh mặc định', 'lệnh test', 'hook commit', 'ghép code với tài liệu', 'thuật ngữ', 'ADR']) {
    assert.ok(text.includes(what), `phải dò: ${what}`);
  }
});
