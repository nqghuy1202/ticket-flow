// Lệnh-con `kiem-su-kien` của bin/tf-lo.mjs: chạy như tiến trình con trên repo tạm, kiểm mã thoát và đầu ra.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { parseFactLines } from '../lib/tickets/facts.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

/** Repo tạm (không cần git: truyền --repo) với các tệp cho trước. */
function makeRepo(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-sk-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  return dir;
}

function ticketText({ kind = 'logic', facts }) {
  const factSection = facts === null ? '' : `\n## Sự kiện đã kiểm\n\n${facts}\n`;
  return `# 01: Việc\n\n**What to build:** x\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n**Loại việc:** ${kind}\n${factSection}\n- [ ] một tiêu chí\n`;
}

/** Chạy lệnh trên ticket có `facts` trong repo tạm đã có `files`. */
function kiemSuKien(t, { files = {}, facts, kind, extra = [] }) {
  const repo = makeRepo(t, files);
  const ticketFile = path.join(repo, '01-viec.md');
  fs.writeFileSync(ticketFile, ticketText({ kind, facts }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, 'kiem-su-kien', ticketFile, '--repo', repo, ...extra], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr, repo };
}

const SRC = { 'src/a.mjs': 'export function docCau() {}\nexport const docCauDai = 1;\n' };
const COMMIT = '- Commit lúc kiểm: 9a48881';

test('mọi ký hiệu có: thoát 0 và in số dòng đã kiểm', (t) => {
  const r = kiemSuKien(t, { files: SRC, facts: `- \`src/a.mjs\`: \`docCau\`, \`docCauDai\`\n${COMMIT}` });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Đã kiểm 1 dòng sự kiện/);
});

test('kịch bản thử: ký hiệu đổi tên in một dòng lệch nêu tệp và ký hiệu, thoát khác 0', (t) => {
  const r = kiemSuKien(t, { files: SRC, facts: `- \`src/a.mjs\`: \`docCau\`, \`docCu\`\n${COMMIT}` });
  assert.equal(r.code, 1);
  const lech = r.stdout.split('\n').filter((l) => l.startsWith('Lệch'));
  assert.equal(lech.length, 1);
  assert.match(lech[0], /src\/a\.mjs/);
  assert.match(lech[0], /docCu\b/);
});

test('ký hiệu chỉ là một phần của từ dài hơn bị coi là thiếu', (t) => {
  const r = kiemSuKien(t, { files: SRC, facts: '- `src/a.mjs`: `doc`, `Cau`' });
  assert.equal(r.code, 1);
  assert.equal(r.stdout.split('\n').filter((l) => l.startsWith('Lệch')).length, 2);
});

test('tệp không có: dòng lệch "không có tệp", thoát khác 0', (t) => {
  const r = kiemSuKien(t, { files: SRC, facts: '- `src/khong-co.mjs`: `docCau`' });
  assert.equal(r.code, 1);
  assert.match(r.stdout, /Lệch: src\/khong-co\.mjs: không có tệp/);
});

test('tệp là thư mục: dòng lệch nêu lý do không đọc được, thoát khác 0', (t) => {
  const r = kiemSuKien(t, { files: SRC, facts: '- `src/`: `docCau`' });
  assert.equal(r.code, 1);
  assert.match(r.stdout, /Lệch: src\/: không đọc được/);
});

test('không có mục sự kiện: thoát khác 0 kèm lời báo', (t) => {
  const r = kiemSuKien(t, { files: SRC, facts: null });
  assert.equal(r.code, 1);
  assert.match(r.stdout, /không có mục "Sự kiện đã kiểm"/);
});

test('mục sự kiện không có dòng đọc được (chỉ commit, chỉ mô tả): thoát khác 0 kèm lời báo', (t) => {
  const r = kiemSuKien(t, { files: SRC, facts: `Có 3 lệnh-con.\n${COMMIT}` });
  assert.equal(r.code, 1);
  assert.match(r.stdout, /không có dòng đọc được/);
});

test('ticket loại tài liệu: thoát 0 kèm "không cần kiểm", kể cả khi không có mục sự kiện', (t) => {
  const r = kiemSuKien(t, { files: SRC, kind: 'tai-lieu', facts: null });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /không cần kiểm/i);
});

test('dòng commit và dòng mô tả bị bỏ qua, không tính là lệch', (t) => {
  const r = kiemSuKien(t, { files: SRC, facts: `Có hai hàm: tốt.\n${COMMIT}\n- \`src/a.mjs\`: \`docCau\`` });
  assert.equal(r.code, 0, r.stdout);
  assert.match(r.stdout, /Đã kiểm 1 dòng/);
});

test('đường dẫn tuyệt đối không được đọc và báo là ngoài repo', (t) => {
  const outside = makeRepo(t, { 'ngoai.mjs': 'export const docCau = 1;\n' });
  const r = kiemSuKien(t, { files: SRC, facts: `- \`${path.join(outside, 'ngoai.mjs')}\`: \`docCau\`` });
  assert.equal(r.code, 1);
  assert.match(r.stdout, /đường dẫn ngoài repo/);
});

test('đường dẫn có ".." thoát ra ngoài repo không được đọc dù tệp có thật', (t) => {
  const outside = makeRepo(t, { 'ngoai.mjs': 'export const docCau = 1;\n' });
  const repo = makeRepo(t, SRC);
  const ticketFile = path.join(repo, '01-viec.md');
  fs.writeFileSync(ticketFile, ticketText({ facts: `- \`../${path.basename(outside)}/ngoai.mjs\`: \`docCau\`` }));
  const r = spawnSync(process.execPath, [CLI, 'kiem-su-kien', ticketFile, '--repo', repo], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /đường dẫn ngoài repo/);
});

test('liên kết trong repo trỏ ra ngoài không được đọc', (t) => {
  const outside = makeRepo(t, { 'ngoai.mjs': 'export const docCau = 1;\n' });
  const repo = makeRepo(t, SRC);
  fs.symlinkSync(path.join(outside, 'ngoai.mjs'), path.join(repo, 'lk.mjs'));
  const ticketFile = path.join(repo, '01-viec.md');
  fs.writeFileSync(ticketFile, ticketText({ facts: '- `lk.mjs`: `docCau`' }));
  const r = spawnSync(process.execPath, [CLI, 'kiem-su-kien', ticketFile, '--repo', repo], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /đường dẫn ngoài repo/);
});

test('--json có danh sách dòng đã kiểm và danh sách lệch', (t) => {
  const r = kiemSuKien(t, { files: SRC, facts: '- `src/a.mjs`: `docCau`, `docCu`', extra: ['--json'] });
  assert.equal(r.code, 1);
  const out = JSON.parse(r.stdout);
  assert.equal(out.ok, false);
  assert.deepEqual(out.checked, [{ file: 'src/a.mjs', symbols: ['docCau', 'docCu'] }]);
  assert.equal(out.mismatches.length, 1);
  assert.equal(out.mismatches[0].file, 'src/a.mjs');
  assert.equal(out.mismatches[0].symbol, 'docCu');
});

test('--json khi khớp: ok true, lệch rỗng', (t) => {
  const r = kiemSuKien(t, { files: SRC, facts: '- `src/a.mjs`: `docCau`', extra: ['--json'] });
  assert.equal(r.code, 0);
  const out = JSON.parse(r.stdout);
  assert.equal(out.ok, true);
  assert.deepEqual(out.mismatches, []);
  assert.equal(out.checked.length, 1);
});

test('parseFactLines: ký hiệu gọi hàm lấy tên, cụm từ và cờ bị bỏ qua, dạng không có dấu `', () => {
  assert.deepEqual(parseFactLines(['- `a/b.mjs`: `parseTicket(file, text)`, `su kien`, `--json`, `UsageError`']), [
    { file: 'a/b.mjs', symbols: ['parseTicket', 'UsageError'] },
  ]);
  assert.deepEqual(parseFactLines(['a/b.mjs: foo, bar']), [{ file: 'a/b.mjs', symbols: ['foo', 'bar'] }]);
  assert.deepEqual(parseFactLines(['- Commit lúc kiểm: 9a48881', 'Test có sẵn để theo lối: `x/y.mjs`']), []);
});

test('--help giữ nguyên chữ cách dùng của kich-ban và có kiem-su-kien trên dòng riêng', () => {
  const r = spawnSync(process.execPath, [CLI, '--help'], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /^ {2}kich-ban <thư-mục-lô> \[--tieu-chi-toi-da N\]/m);
  assert.match(r.stdout, /^ {2}kiem-su-kien <tệp-ticket> \[--repo <gốc-repo>\] \[--json\]$/m);
});
