// Cảnh báo hook nặng đầu lô: lệnh con `bat-dau-phien --repo` của `bin/tf-lo.mjs` trên repo tạm.
// Giờ luôn truyền cố định (`--gio`); không mạng, không git, không đồng hồ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { TIMELINE_FILE } from '../lib/tickets/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const HOOK = { commitHook: true, hookChecks: ['npm run lint', 'npm run typecheck', 'npm test'] };
const WARNING = /Cảnh báo hook nặng/;

function run(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const ticket = (n, extra = '') => `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** None\n\n**Status:** ${extra ? 'dat' : 'dang-chay'}\n\n- [ ] một\n${extra}`;

/** Repo tạm có cấu hình và lô mới `moi`; `old` (hoặc danh sách) thêm các lô cũ có tệp số đo và kết quả với giây thực hiện, giây hook. */
function makeRepo(t, { repo, config = true, old = [] }) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tf-hook-nang-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, '.git'));
  if (config) {
    fs.mkdirSync(path.join(root, '.claude'));
    fs.writeFileSync(path.join(root, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', ...(repo === undefined ? {} : { repo }) }));
  }
  const current = path.join(root, '.scratch', 'moi', 'issues');
  fs.mkdirSync(current, { recursive: true });
  fs.writeFileSync(path.join(current, '01-a.md'), ticket('01'));
  old.forEach(({ name, implement, hook, mtime }) => {
    const dir = path.join(root, '.scratch', name, 'issues');
    fs.mkdirSync(dir, { recursive: true });
    const result = `\n## Kết quả\n\n- Trạng thái: dat\n- Thời gian (giây): thực hiện ${implement}, tổng ${implement}\n- Số đo lượt agent: commit 5, giây hook ${hook}\n`;
    fs.writeFileSync(path.join(dir, '01-a.md'), ticket('01', result));
    const file = path.join(dir, TIMELINE_FILE);
    fs.writeFileSync(file, JSON.stringify({ tickets: {} }));
    fs.utimesSync(file, mtime, mtime);
  });
  return { root, current };
}

const start = (current, root, ...more) => run(['bat-dau-phien', current, '--gio', '1000', ...(root === null ? [] : ['--repo', root]), ...more]);
const json = (current, root) => {
  const r = start(current, root, '--json');
  assert.equal(r.code, 0, r.stdout + r.stderr);
  return JSON.parse(r.stdout);
};
const warningLines = (text) => text.split('\n').filter((l) => WARNING.test(l));

test('hook nặng, cờ nhẹ tắt, lô cũ có 5.582 giây thực hiện và 1.151 giây hook: heavyHook có cờ và hai số, bản chữ có đúng một dòng cảnh báo kèm số', (t) => {
  const { root, current } = makeRepo(t, { repo: HOOK, old: [{ name: 'cu', implement: 5582, hook: 1151, mtime: 5000 }] });
  const out = json(current, root);
  assert.equal(out.heavyHook.warn, true);
  assert.equal(out.heavyHook.hookSeconds, 1151);
  assert.equal(warningLines(out.heavyHook.line).length, 1, 'khoá line là đúng một dòng cảnh báo, để lời lệnh (dùng --json) chuyển cho người dùng');
  assert.ok(start(current, root).stdout.includes(out.heavyHook.line), 'bản chữ in đúng dòng đó');
  assert.ok(Math.abs(out.heavyHook.hookRate - 1151 / 5582) < 1e-9);
  const text = start(current, root);
  assert.equal(text.code, 0, text.stderr);
  const lines = warningLines(text.stdout);
  assert.equal(lines.length, 1, text.stdout);
  assert.match(lines[0], /1\.151 giây hook/);
  assert.match(lines[0], /20,6%/);
  assert.match(lines[0], /\/ticket-flow:setup/);
  assert.match(lines[0], /3 lệnh/);
});

test('hook nặng nhưng không có lô nào khác có số đo: có cảnh báo, không kèm số (hai số null)', (t) => {
  const { root, current } = makeRepo(t, { repo: HOOK });
  const out = json(current, root);
  assert.equal(out.heavyHook.warn, true);
  assert.equal(out.heavyHook.hookSeconds, null);
  assert.equal(out.heavyHook.hookRate, null);
  const lines = warningLines(start(current, root).stdout);
  assert.equal(lines.length, 1);
  assert.doesNotMatch(lines[0], /giây hook,|%/);
});

test('nhiều lô cũ: lấy lô có tệp số đo sửa gần nhất; lô chưa có số đo hook bị bỏ qua', (t) => {
  const { root, current } = makeRepo(t, {
    repo: HOOK,
    old: [
      { name: 'xa', implement: 1000, hook: 100, mtime: 1000 },
      { name: 'gan', implement: 2000, hook: 800, mtime: 9000 },
      { name: 'moi-nhat-khong-hook', implement: 3000, hook: 0, mtime: 20000 },
    ],
  });
  // Lô mới nhất không ghi giây hook: xoá dòng số đo lượt của nó.
  const bare = path.join(root, '.scratch', 'moi-nhat-khong-hook', 'issues', '01-a.md');
  fs.writeFileSync(bare, fs.readFileSync(bare, 'utf8').replace(/- Số đo lượt agent:.*\n/, ''));
  const out = json(current, root);
  assert.equal(out.heavyHook.hookSeconds, 800);
  assert.ok(Math.abs(out.heavyHook.hookRate - 0.4) < 1e-9);
});

test('lô đang chạy không tự làm lô cũ của chính nó', (t) => {
  const { root, current } = makeRepo(t, { repo: HOOK });
  const file = path.join(current, '01-a.md');
  fs.writeFileSync(file, ticket('01', '\n## Kết quả\n\n- Trạng thái: dat\n- Thời gian (giây): thực hiện 1000, tổng 1000\n- Số đo lượt agent: commit 5, giây hook 500\n'));
  fs.writeFileSync(path.join(current, TIMELINE_FILE), JSON.stringify({ tickets: {} }));
  assert.equal(json(current, root).heavyHook.hookSeconds, null);
});

// Các ca không cảnh báo: heavyHook là null và không có dòng cảnh báo.
const quiet = (name, build, { passRepo = true } = {}) =>
  test(`không cảnh báo: ${name}`, (t) => {
    const { root, current } = makeRepo(t, build);
    const out = json(current, passRepo ? root : null);
    assert.equal(out.heavyHook, null);
    assert.ok('heavyHook' in out, 'khoá heavyHook luôn có trong JSON');
    assert.equal(warningLines(start(current, passRepo ? root : null).stdout).length, 0);
  });

quiet('không truyền --repo', { repo: HOOK, old: [{ name: 'cu', implement: 5582, hook: 1151, mtime: 5000 }] }, { passRepo: false });
quiet('repo không có cấu hình', { config: false });
quiet('repo không có hook', { repo: { commitHook: false, hookChecks: ['npm test'] } });
quiet('lệnh kiểm của hook trống', { repo: { commitHook: true, hookChecks: [] } });
quiet('cờ cổng nhẹ bật', { repo: { ...HOOK, lightCommitGate: true } });

test('bật cờ cổng nhẹ rồi chạy lại: lần một có đúng một dòng cảnh báo, lần hai không có', (t) => {
  const { root, current } = makeRepo(t, { repo: HOOK, old: [{ name: 'cu', implement: 5582, hook: 1151, mtime: 5000 }] });
  assert.equal(warningLines(start(current, root).stdout).length, 1);
  fs.writeFileSync(path.join(root, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', repo: { ...HOOK, lightCommitGate: true } }));
  assert.equal(warningLines(start(current, root).stdout).length, 0);
});

test('lời lệnh chạy lô dặn chuyển nguyên dòng cảnh báo của heavyHook cho người dùng, một lần', () => {
  const begin = fs.readFileSync(path.join(PACKAGE_ROOT, 'commands', 'begin.md'), 'utf8');
  assert.match(begin, /heavyHook/);
  assert.match(begin, /heavyHook\.line/);
});

test('--repo không phải thư mục: lệnh vẫn thoát 0, heavyHook là null, không có dòng cảnh báo', (t) => {
  const { current } = makeRepo(t, { repo: HOOK });
  const r = run(['bat-dau-phien', current, '--gio', '1000', '--repo', path.join(os.tmpdir(), 'khong-co-thu-muc-nay'), '--json']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(JSON.parse(r.stdout).heavyHook, null);
});
