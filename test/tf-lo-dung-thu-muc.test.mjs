// Lệnh-con `dung-thu-muc-lo` của bin/tf-lo.mjs: chạy CLI thật trên checkout chính và thư mục lô tạm, không mạng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

/** Dựng checkout chính (có các thư mục phụ thuộc) và thư mục lô (có tệp .git) trong một thư mục tạm. */
function setup(t, { mainDirs = ['node_modules', 'svc/node_modules'], depDirs = ['node_modules', 'svc/node_modules'], worktree = true } = {}) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-dep-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const main = path.join(base, 'main');
  const wt = path.join(base, 'wt');
  fs.mkdirSync(main);
  fs.mkdirSync(wt);
  for (const d of mainDirs) fs.mkdirSync(path.join(main, d), { recursive: true });
  if (worktree) fs.writeFileSync(path.join(wt, '.git'), 'gitdir: /nowhere\n');
  if (depDirs) {
    fs.mkdirSync(path.join(wt, '.claude'));
    fs.writeFileSync(path.join(wt, '.claude', 'ticket-flow.json'), JSON.stringify({ depDirs }));
  }
  return { base, main, wt };
}

function run(wt, main, extra = []) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, 'dung-thu-muc-lo', wt, '--checkout-chinh', main, ...extra], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** Ảnh chụp hệ tệp (đường dẫn, loại, đích liên kết) để so trước và sau. */
function snapshot(root) {
  const out = [];
  const walk = (p) => {
    const st = fs.lstatSync(p);
    out.push(`${path.relative(root, p)}|${st.isSymbolicLink() ? `link:${fs.readlinkSync(p)}` : st.isDirectory() ? 'dir' : 'file'}`);
    if (st.isDirectory() && !st.isSymbolicLink()) for (const n of fs.readdirSync(p).sort()) walk(path.join(p, n));
  };
  walk(root);
  return out;
}

test('lần đầu tạo liên kết tuyệt đối cho thư mục gốc và lồng (tạo thư mục cha), chạy lại không đổi gì', (t) => {
  const { main, wt } = setup(t);
  const first = run(wt, main, ['--json']);
  assert.equal(first.code, 0, first.stdout + first.stderr);
  assert.deepEqual(JSON.parse(first.stdout).results.map((r) => [r.dir, r.status]), [['node_modules', 'da-tao'], ['svc/node_modules', 'da-tao']]);
  for (const d of ['node_modules', 'svc/node_modules']) {
    assert.ok(fs.lstatSync(path.join(wt, d)).isSymbolicLink());
    assert.equal(fs.readlinkSync(path.join(wt, d)), path.join(main, d));
  }
  const before = snapshot(wt);
  const second = run(wt, main, ['--json']);
  assert.equal(second.code, 0, second.stdout + second.stderr);
  assert.deepEqual(JSON.parse(second.stdout).results.map((r) => r.status), ['da-san-sang', 'da-san-sang']);
  assert.deepEqual(snapshot(wt), before);
  assert.match(run(wt, main).stdout, /đã sẵn sàng/);
});

test('không có cấu hình thì dùng thư mục phụ thuộc mặc định ở gốc', (t) => {
  const { main, wt } = setup(t, { depDirs: null });
  const r = run(wt, main);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(fs.readlinkSync(path.join(wt, 'node_modules')), path.join(main, 'node_modules'));
});

test('liên kết sai đích: thoát 1, nêu đường dẫn và đích hiện tại, không sửa', (t) => {
  const { base, main, wt } = setup(t, { depDirs: ['node_modules'] });
  fs.mkdirSync(path.join(base, 'other'));
  fs.symlinkSync(path.join(base, 'other'), path.join(wt, 'node_modules'), 'dir');
  const before = snapshot(wt);
  const r = run(wt, main);
  assert.equal(r.code, 1);
  assert.ok(r.stdout.includes(path.join(wt, 'node_modules')) && r.stdout.includes(path.join(base, 'other')), r.stdout);
  assert.deepEqual(snapshot(wt), before);
});

test('liên kết vòng (trỏ về chính nó, hay trỏ vào trong nó): thoát 1, báo liên kết vòng, không sửa', (t) => {
  for (const target of ['node_modules', 'node_modules/sub']) {
    const { main, wt } = setup(t, { depDirs: ['node_modules'] });
    fs.symlinkSync(target === 'node_modules' ? path.join(wt, 'node_modules') : path.join(wt, target), path.join(wt, 'node_modules'));
    const before = snapshot(wt);
    const r = run(wt, main);
    assert.equal(r.code, 1, r.stdout);
    assert.match(r.stdout, /liên kết vòng/);
    assert.ok(r.stdout.includes(path.join(wt, 'node_modules')));
    assert.deepEqual(snapshot(wt), before);
  }
});

test('thư mục thật ở chỗ cần liên kết: thoát 1, không xoá', (t) => {
  const { main, wt } = setup(t, { depDirs: ['node_modules'] });
  fs.mkdirSync(path.join(wt, 'node_modules', 'pkg'), { recursive: true });
  fs.writeFileSync(path.join(wt, 'node_modules', 'pkg', 'a.js'), 'x');
  const before = snapshot(wt);
  const r = run(wt, main);
  assert.equal(r.code, 1);
  assert.match(r.stdout, /thư mục thật/);
  assert.ok(r.stdout.includes(path.join(wt, 'node_modules')));
  assert.deepEqual(snapshot(wt), before);
});

test('thư mục thật ở chỗ cần liên kết: thông báo nêu đường dẫn và bước dời ra ngoài rồi chạy lại, JSON có gợi ý, đĩa không đổi', (t) => {
  const { main, wt } = setup(t, { depDirs: ['node_modules', 'svc/node_modules'] });
  fs.mkdirSync(path.join(wt, 'node_modules', 'pkg'), { recursive: true });
  fs.writeFileSync(path.join(wt, 'node_modules', 'pkg', 'a.js'), 'x');
  const before = snapshot(wt);
  const dir = path.join(wt, 'node_modules');
  const text = run(wt, main);
  assert.equal(text.code, 1);
  assert.ok(text.stdout.includes(dir));
  assert.match(text.stdout, /Dời thư mục thật/);
  assert.match(text.stdout, /ngoài thư mục lô/);
  assert.match(text.stdout, /chạy lại/);
  const json = JSON.parse(run(wt, main, ['--json']).stdout);
  const bad = json.results.find((r) => r.dir === 'node_modules');
  assert.equal(bad.status, 'loi');
  assert.ok(bad.hint.includes(dir) && /ngoài thư mục lô/.test(bad.hint));
  assert.equal(fs.readFileSync(path.join(dir, 'pkg', 'a.js'), 'utf8'), 'x');
  assert.deepEqual(snapshot(wt).filter((l) => l.startsWith('node_modules')), before.filter((l) => l.startsWith('node_modules')));
});

test('tệp thật ở chỗ cần liên kết: lỗi như cũ, không kèm gợi ý dời thư mục', (t) => {
  const { main, wt } = setup(t, { depDirs: ['node_modules'] });
  fs.writeFileSync(path.join(wt, 'node_modules'), 'x');
  const r = run(wt, main, ['--json']);
  assert.equal(r.code, 1);
  const res = JSON.parse(r.stdout).results[0];
  assert.match(res.message, /tệp thật/);
  assert.equal(res.hint, undefined);
  assert.equal(fs.readFileSync(path.join(wt, 'node_modules'), 'utf8'), 'x');
});

test('checkout chính thiếu thư mục phụ thuộc: thoát 1 kèm lời bảo cài phụ thuộc trước', (t) => {
  const { main, wt } = setup(t, { mainDirs: ['node_modules'] });
  const r = run(wt, main);
  assert.equal(r.code, 1);
  assert.match(r.stdout, /cài phụ thuộc/);
  assert.ok(r.stdout.includes(path.join(main, 'svc', 'node_modules')));
  assert.equal(fs.existsSync(path.join(wt, 'svc')), false);
});

test('thư mục lô không phải worktree (không có .git): thoát 1 kèm lời chỉ cách sửa', (t) => {
  const { main, wt } = setup(t, { worktree: false });
  const r = run(wt, main, ['--json']);
  assert.equal(r.code, 1);
  assert.match(JSON.parse(r.stdout).error, /không phải worktree/);
  assert.equal(fs.existsSync(path.join(wt, 'node_modules')), false);
});

test('đường dẫn khai thoát ra ngoài repo bị từ chối với mã thoát 2, không tạo gì', (t) => {
  for (const bad of ['../evil', '/abs/evil']) {
    const { base, main, wt } = setup(t, { depDirs: ['node_modules', bad] });
    const r = run(wt, main);
    assert.equal(r.code, 2, r.stdout + r.stderr);
    assert.match(r.stderr, /depDirs/);
    assert.equal(fs.existsSync(path.join(wt, 'node_modules')), false);
    assert.equal(fs.existsSync(path.join(base, 'evil')), false);
  }
});

test('thư mục cha là liên kết ra ngoài thư mục lô: lỗi, không ghi ra ngoài', (t) => {
  const { base, main, wt } = setup(t, { depDirs: ['svc/node_modules'] });
  fs.mkdirSync(path.join(base, 'outside'));
  fs.symlinkSync(path.join(base, 'outside'), path.join(wt, 'svc'), 'dir');
  const r = run(wt, main);
  assert.equal(r.code, 1);
  assert.deepEqual(fs.readdirSync(path.join(base, 'outside')), []);
});

test('--json liệt kê từng thư mục với trạng thái da-tao, da-san-sang hay loi', (t) => {
  const { main, wt } = setup(t);
  fs.symlinkSync(path.join(main, 'node_modules'), path.join(wt, 'node_modules'), 'dir');
  fs.mkdirSync(path.join(wt, 'svc', 'node_modules'), { recursive: true });
  const r = run(wt, main, ['--json']);
  assert.equal(r.code, 1);
  const out = JSON.parse(r.stdout);
  assert.equal(out.ok, false);
  assert.deepEqual(out.results.map((x) => [x.dir, x.status]), [['node_modules', 'da-san-sang'], ['svc/node_modules', 'loi']]);
  assert.ok(out.results.every((x) => typeof x.message === 'string'));
});

test('thiếu --checkout-chinh thì thoát 2', (t) => {
  const { wt } = setup(t);
  const r = spawnSync(process.execPath, [CLI, 'dung-thu-muc-lo', wt], { encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--checkout-chinh/);
});
