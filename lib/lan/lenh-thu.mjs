// Thân các lệnh-con bản thử của `bin/tf-lan.mjs`: ghi-loi, bang-thu.
// Mỗi lệnh là { options, run(ctx) } với ctx = { dir, feature, values, gio, toolPath }; run trả { exitCode, json, text }.
// Mã thoát: 0 được, 1 từ chối vì điều kiện chưa đạt, 2 gọi sai hoặc dữ liệu hỏng (ném UsageError). Chỉ đọc và ghi tệp cục bộ.
import fs from 'node:fs';
import path from 'node:path';
import { SERIOUS_EVENT, buildRow, collapseText, conclude, formatRow } from './bang-thu.mjs';
import { loadConfig, repoRoot } from './lenh-mo.mjs';
import { UsageError } from './loi.mjs';
import { PAGE_FILE, parsePage } from './trang.mjs';
import { appendEvent, foldEvents, readLog } from './trang-thai.mjs';

const ok = (text, json = {}) => ({ exitCode: 0, json: { ok: true, ...json, text }, text });
const refuse = (text, json = {}) => ({ exitCode: 1, json: { ok: false, ...json, text }, text });

const REPO_REMINDER = 'Nhắc: tự xác nhận trong ba việc có một việc ở repo dự án thật có hook riêng (công cụ không đoán từ tên thư mục).';

/** Đọc một làn thành dòng của bảng; thư mục, trang hay nhật ký hỏng thì ném UsageError nêu thư mục. */
function readLane(dir, gio) {
  try {
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new UsageError('không phải thư mục');
    const file = path.join(dir, PAGE_FILE);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new UsageError(`không có trang ${PAGE_FILE}`);
    const page = parsePage(fs.readFileSync(file, 'utf8'));
    if (!page.ok) throw new UsageError(`trang hỏng: ${page.errors[0]}`);
    const events = readLog(dir);
    const config = loadConfig(repoRoot(dir, {}));
    return buildRow({ name: path.basename(dir), events, milestoneCount: page.milestones.length, config, gio });
  } catch (err) {
    if (err instanceof UsageError) throw new UsageError(`${dir}: ${err.message}`);
    throw err;
  }
}

/** Đường dẫn thật để nhận ra cùng một thư mục qua đường dẫn khác nhau; thư mục không có thì giữ đường dẫn đã chuẩn hoá. */
function canonical(dir) {
  const abs = path.resolve(dir);
  try {
    return fs.realpathSync(abs);
  } catch {
    return abs;
  }
}

export const COMMANDS = {
  'ghi-loi': {
    summary: 'ghi một lỗi nghiêm trọng đã được người dùng xác nhận (chỉ khi làn đã xong)',
    options: { 'mo-ta': { type: 'string' } },
    run({ dir, values, gio }) {
      const text = collapseText(values['mo-ta']);
      if (text === '') return refuse('Mô tả rỗng: không ghi gì. Dùng --mo-ta "<một dòng>".');
      const state = foldEvents(readLog(dir));
      if (state.xong === null || state.batDau === null) return refuse('Làn chưa xong: không ghi lỗi. Chỉ ghi lỗi cho làn đã xong.');
      appendEvent(dir, { gio, loai: SERIOUS_EVENT, moTa: text });
      const total = readLog(dir).filter((e) => e.loai === SERIOUS_EVENT).length;
      return ok(`Đã ghi lỗi nghiêm trọng (tổng ${total}): ${text}`, { total, moTa: text });
    },
  },

  'bang-thu': {
    summary: 'in bảng kết quả của các làn thử và kết luận thắng hay chưa',
    options: { them: { type: 'string', multiple: true } },
    run({ dir, values, gio }) {
      const dirs = [];
      const seen = new Set();
      const dropped = [];
      for (const d of [dir, ...(values.them ?? [])]) {
        const key = canonical(d);
        if (seen.has(key)) dropped.push(key);
        else {
          seen.add(key);
          dirs.push(key);
        }
      }
      const rows = dirs.map((d) => readLane(d, gio));
      const result = conclude(rows);
      const lines = rows.map(formatRow);
      if (dropped.length) lines.push(`Đã bỏ trùng ${dropped.length} thư mục truyền lặp: ${dropped.join(', ')}`);
      lines.push(result.text, REPO_REMINDER);
      return ok(lines.join('\n'), { rows, verdict: result.verdict, reasons: result.reasons, dedupedDirs: dropped });
    },
  },
};
