// Lệnh dòng lệnh `bin/tf-lo.mjs`: chạy bằng Node trên thư mục lô mẫu tạm, không mạng, không git.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

/** Thư mục lô tạm (ngoài mọi repo git) với các tệp cho trước. */
function makeBatchDir(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-lo-'));
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), content);
  return dir;
}

/** Chạy CLI với cwd là thư mục tạm (không phải repo git), không truyền biến môi trường git. */
function run(args, cwd = os.tmpdir()) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd, env, encoding: 'utf8' });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const ticket = (n, { blocked = 'None', status = 'ready-for-agent', criteria = '- [ ] một tiêu chí' } = {}) =>
  `# ${n}: Ticket ${n}\n\n**What to build:** việc ${n}\n\n**Blocked by:** ${blocked}\n\n**Status:** ${status}\n\n${criteria}\n`;

test('CLI thoát 0 với lô hợp lệ, in bảng ticket và "Lô hợp lệ."', (t) => {
  const dir = makeBatchDir({
    'spec.md': '# Spec, không phải ticket\n',
    '01-a.md': ticket('01'),
    '02-b.md': ticket('02', { blocked: '01' }),
    '03-c.md': `# 03: Tiếng Việt\n\n**Mô tả:** x\n\n**Bị chặn bởi:** 01, 02\n\n**Trạng thái:** ready-for-human\n`,
  });
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = run(['kiem', dir]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Lô có 3 ticket/);
  assert.match(r.stdout, /Lô hợp lệ\./);
});

test('CLI --json in dạng máy đọc được', (t) => {
  const dir = makeBatchDir({ '01-a.md': ticket('01'), '02-b.md': ticket('02', { blocked: '01' }) });
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = run(['kiem', dir, '--json']);
  assert.equal(r.code, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.ok, true);
  assert.deepEqual(out.errors, []);
  assert.deepEqual(
    out.tickets.map((x) => ({ file: x.file, number: x.number, blockedBy: x.blockedBy, status: x.status, criteria: x.criteria.length })),
    [
      { file: '01-a.md', number: 1, blockedBy: [], status: 'ready-for-agent', criteria: 1 },
      { file: '02-b.md', number: 2, blockedBy: [1], status: 'ready-for-agent', criteria: 1 },
    ],
  );
});

test('CLI thoát khác 0 với lô có lỗi và in đủ lỗi kèm tên tệp (cả hai dạng)', (t) => {
  const dir = makeBatchDir({
    '01-a.md': ticket('01', { criteria: '' }),
    '02-b.md': ticket('02', { blocked: '05' }),
    '03-c.md': ticket('03', { blocked: '04' }),
    '04-d.md': ticket('04', { blocked: '03', status: 'chua-biet' }),
  });
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const human = run(['kiem', dir]);
  assert.notEqual(human.code, 0);
  for (const f of ['01-a.md', '02-b.md', '03-c.md', '04-d.md']) assert.match(human.stdout, new RegExp(f.replace('.', '\\.')));
  assert.match(human.stdout, /Lô có \d+ lỗi/);

  const machine = run(['kiem', dir, '--json']);
  assert.notEqual(machine.code, 0);
  const out = JSON.parse(machine.stdout);
  assert.equal(out.ok, false);
  assert.deepEqual(out.errors.map((e) => `${e.file} ${e.code}`).sort(), [
    '01-a.md thieu-tieu-chi',
    '02-b.md chan-khong-ton-tai',
    '03-c.md vong-phu-thuoc',
    '04-d.md trang-thai',
    '04-d.md vong-phu-thuoc',
  ]);
});

// Hồi quy (review lần 1): vòng viết bằng "và"/khoảng trắng từng bị báo "Lô hợp lệ".
test('CLI thoát khác 0 với lô có vòng viết bằng "và" và khoảng trắng', (t) => {
  const dir = makeBatchDir({
    '01-a.md': ticket('01'),
    '03-c.md': ticket('03', { blocked: '01 04' }),
    '04-d.md': `# 04: Việt\n\n**Mô tả:** x\n\n**Bị chặn bởi:** 03 và 01\n\n**Trạng thái:** ready-for-agent\n\n- [ ] một\n`,
  });
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const r = run(['kiem', dir, '--json']);
  assert.notEqual(r.code, 0, r.stdout);
  const out = JSON.parse(r.stdout);
  assert.deepEqual(out.errors.map((e) => `${e.file} ${e.code}`).sort(), ['03-c.md vong-phu-thuoc', '04-d.md vong-phu-thuoc']);
  assert.deepEqual(out.tickets.find((x) => x.number === 4).blockedBy, [3, 1]);
});

test('CLI thoát khác 0 khi thư mục không có tệp ticket nào', (t) => {
  const dir = makeBatchDir({ 'spec.md': '# Spec\n' });
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.notEqual(run(['kiem', dir]).code, 0);
});

test('CLI gọi sai thì thoát 2 và in cách dùng ra stderr', (t) => {
  const dir = makeBatchDir({ '01-a.md': ticket('01') });
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const args of [[], ['khong-co-lenh', dir], ['kiem'], ['kiem', path.join(dir, 'khong-co')], ['kiem', dir, '--la']]) {
    const r = run(args);
    assert.equal(r.code, 2, `${JSON.stringify(args)}: ${r.stdout}${r.stderr}`);
    assert.match(r.stderr, /Cách dùng/);
  }
});

test('CLI thoát 0 trên lô ticket thật của gói', () => {
  const dir = path.join(PACKAGE_ROOT, '.scratch', 'ticket-flow', 'issues');
  if (!fs.existsSync(dir)) return; // bản cài không kèm thư mục làm việc
  const r = run(['kiem', dir]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
});

test('CLI không nạp mô-đun git hay mạng (chỉ node:fs, node:path, node:util và tệp tương đối)', async () => {
  const { importSpecifiers } = await import('../lib/check/rules/khong-mang-khong-thu-vien.mjs');
  const allowed = new Set(['node:fs', 'node:path', 'node:util']);
  for (const { specifier } of importSpecifiers(fs.readFileSync(CLI, 'utf8'))) {
    assert.ok(allowed.has(specifier) || specifier.startsWith('../'), `bin/tf-lo.mjs nạp "${specifier}"`);
  }
});
