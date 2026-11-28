// Dò đặc điểm repo đích cho lệnh thiết lập: logic thuần trên một "ảnh chụp" repo
// (danh sách tệp + nội dung vài tệp + vài thông tin git), không đọc đĩa.

/**
 * @typedef {object} RepoSnapshot
 * @property {string[]} files đường dẫn tương đối (dấu `/`) của các tệp trong repo, kể cả `.git/hooks/*`
 * @property {Record<string, string>} contents nội dung các tệp cần đọc (package.json, Makefile, tài liệu .md…)
 * @property {{ originHead?: string|null, localBranches?: string[], currentBranch?: string|null, initDefaultBranch?: string|null, hooksPath?: string|null }} [git]
 */

/** Tên tệp cần đọc nội dung để dò (đường dẫn tương đối ở gốc repo). */
export const FILES_TO_READ = ['package.json', 'Makefile', 'makefile', 'justfile', 'pyproject.toml', 'deno.json'];

/** Nhánh mặc định: HEAD của origin, rồi main/master có sẵn, rồi init.defaultBranch, rồi nhánh hiện tại. */
export function pickDefaultBranch(git = {}) {
  const origin = git.originHead?.trim();
  if (origin) return origin.replace(/^(refs\/remotes\/)?origin\//, '');
  const local = git.localBranches ?? [];
  for (const name of ['main', 'master', 'trunk', 'develop']) if (local.includes(name)) return name;
  if (git.initDefaultBranch?.trim() && local.includes(git.initDefaultBranch.trim())) return git.initDefaultBranch.trim();
  return git.currentBranch?.trim() || null;
}

const NPM_PLACEHOLDER = /no test specified/i;

/**
 * Lệnh test khai trong repo. Trả `{ command, source }` hoặc `null` nếu không thấy.
 * @param {RepoSnapshot} snap
 */
export function detectTestCommand(snap) {
  const has = (f) => snap.files.includes(f);
  const pkgText = snap.contents['package.json'];
  if (pkgText !== undefined) {
    let pkg;
    try {
      pkg = JSON.parse(pkgText);
    } catch {
      pkg = null;
    }
    const script = pkg?.scripts?.test;
    if (typeof script === 'string' && script.trim() && !NPM_PLACEHOLDER.test(script)) {
      const runner = has('pnpm-lock.yaml') ? 'pnpm' : has('yarn.lock') ? 'yarn' : has('bun.lockb') || has('bun.lock') ? 'bun run' : 'npm';
      return { command: `${runner} test`, source: `package.json scripts.test (${script})` };
    }
  }
  for (const f of ['Makefile', 'makefile']) {
    if (snap.contents[f] !== undefined && /^test\s*:/m.test(snap.contents[f])) return { command: 'make test', source: `${f} có đích test` };
  }
  if (snap.contents.justfile !== undefined && /^test\b[^:\n]*:/m.test(snap.contents.justfile)) {
    return { command: 'just test', source: 'justfile có công thức test' };
  }
  if (snap.contents['deno.json'] !== undefined && /"test"\s*:/.test(snap.contents['deno.json'])) {
    return { command: 'deno task test', source: 'deno.json có tác vụ test' };
  }
  if (has('Cargo.toml')) return { command: 'cargo test', source: 'Cargo.toml' };
  if (has('go.mod')) return { command: 'go test ./...', source: 'go.mod' };
  if (has('pytest.ini') || /\[tool\.pytest/.test(snap.contents['pyproject.toml'] ?? '')) {
    return { command: 'pytest', source: has('pytest.ini') ? 'pytest.ini' : 'pyproject.toml [tool.pytest]' };
  }
  return null;
}

/**
 * Hook commit: thư mục `core.hooksPath`, `.husky/`, hook không phải mẫu trong `.git/hooks/`,
 * hoặc tệp cấu hình của trình quản lý hook. Trả `{ found, source }`.
 * @param {RepoSnapshot} snap
 */
export function detectCommitHook(snap) {
  const hooksPath = snap.git?.hooksPath?.trim().replace(/\/+$/, '');
  if (hooksPath) {
    const inRepo = snap.files.some((f) => f.startsWith(`${hooksPath}/`));
    if (inRepo) return { found: true, source: `core.hooksPath = ${hooksPath}` };
  }
  if (snap.files.some((f) => f.startsWith('.husky/') && !f.startsWith('.husky/_/'))) return { found: true, source: '.husky/' };
  const gitHook = snap.files.find((f) => /^\.git\/hooks\/[^/]+$/.test(f) && !f.endsWith('.sample'));
  if (gitHook) return { found: true, source: gitHook };
  for (const f of ['lefthook.yml', 'lefthook.yaml', '.pre-commit-config.yaml']) {
    if (snap.files.includes(f)) return { found: true, source: f };
  }
  return { found: false, source: null };
}

const COVERS = /^covers\s*:/m;

/**
 * Ghép code với tài liệu: có tệp .md mà phần đầu tệp khai trường `covers:`.
 * Trả `{ found, source }` (source = tệp đầu tiên thấy).
 * @param {RepoSnapshot} snap
 */
export function detectDocCoupling(snap) {
  for (const f of snap.files) {
    if (!f.endsWith('.md')) continue;
    const text = snap.contents[f];
    if (text === undefined) continue;
    const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text.replace(/^﻿/, ''));
    if (m && COVERS.test(m[1])) return { found: true, source: f };
  }
  return { found: false, source: null };
}

const GLOSSARY = /^(GLOSSARY|CONTEXT)\.md$/i;
const ADR_DIR = /^(adr|adrs|decisions|architecture-decisions)$/i;
const depth = (p) => p.split('/').length;

/** Tệp thuật ngữ (GLOSSARY.md / CONTEXT.md), ưu tiên nằm nông nhất. */
export function detectGlossary(snap) {
  const hits = snap.files.filter((f) => !f.startsWith('.git/') && GLOSSARY.test(f.split('/').at(-1)));
  hits.sort((a, b) => depth(a) - depth(b) || a.localeCompare(b));
  return hits[0] ?? null;
}

/** Thư mục ADR (adr, adrs, decisions…) có chứa tệp .md, ưu tiên nằm nông nhất. */
export function detectAdrDir(snap) {
  const dirs = new Set();
  for (const f of snap.files) {
    if (f.startsWith('.git/') || !f.endsWith('.md')) continue;
    const parts = f.split('/').slice(0, -1);
    const i = parts.findIndex((p) => ADR_DIR.test(p));
    if (i !== -1) dirs.add(parts.slice(0, i + 1).join('/'));
  }
  return [...dirs].sort((a, b) => depth(a) - depth(b) || a.localeCompare(b))[0] ?? null;
}

/**
 * Dò toàn bộ. `values` có cùng dạng với cấu hình (chỉ gồm trường dò được) để gộp thẳng;
 * `evidence` nói dò từ đâu, để trình người dùng.
 * @param {RepoSnapshot} snap
 */
export function detectRepo(snap) {
  const values = {};
  const evidence = {};
  const branch = pickDefaultBranch(snap.git);
  if (branch) {
    values.targetBranch = branch;
    evidence.targetBranch = snap.git?.originHead ? 'HEAD của origin' : 'nhánh có sẵn trong repo';
  }
  const test = detectTestCommand(snap);
  if (test) {
    values.testCommand = test.command;
    evidence.testCommand = test.source;
  }
  const hook = detectCommitHook(snap);
  const coupling = detectDocCoupling(snap);
  const glossary = detectGlossary(snap);
  const adrDir = detectAdrDir(snap);
  values.repo = { commitHook: hook.found, docCoupling: coupling.found, glossary, adrDir };
  if (hook.source) evidence['repo.commitHook'] = hook.source;
  if (coupling.source) evidence['repo.docCoupling'] = `trường covers: trong ${coupling.source}`;
  return { values, evidence };
}
