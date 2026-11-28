// Gói dùng được ở mọi máy, mọi dự án: không mang đường dẫn tuyệt đối của một máy,
// tên dự án gốc, hay dấu vết phần mềm quản lý ticket cũ.
// Các chuỗi cấm được ghép lúc chạy để chính tệp này không tự vi phạm.
export const id = 'noi-dung-cam';
export const description = 'Không đường dẫn tuyệt đối của máy, không tên dự án gốc, không nhắc phần mềm bảng ticket.';

const j = (...parts) => parts.join('');

/** Danh sách mẫu cấm: { label, re } (re không có cờ g). */
export const FORBIDDEN = [
  { label: 'đường dẫn tuyệt đối của máy', re: new RegExp(j('(^|[^\\w.~-])/(', 'Us', 'ers', '|', 'ho', 'me', ')/[A-Za-z0-9._-]+')) },
  { label: 'đường dẫn tuyệt đối của máy', re: new RegExp(j('\\b[A-Za-z]:[\\\\/]', 'Us', 'ers', '[\\\\/]'), 'i') },
  { label: 'đường dẫn tuyệt đối của máy', re: new RegExp(j('~/(', 'Docu', 'ments', '|', 'Desk', 'top', '|', 'Down', 'loads', ')/')) },
  { label: 'đường dẫn tuyệt đối của máy', re: new RegExp(j('/(private/', 'tmp', '|var/', 'folders', ')/')) },
  { label: 'tên dự án gốc', re: new RegExp(j('\\b', 'A', 'M', 'S', '\\b')) },
  { label: 'phần mềm bảng ticket', re: new RegExp(j('ticket[- ]', 'board'), 'i') },
  { label: 'phần mềm bảng ticket', re: new RegExp(j('[Bb]', 'ả', 'ng ticket ', 'AI', '\\b')) },
  { label: 'phần mềm bảng ticket', re: new RegExp(j('import-', 'tickets')) },
];

/** Tìm mọi vi phạm trong một văn bản; trả [{ line, label, match }]. */
export function findForbidden(text) {
  const hits = [];
  text.split(/\r?\n/).forEach((lineText, i) => {
    for (const { label, re } of FORBIDDEN) {
      const m = re.exec(lineText);
      if (m) hits.push({ line: i + 1, label, match: m[0].trim() });
    }
  });
  return hits;
}

export function check(ctx) {
  const problems = [];
  for (const file of ctx.files) {
    if (!ctx.isText(file)) continue;
    for (const hit of findForbidden(ctx.read(file))) {
      problems.push({ file, line: hit.line, message: `chứa ${hit.label} ("${hit.match}")` });
    }
  }
  return problems;
}
