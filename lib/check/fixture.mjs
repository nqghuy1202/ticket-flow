// Dựng gói mẫu tạm trên đĩa cho test của bộ kiểm.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkPackage } from './index.mjs';

/** Bản kê tối thiểu hợp lệ. */
export const MINIMAL_MANIFEST = JSON.stringify({ name: 'goi-mau', description: 'Gói mẫu', version: '0.0.1' }, null, 2);

/**
 * Tạo thư mục tạm chứa các tệp cho trước (đường dẫn tương đối → nội dung).
 * Mặc định có sẵn bản kê tối thiểu; truyền `'.claude-plugin/plugin.json': null` để bỏ.
 * @param {Record<string, string | null>} files
 * @returns {string} đường dẫn thư mục gốc
 */
export function makeFixture(files = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-flow-kiem-'));
  const all = { '.claude-plugin/plugin.json': MINIMAL_MANIFEST, ...files };
  for (const [rel, content] of Object.entries(all)) {
    if (content === null) continue;
    const abs = path.join(root, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
  }
  return root;
}

/** Xoá thư mục mẫu. */
export function removeFixture(root) {
  fs.rmSync(root, { recursive: true, force: true });
}

/**
 * Dựng gói mẫu, chạy toàn bộ bộ kiểm, xoá gói mẫu, trả danh sách vấn đề.
 * @param {Record<string, string | null>} files
 */
export async function checkFixture(files = {}) {
  const root = makeFixture(files);
  try {
    return await checkPackage(root);
  } finally {
    removeFixture(root);
  }
}

/** Ghép chuỗi lúc chạy, để tệp test không tự chứa chuỗi cấm mà nó dựng làm mẫu. */
export const j = (...parts) => parts.join('');
