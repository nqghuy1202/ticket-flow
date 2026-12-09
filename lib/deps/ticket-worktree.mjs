// Worktree riêng của một ticket, đặt cạnh thư mục lô (worktree của nhánh lô), trên nhánh ticket cắt từ đầu nhánh lô.
// Chỉ dùng git cục bộ và hệ tệp: mọi lệnh git truyền tham số dạng danh sách (không qua shell), tên tính năng và số ticket
// phải qua mẫu ký tự cho phép trước khi dùng, đường dẫn worktree phải nằm trong thư mục worktree của repo.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

/** Mẫu tên tính năng: chữ, số, `.`, `_`, `-`; không bắt đầu bằng `-` hay `.`, không có `..`, không kết thúc bằng `.` hay `.lock`. */
const FEATURE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

const isInside = (root, target) => target !== root && target.startsWith(root.endsWith(path.sep) ? root : root + path.sep);

/** Lỗi nếu tên tính năng hay số ticket (chuỗi người dùng gõ) ngoài mẫu cho phép; không có lỗi thì null. */
export function checkTicketNames(feature, number) {
  if (typeof feature !== 'string' || !FEATURE_PATTERN.test(feature) || feature.includes('..') || feature.endsWith('.') || feature.endsWith('.lock')) {
    return `tên tính năng ngoài mẫu cho phép (chữ, số, ".", "_", "-"; không bắt đầu bằng "-" hay ".", không có ".."): ${JSON.stringify(feature)}`;
  }
  if (typeof number !== 'string' || !/^\d{1,4}$/.test(number) || Number(number) < 1) {
    return `số ticket phải là số nguyên từ 1 (tối đa 4 chữ số): ${JSON.stringify(number)}`;
  }
  return null;
}

/**
 * Tên nhánh và đường dẫn của ticket. `number` đã qua checkTicketNames; `name` là số hai chữ số.
 * Trả { lotBranch, branch, worktree, root } hoặc { error } khi đường dẫn worktree không nằm trong thư mục worktree của repo
 * (`<thư-mục-cha-repo>/<tên-repo>-worktrees`).
 */
export function ticketLocation({ mainRoot, lotDir, feature, number }) {
  const main = fs.realpathSync(mainRoot);
  const lot = fs.realpathSync(lotDir);
  const root = path.join(path.dirname(main), `${path.basename(main)}-worktrees`);
  const name = String(number).padStart(2, '0');
  const worktree = path.join(path.dirname(lot), name);
  if (!isInside(root, worktree)) {
    return { error: `đường dẫn worktree của ticket ${worktree} nằm ngoài thư mục worktree của repo ${root}` };
  }
  return { lotBranch: `lo/${feature}`, branch: `ticket/${feature}/${name}`, worktree, root };
}

/** Chạy git trong `cwd`, tham số dạng danh sách. Trả { ok, out } hoặc { ok: false, error } với nguyên phần lỗi của git. */
function git(cwd, args) {
  try {
    const out = execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { ok: true, out };
  } catch (err) {
    const detail = `${err.stderr ?? ''}${err.stdout ?? ''}`.trim() || err.message;
    return { ok: false, error: `git ${args.join(' ')}: ${detail}` };
  }
}

/** Nhánh `ref` (vd "lo/f") có trong repo của `cwd` không. Trả { ok, exists } hoặc { ok: false, error }. */
export function branchExists(cwd, branch) {
  try {
    execFileSync('git', ['-C', cwd, 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], { stdio: 'ignore' });
    return { ok: true, exists: true };
  } catch (err) {
    if (err.status === 1) return { ok: true, exists: false };
    return { ok: false, error: `git rev-parse --verify refs/heads/${branch}: ${err.message}` };
  }
}

/**
 * Có worktree riêng của ticket: đã có thì nhận lại; có nhánh ticket mà chưa có worktree thì tạo worktree trên nhánh sẵn có;
 * chưa có nhánh thì cắt nhánh từ đầu nhánh lô. Trả { ok, action: 'da-co' | 'gan-nhanh-co' | 'tao-moi' } hoặc { ok: false, error }.
 */
export function ensureTicketWorktree({ lotDir, location }) {
  const { branch, lotBranch, worktree } = location;
  const listed = git(lotDir, ['worktree', 'list', '--porcelain']);
  if (!listed.ok) return listed;
  const entries = listed.out.split(/\r?\n\r?\n/).map((block) => {
    const path_ = /^worktree (.*)$/m.exec(block)?.[1];
    const branch_ = /^branch refs\/heads\/(.*)$/m.exec(block)?.[1] ?? null;
    return { path: path_, branch: branch_ };
  });
  const real = (p) => {
    try {
      return fs.realpathSync(p);
    } catch {
      return path.resolve(p);
    }
  };
  const found = entries.find((e) => e.path && real(e.path) === real(worktree));
  if (found) {
    if (found.branch !== branch) {
      return { ok: false, error: `${worktree} đã là worktree của ${found.branch ?? 'HEAD tách rời'}, không phải nhánh ${branch}` };
    }
    return { ok: true, action: 'da-co' };
  }
  const has = branchExists(lotDir, branch);
  if (!has.ok) return has;
  const added = has.exists ? git(lotDir, ['worktree', 'add', worktree, branch]) : git(lotDir, ['worktree', 'add', '-b', branch, worktree, lotBranch]);
  if (!added.ok) return added;
  return { ok: true, action: has.exists ? 'gan-nhanh-co' : 'tao-moi' };
}
