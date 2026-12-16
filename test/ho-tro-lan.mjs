// Đồ dùng chung của test chạy làn (ticket 02): repo git tạm, làn đã duyệt và mở, chạy CLI thật `bin/tf-lan.mjs`.
// Không phải tệp test; chạy dưới `node --test` thì không có test nào.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

export const CLI = path.join(PACKAGE_ROOT, 'bin', 'tf-lan.mjs');
export const FEATURE = 'tinh-nang';
export const T0 = 32400; // 9:00
export const GIT_ENV = {
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_') && !k.startsWith('NODE_TEST'))),
  GIT_AUTHOR_NAME: 't',
  GIT_AUTHOR_EMAIL: 't@example.com',
  GIT_COMMITTER_NAME: 't',
  GIT_COMMITTER_EMAIL: 't@example.com',
  GIT_CONFIG_GLOBAL: os.devNull,
  GIT_CONFIG_SYSTEM: os.devNull,
};

export function git(cwd, ...args) {
  const r = spawnSync('git', ['-C', cwd, ...args], { env: GIT_ENV, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

/** Trang đúng dạng với `count` mốc; `sensitive` là danh sách số thứ tự mốc nhạy cảm. */
export function pageText(count, sensitive = []) {
  const parts = ['# Một làn thử', ''];
  for (const s of ['Vấn đề', 'Kết quả mong muốn', 'Ví dụ đã chốt', 'Quyết định đã chốt', 'Ngoài phạm vi']) parts.push(`## ${s}`, '', `Nội dung ${s}.`, '');
  parts.push('## Các mốc', '');
  for (let i = 1; i <= count; i += 1) {
    parts.push(`### M${i}: Việc số ${i}`, '', `**Test chứng minh:** test/viec-${i}.test.mjs`, `**Nhạy cảm:** ${sensitive.includes(i) ? 'có' : 'không'}`, '');
  }
  return parts.join('\n');
}

/**
 * Repo tạm đã duyệt và mở làn. Trả { base, main, dir, worktree, log, locks }.
 * `config` trộn vào cấu hình mặc định của test; `open: false` thì dừng trước khi duyệt.
 */
export function setupLane(t, { count = 2, sensitive = [], config = {}, gio = T0 } = {}) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-chay-')));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const main = path.join(base, 'repo');
  fs.mkdirSync(path.join(main, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(main, '.gitignore'), 'node_modules\n.scratch\n');
  fs.writeFileSync(path.join(main, '.claude', 'ticket-flow.json'), JSON.stringify({ targetBranch: 'main', testCommand: '', submitTestCommand: 'node --test', ...config }));
  fs.writeFileSync(path.join(main, 'a.txt'), 'a\n');
  git(main, 'init', '-q', '-b', 'main');
  git(main, 'add', '.');
  git(main, 'commit', '-q', '-m', 'init');
  fs.mkdirSync(path.join(main, 'node_modules'));
  const dir = path.join(main, '.scratch', FEATURE);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'mot-lan.md'), pageText(count, sensitive));
  const s = {
    base,
    main,
    dir,
    page: path.join(dir, 'mot-lan.md'),
    log: path.join(dir, 'mot-lan.su-kien.jsonl'),
    worktree: path.join(base, 'repo-worktrees', FEATURE, 'lan'),
    locks: path.join(base, 'khoa'),
    n: 0,
  };
  assert.equal(lan(['duyet', dir, '--gio', String(gio)]).code, 0);
  assert.equal(lan(['nhan', dir, '--checkout-chinh', main, '--gio', String(gio)]).code, 0);
  return s;
}

export function lan(args, { env = GIT_ENV } = {}) {
  const r = spawnSync(process.execPath, [CLI, ...args], { env, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

/** Như `lan` nhưng chạy bất đồng bộ (để ghi lượt đọc trong lúc lệnh đang chờ). */
export function lanAsync(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, ...args], { env: GIT_ENV, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => resolve({ code, out, err }));
  });
}

export const logEvents = (s) => (fs.existsSync(s.log) ? fs.readFileSync(s.log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
export const logText = (s) => (fs.existsSync(s.log) ? fs.readFileSync(s.log, 'utf8') : '');

/** Thêm một commit mới trong worktree của làn, trả mã commit đầy đủ. */
export function commitIn(s, name = 'sua') {
  s.n += 1;
  fs.writeFileSync(path.join(s.worktree, `${name}-${s.n}.txt`), `${s.n}\n`);
  git(s.worktree, 'add', '.');
  git(s.worktree, 'commit', '-q', '-m', `${name} ${s.n}`);
  return git(s.worktree, 'rev-parse', 'HEAD');
}

export const xongMoc = (s, moc, gio, extra = []) => lan(['xong-moc', s.dir, '--moc', moc, '--gio', String(gio), ...extra]);

export function ghiReview(s, moc, commit, verdict, gio, findings = null) {
  const args = ['ghi-review', s.dir, '--moc', moc, '--commit', commit, '--ket-luan', verdict, '--gio', String(gio)];
  if (findings !== null) {
    const file = path.join(s.base, `phat-hien-${moc}-${gio}.txt`);
    fs.writeFileSync(file, findings);
    args.push('--phat-hien', file);
  }
  return lan(args);
}
