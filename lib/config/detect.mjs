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

const dirOf = (f) => f.split('/');
const ignored = (f) => f.startsWith('.git/') || dirOf(f).includes('node_modules');

/** Đọc các nhóm phụ thuộc của package.json. `state`: none (không có tệp), bad (không đọc được), ok. */
function readDependencies(snap) {
  const text = snap.contents['package.json'];
  if (text === undefined) return { state: 'none', names: [], text: '' };
  let pkg;
  try {
    pkg = JSON.parse(text);
  } catch {
    return { state: 'bad', names: [], text };
  }
  const names = new Set();
  for (const group of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
    if (isObject(pkg?.[group])) for (const n of Object.keys(pkg[group])) names.add(n);
  }
  return { state: 'ok', names: [...names], text };
}
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

const UI_FRAMEWORKS = new Set(['react', 'react-dom', 'vue', 'svelte', '@sveltejs/kit', 'next', 'nuxt', '@angular/core', 'solid-js', 'preact', 'astro', 'lit', '@remix-run/react']);
const UI_BUNDLERS = new Set(['vite', 'webpack', 'parcel', 'esbuild', 'rollup']);
const COMPONENT_FILE = /\.(vue|svelte|astro|jsx|tsx)$/;
const PLAIN_WEB_FILE = /\.(html?|css|scss|sass|less)$/;
const isAstryxName = (n) => /^@astryxdesign\//i.test(n) || /^astryx(-|$)/i.test(n);

/**
 * Repo có giao diện web không. `found`: true (chắc có), false (chắc không), null (không chắc: chỉ có
 * tệp HTML/CSS hoặc công cụ build mà không có khung giao diện, hoặc package.json không đọc được).
 * @param {RepoSnapshot} snap
 * @returns {{ found: boolean|null, source: string|null }}
 */
export function detectWebUi(snap) {
  const dep = readDependencies(snap);
  const framework = dep.names.find((n) => UI_FRAMEWORKS.has(n) || isAstryxName(n));
  if (framework) return { found: true, source: `package.json phụ thuộc ${framework}` };
  const component = snap.files.find((f) => !ignored(f) && COMPONENT_FILE.test(f));
  if (component) return { found: true, source: `tệp thành phần giao diện ${component}` };
  const plain = snap.files.find((f) => !ignored(f) && PLAIN_WEB_FILE.test(f));
  if (plain) return { found: null, source: `chỉ thấy tệp ${plain}` };
  const bundler = dep.names.find((n) => UI_BUNDLERS.has(n));
  if (bundler) return { found: null, source: `package.json phụ thuộc ${bundler} nhưng không có khung giao diện` };
  if (dep.state === 'bad') return { found: null, source: 'package.json không đọc được' };
  return { found: false, source: null };
}

/**
 * Repo có dùng Astryx không: phụ thuộc `@astryxdesign/*` hoặc `astryx*` trong package.json, hoặc tệp
 * `astryx.config.*`. Không chắc (null): package.json không đọc được, hoặc nhắc tới astryx mà không khai phụ thuộc.
 * @param {RepoSnapshot} snap
 * @returns {{ found: boolean|null, source: string|null }}
 */
export function detectAstryx(snap) {
  const dep = readDependencies(snap);
  const name = dep.names.find(isAstryxName);
  if (name) return { found: true, source: `package.json phụ thuộc ${name}` };
  const file = snap.files.find((f) => !ignored(f) && /(^|\/)astryx\.config\.[cm]?[jt]s$/i.test(f));
  if (file) return { found: true, source: file };
  if (dep.state === 'bad') return { found: null, source: 'package.json không đọc được' };
  if (/astryx/i.test(dep.text)) return { found: null, source: 'package.json nhắc astryx nhưng không khai phụ thuộc' };
  return { found: false, source: null };
}

/** Tệp hook pre-commit có thể đọc nội dung để dò lệnh kiểm. Dùng cho cả ảnh chụp ở đĩa. */
export function hookScriptPaths(files, git = {}) {
  const hooksPath = git?.hooksPath?.trim().replace(/\/+$/, '');
  const candidates = ['.git/hooks/pre-commit', '.husky/pre-commit'];
  if (hooksPath) candidates.push(`${hooksPath}/pre-commit`);
  return [...new Set(candidates)].filter((f) => files.includes(f));
}

const NOT_A_CHECK_PM = /^(install|i|ci|add|remove|config|prefix|set|cache|init|login|publish|version|--\S*)$/;
const RUNNER_PM = /^(npm|pnpm|yarn|bun)\s+(?:(?:run|run-script)\s+)?(\S+)/;
const CHECK_TOOLS = /^(?:npx\s+\S+|pnpm\s+(?:exec|dlx)\s+\S+|node\s+(?!-[evp]\b)\S+|deno\s+(?:task|test|lint|fmt|check)\b|make\s+[\w-]+|just\s+[\w-]+|cargo\s+(?:test|clippy|fmt|check)\b|go\s+(?:test|vet)\b|pytest\b|python3?\s+-m\s+\S+|ruff\b|eslint\b|tsc\b|prettier\b|biome\b|lint-staged\b|golangci-lint\b|mypy\b|black\b|flake8\b|rubocop\b|phpunit\b|vitest\b|jest\b)/;

/**
 * Các lệnh kiểm trong nội dung một hook shell: mỗi dòng có thể có tiền tố `if`/`exec`/`VAR=x`,
 * nối bằng `&&`, `||`, `;`, `|`. Chỉ lấy lệnh nhận ra là lệnh kiểm (chạy script gói, công cụ lint/test/build…);
 * dòng không nhận ra thì bỏ, không đoán.
 * @param {string} text
 * @returns {string[]}
 */
export function parseHookChecks(text) {
  const found = [];
  for (const rawLine of text.replace(/^﻿/, '').split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    line = line.replace(/\s+#.*$/, '').replace(/\s+\d?>.*$/, '');
    for (let seg of line.split(/\s*(?:&&|\|\||;|\|)\s*/)) {
      seg = seg.trim().replace(/^(?:(?:if|elif|while|then|do|time|exec)\s+|!\s+)+/, '');
      seg = seg.replace(/^(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+)+/, '').trim();
      if (!seg) continue;
      const pm = RUNNER_PM.exec(seg);
      const isCheck = pm ? !NOT_A_CHECK_PM.test(pm[2]) : CHECK_TOOLS.test(seg);
      if (isCheck && !found.includes(seg)) found.push(seg);
    }
  }
  return found;
}

/**
 * Lệnh kiểm mà hook pre-commit chạy, đọc từ nội dung tệp hook trong ảnh chụp.
 * Không có hook hoặc không đọc ra lệnh nào thì trả danh sách trống.
 * @param {RepoSnapshot} snap
 * @returns {string[]}
 */
export function detectHookChecks(snap) {
  const out = [];
  for (const f of hookScriptPaths(snap.files, snap.git)) {
    const text = snap.contents[f];
    if (text === undefined) continue;
    for (const c of parseHookChecks(text)) if (!out.includes(c)) out.push(c);
  }
  return out;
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
 * `evidence` nói dò từ đâu, để trình người dùng; `uncertain` liệt kê trường dò không chắc
 * (không có trong `values`, lệnh thiết lập phải hỏi người dùng): `{ field, reason, suggestion? }`.
 * @param {RepoSnapshot} snap
 */
export function detectRepo(snap) {
  const values = {};
  const evidence = {};
  const uncertain = [];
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

  for (const [field, result] of [['repo.webUi', detectWebUi(snap)], ['repo.astryx', detectAstryx(snap)]]) {
    const key = field.split('.')[1];
    if (result.found === null) uncertain.push({ field, reason: result.source });
    else {
      values.repo[key] = result.found;
      if (result.source) evidence[field] = result.source;
    }
  }

  const checks = detectHookChecks(snap);
  values.repo.hookChecks = checks;
  if (checks.length) evidence['repo.hookChecks'] = hookScriptPaths(snap.files, snap.git).join(', ');
  else if (hook.found) uncertain.push({ field: 'repo.hookChecks', reason: `có hook (${hook.source}) nhưng không đọc ra lệnh kiểm nào` });

  // Cách tìm tài liệu ghép luôn do người dùng xác nhận; gói chỉ gợi ý, không tự điền.
  if (coupling.found) {
    uncertain.push({
      field: 'repo.docCouplingRule',
      reason: 'cách tìm tài liệu ghép với một tệp code do người dùng xác nhận',
      suggestion: `tài liệu .md có trường covers: ở phần đầu tệp khai các tệp code nó phủ (vd ${coupling.source})`,
    });
  }
  return { values, evidence, uncertain };
}
