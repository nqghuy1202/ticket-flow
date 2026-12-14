// Các phần dài và tình huống ít gặp của lệnh chạy lô nằm ở các tệp riêng ngoài thư mục lệnh (để nền tảng không nhận chúng
// thành lệnh mới); lời chính (`commands/begin.md`) chỉ giữ phần lõi và một câu dẫn ở đúng chỗ mỗi tệp có thể cần.
// Bảng này là nguồn duy nhất cho tên tệp và điều kiện của câu dẫn, để test đọc nội dung ở vị trí mới
// mà không chép lại đường dẫn.

import { parseFrontmatter } from './index.mjs';

/** Đường dẫn gốc gói dùng trong lời chính, như các lệnh gọi công cụ. */
export const ROOT_VAR = '${CLAUDE_PLUGIN_ROOT}';

/**
 * Mỗi tình huống: khoá, tệp tách, và mẫu điều kiện mà câu dẫn trong lời chính phải nêu
 * (câu dẫn là dòng của lời chính chứa đường dẫn của tệp).
 */
export const SPLIT_SCENARIOS = [
  {
    key: 'vongTuThu',
    file: 'docs/begin/vong-tu-thu.md',
    label: 'vòng tự thử cuối lô',
    condition: /cờ `done`[\s\S]*lượt kiểm đầy đủ gần nhất xanh/,
  },
  {
    key: 'taiLieuGhep',
    file: 'docs/begin/tai-lieu-ghep-cuoi-lo.md',
    label: 'tài liệu ghép cuối lô',
    condition: /`repo\.docCoupling` bật và `repo\.docUpdateTiming` là `cuoi-lo`/,
  },
  {
    key: 'treoTamDung',
    file: 'docs/begin/phat-hien-treo-va-tam-dung.md',
    label: 'phát hiện treo, tạm dừng và chạy tiếp',
    condition: /agent đang chạy|người dùng bảo tạm dừng/,
  },
  {
    key: 'chayLai',
    file: 'docs/begin/chay-lai-sau-khi-bi-ngat.md',
    label: 'chạy lại sau khi bị ngắt',
    condition: /chạy lại một lô đã bị ngắt/,
  },
  {
    key: 'soDoMocLo',
    anchor: '## Cách đo và ghi số đo',
    file: 'docs/begin/so-do-va-moc-lo.md',
    label: 'số đo, mốc và thời gian chờ của lô',
    condition: /ghi chặng, lần trượt, khoảng chờ hay mốc của lô/,
  },
  {
    key: 'suKienSoDoLuot',
    anchor: '## Cách đo và ghi số đo',
    file: 'docs/begin/su-kien-so-do-luot-va-so-su-kien.md',
    label: 'sự kiện, số đo của lượt, lỗi lặp và sổ sự kiện',
    condition: /số đo của lượt, dấu lỗi lặp hay sổ sự kiện/,
  },
  {
    key: 'thoiDiemKiem',
    anchor: '## Cách đo và ghi số đo',
    file: 'docs/begin/thoi-diem-kiem-day-du.md',
    label: 'thời điểm lượt kiểm đầy đủ',
    condition: /hỏi việc kiểm kế tiếp hay làm một lượt kiểm đầy đủ/,
  },
  {
    key: 'nhanhChung',
    file: 'docs/begin/nhanh-chung-cua-lo.md',
    label: 'nhánh chung của lô (bước 2)',
    condition: /tạo hay dùng lại nhánh lô, bản đồ hệ thống, hai câu hỏi một lần/,
  },
  {
    key: 'vongDieuPhoi',
    file: 'docs/begin/vong-dieu-phoi-chi-tiet.md',
    label: 'vòng điều phối (bước 3)',
    condition: /frontier, ticket bị giữ vì trùng vùng/,
  },
  {
    key: 'loiGiaoViec',
    anchor: '## Bước 3',
    file: 'docs/begin/loi-giao-viec-do-cong-cu-sinh.md',
    label: 'lời giao việc do công cụ sinh',
    condition: /giao việc cho agent \(mọi dạng giao/,
  },
  {
    key: 'nopTicket',
    file: 'docs/begin/nop-ticket-chi-tiet.md',
    label: 'nộp ticket (bước 4)',
    condition: /kết quả của lệnh nộp ticket/,
  },
  {
    key: 'reviewKiemDayDu',
    file: 'docs/begin/review-kiem-day-du-va-moc-lo-xanh.md',
    label: 'review, kiểm đầy đủ và mốc lô xanh (bước 5)',
    condition: /ghi đạt, review cả lô hay từng ticket/,
  },
  {
    key: 'suaLaiTongKet',
    file: 'docs/begin/sua-lai-va-tong-ket.md',
    label: 'sửa lại, ticket bị chặn và tổng kết (bước 6 đến 8)',
    condition: /ticket trượt \(bước 6\)/,
  },
];

/** Đường dẫn dùng trong lời chính cho một tệp tách. */
export const pointerPath = (file) => `${ROOT_VAR}/${file}`;

/** Nội dung các tệp tách theo khoá, đọc bằng ngữ cảnh của bộ kiểm (`createContext`). */
export function readSplit(ctx) {
  return Object.fromEntries(SPLIT_SCENARIOS.map((s) => [s.key, ctx.read(s.file)]));
}

/** Năm khoá còn lại của tệp tách mới thay mục cùng tên của lời chính (không có `anchor`). */
const INLINE_KEYS = new Set(['nhanhChung', 'vongDieuPhoi', 'nopTicket', 'reviewKiemDayDu', 'suaLaiTongKet']);

/** Khoá so khớp đề mục cấp hai: phần trước dấu hai chấm ("## Bước 2: nhánh chung" khớp "## Bước 2: nhánh chung của lô (chi tiết)"). */
const headKey = (line) => line.split(':')[0].trim();

/** Cắt văn bản thành các mục cấp hai: phần trước mục đầu (nếu có) là mục có `head` rỗng. */
function sections(text) {
  const out = [{ head: '', lines: [] }];
  for (const line of text.split('\n')) {
    if (line.startsWith('## ')) out.push({ head: line, lines: [line] });
    else out[out.length - 1].lines.push(line);
  }
  return out;
}

/**
 * Lời chính (bỏ phần đầu tệp) mở rộng bằng nội dung các tệp tách mới, để test khoá quy tắc đọc ở vị trí mới
 * mà không chép đường dẫn: một câu quy tắc còn hay mất là xét trên toàn bộ văn bản này.
 * Mục của tệp tách trùng khoá đề mục với một mục của lời chính (cùng "## Bước N") thay chỗ mục đó (văn bản đầy đủ của mục, như trước khi tách);
 * mục không trùng được đặt ngay sau mục mà `anchor` của tệp nêu. Bốn tệp tách đầu (tình huống ít gặp) không nối vào.
 */
export function readMainWithSplits(ctx) {
  const fm = parseFrontmatter(ctx.read('commands/begin.md'));
  if (!fm.ok) throw new Error(`commands/begin.md: ${fm.error}`);
  const main = sections(fm.body);
  const extras = new Map();
  for (const scenario of SPLIT_SCENARIOS.filter((x) => x.anchor !== undefined || INLINE_KEYS.has(x.key))) {
    for (const part of sections(ctx.read(scenario.file)).filter((x) => x.head !== '')) {
      const host = main.find((m) => m.head !== '' && headKey(m.head) === headKey(part.head));
      if (host) host.lines = [...part.lines];
      else {
        const anchor = scenario.anchor ?? '';
        if (!extras.has(anchor)) extras.set(anchor, []);
        extras.get(anchor).push(...part.lines, '');
      }
    }
  }
  const out = [];
  for (const m of main) {
    out.push(...m.lines);
    for (const [anchor, lines] of extras) if (anchor !== '' && m.head.startsWith(anchor)) out.push(...lines);
  }
  return out.join('\n');
}
