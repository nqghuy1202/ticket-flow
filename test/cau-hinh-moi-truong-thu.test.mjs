// Mục "môi trường thử" (testEnv) và giới hạn ticket sửa cho một lỗi (maxFixTickets) trong cấu hình,
// cùng lời lệnh thiết lập hỏi các mục này.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PACKAGE_ROOT, createContext, parseFrontmatter } from '../lib/check/index.mjs';
import { DEFAULTS, KNOWN_KEYS, LOGIN_BY_USER } from '../lib/config/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-config.mjs');

function tempRepo(config, files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-moitruongthu-'));
  fs.mkdirSync(path.join(root, '.git'));
  for (const [rel, content] of Object.entries({ '.claude/ticket-flow.json': JSON.stringify(config), ...files })) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), content);
  }
  return root;
}
const run = (args, cwd) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' });
const base = { targetBranch: 'main' };
const cleanup = (t, root) => t.after(() => fs.rmSync(root, { recursive: true, force: true }));

// Tiêu chí 1: cấu hình cũ không có mục môi trường thử vẫn hợp lệ; in mục này ở dạng trống và giới hạn bằng ba.
test('cấu hình cũ không có testEnv vẫn hợp lệ: in mục trống và maxFixTickets bằng 3', (t) => {
  const root = tempRepo(base);
  cleanup(t, root);

  const json = run(['show', '--json'], root);
  assert.equal(json.status, 0, json.stderr);
  const c = JSON.parse(json.stdout);
  assert.deepEqual(c.testEnv, { target: '', login: '', allowWrite: false });
  assert.equal(c.maxFixTickets, 3);

  const text = run(['show'], root);
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, /^testEnv\.target: \(trống\) {2}\(mặc định\)$/m);
  assert.match(text.stdout, /^testEnv\.login: \(trống\) {2}\(mặc định\)$/m);
  assert.match(text.stdout, /^testEnv\.allowWrite: false {2}\(mặc định\)$/m);
  assert.match(text.stdout, /^maxFixTickets: 3 {2}\(mặc định\)$/m);
});

test('mặc định khai trong DEFAULTS; các khoá mới đặt được bằng --set', () => {
  assert.equal(DEFAULTS.maxFixTickets, 3);
  assert.deepEqual({ ...DEFAULTS.testEnv }, { target: '', login: '', allowWrite: false });
  for (const k of ['testEnv.target', 'testEnv.login', 'testEnv.allowWrite', 'maxFixTickets']) assert.ok(KNOWN_KEYS.includes(k), k);
});

test('giá trị hợp lệ người dùng khai được giữ nguyên', (t) => {
  const root = tempRepo({
    ...base,
    maxFixTickets: 5,
    testEnv: { target: 'http://localhost:3000', login: LOGIN_BY_USER, allowWrite: true },
  });
  cleanup(t, root);
  const r = run(['show', '--json'], root);
  assert.equal(r.status, 0, r.stderr);
  const c = JSON.parse(r.stdout);
  assert.deepEqual(c.testEnv, { target: 'http://localhost:3000', login: 'người dùng tự đăng nhập', allowWrite: true });
  assert.equal(c.maxFixTickets, 5);
});

test('propose nói rõ gói không dựng môi trường thử khi mục để trống, và hết nhắc khi đã khai', (t) => {
  const empty = tempRepo(base);
  const filled = tempRepo({ ...base, testEnv: { target: 'npm run dev', login: LOGIN_BY_USER, allowWrite: false } });
  cleanup(t, empty);
  cleanup(t, filled);
  const a = JSON.parse(run(['propose'], empty).stdout);
  assert.ok(a.notes.some((n) => /môi trường thử/.test(n) && /không dựng/.test(n)), a.notes.join('\n'));
  const b = JSON.parse(run(['propose'], filled).stdout);
  assert.ok(!b.notes.some((n) => /môi trường thử/.test(n)));
});

// Tiêu chí 2: giá trị sai thoát mã 2 kèm tên trường.
const BAD = [
  ['testEnv.allowWrite là chuỗi "yes"', { testEnv: { target: '', login: '', allowWrite: 'yes' } }, /testEnv\.allowWrite: /],
  ['testEnv.allowWrite là số 1', { testEnv: { target: '', login: '', allowWrite: 1 } }, /testEnv\.allowWrite: /],
  ['có địa chỉ nhưng cách đăng nhập rỗng', { testEnv: { target: 'http://localhost:3000', login: '', allowWrite: false } }, /testEnv\.login: /],
  ['có địa chỉ nhưng cách đăng nhập chỉ có khoảng trắng', { testEnv: { target: 'npm run dev', login: '   ', allowWrite: false } }, /testEnv\.login: /],
  ['testEnv.target không phải chuỗi', { testEnv: { target: 3000, login: LOGIN_BY_USER, allowWrite: false } }, /testEnv\.target: /],
  ['testEnv.login không phải chuỗi', { testEnv: { target: '', login: ['a'], allowWrite: false } }, /testEnv\.login: /],
  ['testEnv không phải đối tượng', { testEnv: 'co' }, /testEnv: /],
  ['maxFixTickets bằng 0', { maxFixTickets: 0 }, /maxFixTickets: /],
  ['maxFixTickets âm', { maxFixTickets: -2 }, /maxFixTickets: /],
  ['maxFixTickets là số thập phân', { maxFixTickets: 2.5 }, /maxFixTickets: /],
  ['maxFixTickets là chuỗi', { maxFixTickets: '3' }, /maxFixTickets: /],
];
for (const [name, extra, pattern] of BAD) {
  test(`giá trị sai thoát mã 2 kèm tên trường: ${name}`, (t) => {
    const root = tempRepo({ ...base, ...extra });
    cleanup(t, root);
    const r = run(['show'], root);
    assert.equal(r.status, 2);
    assert.match(r.stderr, pattern);
    assert.equal(r.stdout, '');
  });
}

test('--set với giá trị sai làm write thoát mã 2 kèm tên trường và không ghi tệp', (t) => {
  const root = tempRepo(base);
  cleanup(t, root);
  const before = fs.readFileSync(path.join(root, '.claude/ticket-flow.json'), 'utf8');
  for (const [set, field] of [
    ['testEnv.allowWrite=yes', 'testEnv.allowWrite'],
    ['maxFixTickets=0', 'maxFixTickets'],
    ['testEnv.target=http://localhost:3000', 'testEnv.login'],
  ]) {
    const r = run(['write', '--set', set], root);
    assert.equal(r.status, 2, set);
    assert.ok(r.stderr.includes(field), `${set}: ${r.stderr}`);
  }
  assert.equal(fs.readFileSync(path.join(root, '.claude/ticket-flow.json'), 'utf8'), before);
});

test('--set hợp lệ ghi được cả ba trường môi trường thử và giới hạn', (t) => {
  const root = tempRepo(base);
  cleanup(t, root);
  const w = run(['write', '--set', 'testEnv.target=http://localhost:3000', '--set', `testEnv.login=${LOGIN_BY_USER}`, '--set', 'testEnv.allowWrite=true', '--set', 'maxFixTickets=4'], root);
  assert.equal(w.status, 0, w.stderr);
  const written = JSON.parse(fs.readFileSync(path.join(root, '.claude/ticket-flow.json'), 'utf8'));
  assert.deepEqual(written.testEnv, { target: 'http://localhost:3000', login: LOGIN_BY_USER, allowWrite: true });
  assert.equal(written.maxFixTickets, 4);
});

// Tiêu chí 3: không lệnh nào của công cụ cấu hình in nội dung tệp tài khoản thử.
test('tệp tài khoản thử có thật: không lệnh-con nào in nội dung tệp ra đầu ra', (t) => {
  const secret = 'BI-MAT-TAI-KHOAN-THU-0123456789';
  const files = {
    'secrets/tai-khoan-thu.json': JSON.stringify({ user: 'thu', password: secret }),
    'secrets/tai-khoan-thu.md': `# Tài khoản thử\n\npassword: ${secret}\n`,
    'secrets/tai-khoan-thu.env': `PASSWORD=${secret}\n`,
  };
  for (const login of ['secrets/tai-khoan-thu.json', 'secrets/tai-khoan-thu.md', 'secrets/tai-khoan-thu.env']) {
    const root = tempRepo({ ...base, testEnv: { target: 'http://localhost:3000', login, allowWrite: false } }, files);
    cleanup(t, root);
    const calls = [['show'], ['show', '--json'], ['detect'], ['propose'], ['write']];
    for (const args of calls) {
      const r = run(args, root);
      assert.equal(r.status, 0, `${args.join(' ')}: ${r.stderr}`);
      assert.ok(!r.stdout.includes(secret), `${args.join(' ')} lộ nội dung tệp ${login}`);
      assert.ok(!r.stderr.includes(secret), `${args.join(' ')} lộ nội dung tệp ${login} ở stderr`);
    }
    // Đường dẫn thì được in (người dùng cần thấy mình đã khai gì); nội dung thì không.
    assert.match(run(['show'], root).stdout, new RegExp(login.replace(/\./g, '\\.')));
  }
});

test('giá trị sai ở testEnv.login không làm lộ nội dung tệp tài khoản thử trong thông báo lỗi', (t) => {
  const secret = 'BI-MAT-KHAC-9876543210';
  const root = tempRepo(
    { ...base, testEnv: { target: 'x', login: 'secrets/a.json', allowWrite: 'yes' } },
    { 'secrets/a.json': secret },
  );
  cleanup(t, root);
  const r = run(['show'], root);
  assert.equal(r.status, 2);
  assert.ok(!r.stdout.includes(secret) && !r.stderr.includes(secret));
});

// Tiêu chí 4: văn bản lệnh thiết lập.
const body = parseFrontmatter(createContext(PACKAGE_ROOT).read('commands/setup.md')).body;
const step3 = (() => {
  const start = body.indexOf('## Bước 3:');
  return body.slice(start, body.indexOf('## Bước 4:'));
})();
const step4 = body.slice(body.indexOf('## Bước 4:'), body.indexOf('## Bước 5:'));

test('lệnh thiết lập hỏi từng trường của môi trường thử và giới hạn ticket sửa, kèm giải thích', () => {
  for (const key of ['testEnv.target', 'testEnv.login', 'testEnv.allowWrite', 'maxFixTickets']) {
    assert.ok(KNOWN_KEYS.includes(key), `${key} phải là khoá cấu hình`);
    assert.ok(step3.includes(`\`${key}\``), `bước 3 phải hỏi ${key}`);
  }
  assert.match(step3, /địa chỉ để mở[^\n]*hoặc lệnh bật/);
  assert.match(step3, /đường dẫn tới một tệp tài khoản thử/);
  assert.ok(step3.includes(`\`${LOGIN_BY_USER}\``), 'phải nêu giá trị "người dùng tự đăng nhập"');
  assert.match(step3, /có cho ghi dữ liệu khi thử/);
  assert.match(step3, new RegExp(`\`maxFixTickets\`[^\\n]*mặc định ${DEFAULTS.maxFixTickets}\\b`));
});

test('lệnh thiết lập cho phép để trống mục môi trường thử', () => {
  assert.match(step3, /Cả mục được phép để trống/);
  assert.match(step3, /chưa có môi trường thử/);
});

test('lệnh thiết lập nói rõ gói không dựng môi trường thử và không in nội dung tệp tài khoản', () => {
  assert.match(step3, /gói không dựng môi trường thử/);
  assert.match(step3, /không in nội dung tệp này/);
  assert.match(step4, /gói không dựng môi trường thử/);
});

test('ví dụ --set của mục mới dùng khoá có thật và lệnh mẫu hợp lệ khi chạy thật', (t) => {
  assert.match(body, /--set testEnv\.target=http:\/\/localhost:3000/);
  const root = tempRepo(base);
  cleanup(t, root);
  const w = run(['write', '--set', 'testEnv.target=http://localhost:3000', '--set', 'testEnv.login=người dùng tự đăng nhập', '--set', 'testEnv.allowWrite=false', '--set', 'maxFixTickets=3'], root);
  assert.equal(w.status, 0, w.stderr);
});
