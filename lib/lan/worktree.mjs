// Worktree riêng của một làn: `<cha>/<repo>-worktrees/<tính-năng>/lan` trên nhánh `ticket/<tính-năng>/lan` cắt từ nhánh đích.
// Nhánh mang dạng `ticket/*` để cổng commit nhẹ của repo áp dụng được. Chỉ dùng git cục bộ và hệ tệp: lệnh git truyền tham số dạng danh sách,
// tên tính năng phải qua mẫu ký tự cho phép (kiểm ở nơi gọi, trước mọi lệnh git), không gọi mạng.
import fs from 'node:fs';
import path from 'node:path';
import { DEP_STATUS, linkDependencies } from '../deps/dep-links.mjs';
import { branchExists, ensureTicketWorktree } from '../deps/ticket-worktree.mjs';

/** Tên thư mục của worktree làn trong thư mục của tính năng. */
export const LANE_NAME = 'lan';

/** Vị trí của làn: { branch, worktree, root } hoặc { error } khi đường dẫn worktree không nằm trong thư mục worktree của repo. */
export function laneLocation({ mainRoot, feature }) {
  const main = fs.realpathSync(mainRoot);
  const root = path.join(path.dirname(main), `${path.basename(main)}-worktrees`);
  const worktree = path.join(root, feature, LANE_NAME);
  if (!worktree.startsWith(root + path.sep)) return { error: `đường dẫn worktree ${worktree} nằm ngoài thư mục worktree của repo ${root}` };
  return { branch: `ticket/${feature}/${LANE_NAME}`, worktree, root };
}

/**
 * Tạo worktree và nhánh của làn (chưa có), hoặc nhận lại (đã có), rồi dựng liên kết phụ thuộc. Chạy lại không tạo thêm gì.
 * @returns {{ ok: true, action: string, branch: string, worktree: string, links: object[] } | { ok: false, error: string }}
 */
export function ensureLane({ mainRoot, feature, targetBranch, depDirs }) {
  if (typeof targetBranch !== 'string' || targetBranch.trim() === '') return { ok: false, error: 'cấu hình chưa có nhánh đích (targetBranch)' };
  const location = laneLocation({ mainRoot, feature });
  if (location.error) return { ok: false, error: location.error };
  const target = branchExists(mainRoot, targetBranch);
  if (!target.ok) return { ok: false, error: target.error };
  if (!target.exists) return { ok: false, error: `nhánh đích không tồn tại: ${targetBranch}. Không tạo gì.` };
  const ensured = ensureTicketWorktree({ lotDir: mainRoot, location: { ...location, lotBranch: targetBranch } });
  if (!ensured.ok) return { ok: false, error: ensured.error };
  const linked = linkDependencies({ mainRoot, worktree: location.worktree, depDirs });
  if (linked.fatal || !linked.ok) {
    const lines = linked.fatal ? [linked.fatal] : linked.results.filter((r) => r.status === DEP_STATUS.error).map((r) => r.message);
    return { ok: false, error: `dựng phụ thuộc cho worktree ${location.worktree} lỗi (giữ worktree): ${lines.join('; ')}` };
  }
  return { ok: true, action: ensured.action, branch: location.branch, worktree: location.worktree, links: linked.results };
}
