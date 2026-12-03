// Bốn tình huống ít gặp của lệnh chạy lô nằm ở bốn tệp riêng ngoài thư mục lệnh (để nền tảng không nhận chúng
// thành lệnh mới); lời chính (`commands/begin.md`) chỉ giữ một câu dẫn ở đúng chỗ mỗi tình huống có thể xảy ra.
// Bảng này là nguồn duy nhất cho tên tệp và điều kiện của câu dẫn, để test đọc nội dung ở vị trí mới
// mà không chép lại đường dẫn.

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
];

/** Đường dẫn dùng trong lời chính cho một tệp tách. */
export const pointerPath = (file) => `${ROOT_VAR}/${file}`;

/** Nội dung các tệp tách theo khoá, đọc bằng ngữ cảnh của bộ kiểm (`createContext`). */
export function readSplit(ctx) {
  return Object.fromEntries(SPLIT_SCENARIOS.map((s) => [s.key, ctx.read(s.file)]));
}
