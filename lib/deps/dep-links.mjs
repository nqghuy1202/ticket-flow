// Dựng phần phụ thuộc cho thư mục lô (worktree của nhánh lô): mỗi thư mục phụ thuộc khai trong cấu hình
// thành một liên kết tuyệt đối tới bản ở checkout chính. Chỉ dùng hệ tệp cục bộ: không xoá, không ghi đè,
// không cài gói, không gọi mạng. Chạy lại khi mọi thứ đã đúng thì không đổi gì.
import fs from 'node:fs';
import path from 'node:path';

export const DEP_STATUS = { created: 'da-tao', ready: 'da-san-sang', error: 'loi' };

const isInside = (root, target) => target === root || target.startsWith(root.endsWith(path.sep) ? root : root + path.sep);

const lstatOrNull = (p) => {
  try {
    return fs.lstatSync(p);
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return null;
    throw err;
  }
};

/** Thư mục tổ tiên gần nhất đã có của `p` (để kiểm không đi qua liên kết ra ngoài worktree). */
function nearestExisting(p) {
  let cur = p;
  while (lstatOrNull(cur) === null) cur = path.dirname(cur);
  return cur;
}

/** Trạng thái một thư mục phụ thuộc: { status, message } (chưa ghi gì); status 'can-tao' khi cần tạo liên kết. */
function inspect(mainRoot, worktree, realWorktree, rel) {
  const source = path.join(mainRoot, rel);
  const dest = path.join(worktree, rel);
  let srcStat = null;
  try {
    srcStat = fs.statSync(source);
  } catch {
    /* thiếu */
  }
  if (srcStat === null || !srcStat.isDirectory()) {
    return { status: DEP_STATUS.error, message: `checkout chính không có thư mục phụ thuộc ${source}: cài phụ thuộc ở checkout chính trước (vd npm ci), rồi chạy lại` };
  }
  const st = lstatOrNull(dest);
  if (st === null) {
    const ancestor = nearestExisting(path.dirname(dest));
    if (!isInside(realWorktree, fs.realpathSync(ancestor))) {
      return { status: DEP_STATUS.error, message: `${dest}: thư mục cha đi qua liên kết ra ngoài thư mục lô (${ancestor}), không tạo` };
    }
    if (!fs.statSync(ancestor).isDirectory()) {
      return { status: DEP_STATUS.error, message: `${dest}: thư mục cha ${ancestor} không phải thư mục, không tạo` };
    }
    return { status: 'can-tao', source, dest };
  }
  if (st.isSymbolicLink()) {
    const current = fs.readlinkSync(dest);
    const resolved = path.resolve(path.dirname(dest), current);
    let looped = isInside(dest, resolved);
    if (!looped) {
      try {
        fs.statSync(dest);
      } catch (err) {
        if (err.code === 'ELOOP') looped = true;
      }
    }
    if (looped) return { status: DEP_STATUS.error, message: `${dest}: liên kết vòng (trỏ tới ${current}), không sửa` };
    if (resolved === path.resolve(source)) return { status: DEP_STATUS.ready, message: `${dest} -> ${resolved}` };
    return { status: DEP_STATUS.error, message: `${dest}: liên kết trỏ sai đích (hiện trỏ tới ${current}, cần ${source}), không sửa` };
  }
  if (st.isDirectory()) {
    const hint = `Dời thư mục thật ${dest} ra ngoài thư mục lô (ví dụ mv "${dest}" "${dest}.cu" rồi dời tiếp ra ngoài thư mục lô), sau đó chạy lại lệnh dựng thư mục lô; công cụ không tự xoá hay dời nó.`;
    return { status: DEP_STATUS.error, message: `${dest}: đã có thư mục thật ở chỗ cần liên kết, không xoá. ${hint}`, hint };
  }
  return { status: DEP_STATUS.error, message: `${dest}: đã có tệp thật ở chỗ cần liên kết, không xoá; dọn tay rồi chạy lại` };
}

/**
 * Dựng liên kết phụ thuộc. `depDirs` là đường dẫn tương đối trong repo (đã kiểm ở cấu hình).
 * Trả { ok, results: [{ dir, status, message }] }, hoặc { fatal } khi thư mục lô không phải worktree.
 * Thư mục nào lỗi thì không đụng; thư mục khác vẫn xử lý độc lập.
 */
export function linkDependencies({ mainRoot, worktree, depDirs }) {
  const main = path.resolve(mainRoot);
  const wt = path.resolve(worktree);
  if (!fs.existsSync(path.join(wt, '.git'))) {
    return { fatal: `${wt} không phải worktree (không có .git): tạo worktree của nhánh lô trước rồi chạy lại` };
  }
  const realWorktree = fs.realpathSync(wt);
  if (realWorktree === fs.realpathSync(main)) return { fatal: 'thư mục lô trùng checkout chính: cần worktree riêng của nhánh lô' };
  const results = depDirs.map((rel) => {
    if (path.isAbsolute(rel) || !isInside(wt, path.resolve(wt, rel))) {
      return { dir: rel, status: DEP_STATUS.error, message: `${rel}: đường dẫn thoát ra ngoài repo` };
    }
    const found = inspect(main, wt, realWorktree, rel);
    if (found.status !== 'can-tao') return { dir: rel, status: found.status, message: found.message, ...(found.hint ? { hint: found.hint } : {}) };
    try {
      fs.mkdirSync(path.dirname(found.dest), { recursive: true });
      fs.symlinkSync(found.source, found.dest, 'dir');
    } catch (err) {
      return { dir: rel, status: DEP_STATUS.error, message: `${found.dest}: không tạo được liên kết: ${err.code ?? err.message}` };
    }
    return { dir: rel, status: DEP_STATUS.created, message: `${found.dest} -> ${found.source}` };
  });
  return { ok: results.every((r) => r.status !== DEP_STATUS.error), results };
}
