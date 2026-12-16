// Lệnh `/ticket-flow:lan` và hai agent của làn (commands/lan.md, agents/lane-implementer.md, agents/lane-reviewer.md).
// Phần điều phối bằng lời nhắc không chạy được trong test; ở đây kiểm lời nhắc nêu đủ trình tự và giới hạn cứng,
// mọi lệnh-con nó nhắc có thật trong công cụ `tf-lan` (chạy công cụ thật), kích thước và phần đầu tệp, và tài liệu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { PACKAGE_ROOT, checkPackage, createContext, formatProblems, parseFrontmatter } from '../lib/check/index.mjs';

const ctx = createContext(PACKAGE_ROOT);
const COMMAND = 'commands/lan.md';
const IMPLEMENTER = 'agents/lane-implementer.md';
const REVIEWER = 'agents/lane-reviewer.md';
const NEW_FILES = [COMMAND, IMPLEMENTER, REVIEWER];
const LIMITS = { [COMMAND]: 10 * 1024, [IMPLEMENTER]: 6 * 1024, [REVIEWER]: 6 * 1024 };
const read = (f) => ctx.read(f);
const frontmatter = (f) => {
  const fm = parseFrontmatter(read(f));
  assert.ok(fm.ok, `${f}: ${fm.error}`);
  return fm.data;
};

/** Lệnh-con thật của công cụ, đọc từ đầu ra `--help` của CLI. */
function realSubcommands() {
  const r = spawnSync(process.execPath, [path.join(PACKAGE_ROOT, 'bin', 'tf-lan.mjs'), '--help'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const m = /Lệnh-con: (.+)/.exec(r.stdout);
  assert.ok(m, 'đầu ra --help không có dòng "Lệnh-con:"');
  return m[1].split(',').map((s) => s.trim());
}

/** Lệnh-con được nhắc trong văn bản: sau `tf-lan.mjs"`, sau `<tf-lan>`, hoặc đầu một lệnh `<tên> <thư-mục-tính-năng>`. */
function mentionedSubcommands(text) {
  const out = new Set();
  const patterns = [/tf-lan\.mjs"?\s+([a-z][a-z-]*)/g, /<tf-lan>\s+([a-z][a-z-]*)/g, /`([a-z][a-z-]*) <thư-mục-tính-năng>/g];
  for (const re of patterns) for (const m of text.matchAll(re)) out.add(m[1]);
  return out;
}

// ---------- Tiêu chí 3: mọi lệnh-con được nhắc đều có thật ----------

test('hàm tìm lệnh-con nhận ba dạng viết và bỏ qua chỗ giữ chỗ', () => {
  const text = 'node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lan.mjs" duyet <d>; <tf-lan> xong-moc <d>; `tra-loi <thư-mục-tính-năng> --x`; tf-lan.mjs" <lệnh-con> <d>';
  assert.deepEqual([...mentionedSubcommands(text)].sort(), ['duyet', 'tra-loi', 'xong-moc']);
});

test('mọi lệnh-con tf-lan nhắc trong ba tệp mới có trong danh sách của công cụ', () => {
  const real = new Set(realSubcommands());
  for (const f of NEW_FILES) {
    const names = mentionedSubcommands(read(f));
    assert.ok(names.size > 0, `${f} không nhắc lệnh-con nào`);
    for (const name of names) assert.ok(real.has(name), `${f} nhắc lệnh-con không có: ${name}`);
  }
});

test('lời lệnh nhắc đủ các lệnh-con của sáu bước', () => {
  const names = mentionedSubcommands(read(COMMAND));
  for (const need of ['kiem', 'duyet', 'nhan', 'cho', 'xem', 'tra-loi', 'kiem-day-du', 'xong']) {
    assert.ok(names.has(need), `lời lệnh thiếu lệnh-con ${need}`);
  }
});

test('agent thực hiện nhắc xong-moc và hoi; reviewer nhắc ghi-review', () => {
  const impl = mentionedSubcommands(read(IMPLEMENTER));
  assert.ok(impl.has('xong-moc') && impl.has('hoi'));
  assert.ok(mentionedSubcommands(read(REVIEWER)).has('ghi-review'));
});

// ---------- Tiêu chí 2 và 4: phần đầu tệp, kích thước, kiểm gói ----------

test('lời lệnh có phần đầu tệp đủ trường bắt buộc', () => {
  const fm = frontmatter(COMMAND);
  assert.ok(fm.description && fm.description.length > 20);
  assert.ok(fm['argument-hint']);
});

test('hai agent mới có đủ trường bắt buộc, đúng model và mức suy luận', () => {
  const impl = frontmatter(IMPLEMENTER);
  const rev = frontmatter(REVIEWER);
  const baseImpl = frontmatter('agents/implementer.md');
  const baseRev = frontmatter('agents/reviewer.md');
  assert.equal(impl.name, 'lane-implementer');
  assert.equal(rev.name, 'lane-reviewer');
  for (const fm of [impl, rev]) assert.ok(fm.description && fm.tools);
  assert.equal(impl.model, baseImpl.model);
  assert.equal(impl.effort, baseImpl.effort);
  assert.equal(rev.model, baseRev.model);
  assert.equal(rev.effort, baseRev.effort);
  assert.equal(impl.model, 'claude-sonnet-5-5');
  assert.equal(impl.effort, 'medium');
  assert.equal(rev.effort, 'high');
});

test('reviewer của làn không có công cụ sửa tệp', () => {
  const tools = frontmatter(REVIEWER).tools.split(',').map((s) => s.trim());
  for (const t of ['Edit', 'Write', 'MultiEdit', 'NotebookEdit']) assert.ok(!tools.includes(t), `reviewer có công cụ ${t}`);
});

test('ba tệp mới nằm trong giới hạn kích thước', () => {
  for (const f of NEW_FILES) {
    const size = Buffer.byteLength(read(f), 'utf8');
    assert.ok(size > 1000, `${f} quá ngắn (${size})`);
    assert.ok(size < LIMITS[f], `${f} ${size} byte, giới hạn ${LIMITS[f]}`);
  }
});

test('kiểm gói xanh với ba tệp mới', async () => {
  const problems = await checkPackage(PACKAGE_ROOT);
  assert.deepEqual(problems, [], formatProblems(problems));
});

// ---------- Tiêu chí 1: lời lệnh ----------

test('lời lệnh nêu đủ sáu bước theo thứ tự', () => {
  const text = read(COMMAND);
  const heads = [...text.matchAll(/^## Bước (\d): /gm)].map((m) => Number(m[1]));
  assert.deepEqual(heads, [1, 2, 3, 4, 5, 6]);
});

test('lời lệnh chờ người dùng đồng ý rõ ràng trước khi chạy duyet và đề nghị tách việc trên 5 mốc', () => {
  const text = read(COMMAND);
  const step2 = text.slice(text.indexOf('## Bước 2'), text.indexOf('## Bước 3'));
  assert.match(step2, /đồng ý rõ ràng/);
  assert.ok(step2.indexOf('đồng ý rõ ràng') < step2.indexOf('chạy `duyet <thư-mục-tính-năng>`'));
  assert.match(step2, /trên 5 mốc/);
  assert.match(step2, /tách/);
  assert.match(text, /ví dụ số/);
});

test('lời lệnh nêu chạy tiếp sau khi bị ngắt, reviewer dùng lại, thông báo chạm đích và đường nhắn tin', () => {
  const text = read(COMMAND);
  assert.match(text, /Phiên bị ngắt: chạy lại lệnh với thư mục tính năng/);
  assert.match(text, /dùng tiếp đúng reviewer cũ/);
  assert.match(text, /SendMessage/);
  assert.match(text, /đúng một lần phần đã xong, phần còn lại và lý do/);
  assert.match(text, /chạy cùng lúc: `kiem-day-du/);
  assert.match(text, /chỉ khi thoát 0 mới báo hoàn thành/i);
});

test('lời báo cuối nêu việc đã làm, cách tự mở xem, số phút so với đích, điều chưa kiểm được và bản này chưa có vòng tự thử', () => {
  const step6 = read(COMMAND).split('## Bước 6')[1];
  for (const re of [/việc đã làm/, /cách tự mở xem/, /số phút so với đích/, /điều chưa kiểm được/, /chưa có vòng tự thử/]) assert.match(step6, re);
});

test('ba tệp mới có giới hạn cứng: không gộp, không push, không đụng nhánh đích, không deploy, không lệnh gộp hay push thật', () => {
  for (const f of NEW_FILES) {
    const text = read(f);
    assert.match(text, /không gộp/, `${f} thiếu "không gộp"`);
    assert.match(text, /không push/, `${f} thiếu "không push"`);
    assert.match(text, /nhánh đích/, `${f} thiếu nhánh đích`);
    assert.doesNotMatch(text, /git\s+(push|merge|rebase|reset --hard)\b/, `${f} có lệnh git gộp hay push`);
  }
  assert.match(read(COMMAND), /không deploy/);
  assert.match(read(COMMAND), /Phiên này điều phối, không viết code/);
  assert.match(read(COMMAND), /Không đọc toàn văn nhật ký kiểm khi kết quả xanh/);
});

// ---------- Tiêu chí 2: luật riêng của hai agent ----------

test('agent thực hiện nêu đủ luật riêng của làn', () => {
  const text = read(IMPLEMENTER);
  assert.match(text, /mỗi mốc một commit|Commit đúng một lần cho mốc/);
  assert.match(text, /xong-moc/);
  assert.match(text, /Không chạy lint, typecheck hay cả bộ test/);
  assert.match(text, /tiêu chí của mốc, ví dụ đã chốt trong trang, và lỗi từng gặp/);
  assert.match(text, /đúng một lần ở mốc cuối, trừ khi/);
  assert.match(text, /kết thúc lượt bằng đúng câu hỏi/);
  assert.match(text, /tối đa 10 dòng/);
  assert.match(text, /phát hiện review chưa xử lý/);
});

test('reviewer nêu đủ luật riêng của làn', () => {
  const text = read(REVIEWER);
  assert.match(text, /Chỉ đọc/);
  assert.match(text, /phần thay đổi của từng mốc|Review một mốc/);
  for (const re of [/Trang:/, /Test:/, /Bảo mật:/, /Nơi gọi:/, /ca biên/]) assert.match(text, re);
  assert.match(text, /ghi-review/);
  assert.match(text, /Lượt cuối/);
  assert.match(text, /toàn bộ thay đổi của nhánh/);
  assert.match(text, /Chỉ trượt vì lỗi thật có tình huống gây lỗi cụ thể/);
  assert.match(text, /Không chạy lint, typecheck hay cả bộ test/);
});

// ---------- Tiêu chí 5: tài liệu ----------

const trial = (text) => /bản chạy thử|trial/i.test(text);

test('README có mục một làn ở phần tiếng Việt và phần tiếng Anh, nói rõ là bản chạy thử và nêu đích', () => {
  const readme = read('README.md');
  const [vi, en] = readme.split('# ticket-flow (English)');
  assert.ok(en, 'README không có phần tiếng Anh');
  const viSec = vi.split('## Một làn (bản chạy thử)')[1]?.split(/\n## /)[0];
  const enSec = en.split('## One lane (trial version)')[1]?.split(/\n## /)[0];
  assert.ok(viSec, 'thiếu mục một làn ở phần tiếng Việt');
  assert.ok(enSec, 'thiếu mục một làn ở phần tiếng Anh');
  for (const sec of [viSec, enSec]) {
    assert.match(sec, /\/ticket-flow:lan/);
    assert.ok(trial(sec));
    assert.match(sec, /8 /);
    assert.match(sec, /20 /);
  }
  assert.match(viSec, /Khi nào dùng/);
  assert.match(enSec, /When to use it/);
});

test('hướng dẫn và bản đồ hệ thống có phần một làn', () => {
  const guide = read('docs/huong-dan.md');
  const sec = guide.split('## Một làn (bản chạy thử)')[1]?.split(/\n## /)[0];
  assert.ok(sec, 'hướng dẫn thiếu mục một làn');
  assert.match(sec, /Khi nào dùng/);
  assert.match(sec, /Đích thời gian/);
  assert.match(sec, /Đây là bản chạy thử/);
  assert.match(sec, /chưa có vòng tự thử/);
  const map = read('docs/ban-do-he-thong.md');
  const region = map.split('\n## Làn\n')[1]?.split(/\n## /)[0];
  assert.ok(region, 'bản đồ thiếu vùng Làn');
  assert.match(region, /bản chạy thử/);
  assert.match(region, /commands\/lan\.md/);
  assert.match(region, /\*\*Lệnh test:\*\*/);
});
