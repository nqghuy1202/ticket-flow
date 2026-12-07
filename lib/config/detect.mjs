// Dò đặc điểm repo đích cho lệnh thiết lập: logic thuần trên một "ảnh chụp" repo
// (danh sách tệp + nội dung vài tệp + vài thông tin git), không đọc đĩa.

/**
 * @typedef {object} RepoSnapshot
 * @property {string[]} files đường dẫn tương đối (dấu `/`) của các tệp trong repo, kể cả `.git/hooks/*`
 * @property {Record<string, string>} contents nội dung các tệp cần đọc (package.json, Makefile, tài liệu .md…)
 * @property {string[]} [depDirs] thư mục phụ thuộc lồng có sẵn dưới một mức thư mục con (vd `api/node_modules`); thiếu thì coi như không có
 * @property {{ originHead?: string|null, localBranches?: string[], currentBranch?: string|null, initDefaultBranch?: string|null, hooksPath?: string|null }} [git]
 */

/** Tên tệp cần đọc nội dung để dò (đường dẫn tương đối ở gốc repo). */
export const FILES_TO_READ = ['package.json', 'Makefile', 'makefile', 'justfile', 'pyproject.toml', 'deno.json', 'lefthook.yml', 'lefthook.yaml', '.pre-commit-config.yaml'];

/** Tên tệp bản đồ mặc định khi gói lập bản đồ cho repo chưa có (lệnh thiết lập ghi sau khi người dùng duyệt). */
export const DEFAULT_MAP_FILE = 'docs/ban-do-he-thong.md';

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

/** Đọc `scripts` của package.json trong ảnh chụp; không có hoặc hỏng thì `{}`. */
function packageScripts(snap) {
  const text = snap.contents['package.json'];
  if (text === undefined) return {};
  try {
    const scripts = JSON.parse(text)?.scripts;
    return scripts !== null && typeof scripts === 'object' && !Array.isArray(scripts) ? scripts : {};
  } catch {
    return {};
  }
}

/** Lệnh chạy một script của package.json theo trình chạy của tệp khoá. */
function runScriptCommand(snap, name) {
  const has = (f) => snap.files.includes(f);
  const runner = has('pnpm-lock.yaml') ? 'pnpm' : has('yarn.lock') ? 'yarn' : has('bun.lockb') || has('bun.lock') ? 'bun' : 'npm';
  return `${runner} run ${name}`;
}

const nonEmptyScript = (v) => typeof v === 'string' && v.trim() !== '';

/** Tên script typecheck thường gặp, theo thứ tự ưu tiên. */
const TYPECHECK_SCRIPTS = ['typecheck', 'type-check', 'check-types'];

/**
 * Lệnh typecheck khai trong `package.json` (script `typecheck` hoặc tên tương đương), chạy bằng trình chạy
 * của tệp khoá. Trả `{ command, source }` hoặc `null` (không đoán).
 * @param {RepoSnapshot} snap
 */
export function detectTypecheckCommand(snap) {
  const scripts = packageScripts(snap);
  const name = TYPECHECK_SCRIPTS.find((n) => nonEmptyScript(scripts[n]));
  if (!name) return null;
  return { command: runScriptCommand(snap, name), source: `package.json scripts.${name} (${scripts[name]})` };
}

/**
 * Thư mục phụ thuộc: luôn có `node_modules` ở gốc, cộng thư mục phụ thuộc có sẵn ngay dưới một mức thư mục
 * dịch vụ con (`<dịch-vụ>/node_modules`, lấy từ `snap.depDirs` do bước quét đĩa ghi). Không đi vào bên trong
 * thư mục phụ thuộc, không lấy thư mục trong worktree tạm của agent.
 * @param {RepoSnapshot} snap
 * @returns {string[]}
 */
export function detectDepDirs(snap) {
  const nested = (snap.depDirs ?? []).filter((d) => {
    const parts = d.split('/');
    return parts.length === 2 && parts[1] === 'node_modules' && parts[0] !== '' && parts[0] !== 'node_modules' && !inAgentWorktree(`${d}/x`);
  });
  return ['node_modules', ...[...new Set(nested)].sort()];
}

/**
 * Lệnh của lượt kiểm đầy đủ dò được: lint, typecheck, test theo thứ tự. Chỉ đề xuất khi có ít nhất lint hoặc
 * typecheck (chỉ có test thì để trống: lượt kiểm dùng lệnh test cộng lệnh kiểm của hook).
 * @param {RepoSnapshot} snap
 * @returns {string[]}
 */
export function detectFullCheckCommands(snap) {
  const lint = nonEmptyScript(packageScripts(snap).lint) ? runScriptCommand(snap, 'lint') : null;
  const typecheck = detectTypecheckCommand(snap)?.command ?? null;
  if (!lint && !typecheck) return [];
  return [lint, typecheck, detectTestCommand(snap)?.command ?? null].filter(Boolean);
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
    if (!f.endsWith('.md') || inAgentWorktree(f)) continue;
    const text = snap.contents[f];
    if (text === undefined) continue;
    const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text.replace(/^﻿/, ''));
    if (m && COVERS.test(m[1])) return { found: true, source: f };
  }
  return { found: false, source: null };
}

const dirOf = (f) => f.split('/');
/**
 * Quy tắc duy nhất nhận ra worktree tạm của agent: thư mục (đường dẫn tương đối) có hai đoạn cuối là
 * `.claude` rồi `worktrees`, ở bất kỳ cấp nào; khớp theo đoạn nguyên vẹn. Bước quét đĩa và bước dò cùng dùng.
 */
export const isAgentWorktreeDir = (dir) => {
  const parts = dirOf(dir);
  return parts.length >= 2 && parts[parts.length - 1] === 'worktrees' && parts[parts.length - 2] === '.claude';
};
/** Tệp nằm trong worktree tạm: có một thư mục cha của nó là worktree tạm. */
export const inAgentWorktree = (f) => {
  const parts = dirOf(f);
  return parts.slice(0, -1).some((_, i) => isAgentWorktreeDir(parts.slice(0, i + 1).join('/')));
};
function ignored(f) {
  return f.startsWith('.git/') || dirOf(f).includes('node_modules') || inAgentWorktree(f);
}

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
  const hits = snap.files.filter((f) => !f.startsWith('.git/') && !inAgentWorktree(f) && GLOSSARY.test(f.split('/').at(-1)));
  hits.sort((a, b) => depth(a) - depth(b) || a.localeCompare(b));
  return hits[0] ?? null;
}

/** Thư mục ADR (adr, adrs, decisions…) có chứa tệp .md, ưu tiên nằm nông nhất. */
export function detectAdrDir(snap) {
  const dirs = new Set();
  for (const f of snap.files) {
    if (f.startsWith('.git/') || inAgentWorktree(f) || !f.endsWith('.md')) continue;
    const parts = f.split('/').slice(0, -1);
    const i = parts.findIndex((p) => ADR_DIR.test(p));
    if (i !== -1) dirs.add(parts.slice(0, i + 1).join('/'));
  }
  return [...dirs].sort((a, b) => depth(a) - depth(b) || a.localeCompare(b))[0] ?? null;
}

const SAME_COMMIT = /cùng\s+(?:một\s+)?(?:lần\s+)?commit|\b(?:in\s+)?the\s+same\s+commit\b|\bsame[- ]commit\b/i;
const DOC_WORD = /tài\s+liệu|\bdocs?\b|documentation|\.md\b/i;
/** Dấu hiệu một hook kiểm tài liệu ghép: trường `covers:`, `last_verified`, tên lệnh/tệp kiểm tài liệu, đường dẫn `docs/`. */
const HOOK_DOC_CHECK = /covers\s*:|last_verified|(?:check|verify|lint|validate|sync|kiem|kiểm)[-_ ]?(?:tai[-_ ]?lieu|tài[-_ ]?liệu|docs?\b|doc[-_ ]?coupling)|(?:docs?|tai[-_ ]?lieu)[-_ ](?:check|verify|coupling|lint|sync)|\bdocs?\//i;
const GUIDANCE_FILE = /^(CLAUDE|AGENTS)\.md$/i;

const withoutComments = (text) => text.split(/\r?\n/).filter((l) => !l.trim().startsWith('#')).join('\n');

/**
 * Thời điểm sửa tài liệu ghép: `cung-commit` khi có dấu hiệu repo buộc sửa tài liệu trong cùng commit
 * (hook commit có kiểm tài liệu ghép; tệp hướng dẫn CLAUDE.md/AGENTS.md nói sửa tài liệu "cùng commit";
 * hoặc cấu hình cũ có ghép tài liệu bật và `docCouplingRule` nhắc "cùng commit"), không thì `cuoi-lo`.
 * `source` nói dò từ đâu (null nếu không thấy dấu hiệu nào, tức đề xuất `cuoi-lo` theo mặc định).
 * @param {RepoSnapshot} snap
 * @param {{ docCoupling?: boolean, docCouplingRule?: string }} [hints] giá trị trong cấu hình cũ của repo (nếu có)
 * @returns {{ timing: 'cung-commit'|'cuoi-lo', source: string|null }}
 */
export function detectDocUpdateTiming(snap, hints = {}) {
  const hookSources = [...hookScriptPaths(snap.files, snap.git), ...['lefthook.yml', 'lefthook.yaml', '.pre-commit-config.yaml'].filter((f) => snap.files.includes(f))];
  for (const f of hookSources) {
    const text = snap.contents[f];
    if (text !== undefined && HOOK_DOC_CHECK.test(withoutComments(text))) {
      return { timing: 'cung-commit', source: `hook commit (${f}) có kiểm tài liệu ghép` };
    }
  }
  for (const f of snap.files) {
    if (ignored(f) || !GUIDANCE_FILE.test(f.split('/').at(-1))) continue;
    const lines = (snap.contents[f] ?? '').split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      if (!SAME_COMMIT.test(lines[i])) continue;
      // Câu có thể xuống dòng giữa chừng: xét thêm dòng liền trước và liền sau.
      if (DOC_WORD.test(`${lines[i - 1] ?? ''} ${lines[i]} ${lines[i + 1] ?? ''}`)) {
        return { timing: 'cung-commit', source: `${f} buộc sửa tài liệu cùng commit (dòng ${i + 1})` };
      }
    }
  }
  if (hints.docCoupling === true && typeof hints.docCouplingRule === 'string' && SAME_COMMIT.test(hints.docCouplingRule)) {
    return { timing: 'cung-commit', source: 'repo.docCouplingRule trong cấu hình cũ nhắc cùng commit' };
  }
  return { timing: 'cuoi-lo', source: null };
}

const MAP_NAME_PREFIXES = [/^app-map/i, /^architecture/i, /^map(?![a-z])/i, /^he-thong/i, /^ban-do/i];

/**
 * Bản đồ hoặc bộ tài liệu mô tả hệ thống đã có sẵn trong repo (để trỏ `repo.systemMap` tới).
 * Ưu tiên: `ARCHITECTURE.md` ở gốc; tệp hoặc thư mục dưới `docs/` tên kiểu `app-map*`, `architecture*`, `map*`,
 * `he-thong*`, `ban-do*`; rồi thư mục chứa tài liệu khai `covers:` (đã dò là ghép tài liệu).
 * @param {RepoSnapshot} snap
 * @returns {{ found: boolean, path: string|null, source: string|null }}
 */
export function detectSystemMap(snap) {
  const files = snap.files.filter((f) => !ignored(f));
  const root = files.find((f) => /^ARCHITECTURE\.md$/i.test(f));
  if (root) return { found: true, path: root, source: `tệp ${root} ở gốc repo` };
  const named = new Map();
  for (const f of files) {
    const m = /^docs\/([^/]+)(\/|$)/i.exec(f);
    if (!m || !MAP_NAME_PREFIXES.some((re) => re.test(m[1]))) continue;
    const isDir = m[2] === '/';
    if (!isDir && !/\.(md|markdown)$/i.test(m[1])) continue;
    const p = isDir ? `docs/${m[1]}` : f;
    if (!named.has(p)) named.set(p, isDir ? `thư mục tài liệu ${p}/` : `tệp ${p}`);
  }
  const best = [...named.keys()].sort((a, b) => depth(a) - depth(b) || a.localeCompare(b))[0];
  if (best) return { found: true, path: best, source: named.get(best) };
  const coupling = detectDocCoupling(snap);
  if (coupling.found) {
    const dir = coupling.source.includes('/') ? coupling.source.slice(0, coupling.source.lastIndexOf('/')) : null;
    return { found: true, path: dir ?? coupling.source, source: `tài liệu khai covers: trong ${coupling.source}${dir ? ` (thư mục ${dir})` : ''}` };
  }
  return { found: false, path: null, source: null };
}

/**
 * Dò toàn bộ. `values` có cùng dạng với cấu hình (chỉ gồm trường dò được) để gộp thẳng;
 * `evidence` nói dò từ đâu, để trình người dùng; `uncertain` liệt kê trường dò không chắc
 * (không có trong `values`, lệnh thiết lập phải hỏi người dùng): `{ field, reason, suggestion? }`.
 * @param {RepoSnapshot} snap
 * @param {{ docCoupling?: boolean, docCouplingRule?: string }} [hints] `repo.docCoupling` và `repo.docCouplingRule` trong cấu hình cũ (nếu có), dùng dò thời điểm sửa tài liệu
 */
export function detectRepo(snap, hints = {}) {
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
  const typecheck = detectTypecheckCommand(snap);
  if (typecheck) {
    values.typecheckCommand = typecheck.command;
    evidence.typecheckCommand = typecheck.source;
  } else evidence.typecheckCommand = 'không thấy script typecheck trong package.json: để trống';
  values.depDirs = detectDepDirs(snap);
  evidence.depDirs = values.depDirs.length > 1 ? `thư mục phụ thuộc ở gốc và ${values.depDirs.slice(1).join(', ')}` : 'thư mục phụ thuộc ở gốc (không thấy thư mục lồng trong dịch vụ con)';
  const fullChecks = detectFullCheckCommands(snap);
  if (fullChecks.length) {
    values.fullCheckCommands = fullChecks;
    evidence.fullCheckCommands = 'script lint, typecheck và lệnh test dò được';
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

  // Thời điểm sửa tài liệu ghép: có bằng chứng buộc cùng commit thì cung-commit, không thì đề xuất cuoi-lo.
  // Repo có tài liệu ghép mà không thấy bằng chứng nào thì hỏi lại người dùng (đề xuất cuoi-lo).
  const timing = detectDocUpdateTiming(snap, { docCoupling: hints.docCoupling ?? coupling.found, docCouplingRule: hints.docCouplingRule });
  values.repo.docUpdateTiming = timing.timing;
  evidence['repo.docUpdateTiming'] = timing.source ?? 'không thấy hook kiểm tài liệu ghép hay quy tắc sửa tài liệu cùng commit: đề xuất cuối lô';
  if (!timing.source && coupling.found) {
    uncertain.push({
      field: 'repo.docUpdateTiming',
      reason: 'repo có tài liệu ghép với code nhưng hook commit và tệp hướng dẫn không nói rõ có buộc sửa tài liệu cùng commit',
      suggestion: 'cuoi-lo',
    });
  }

  // Bản đồ hệ thống: có sẵn thì trỏ tới đó; chưa có thì để trống (mặc định null) và đề xuất để gói lập bản đồ.
  const map = detectSystemMap(snap);
  if (map.found) {
    values.repo.systemMap = map.path;
    evidence['repo.systemMap'] = map.source;
  } else {
    evidence['repo.systemMap'] = `không thấy bản đồ hay bộ tài liệu mô tả hệ thống: đề xuất để gói lập bản đồ (${DEFAULT_MAP_FILE})`;
  }
  return { values, evidence, uncertain };
}
