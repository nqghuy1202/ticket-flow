// Lệnh-con `rang-buoc-viet-ticket` của tf-lo: chạy CLI thật trên repo tạm, không mạng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';
import { CONFIG_FILE } from '../lib/config/index.mjs';

const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lo.mjs');

/** Repo tạm; `config` null là repo không có cấu hình. */
function repo(t, config) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-rang-buoc-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  if (config !== null) {
    fs.mkdirSync(path.join(dir, path.dirname(CONFIG_FILE)), { recursive: true });
    fs.writeFileSync(path.join(dir, CONFIG_FILE), JSON.stringify({ targetBranch: 'main', testCommand: 'npm run kiem-thu', ...config }));
  }
  return dir;
}
const numbers = (out) => out.split('\n').filter((l) => l !== '').map((l) => Number(l.match(/^(\d+)\. /)?.[1]));
function run(dir, ...extra) {
  const r = spawnSync(process.execPath, [CLI, 'rang-buoc-viet-ticket', dir, ...extra], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

test('cấu hình mặc định: có lệnh test, thư mục làm việc, dòng phục vụ, ngưỡng 8; không có ràng buộc tài liệu ghép và hook commit', (t) => {
  const r = run(repo(t, {}));
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /`npm run kiem-thu`/);
  assert.match(r.out, /`\.scratch\/<tính-năng>\/spec\.md`/);
  assert.match(r.out, /\*\*Phục vụ:\*\* M1, M2/);
  assert.match(r.out, /tối đa 8 ticket/);
  assert.doesNotMatch(r.out, /docCoupling|tài liệu ghép/);
  assert.doesNotMatch(r.out, /--no-verify|commitHook/);
  const nums = numbers(r.out);
  assert.deepEqual(nums, nums.map((_, i) => i + 1), 'đánh số liên tục');
});

test('bật repo.docCoupling và repo.commitHook: có đủ hai ràng buộc, đánh số vẫn liên tục', (t) => {
  const r = run(repo(t, { repo: { docCoupling: true, commitHook: true, docUpdateTiming: 'cung-commit' } }));
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /`repo\.docCoupling` bật.*tài liệu ghép/);
  assert.match(r.out, /mục "Tài liệu ghép phải sửa"/);
  assert.match(r.out, /không dùng `--no-verify`/);
  const base = numbers(run(repo(t, {})).out).length;
  const nums = numbers(r.out);
  assert.equal(nums.length, base + 2);
  assert.deepEqual(nums, nums.map((_, i) => i + 1));
});

test('docCoupling bật mà tài liệu sửa cuối lô: không có mục "Tài liệu ghép phải sửa"', (t) => {
  const r = run(repo(t, { repo: { docCoupling: true, docUpdateTiming: 'cuoi-lo' } }));
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /cuối lô/);
  assert.match(r.out, /không có mục "Tài liệu ghép phải sửa"/);
});

test('maxTickets 6 và maxCriteria 5 trong cấu hình được nêu trong đầu ra; ví dụ ngưỡng đi theo cấu hình', (t) => {
  const r = run(repo(t, { maxTickets: 6, maxCriteria: 5, workDir: 'viec' }));
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /tối đa 6 ticket/);
  assert.match(r.out, /`maxCriteria`\), không phải giới hạn cứng \(hiện 5\)/);
  assert.match(r.out, /`viec\/<tính-năng>\/spec\.md`/);
  assert.doesNotMatch(r.out, /tối đa 8 ticket/);
});

test('--json trả danh sách ràng buộc có số thứ tự', (t) => {
  const r = run(repo(t, {}), '--json');
  const json = JSON.parse(r.out);
  assert.equal(json.ok, true);
  assert.deepEqual(json.constraints.map((c) => c.n), json.constraints.map((_, i) => i + 1));
  assert.ok(json.constraints.length >= 20);
});

test('repo không có cấu hình: thoát 1 kèm lời bảo chạy lệnh thiết lập', (t) => {
  const r = run(repo(t, null));
  assert.equal(r.code, 1);
  assert.match(r.out, /\/ticket-flow:setup/);
});

test('cấu hình sai giá trị: thoát khác 0, không in danh sách', (t) => {
  const r = run(repo(t, { maxTickets: 'nhiều' }));
  assert.notEqual(r.code, 0);
  assert.doesNotMatch(r.out, /^1\. /m);
});
