// Trang duyệt của một làn (`mot-lan.md`): đọc và kiểm, logic thuần (không đọc đĩa, không xem đồng hồ).
//
// Trang có sáu mục cấp hai; mục "Các mốc" chứa các mốc, mỗi mốc là đề mục cấp ba `### M1: <việc>` kèm hai dòng bắt buộc
// `**Test chứng minh:** …` và `**Nhạy cảm:** có|không`.
import { foldLabel } from '../tickets/ticket.mjs';

/** Tên tệp trang trong thư mục tính năng. */
export const PAGE_FILE = 'mot-lan.md';

/** Số mốc tối đa của một làn; nhiều hơn thì tách thành hai việc. */
export const MAX_MILESTONES = 5;

/** Sáu mục bắt buộc, đúng thứ tự trang; `key` là nhãn đã bỏ dấu. */
export const SECTIONS = Object.freeze(
  ['Vấn đề', 'Kết quả mong muốn', 'Ví dụ đã chốt', 'Quyết định đã chốt', 'Ngoài phạm vi', 'Các mốc'].map((name) => ({ name, key: foldLabel(name) })),
);

const MILESTONES_KEY = foldLabel('Các mốc');
const PROOF_KEY = foldLabel('Test chứng minh');
const SENSITIVE_KEY = foldLabel('Nhạy cảm');

/** Cỡ việc theo số mốc: 1 mốc là nhỏ, 2 đến 5 mốc là vừa, ngoài khoảng đó là null. */
export function sizeOfWork(count) {
  if (count === 1) return 'nho';
  if (count >= 2 && count <= MAX_MILESTONES) return 'vua';
  return null;
}

/**
 * Đọc và kiểm trang.
 * @param {string} text
 * @returns {{ ok: boolean, errors: string[], milestones: { code: string, task: string, proof: string, sensitive: boolean, line: number }[] }}
 */
export function parsePage(text) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  const errors = [];
  if (lines.every((l) => l.trim() === '')) return { ok: false, errors: ['trang rỗng'], milestones: [] };

  const seen = new Map();
  let inFence = false;
  let current = null;
  const milestoneLines = [];
  lines.forEach((raw, i) => {
    if (/^\s*(```|~~~)/.test(raw)) inFence = !inFence;
    const h2 = inFence ? null : /^##\s+(.*?)\s*#*\s*$/.exec(raw);
    if (h2) {
      current = foldLabel(h2[1].replace(/:\s*$/, ''));
      if (seen.has(current)) errors.push(`dòng ${i + 1}: mục "${h2[1]}" bị lặp (đã có ở dòng ${seen.get(current)})`);
      else seen.set(current, i + 1);
      return;
    }
    if (current === MILESTONES_KEY && !inFence) milestoneLines.push({ raw, line: i + 1 });
  });
  for (const s of SECTIONS) if (!seen.has(s.key)) errors.push(`thiếu mục "${s.name}"`);

  // Cắt mục "Các mốc" thành từng mốc theo đề mục cấp ba.
  const blocks = [];
  for (const { raw, line } of milestoneLines) {
    const h3 = /^###\s+(.*?)\s*#*\s*$/.exec(raw);
    if (h3) {
      const m = /^(M\d+)\s*:\s*(.*)$/.exec(h3[1]);
      blocks.push({ code: m ? m[1] : null, task: m ? m[2].trim() : '', title: h3[1], line, body: [] });
    } else if (blocks.length > 0) blocks[blocks.length - 1].body.push(raw);
  }

  const milestones = [];
  const codes = new Map();
  for (const b of blocks) {
    if (b.code === null) {
      errors.push(`dòng ${b.line}: đề mục mốc "${b.title}" không đúng dạng "### M1: <việc>"`);
      continue;
    }
    if (codes.has(b.code)) errors.push(`dòng ${b.line}: mã mốc ${b.code} bị trùng (đã có ở dòng ${codes.get(b.code)})`);
    else codes.set(b.code, b.line);
    if (b.task === '') errors.push(`dòng ${b.line}: mốc ${b.code} thiếu việc phải làm sau dấu ":"`);
    let proof = null;
    let sensitive = null;
    for (const raw of b.body) {
      const m = /^\s*\*\*\s*(.+?)\s*:\s*\*\*\s*(.*?)\s*$/.exec(raw);
      if (!m) continue;
      const key = foldLabel(m[1]);
      if (key === PROOF_KEY && proof === null) proof = m[2];
      else if (key === SENSITIVE_KEY && sensitive === null) sensitive = foldLabel(m[2]);
    }
    if (proof === null || proof === '') errors.push(`dòng ${b.line}: mốc ${b.code} thiếu dòng "**Test chứng minh:** …" có nội dung`);
    if (sensitive !== 'co' && sensitive !== 'khong') {
      errors.push(`dòng ${b.line}: mốc ${b.code} thiếu dòng "**Nhạy cảm:** có|không" (hoặc giá trị khác "có", "không")`);
    }
    milestones.push({ code: b.code, task: b.task, proof: proof ?? '', sensitive: sensitive === 'co', line: b.line });
  }

  if (seen.has(MILESTONES_KEY)) {
    if (blocks.length === 0) errors.push('mục "Các mốc" không có mốc nào (cần ít nhất một đề mục "### M1: <việc>")');
    else if (blocks.length > MAX_MILESTONES) errors.push(`trang có ${blocks.length} mốc, tối đa ${MAX_MILESTONES}: tách thành hai việc`);
  }
  return { ok: errors.length === 0, errors, milestones };
}
