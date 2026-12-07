// Phần đọc/ghi đĩa và hỏi git cho cấu hình; logic nằm ở index.mjs và detect.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { CONFIG_FILE, serializeConfig } from './index.mjs';
import { FILES_TO_READ, hookScriptPaths, isAgentWorktreeDir } from './detect.mjs';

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
