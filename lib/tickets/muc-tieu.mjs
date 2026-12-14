// Thẻ mục tiêu của lô (`muc-tieu.md` cạnh thư mục ticket): logic thuần, không đọc ghi đĩa.
// Người gọi đọc tệp rồi truyền nội dung; việc ghi tệp duyệt nằm ở `bin/tf-lo.mjs`.
import { foldLabel } from './ticket.mjs';

/** Tên tệp thẻ và tệp duyệt (cạnh thư mục ticket, cùng chỗ với spec). */
export const GOAL_CARD_FILE = 'muc-tieu.md';
export const GOAL_APPROVAL_FILE = 'muc-tieu.duyet.json';

/** Bốn mục của thẻ: [khoá, tên hiển thị]; khoá so sánh qua `foldLabel`. */
export const GOAL_SECTIONS = Object.freeze([
  ['van de can giai quyet', 'Vấn đề cần giải quyết'],
  ['lam gi', 'Làm gì'],
  ['ket qua mong muon', 'Kết quả mong muốn'],
  ['ngoai pham vi', 'Ngoài phạm vi'],
]);

const GOAL_LINE = /^\s*[-*+]\s*\**\s*(M\d+)\s*\**\s*[:.)\-–—]/;

const K = Array.from({ length: 64 }, (_, i) => {
  // Hằng số SHA-256: phần thập phân của căn bậc ba của 64 số nguyên tố đầu.
  let n = 2;
  for (let found = 0; ; n++) {
    if (Array.from({ length: n - 2 }, (__, j) => j + 2).every((d) => n % d !== 0) && found++ === i) break;
  }
  return Math.floor((Math.cbrt(n) % 1) * 2 ** 32) >>> 0;
});

/** SHA-256 thuần JS (module này không nạp `node:crypto`); trả chuỗi hex 64 ký tự. */
function sha256Hex(str) {
  const bytes = new TextEncoder().encode(str);
  const total = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(total);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(total - 8, Math.floor((bytes.length * 8) / 2 ** 32));
  view.setUint32(total - 4, (bytes.length * 8) >>> 0);
  const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  const w = new Array(64);
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    [a, b, c, d, e, f, g, hh].forEach((v, i) => {
      h[i] = (h[i] + v) >>> 0;
    });
  }
  return h.map((v) => v.toString(16).padStart(8, '0')).join('');
}

/** Dấu vân tay (băm sha256, hex) của nội dung thẻ; bỏ khác biệt kiểu xuống dòng và khoảng trắng đầu cuối. */
export function goalCardFingerprint(text) {
  return sha256Hex(String(text).replace(/\r\n?/g, '\n').trim());
}

/** Nội dung tệp duyệt cho thẻ này. */
export function formatApproval(text) {
  return `${JSON.stringify({ dauVanTay: goalCardFingerprint(text) }, null, 2)}\n`;
}

/**
 * Đọc thẻ mục tiêu.
 * @param {string} text
 * @returns {{ ok: boolean, errors: { code: string, message: string }[], goals: { code: string, text: string }[], codes: string[], outOfScope: string }}
 *   Lỗi dạng: thẻ rỗng, thiếu mục, mục "Làm gì" không có dòng mã, mã trùng.
 */
export function parseGoalCard(text) {
  const errors = [];
  const bad = (message) => errors.push({ code: 'the-sai-dang', message });
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  if (lines.every((l) => l.trim() === '')) {
    bad('thẻ sai dạng: thẻ rỗng');
    return { ok: false, errors, goals: [], codes: [], outOfScope: '' };
  }
  const sections = new Map();
  let current = null;
  let fence = false;
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const h = fence ? null : /^##\s+(.*?)\s*#*\s*$/.exec(line);
    if (h) {
      const key = foldLabel(h[1].replace(/:\s*$/, ''));
      current = sections.has(key) ? null : [];
      if (current) sections.set(key, current);
      continue;
    }
    if (!fence && /^#\s/.test(line)) {
      current = null;
      continue;
    }
    if (current) current.push(line);
  }
  for (const [key, label] of GOAL_SECTIONS) {
    if (!sections.has(key)) bad(`thẻ sai dạng: thiếu mục "${label}"`);
  }
  const goals = [];
  const seen = new Set();
  if (sections.has('lam gi')) {
    for (const line of sections.get('lam gi')) {
      const m = GOAL_LINE.exec(line);
      if (!m) continue;
      const code = m[1].toUpperCase();
      if (seen.has(code)) {
        bad(`thẻ sai dạng: mã mục tiêu trùng ${code}`);
        continue;
      }
      seen.add(code);
      goals.push({ code, text: line.slice(m[0].length).trim() });
    }
    if (goals.length === 0 && !errors.some((e) => e.message.includes('trùng'))) {
      bad('thẻ sai dạng: mục "Làm gì" không có dòng mục tiêu nào mở đầu bằng mã (M1, M2…)');
    }
  }
  return {
    ok: errors.length === 0,
    errors,
    goals,
    codes: goals.map((g) => g.code),
    outOfScope: (sections.get('ngoai pham vi') ?? []).join('\n').trim(),
  };
}

/**
 * So thẻ với tệp duyệt.
 * @param {string} cardText
 * @param {string | null} approvalText nội dung tệp duyệt, null nếu không có tệp
 * @returns {'da-duyet' | 'chua-duyet' | 'da-doi'} tệp duyệt hỏng (không phải JSON, thiếu dấu vân tay) = chưa duyệt
 */
export function goalApprovalState(cardText, approvalText) {
  if (approvalText === null || approvalText === undefined) return 'chua-duyet';
  let data;
  try {
    data = JSON.parse(approvalText);
  } catch {
    return 'chua-duyet';
  }
  const stored = data && typeof data === 'object' && !Array.isArray(data) ? data.dauVanTay : undefined;
  if (typeof stored !== 'string' || !/^[0-9a-f]{64}$/.test(stored)) return 'chua-duyet';
  return stored === goalCardFingerprint(cardText) ? 'da-duyet' : 'da-doi';
}
