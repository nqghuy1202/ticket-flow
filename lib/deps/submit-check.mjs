// Kiểm khi nộp ticket: khớp mẫu tên tệp do máy sinh, tách lệnh khai trong cấu hình thành danh sách tham số, kiểm danh sách tệp test
// và chạy lệnh test, lệnh lint theo danh sách tệp trong worktree của ticket. Mọi lệnh chạy dạng danh sách tham số (không qua shell),
// tên tệp truyền nguyên vẹn như một tham số. Module không đụng tệp số đo.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Mẫu kiểu gitignore đơn giản → RegExp: `**` mọi ký tự, `*` và `?` không vượt dấu `/`; mẫu không có `/` khớp theo tên tệp ở mọi cấp; mẫu cuối `/` là cả thư mục. */
function patternRegex(pattern) {
  let p = pattern.trim().replace(/^\.\//, '');
  const dir = p.endsWith('/');
  const anyDepth = !(dir ? p.slice(0, -1) : p).includes('/');
  if (dir) p = `${p}**`;
  let re = '';
  for (let i = 0; i < p.length; i++) {
    if (p[i] === '*' && p[i + 1] === '*') {
      re += '.*';
      i++;
    } else if (p[i] === '*') re += '[^/]*';
    else if (p[i] === '?') re += '[^/]';
    else re += escapeRegex(p[i]);
  }
  return new RegExp(`^${anyDepth ? '(?:.*/)?' : ''}${re}$`);
}

/** Đường dẫn (dấu `/`, tương đối với gốc worktree) khớp ít nhất một mẫu. Danh sách mẫu trống thì không khớp gì. */
export function matchesAny(patterns, file) {
  return patterns.some((p) => p.trim() && patternRegex(p).test(file));
}

/** Tách chuỗi lệnh thành danh sách tham số: cách nhau khoảng trắng, nháy đơn hoặc kép gom một tham số. Lệnh trống → []. Nháy không đóng → null. */
export function splitCommand(command) {
  const args = [];
  let cur = '';
  let quote = null;
  let started = false;
  for (const ch of command) {
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      started = true;
    } else if (/\s/.test(ch)) {
      if (started) args.push(cur);
      cur = '';
      started = false;
    } else {
      cur += ch;
      started = true;
    }
  }
  if (quote) return null;
  if (started) args.push(cur);
  return args;
}

/**
 * Kiểm danh sách tệp test kê trong ticket với worktree: tệp có đường dẫn tuyệt đối hay thoát ngoài worktree bị từ chối,
 * tệp không tồn tại là thiếu. Trả { escaped: [], missing: [] } (rỗng cả hai là hợp lệ).
 */
export function checkTestFiles(worktree, files) {
  const root = fs.realpathSync(worktree);
  const escaped = [];
  const missing = [];
  for (const file of files) {
    const abs = path.resolve(worktree, file);
    const rel = path.relative(worktree, abs);
    if (path.isAbsolute(file) || file.split(/[\\/]/).includes('..') || rel.startsWith('..') || path.isAbsolute(rel)) {
      escaped.push(file);
      continue;
    }
    if (!fs.existsSync(abs)) {
      missing.push(file);
      continue;
    }
    const real = path.relative(root, fs.realpathSync(abs));
    if (real.startsWith('..') || path.isAbsolute(real)) escaped.push(file);
  }
  return { escaped, missing };
}

/** Phần cuối của đầu ra: tối đa `lines` dòng và `chars` ký tự. */
export function outputTail(text, lines = 30, chars = 3000) {
  const tail = text.replace(/\r\n/g, '\n').trimEnd().split('\n').slice(-lines).join('\n');
  return tail.length > chars ? `…${tail.slice(-chars)}` : tail;
}

/**
 * Chạy `command` (chuỗi cấu hình) với `files` nối vào sau, trong `cwd`, dạng danh sách tham số.
 * Trả { ok: true } khi thoát 0; { ok: false, kind: 'exit', status, output } khi thoát khác 0;
 * { ok: false, kind: 'cannot-run', message } khi lệnh không chạy được (không tìm thấy chương trình, không quyền, bị tín hiệu giết, lệnh sai cú pháp).
 */
export function runListed(command, files, cwd) {
  const argv = splitCommand(command);
  if (argv === null || argv.length === 0) return { ok: false, kind: 'cannot-run', message: `lệnh không đọc được (nháy không đóng): ${command}` };
  const r = spawnSync(argv[0], [...argv.slice(1), ...files], { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  if (r.error) return { ok: false, kind: 'cannot-run', message: `lệnh không chạy được: ${argv[0]} (${r.error.code ?? r.error.message})` };
  if (r.status === null) return { ok: false, kind: 'cannot-run', message: `lệnh ${argv[0]} bị dừng bởi tín hiệu ${r.signal}` };
  if (r.status !== 0) return { ok: false, kind: 'exit', status: r.status, output: outputTail(`${r.stdout}${r.stderr}`) };
  return { ok: true };
}

const PART_LABEL = { test: 'test', lint: 'lint' };

/**
 * Bộ tệp test tích luỹ: tệp của ticket đang nộp trước, rồi tệp của từng ticket đã gộp trước theo thứ tự gộp, bỏ trùng (giữ lần đầu).
 * `earlier` là [{ ticket, files }] theo thứ tự gộp. Trả { files, earlierFiles, owners } với `earlierFiles` là phần chỉ thuộc ticket trước
 * và `owners` là Map tệp → danh sách số ticket trước kê tệp đó (tệp trùng với tệp của ticket đang nộp không tính là của ticket trước).
 */
export function accumulateTestFiles(ownFiles, earlier = []) {
  const files = [...new Set(ownFiles)];
  const own = new Set(files);
  const earlierFiles = [];
  const owners = new Map();
  for (const { ticket, files: list } of earlier) {
    for (const file of list) {
      if (own.has(file)) continue;
      if (!owners.has(file)) {
        owners.set(file, []);
        earlierFiles.push(file);
        files.push(file);
      }
      if (!owners.get(file).includes(ticket)) owners.get(file).push(ticket);
    }
  }
  return { files, earlierFiles, owners };
}

const pad2 = (n) => String(n).padStart(2, '0');

/** Chạy một phần (test hoặc lint): trả { status: 'xanh' | 'khong-kiem' | 'do', files, note?, reason?, output?, exitStatus? }. */
function runPart(part, { command, files, worktree, emptyFilesNote, problems, earlier }) {
  const label = PART_LABEL[part];
  if (!command.trim()) return { status: 'khong-kiem', files: [], note: `không kiểm ${label} khi nộp: lệnh ${label} theo tệp trong cấu hình đang trống` };
  if (files.length === 0) return { status: 'khong-kiem', files: [], note: `không kiểm ${label} khi nộp: ${emptyFilesNote}` };
  if (problems) {
    const reason = problems.escaped.length ? `tệp test thoát ngoài worktree: ${problems.escaped.join(', ')}` : `tệp test kê trong ticket không có trong worktree: ${problems.missing.join(', ')}`;
    const detail = [
      problems.escaped.length ? `Tệp test thoát ngoài worktree (từ chối): ${problems.escaped.join(', ')}` : '',
      problems.missing.length ? `Tệp test kê trong ticket không có trong worktree: ${problems.missing.join(', ')}` : '',
    ].filter(Boolean).join('\n');
    return { status: 'do', files, reason, output: detail };
  }
  const earlierFiles = earlier?.files ?? [];
  const extra = earlier ? { earlierFiles: earlierFiles.length, earlierTickets: earlier.tickets } : {};
  const r = runListed(command, files, worktree);
  if (r.ok) return { status: 'xanh', files, ...extra, note: `${label} theo tệp xanh (${files.length} tệp${earlierFiles.length ? `, trong đó ${earlierFiles.length} của ticket trước` : ''})` };
  if (r.kind === 'cannot-run') return { status: 'do', files, ...extra, reason: r.message, output: r.message };
  let reason = `lệnh ${label} thoát ${r.status}`;
  if (earlier && earlierFiles.length > 0) {
    const shown = (list) => list.filter((f) => r.output.replace(/\\/g, '/').includes(f));
    const hitEarlier = shown(earlierFiles);
    const hitOwn = shown(files.filter((f) => !earlier.owners.has(f)));
    if (hitEarlier.length > 0) {
      reason += `; đỏ ở tệp test của ticket đã gộp trước: ${hitEarlier.map((f) => `${f} (ticket ${earlier.owners.get(f).map(pad2).join(', ')})`).join(', ')}`;
    } else if (hitOwn.length === 0) {
      reason += `; có thể đỏ ở tệp test của ticket đã gộp trước (không tệp nào hiện trong phần cuối đầu ra), đã chạy tệp của ticket ${earlier.tickets.map(pad2).join(', ')}`;
    }
  }
  return { status: 'do', files, ...extra, reason, output: r.output, exitStatus: r.status };
}

/**
 * Kiểm khi nộp: lệnh test theo tệp với các tệp test kê trong ticket (cộng tệp test của các ticket đã gộp trước, `earlierTests` = [{ ticket, files }] theo thứ tự gộp),
 * rồi lệnh lint theo tệp với các tệp ticket đã đổi so với nhánh lô.
 * Tệp của ticket trước không có trong worktree thì bỏ qua; tệp của ticket đang nộp thiếu, hay tệp nào thoát ngoài worktree, là đỏ.
 * Dừng ở phần đỏ đầu tiên. Trả { ok, failed: 'test' | 'lint' | null, parts: { test, lint } } (mỗi phần xem runPart; phần không chạy vì phần trước đỏ có status 'khong-chay').
 * `changed` là hàm trả { ok, files } (tệp đổi của ticket) để lib không phải biết cách tính.
 */
export function runSubmitChecks({ worktree, testCommand, lintCommand, testFiles, changed, earlierTests = [] }) {
  const own = checkTestFiles(worktree, testFiles);
  const acc = accumulateTestFiles(testFiles, earlierTests);
  const earlierCheck = checkTestFiles(worktree, acc.earlierFiles);
  const present = acc.earlierFiles.filter((f) => !earlierCheck.missing.includes(f));
  const problems = { escaped: [...own.escaped, ...earlierCheck.escaped], missing: own.missing };
  const earlierPresent = new Set(present);
  const used = acc.files.filter((f) => !acc.owners.has(f) || earlierPresent.has(f));
  const tickets = [...new Set(present.flatMap((f) => acc.owners.get(f)))];
  const test = runPart('test', {
    command: testCommand, files: used, worktree, emptyFilesNote: 'ticket không kê tệp test nào trong kế hoạch và vùng ảnh hưởng',
    problems: problems.escaped.length || problems.missing.length ? problems : null,
    earlier: earlierTests.length > 0 ? { files: present, owners: acc.owners, tickets } : null,
  });
  if (test.status === 'do') return { ok: false, failed: 'test', parts: { test, lint: { status: 'khong-chay', files: [] } } };
  let lintFiles = [];
  if (lintCommand.trim()) {
    const c = changed();
    if (!c.ok) return { ok: false, failed: 'lint', parts: { test, lint: { status: 'do', files: [], reason: c.error, output: c.error } } };
    lintFiles = c.files;
  }
  const lint = runPart('lint', { command: lintCommand, files: lintFiles, worktree, emptyFilesNote: 'ticket không đổi tệp nào còn tồn tại so với nhánh lô' });
  return { ok: lint.status !== 'do', failed: lint.status === 'do' ? 'lint' : null, parts: { test, lint } };
}
