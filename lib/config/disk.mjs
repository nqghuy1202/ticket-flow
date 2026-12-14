// Phần đọc/ghi đĩa và hỏi git cho cấu hình; logic nằm ở index.mjs và detect.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { CONFIG_FILE, serializeConfig } from './index.mjs';
import { FILES_TO_READ, hookScriptPaths, isAgentWorktreeDir } from './detect.mjs';
import { planHook, unpatchHook } from './hook-patch.mjs';

const SKIP_DIRS = new Set(['.git', 'node_modules', '.scratch', 'dist', 'build', 'out', 'target', 'vendor', '.next', '.venv', 'venv', '__pycache__', 'coverage']);
const MAX_FILES = 20000;
const MAX_DEPTH = 8;
const MAX_MD_BYTES = 64 * 1024;

export const configPath = (repo) => path.join(repo, CONFIG_FILE);

/**
 * Đọc tệp cấu hình thô. Trả `{ exists: false }` hoặc `{ exists: true, text }`.
 * @param {string} repo
 */
export function readConfigFile(repo) {
  const file = configPath(repo);
  if (!fs.existsSync(file)) return { exists: false, file };
  return { exists: true, file, text: fs.readFileSync(file, 'utf8') };
}

/** Ghi cấu hình (tạo `.claude/` nếu thiếu). Không commit. */
export function writeConfigFile(repo, config) {
  const file = configPath(repo);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, serializeConfig(config));
  return file;
}

/**
 * Tìm tệp hook pre-commit mà bộ dò của gói đã xác định và nằm trong repo.
 * @returns {{ ok: true, file: string, rel: string } | { ok: false, reason: string }}
 */
export function findHookFile(repo, snap) {
  const candidates = hookScriptPaths(snap.files, snap.git);
  const inRepo = candidates.filter((f) => !f.startsWith('.git/'));
  const hooksPath = snap.git?.hooksPath?.trim().replace(/\/+$/, '');
  const rel = (hooksPath && inRepo.find((f) => f === `${hooksPath}/pre-commit`)) || inRepo[0];
  if (!rel) {
    if (candidates.length) return { ok: false, reason: 'tệp hook pre-commit nằm trong thư mục hook của git (.git/hooks), không nằm trong repo nên không commit được' };
    if (hooksPath) {
      const abs = path.resolve(repo, hooksPath, 'pre-commit');
      const inside = path.relative(repo, abs);
      if (fs.existsSync(abs) && (inside.startsWith('..') || path.isAbsolute(inside))) return { ok: false, reason: `tệp hook pre-commit (${abs}) không nằm trong repo` };
    }
    return { ok: false, reason: 'không tìm thấy tệp hook pre-commit' };
  }
  const file = path.join(repo, rel);
  try {
    const real = fs.realpathSync(file);
    const root = fs.realpathSync(repo);
    if (!real.startsWith(root + path.sep)) return { ok: false, reason: `tệp hook ${rel} trỏ ra ngoài repo (${real})` };
  } catch {
    return { ok: false, reason: `không đọc được tệp hook ${rel}` };
  }
  return { ok: true, file, rel };
}

/** Đọc tệp hook đầy đủ từ đĩa (ảnh chụp của `snapshotRepo` đã bị cắt). */
export function readHookFile(file) {
  return fs.readFileSync(file, 'utf8');
}

/** Ghi tệp hook, giữ nguyên quyền của tệp. */
export function writeHookFile(file, text) {
  const mode = fs.statSync(file).mode & 0o7777;
  fs.writeFileSync(file, text);
  fs.chmodSync(file, mode);
}

/** Kiểm cú pháp tệp hook bằng trình shell ở chế độ chỉ kiểm cú pháp (`-n`). Trả `null` nếu ổn, hoặc lời lỗi. */
export function checkHookSyntax(file) {
  let shell = 'sh';
  try {
    const first = fs.readFileSync(file, 'utf8').split('\n', 1)[0];
    if (first.startsWith('#!')) {
      const parts = first.slice(2).trim().split(/\s+/).filter((p) => !p.startsWith('-'));
      const prog = path.basename(parts[0] === '/usr/bin/env' || path.basename(parts[0] ?? '') === 'env' ? (parts[1] ?? 'sh') : (parts[0] ?? 'sh'));
      if (['bash', 'zsh', 'dash', 'ksh', 'sh'].includes(prog)) shell = prog;
    }
  } catch {
    // dùng sh
  }
  try {
    execFileSync(shell, ['-n', file], { encoding: 'utf8', stdio: ['ignore', 'ignore', 'pipe'] });
    return null;
  } catch (e) {
    return String(e.stderr || e.message).trim() || 'lỗi cú pháp';
  }
}

function git(repo, args) {
  try {
    return execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || null;
  } catch {
    return null;
  }
}

/** Thư mục hook thật (worktree có `.git` là tệp nên phải hỏi git). */
function hooksDirOf(repo) {
  return path.resolve(repo, git(repo, ['rev-parse', '--git-path', 'hooks']) ?? path.join('.git', 'hooks'));
}

function listFiles(repo, maxFiles = MAX_FILES) {
  const out = [];
  const walk = (rel, level) => {
    if (out.length >= maxFiles || level > MAX_DEPTH) return;
    let entries;
    try {
      entries = fs.readdirSync(path.join(repo, rel), { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (out.length >= maxFiles) return;
      const child = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name) && !isAgentWorktreeDir(child)) walk(child, level + 1);
      } else if (e.isFile()) out.push(child);
    }
  };
  walk('', 0);
  // Worktree có `.git` là tệp; hỏi git thư mục hook thật, ghi vào ảnh chụp dưới tên `.git/hooks/*`.
  const hooksDir = hooksDirOf(repo);
  if (fs.existsSync(hooksDir) && fs.statSync(hooksDir).isDirectory()) {
    for (const name of fs.readdirSync(hooksDir)) out.push(`.git/hooks/${name}`);
  }
  return out.sort();
}

/**
 * Thư mục phụ thuộc có sẵn ngay dưới một mức thư mục con của gốc (`<dịch-vụ>/node_modules`).
 * Chỉ nhìn một mức: không đi vào `node_modules`, thư mục ẩn (kể cả `.claude/worktrees`) hay thư mục bị bỏ qua khi quét.
 */
function listNestedDepDirs(repo) {
  let entries;
  try {
    entries = fs.readdirSync(repo, { withFileTypes: true });
  } catch {
    return [];
  }
  const out = [];
  for (const e of entries) {
    if (!e.isDirectory() || e.name.startsWith('.') || SKIP_DIRS.has(e.name)) continue;
    try {
      if (fs.statSync(path.join(repo, e.name, 'node_modules')).isDirectory()) out.push(`${e.name}/node_modules`);
    } catch {
      // không có thư mục phụ thuộc
    }
  }
  return out.sort();
}

/**
 * Chụp repo thành `RepoSnapshot` cho `detectRepo`.
 * @param {string} repo
 * @param {number} [maxFiles] giới hạn số tệp của bước quét (mặc định `MAX_FILES`)
 */
export function snapshotRepo(repo, maxFiles = MAX_FILES) {
  const files = listFiles(repo, maxFiles);
  const contents = {};
  const read = (rel, limit) => {
    try {
      const buf = fs.readFileSync(path.join(repo, rel));
      contents[rel] = buf.subarray(0, limit ?? buf.length).toString('utf8');
    } catch {
      // bỏ qua tệp không đọc được
    }
  };
  for (const f of FILES_TO_READ) if (files.includes(f)) read(f);
  for (const f of files) if (f.endsWith('.md') && !f.startsWith('.git/')) read(f, MAX_MD_BYTES);

  const gitInfo = {
    originHead: git(repo, ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD']),
    hooksPath: git(repo, ['config', '--get', 'core.hooksPath']),
  };
  // Nội dung hook pre-commit để dò lệnh kiểm; `.git/hooks/*` là tên ảo, đọc từ thư mục hook thật.
  for (const f of hookScriptPaths(files, gitInfo)) {
    try {
      const real = f.startsWith('.git/hooks/') ? path.join(hooksDirOf(repo), f.slice('.git/hooks/'.length)) : path.join(repo, f);
      contents[f] = fs.readFileSync(real, 'utf8').slice(0, MAX_MD_BYTES);
    } catch {
      // bỏ qua hook không đọc được
    }
  }

  const branches = git(repo, ['for-each-ref', '--format=%(refname:short)', 'refs/heads']);
  return {
    files,
    contents,
    depDirs: listNestedDepDirs(repo),
    git: {
      originHead: gitInfo.originHead,
      localBranches: branches ? branches.split('\n') : [],
      currentBranch: git(repo, ['branch', '--show-current']),
      initDefaultBranch: git(repo, ['config', '--get', 'init.defaultBranch']),
      hooksPath: gitInfo.hooksPath,
    },
  };
}

/**
 * Lệnh `cong-nhe`: xem (mặc định, không ghi), ghi bản sửa hoặc gỡ. Trả `{ code, status, file, ... }`:
 * mã 0 được, 2 hook hỏng cú pháp sau khi ghi (đã ghi lại nội dung cũ), 3 từ chối (không ghi gì).
 * @param {string} repo
 * @param {{ mode: 'xem'|'ghi'|'go', commands: string[], snap: object }} opts
 */
export function runHookGate(repo, { mode, commands, snap }) {
  const refuse = (reasons, file) => ({ code: 3, status: 'tu-choi', file: file ?? null, reasons });
  const found = findHookFile(repo, snap);
  if (!found.ok) return refuse([found.reason]);
  const { file, rel } = found;
  const original = readHookFile(file);

  if (mode === 'go') {
    const u = unpatchHook(original);
    if (!u.ok) return refuse([u.reason], rel);
    if (!u.removed) return { code: 0, status: 'khong-co-gi-de-go', file: rel };
    writeHookFile(file, u.text);
    return { code: 0, status: 'da-go', file: rel, removed: u.removed };
  }

  const plan = planHook(original, commands);
  if (!plan.ok) return refuse(plan.reasons, rel);
  if (plan.alreadyPatched) return { code: 0, status: 'da-sua-tu-truoc', file: rel };
  const view = { file: rel, header: plan.header, changes: plan.changes };
  if (mode === 'xem') return { code: 0, status: 'xem', ...view };

  writeHookFile(file, plan.text);
  const err = checkHookSyntax(file);
  if (err) {
    writeHookFile(file, original);
    return { code: 2, status: 'hong-cu-phap', ...view, error: err };
  }
  return { code: 0, status: 'da-ghi', ...view };
}
