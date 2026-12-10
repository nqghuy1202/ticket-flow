// Phần git của lệnh nộp ticket: kiểm nhánh ticket có commit mới, worktree của ticket sạch, rồi gộp nhánh ticket vào nhánh lô
// trong thư mục lô (tua nhanh khi được, không thì gộp thường). Chỉ dùng git cục bộ, mọi lệnh git truyền tham số dạng danh sách
// (không qua shell). Module không đụng tệp số đo; lớp lệnh của công cụ (`bin/tf-lo.mjs`) ghi số đo theo kết quả trả về.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** Chạy git trong `cwd`: { ok, out } hoặc { ok: false, error, status } với nguyên phần lỗi của git. */
function git(cwd, args) {
  try {
    const out = execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { ok: true, out };
  } catch (err) {
    const detail = `${err.stdout ?? ''}${err.stderr ?? ''}`.trim() || err.message;
    return { ok: false, error: `git ${args.join(' ')}: ${detail}`, detail, status: err.status };
  }
}

/** Nhánh đang đứng của thư mục `cwd` (HEAD tách rời → null). Trả { ok, branch } hoặc { ok: false, error }. */
export function currentBranch(cwd) {
  const r = git(cwd, ['symbolic-ref', '--quiet', '--short', 'HEAD']);
  if (r.ok) return { ok: true, branch: r.out.trim() };
  if (r.status === 1) return { ok: true, branch: null };
  return r;
}

/** Các dòng thay đổi chưa commit (kể cả tệp chưa theo dõi) của thư mục `cwd`. Trả { ok, lines } hoặc { ok: false, error }. */
export function dirtyLines(cwd) {
  const r = git(cwd, ['status', '--porcelain']);
  return r.ok ? { ok: true, lines: r.out.split(/\r?\n/).filter(Boolean) } : r;
}

/**
 * Các tệp bẩn của `cwd` theo từng tệp (kể cả tệp chưa theo dõi, liệt kê từng tệp, tên không bị git bọc dấu nháy).
 * Trả { ok, entries: [{ path, untracked, restorable }] } hoặc { ok: false, error }. `restorable` false với đổi tên, sao chép, xung đột gộp.
 */
export function dirtyEntries(cwd) {
  const r = git(cwd, ['status', '--porcelain', '-z', '--untracked-files=all']);
  if (!r.ok) return r;
  const parts = r.out.split('\0');
  const entries = [];
  for (let i = 0; i < parts.length; i++) {
    const item = parts[i];
    if (item.length < 4) continue;
    const code = item.slice(0, 2);
    const moved = /[RC]/.test(code);
    if (moved) i++; // đổi tên hay sao chép kèm một mục đường dẫn gốc
    entries.push({ path: item.slice(3), untracked: code === '??', restorable: !moved && !/U/.test(code) && code !== 'AA' && code !== 'DD' });
  }
  return { ok: true, entries };
}

/**
 * Trả một tệp bẩn về như cũ: tệp chưa theo dõi thì xoá, tệp mới đã đưa vào chỉ mục thì gỡ và xoá, tệp đã theo dõi thì khôi phục theo HEAD.
 * `file` là đường dẫn git trả về (tương đối với gốc worktree). Trả { ok } hoặc { ok: false, error }.
 */
export function restoreEntry(cwd, entry) {
  if (entry.untracked) {
    const target = path.join(cwd, entry.path);
    fs.rmSync(target, { recursive: true, force: true });
    // Thư mục cha chỉ còn rỗng vì tệp vừa xoá cũng bỏ đi (git không theo dõi thư mục rỗng, nhưng "như cũ" là không còn dấu vết).
    for (let dir = path.dirname(target); dir !== cwd && dir.startsWith(cwd) && fs.existsSync(dir) && fs.readdirSync(dir).length === 0; dir = path.dirname(dir)) fs.rmdirSync(dir);
    return { ok: true };
  }
  const inHead = git(cwd, ['cat-file', '-e', `HEAD:${entry.path}`]).ok;
  if (!inHead) return git(cwd, ['rm', '-q', '-f', '--', entry.path]);
  return git(cwd, ['restore', '--source=HEAD', '--staged', '--worktree', '--', entry.path]);
}

/** Các tệp `branch` đã đổi so với chỗ tách khỏi `base` (bỏ tệp đã xoá). Trả { ok, files } hoặc { ok: false, error }. */
export function changedFiles(cwd, base, branch) {
  const r = git(cwd, ['diff', '--name-only', '-z', '--diff-filter=d', `${base}...${branch}`]);
  return r.ok ? { ok: true, files: r.out.split('\0').filter(Boolean) } : r;
}

/** Nhánh `ancestor` đã nằm trong lịch sử của `branch` chưa. Trả { ok, yes } hoặc { ok: false, error }. */
export function isAncestor(cwd, ancestor, branch) {
  const r = git(cwd, ['merge-base', '--is-ancestor', ancestor, branch]);
  if (r.ok) return { ok: true, yes: true };
  if (r.status === 1) return { ok: true, yes: false };
  return r;
}

/** Số commit của `branch` chưa có trong `base`. Trả { ok, count } hoặc { ok: false, error }. */
export function newCommitCount(cwd, base, branch) {
  const r = git(cwd, ['rev-list', '--count', `${base}..${branch}`]);
  return r.ok ? { ok: true, count: Number(r.out.trim()) } : r;
}

/** Điểm gộp: mã commit đầy đủ ở đầu nhánh hiện tại của `cwd`. */
export function headCommit(cwd) {
  const r = git(cwd, ['rev-parse', 'HEAD']);
  return r.ok ? { ok: true, commit: r.out.trim() } : r;
}

/**
 * Gộp nhánh ticket vào nhánh lô đang đứng ở `lotDir` (tua nhanh khi được, không thì tạo commit gộp).
 * Trả { ok: true, commit, fastForward } khi đã gộp; { ok: false, kind: 'conflict', files } khi xung đột (đã huỷ gộp);
 * { ok: false, kind: 'hook', output } khi gộp bị chặn không do xung đột, thường là hook của repo (đã huỷ gộp).
 * Huỷ gộp xong thì thư mục lô sạch và nhánh lô ở đầu cũ.
 */
export function mergeTicketBranch(lotDir, branch) {
  const before = headCommit(lotDir);
  if (!before.ok) return { ok: false, kind: 'error', error: before.error };
  const merged = git(lotDir, ['merge', '--no-edit', branch]);
  if (merged.ok) {
    const after = headCommit(lotDir);
    if (!after.ok) return { ok: false, kind: 'error', error: after.error };
    const isMergeCommit = git(lotDir, ['rev-parse', '--verify', '--quiet', 'HEAD^2']).ok;
    return { ok: true, commit: after.commit, fastForward: !isMergeCommit };
  }
  const unmerged = git(lotDir, ['diff', '--name-only', '--diff-filter=U']);
  const files = unmerged.ok ? unmerged.out.split(/\r?\n/).filter(Boolean) : [];
  if (git(lotDir, ['rev-parse', '--verify', '--quiet', 'MERGE_HEAD']).ok) git(lotDir, ['merge', '--abort']);
  // Dọn chắc chắn: nhánh lô về đúng đầu cũ, cây sạch (gộp bị chặn giữa chừng không để lại gì).
  if (headCommit(lotDir).commit !== before.commit) git(lotDir, ['reset', '--hard', before.commit]);
  return files.length ? { ok: false, kind: 'conflict', files } : { ok: false, kind: 'hook', output: merged.detail };
}
