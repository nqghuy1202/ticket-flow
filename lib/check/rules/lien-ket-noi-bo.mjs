// Liên kết nội bộ trong tài liệu markdown phải trỏ tới tệp hoặc thư mục có thật trong gói.
import path from 'node:path';

export const id = 'lien-ket-noi-bo';
export const description = 'Mọi liên kết nội bộ trong tệp .md trỏ tới tệp có thật.';

const INLINE = /!?\[[^\]]*\]\(\s*(<[^>]*>|[^)\s]+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g;
const REFERENCE = /^\s{0,3}\[[^\]]+\]:\s*(<[^>]*>|\S+)/;
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;

/**
 * Lấy các đích liên kết nội bộ từ markdown (bỏ khối code, code trong dòng,
 * liên kết ngoài có giao thức và liên kết chỉ có #neo).
 * @returns {{ line: number, target: string }[]}
 */
export function extractInternalLinks(text) {
  const links = [];
  let fence = null;
  text.split(/\r?\n/).forEach((raw, i) => {
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(raw);
    if (f) {
      if (!fence) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
      return;
    }
    if (fence) return;
    const lineText = raw.replace(/`+[^`]*`+/g, '');
    const targets = [];
    for (const m of lineText.matchAll(INLINE)) targets.push(m[1]);
    const ref = REFERENCE.exec(lineText);
    if (ref) targets.push(ref[1]);
    for (let t of targets) {
      t = t.replace(/^<|>$/g, '');
      if (!t || t.startsWith('#') || SCHEME.test(t)) continue;
      t = t.replace(/[?#].*$/, '');
      if (!t) continue;
      try {
        t = decodeURI(t);
      } catch {
        // giữ nguyên nếu không giải mã được
      }
      links.push({ line: i + 1, target: t });
    }
  });
  return links;
}

export function check(ctx) {
  const problems = [];
  for (const file of ctx.files) {
    if (!file.endsWith('.md') || !ctx.isText(file)) continue;
    for (const { line, target } of extractInternalLinks(ctx.read(file))) {
      const rel = target.startsWith('/')
        ? path.posix.normalize(target.slice(1))
        : path.posix.normalize(path.posix.join(path.posix.dirname(file), target));
      if (rel === '..' || rel.startsWith('../')) {
        problems.push({ file, line, message: `liên kết ra ngoài gói: ${target}` });
      } else if (!ctx.exists(rel)) {
        problems.push({ file, line, message: `liên kết gãy: ${target}` });
      }
    }
  }
  return problems;
}
