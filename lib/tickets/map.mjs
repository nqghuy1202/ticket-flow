// Bản đồ hệ thống: đọc tệp bản đồ do gói lập, tìm vùng cũ theo danh sách tệp đã đổi, trích phần của vài vùng.
// Logic thuần: mọi dữ liệu do người gọi truyền vào (văn bản bản đồ, danh sách tệp); module không gọi git, không đụng đĩa.
//
// Định dạng tệp bản đồ (Markdown, viết tay được):
//
//   # Bản đồ hệ thống                      <- tiêu đề, tuỳ ý
//   **Commit:** 34580bc                    <- BẮT BUỘC, trước vùng đầu tiên: mã commit lúc lập hoặc cập nhật gần nhất (7–64 ký tự hex)
//
//   ## Tên vùng                            <- mỗi vùng một mục `## <tên>`; tên là khoá, trùng nhau sau khi bỏ dấu/hoa thường là lỗi
//   **Mô tả:** một câu về vùng
//   **Đường dẫn:** lib/tickets/, bin/*.mjs, test/**/*.test.mjs   <- BẮT BUỘC, các mẫu cách nhau dấu phẩy hoặc xuống dòng
//   **Tệp chính:** lib/tickets/index.mjs, bin/tf-lo.mjs           <- cách nhau dấu phẩy hoặc xuống dòng
//   **Quy ước:** văn bản tự do, có thể nhiều dòng (hết ở dòng trống, dòng nhãn hoặc mục vùng kế)
//   **Lệnh test:** node --test test/tf-lo.test.mjs
//
// Nhãn không phân biệt hoa thường và dấu (`**Mô tả:**` = `**Mo ta:**`). Nhãn lạ bị bỏ qua. Nội dung trong khối ``` không bị
// coi là mục vùng hay nhãn.
//
// Mẫu đường dẫn (so với đường dẫn tương đối theo gốc repo, dấu `/`, phân biệt hoa thường), một tệp thuộc vùng khi khớp ít nhất một mẫu:
//   - `lib/a/` (kết thúc bằng `/`) hoặc `lib/a` không có ký tự đại diện: tệp nằm dưới thư mục đó (mẫu không có `/` cuối còn khớp đúng tên tệp);
//   - có ký tự đại diện: `*` là mọi ký tự trong một đoạn đường dẫn (không qua `/`), `?` là một ký tự, `**` đứng riêng
//     một đoạn là không hay nhiều đoạn; mẫu phải khớp trọn đường dẫn. Mẫu có `..` hoặc là đường dẫn tuyệt đối bị báo lỗi.
// Khớp bằng so từng đoạn, không dựng RegExp từ dữ liệu vào.
import { foldArea, foldLabel, splitLines } from './ticket.mjs';

/** Mã lỗi của bản đồ. */
export const MAP_ERROR_CODES = Object.freeze([
  'thieu-commit',
  'commit-sai',
  'khong-co-vung',
  'vung-khong-ten',
  'trung-ten-vung',
  'thieu-mau-duong-dan',
  'mau-duong-dan-sai',
  'trung-nhan',
]);

/** Nhãn đã gấp → khoá trường. */
const LABELS = Object.freeze({
  commit: 'commit',
  'mo ta': 'description',
  'duong dan': 'paths',
  'tep chinh': 'mainFiles',
  'quy uoc': 'conventions',
  'lenh test': 'testCommand',
});

const COMMIT_RE = /^[0-9a-f]{7,64}$/i;
const FENCE_RE = /^\s*(```|~~~)/;
const AREA_HEADING_RE = /^##(?!#)\s*(.*?)\s*#*\s*$/;
const LABEL_RE = /^\s*\*\*\s*([^*:]+?)\s*:?\s*\*\*\s*:?\s*(.*)$/;

const stripTicks = (s) => s.replace(/`/g, '');

/** Tách danh sách theo dấu phẩy hoặc xuống dòng, bỏ gạch đầu dòng, dấu `, bỏ mục trống. */
function splitList(raw) {
  return raw
    .split('\n')
    .flatMap((line) => stripTicks(line.replace(/^\s*[-*+]\s+/, '')).split(','))
    .map((s) => s.trim())
    .filter((s) => s !== '');
}

/** Đoạn đường dẫn có phải `..` không (sau khi đổi `\` thành `/`). */
const hasDotDot = (p) => p.split('/').some((seg) => seg === '..');

/** Đường dẫn tuyệt đối kiểu Unix, `~`, hay ổ đĩa Windows. */
const isAbsolute = (p) => p.startsWith('/') || p.startsWith('~') || /^[A-Za-z]:/.test(p);

/** Chuẩn hoá chung: `\` → `/`, bỏ `./` đầu, gộp `//`, NFC. Không kiểm hợp lệ. */
function tidy(p) {
  let s = String(p).normalize('NFC').trim().replace(/\\/g, '/').replace(/\/{2,}/g, '/');
  while (s.startsWith('./')) s = s.slice(2);
  return s;
}

/**
 * Chuẩn hoá một mẫu đường dẫn của vùng.
 * @returns {{ pattern: string } | { error: string }}
 */
function normalizePattern(raw) {
  const p = tidy(raw);
  if (p.includes('\0')) return { error: 'có ký tự NUL' };
  if (isAbsolute(p)) return { error: 'phải là đường dẫn tương đối theo gốc repo' };
  if (hasDotDot(p)) return { error: 'không được có ".."' };
  if (p === '' || p === '.') return { error: 'mẫu trống (muốn cả repo thì viết "**")' };
  return { pattern: p };
}

/**
 * Chuẩn hoá tên một tệp đã đổi do người gọi truyền vào. Đường dẫn tuyệt đối, có `..`, có NUL hay trống → null.
 * @param {string} name
 * @returns {string | null}
 */
export function normalizeChangedFile(name) {
  const p = tidy(name);
  if (p === '' || p === '.' || p.includes('\0') || isAbsolute(p) || hasDotDot(p)) return null;
  return p;
}

/** Một đoạn mẫu (`*`, `?`) khớp một đoạn tên tệp? Thuật toán hai con trỏ có quay lui, không RegExp. */
function matchSegment(pattern, text) {
  let p = 0;
  let t = 0;
  let star = -1;
  let mark = 0;
  while (t < text.length) {
    if (p < pattern.length && (pattern[p] === '?' || pattern[p] === text[t]) && pattern[p] !== '*') {
      p += 1;
      t += 1;
    } else if (p < pattern.length && pattern[p] === '*') {
      star = p;
      mark = t;
      p += 1;
    } else if (star !== -1) {
      p = star + 1;
      mark += 1;
      t = mark;
    } else {
      return false;
    }
  }
  while (p < pattern.length && pattern[p] === '*') p += 1;
  return p === pattern.length;
}

/** Khớp danh sách đoạn mẫu với danh sách đoạn đường dẫn; đoạn `**` là không hay nhiều đoạn. */
function matchSegments(ps, segs) {
  const memo = new Map();
  const go = (i, j) => {
    const key = i * (segs.length + 1) + j;
    if (memo.has(key)) return memo.get(key);
    let r;
    if (i === ps.length) r = j === segs.length;
    else if (ps[i] === '**') r = go(i + 1, j) || (j < segs.length && go(i, j + 1));
    else r = j < segs.length && matchSegment(ps[i], segs[j]) && go(i + 1, j + 1);
    memo.set(key, r);
    return r;
  };
  return go(0, 0);
}

/**
 * Tệp có khớp mẫu đường dẫn của vùng không. Cả hai đã chuẩn hoá (xem đầu tệp về cú pháp mẫu).
 * @param {string} pattern
 * @param {string} file
 * @returns {boolean}
 */
export function matchesPattern(pattern, file) {
  const hasGlob = /[*?]/.test(pattern);
  const isDir = pattern.endsWith('/');
  if (!hasGlob) return isDir ? file.startsWith(pattern) : file === pattern || file.startsWith(`${pattern}/`);
  const segs = (isDir ? pattern.slice(0, -1) : pattern).split('/');
  if (isDir) segs.push('*', '**'); // dưới thư mục khớp: ít nhất một đoạn nữa
  return matchSegments(segs, file.split('/'));
}

/**
 * Đọc tệp bản đồ.
 * @param {string} text
 * @returns {{ ok: true, map: { commit: string, areas: { name: string, description: string, paths: string[], mainFiles: string[], conventions: string, testCommand: string, line: number }[] } }
 *   | { ok: false, errors: { code: string, message: string, line?: number, area?: string }[] }}
 */
export function parseMap(text) {
  const lines = splitLines(text);
  const errors = [];
  const fail = (code, message, extra = {}) => errors.push({ code, message, ...extra });

  const areas = [];
  const preamble = { raw: {}, fields: {} }; // phần trước vùng đầu tiên: chỉ nhận dòng commit
  let current = preamble;
  let field = null; // khoá của nhãn đang nhận dòng tiếp theo
  let inFence = false;

  lines.forEach((text, idx) => {
    const line = idx + 1;
    if (FENCE_RE.test(text) || inFence) {
      if (FENCE_RE.test(text)) inFence = !inFence;
      if (field !== null && field !== 'commit') current.raw[field].push(text);
      return;
    }
    const heading = AREA_HEADING_RE.exec(text);
    if (heading) {
      current = { name: stripTicks(heading[1]).replace(/\s+/g, ' ').trim(), line, raw: {}, fields: {} };
      areas.push(current);
      field = null;
      return;
    }
    const label = LABEL_RE.exec(text);
    const key = label ? LABELS[foldLabel(label[1])] : undefined;
    if (label && key !== undefined && (current !== preamble || key === 'commit')) {
      field = key;
      if (current.fields[key] !== undefined) {
        fail('trung-nhan', `nhãn "${label[1].trim()}" xuất hiện hai lần${current === preamble ? '' : ` trong vùng "${current.name}"`} (dòng ${line})`, {
          line,
          ...(current === preamble ? {} : { area: current.name }),
        });
        field = null;
        return;
      }
      current.fields[key] = { line };
      current.raw[key] = [label[2]];
      return;
    }
    if (label) {
      field = null; // nhãn lạ: bỏ qua cả phần tiếp theo của nó
      return;
    }
    if (text.trim() === '') {
      field = null;
      return;
    }
    if (field !== null && field !== 'commit') current.raw[field].push(text);
  });

  // Dòng commit.
  const commitRaw = preamble.raw.commit;
  const commit = commitRaw === undefined ? '' : stripTicks(commitRaw[0]).trim();
  if (commitRaw === undefined || commit === '') {
    fail(
      'thieu-commit',
      commitRaw === undefined
        ? 'thiếu dòng "**Commit:** <mã>" trước vùng đầu tiên'
        : `dòng Commit trống (dòng ${preamble.fields.commit.line})`,
      commitRaw === undefined ? {} : { line: preamble.fields.commit.line },
    );
  } else if (!COMMIT_RE.test(commit)) {
    fail('commit-sai', `mã commit phải gồm 7 đến 64 ký tự hex, đang là "${commit}" (dòng ${preamble.fields.commit.line})`, {
      line: preamble.fields.commit.line,
    });
  }

  if (areas.length === 0) fail('khong-co-vung', 'bản đồ không có vùng nào (mỗi vùng là một mục "## <tên vùng>")');

  const seen = new Map(); // khoá gấp → vùng đầu tiên
  const result = [];
  for (const a of areas) {
    const where = a.name === '' ? '(không tên)' : `"${a.name}"`;
    if (a.name === '') {
      fail('vung-khong-ten', `mục vùng không có tên (dòng ${a.line})`, { line: a.line });
    } else {
      const key = foldArea(a.name);
      const first = seen.get(key);
      if (first) {
        fail('trung-ten-vung', `vùng "${a.name}" (dòng ${a.line}) trùng tên với vùng "${first.name}" (dòng ${first.line}) sau khi bỏ dấu và hoa thường`, {
          line: a.line,
          area: a.name,
        });
      } else {
        seen.set(key, a);
      }
    }
    const text = (k) => (a.raw[k] ?? []).join('\n').trim();
    const paths = [];
    for (const p of splitList(text('paths'))) {
      const n = normalizePattern(p);
      if ('error' in n) fail('mau-duong-dan-sai', `vùng ${where}: mẫu đường dẫn "${p}" sai: ${n.error} (dòng ${a.line})`, { line: a.line, area: a.name });
      else if (!paths.includes(n.pattern)) paths.push(n.pattern);
    }
    if (splitList(text('paths')).length === 0) {
      fail('thieu-mau-duong-dan', `vùng ${where} thiếu mẫu đường dẫn ("**Đường dẫn:** …", dòng ${a.line})`, { line: a.line, area: a.name });
    }
    const oneLine = (k) => text(k).replace(/^`([^`]*)`$/, '$1').trim();
    result.push({
      name: a.name,
      description: text('description').replace(/\s*\n\s*/g, ' '),
      paths,
      mainFiles: splitList(text('mainFiles')),
      conventions: text('conventions'),
      testCommand: oneLine('testCommand'),
      line: a.line,
    });
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, map: { commit, areas: result } };
}

/**
 * Với danh sách tệp đã đổi (do người gọi truyền): vùng nào có mẫu khớp (theo thứ tự trong bản đồ, kèm các tệp khớp),
 * tệp không thuộc vùng nào, và tên tệp bị từ chối (tuyệt đối, có "..", trống). Tệp trùng nhau chỉ tính một lần.
 * @param {{ areas: { name: string, paths: string[] }[] }} map
 * @param {string[]} files
 * @returns {{ areas: { name: string, files: string[] }[], unmapped: string[], rejected: string[], changed: number }}
 */
export function staleAreas(map, files) {
  const rejected = [];
  const changed = [];
  const seen = new Set();
  for (const f of files) {
    const n = normalizeChangedFile(f);
    if (n === null) {
      if (!rejected.includes(f)) rejected.push(f);
    } else if (!seen.has(n)) {
      seen.add(n);
      changed.push(n);
    }
  }
  const hit = map.areas.map((a) => ({ name: a.name, files: changed.filter((f) => a.paths.some((p) => matchesPattern(p, f))) }));
  const covered = new Set(hit.flatMap((a) => a.files));
  return {
    areas: hit.filter((a) => a.files.length > 0),
    unmapped: changed.filter((f) => !covered.has(f)),
    rejected,
    changed: changed.length,
  };
}

/**
 * Phần trích của các vùng được hỏi, theo thứ tự trong bản đồ. Tên so bằng `foldArea` (không phân biệt hoa thường, dấu).
 * Tên không có trong bản đồ vào `missing` (theo thứ tự hỏi, bỏ trùng), không gây lỗi.
 * @param {{ areas: { name: string }[] }} map
 * @param {string[]} names
 * @returns {{ areas: object[], missing: string[] }}
 */
export function extractAreas(map, names) {
  const wanted = new Map();
  for (const raw of names) {
    const name = String(raw).replace(/\s+/g, ' ').trim();
    const key = foldArea(name);
    if (key !== '' && !wanted.has(key)) wanted.set(key, name);
  }
  const known = new Set(map.areas.map((a) => foldArea(a.name)));
  return {
    areas: map.areas.filter((a) => wanted.has(foldArea(a.name))),
    missing: [...wanted].filter(([key]) => !known.has(key)).map(([, name]) => name),
  };
}

const list = (items) => (items.length > 0 ? items.join(', ') : 'không có');

/** Một vùng ở dạng Markdown của bản đồ (dùng cho phần trích). */
export function formatMapArea(area) {
  return [
    `## ${area.name}`,
    `**Mô tả:** ${area.description}`,
    `**Đường dẫn:** ${area.paths.join(', ')}`,
    `**Tệp chính:** ${area.mainFiles.join(', ')}`,
    `**Quy ước:** ${area.conventions}`,
    `**Lệnh test:** ${area.testCommand}`,
  ].join('\n');
}

/** Các lỗi của bản đồ, mỗi lỗi một dòng. */
export function formatMapErrors(errors) {
  return [`Bản đồ có ${errors.length} lỗi:`, ...errors.map((e) => `- [${e.code}] ${e.message}`)].join('\n');
}

/** Mã commit và danh sách vùng. */
export function formatMapList(map) {
  return [
    `Bản đồ hệ thống: commit ${map.commit}, ${map.areas.length} vùng.`,
    ...map.areas.map((a) => `- ${a.name}: ${a.description || '(chưa có mô tả)'} [${a.paths.join(', ')}]`),
  ].join('\n');
}

/** Kết quả `staleAreas` ở dạng chữ. */
export function formatStaleAreas(map, result) {
  const lines =
    result.areas.length === 0
      ? [`Không vùng nào cần dò lại (bản đồ ở commit ${map.commit}, ${result.changed} tệp đã đổi).`]
      : [
          `${result.areas.length} vùng cần dò lại (bản đồ ở commit ${map.commit}, ${result.changed} tệp đã đổi):`,
          ...result.areas.map((a) => `- ${a.name}: ${a.files.join(', ')}`),
        ];
  if (result.unmapped.length > 0) lines.push(`Tệp không thuộc vùng nào (${result.unmapped.length}): ${result.unmapped.join(', ')}`);
  return lines.join('\n');
}

/** Kết quả `extractAreas` ở dạng chữ: tiêu đề commit, các vùng theo thứ tự bản đồ, rồi tên không có trong bản đồ. */
export function formatExtract(map, result) {
  const lines = [`Bản đồ hệ thống (commit ${map.commit}), trích ${result.areas.length} vùng.`];
  for (const a of result.areas) lines.push('', formatMapArea(a));
  if (result.missing.length > 0) lines.push('', `Vùng không có trong bản đồ: ${list(result.missing)}`);
  return lines.join('\n');
}
