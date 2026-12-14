// Lời hai agent về báo cáo ra tệp và phạm vi: tiêu chí nói về chính văn bản lời của agent nên dò văn bản là đủ.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PACKAGE_ROOT } from '../lib/check/index.mjs';

const read = (name) => fs.readFileSync(path.join(PACKAGE_ROOT, 'agents', name), 'utf8');
const impl = read('implementer.md');
const rev = read('reviewer.md');

/** Văn bản của mục `## <tên>` tới mục `## ` kế tiếp. */
function section(text, name) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## ${name}`));
  assert.ok(start !== -1, `không có mục "${name}"`);
  const end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

test('agent thực hiện ghi báo cáo đầy đủ vào tệp lời giao chỉ định rồi trả tối đa 10 dòng, dòng đầu xong hay chưa xong', () => {
  const s = section(impl, 'Báo cáo');
  assert.match(s, /lời giao việc chỉ định tệp báo cáo[^\n]*ghi báo cáo đầy đủ[^\n]*vào đúng tệp đó/);
  assert.match(s, /`bao-cao`/);
  assert.match(s, /tối đa 10 dòng/);
  assert.match(s, /`xong` hoặc `chưa xong`/);
  assert.match(s, /đường dẫn tệp báo cáo, mã commit/);
});

test('agent thực hiện: việc ngoài ticket thì không làm, nêu một dòng; sửa lại chỉ sửa đúng lỗi đã nêu', () => {
  const s = section(impl, 'Báo cáo');
  assert.match(s, /không thuộc ticket thì không làm, nêu đúng một dòng/);
  assert.match(s, /chỉ sửa đúng các lỗi đã nêu/);
});

test('agent review ghi báo cáo vào tệp, trả tối đa 10 dòng, dòng đầu ĐẠT hay TRƯỢT, rồi đường dẫn và mã commit', () => {
  const s = section(rev, 'Định dạng trả lời');
  assert.match(s, /bao-cao\/<NN>-<dạng giao>\.md/);
  assert.match(s, /bao-cao\/lo-review\.md/);
  assert.match(s, /tối đa 10 dòng/);
  assert.match(s, /`KẾT LUẬN: ĐẠT`/);
  assert.match(s, /`KẾT LUẬN: TRƯỢT`/);
  assert.match(s, /mã commit/);
});

test('agent review chỉ được ghi hai thứ: tệp báo cáo và việc ngoài mục tiêu, gõ đủ đường dẫn công cụ theo lời giao', () => {
  const s = section(rev, 'Ràng buộc cứng');
  assert.match(s, /Hai việc ghi duy nhất được phép/);
  assert.match(s, /bằng lệnh shell vì bạn không có công cụ ghi tệp/);
  assert.match(s, /`ghi-ngoai-muc-tieu`/);
  assert.match(s, /đủ đường dẫn tới tệp công cụ như lời giao việc nêu/);
  assert.match(s, /vẫn không sửa code/);
  assert.match(s, /thư mục cha của thư mục `bao-cao`[^\n]*KHÔNG phải worktree/);
  assert.doesNotMatch(rev, /ghi-ngoai-muc-tieu <thư-mục-lô>/);
});

test('agent review soát phạm vi theo thẻ mục tiêu: "Ngoài phạm vi" và tệp ngoài kế hoạch là lý do trượt, việc đáng làm ghi ngoài mục tiêu', () => {
  const s = section(rev, 'Cách review');
  assert.match(s, /thẻ mục tiêu của lô/);
  assert.match(s, /"Ngoài phạm vi" của thẻ[^\n]*là lý do trượt/);
  assert.match(s, /tệp đổi ngoài kế hoạch mà không phục vụ tiêu chí nào/);
  assert.match(s, /không tính trượt và không đề nghị ticket mới trong lô/);
  assert.match(s, /--nguon review/);
  assert.match(s, /`--mo-ta=<mô tả>`/);
  assert.match(s, /Lỗi do chính thay đổi của lô gây ra vẫn là lỗi phải sửa trong lô/);
});

test('agent review ở dạng review lại chỉ soát lỗi cũ và hỏng thêm do lần sửa; vấn đề mới thì ghi ngoài mục tiêu hay để sau', () => {
  const s = section(rev, 'Khi nào kết luận TRƯỢT');
  assert.match(s, /Review lại[^\n]*chỉ soát các lỗi cũ đã nêu và những gì hỏng thêm do lần sửa/);
  assert.match(s, /không do lần sửa gây ra thì ghi việc ngoài mục tiêu hoặc "Ghi chú để sau", không tính trượt/);
});
