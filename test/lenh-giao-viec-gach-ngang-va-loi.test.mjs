// Lệnh in lời giao việc: lý do trượt bắt đầu bằng "-" và đầu ra chuẩn rỗng khi thoát khác 0. Chạy CLI thật trên lô tạm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');
const WORKTREE = '/tmp/gv-worktrees/lo-thu/03';
const TICKET = '# 03: Việc thử\n\n**What to build:** Làm.\n\n**Blocked by:** None\n\n**Status:** ready-for-agent\n\n- [ ] Tiêu chí một\n';

function makeRepo(t) {
  const repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-gach-ngang-')));
  t.after(() => fs.rmSync(repo, { recursive: true, force: true }));
  fs.mkdirSync(path.join(repo, '.git'));
  const issues = path.join(repo, '.scratch', 'lo-thu', 'issues');
  fs.mkdirSync(issues, { recursive: true });
  const ticketFile = path.join(issues, '03-viec.md');
  fs.writeFileSync(ticketFile, TICKET);
  return { repo, ticketFile, batch: path.join(repo, '.scratch', 'lo-thu') };
}

function cli(args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: os.tmpdir(), env, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

const fixArgs = (ticketFile, extra) => ['giao-viec', ticketFile, '--dang', 'sua-lai', '--worktree', WORKTREE, '--nhanh-lo', 'lo/lo-thu', '--nhanh-ticket', 'ticket/lo-thu/03', ...extra];

test('lý do trượt bắt đầu bằng gạch ngang: nhận ở cách viết tách và cách viết liền bằng dấu bằng', (t) => {
  const { ticketFile } = makeRepo(t);
  for (const reason of ['- test a.test.mjs đỏ', '--không phải tuỳ chọn', '-x']) {
    for (const extra of [['--ly-do-truot', reason], [`--ly-do-truot=${reason}`]]) {
      const r = cli(fixArgs(ticketFile, extra));
      assert.equal(r.code, 0, `${extra.join(' ')}: ${r.err}`);
      assert.ok(r.out.includes(reason), `lời giao việc có nguyên văn lý do ${reason}`);
    }
  }
});

test('lý do trượt rỗng hoặc thiếu giá trị: từ chối, đầu ra chuẩn rỗng', (t) => {
  const { ticketFile } = makeRepo(t);
  for (const extra of [['--ly-do-truot', ''], ['--ly-do-truot='], ['--ly-do-truot', '--json'], ['--ly-do-truot']]) {
    const r = cli(fixArgs(ticketFile, extra));
    assert.equal(r.code, 2, extra.join(' '));
    assert.equal(r.out, '');
    assert.match(r.err, /ly-do-truot/);
  }
});

test('thông báo dùng sai nêu cách viết liền bằng dấu bằng và nói không có lời giao việc nào được in', (t) => {
  const { ticketFile } = makeRepo(t);
  const r = cli(fixArgs(ticketFile, ['--ly-do-truot']));
  assert.equal(r.code, 2);
  assert.match(r.err, /--ly-do-truot=-x/);
  assert.match(r.err, /Không có lời giao việc nào được in/);
});

test('mọi ca thoát khác 0 ở dạng chữ: đầu ra chuẩn rỗng, lỗi ở đầu ra lỗi nói không có lời giao việc nào được in', (t) => {
  const { ticketFile, batch } = makeRepo(t);
  const missing = path.join(batch, 'issues', 'khong-co.md');
  const cases = [
    ['thiếu tham số bắt buộc', ['giao-viec', ticketFile, '--dang', 'thuc-hien'], 2],
    ['tệp ticket không tồn tại', fixArgs(missing, ['--ly-do-truot', 'x']), 2],
    ['dạng lạ', ['giao-viec', ticketFile, '--dang', 'la'], 2],
    ['review cả lô không có ticket cho agent', ['giao-viec-lo', batch, '--worktree', WORKTREE, '--nhanh-lo', 'lo/lo-thu', '--nhanh-dich', 'main'], 1],
  ];
  fs.rmSync(ticketFile);
  fs.writeFileSync(path.join(batch, 'issues', '03-viec.md'), TICKET.replace('ready-for-agent', 'done'));
  for (const [name, args, code] of cases) {
    const r = cli(args);
    assert.equal(r.code, code, `${name}: ${r.err}`);
    assert.equal(r.out, '', `${name}: đầu ra chuẩn phải rỗng`);
    assert.match(r.err, /Không có lời giao việc nào được in/, name);
  }
});

test('dạng JSON khi lỗi vẫn in JSON như cũ', (t) => {
  const { batch } = makeRepo(t);
  const r = cli(['giao-viec-lo', batch, '--worktree', WORKTREE, '--nhanh-lo', 'lo/lo-thu', '--nhanh-dich', 'main', '--json']);
  assert.equal(r.code, 1);
  assert.equal(JSON.parse(r.out).ok, false);
});
