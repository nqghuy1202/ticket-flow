# 07: Lệnh `/begin` và hai agent

**What to build:** Người dùng gõ `/begin [thư mục lô] [số song song]` và phiên Claude Code điều phối cả lô: mỗi ticket do một agent thực hiện làm trong worktree riêng, qua cổng kiểm, gộp vào nhánh chung của lô, kết quả ghi vào tệp ticket. Không cần phần mềm nào khác. Bỏ trống tham số thì lấy lô mới nhất và số song song của cấu hình (3).

Hai agent của gói, khai trong định nghĩa agent: agent thực hiện ticket (model Sonnet, mức high) và agent review (model Sonnet, mức high, chỉ đọc, không có quyền sửa tệp). Agent review chỉ nhận nội dung ticket, tiêu chí và thay đổi; không nhận hội thoại của agent thực hiện.

Trình tự điều phối: (1) đọc cấu hình và kiểm lô bằng lệnh dòng lệnh của gói; in bảng ticket; dừng nếu lô có lỗi, nếu không phải repo git, nếu nhánh đích không tồn tại; (2) tạo nhánh chung của lô từ nhánh đích nếu chưa có (chạy lại thì dùng tiếp); (3) lặp: hỏi frontier từ lệnh dòng lệnh, với mỗi ticket tạo worktree và nhánh riêng cắt từ đầu nhánh chung hiện tại, ghi trạng thái đang chạy, giao cho agent thực hiện kèm ticket, lệnh test, ngôn ngữ, các lời dặn theo cấu hình (không sửa hook, không bỏ qua hook, cập nhật tài liệu ghép với từng tệp code đã sửa), và yêu cầu commit trên nhánh ticket; (4) agent xong thì người điều phối tự chạy lệnh test trong worktree đó (không tin lời agent), rồi gọi agent review; (5) cả hai đạt thì gộp nhánh ticket vào nhánh chung, tích tiêu chí, ghi kết quả đạt, dọn worktree; (6) test đỏ, review chê, hoặc gộp xung đột thì trả lại agent thực hiện kèm lý do cụ thể, tối đa số lần sửa của cấu hình (2); hết lượt thì ghi hỏng kèm lý do và giữ worktree; (7) ticket phụ thuộc ticket hỏng được ghi là bị chặn; ticket không phụ thuộc chạy tiếp; (8) lô xong thì in tổng kết và dòng "Bước tiếp theo" là review.

Lưu ý đã tra tài liệu Claude Code (28/11/2026): chế độ worktree tự động của agent cắt nhánh từ nhánh mặc định của repo, không phải từ nhánh chung của lô, nên không dùng được cho ticket có ticket chặn; người điều phối tự tạo worktree từ nhánh chung rồi chỉ cho agent làm việc trong đó. Worktree mới cần có thư mục phụ thuộc để chạy được test; lời nhắc phải nêu bước này.

Giới hạn cứng: không commit hay gộp vào nhánh đích, không push, không sửa tệp trong thư mục làm việc chính của người dùng ngoài các tệp ticket. Mỗi kết quả ghi model đã dùng.

**Blocked by:** 03, 05

**Status:** dat

- [x] Bộ kiểm cấu trúc xác nhận hai agent tồn tại, đủ phần đầu tệp, cùng khai model Sonnet và mức high; agent review không có công cụ sửa tệp
- [x] Bộ kiểm xác nhận lệnh tồn tại, đủ phần đầu tệp, có mô tả tham số, và gọi lệnh dòng lệnh của gói cho kiểm lô, frontier và ghi kết quả
- [x] Bộ kiểm xác nhận lệnh nêu đủ: worktree cắt từ nhánh chung của lô, người điều phối tự chạy lệnh test, review độc lập, sửa tối đa theo cấu hình, xử lý xung đột, ticket bị chặn bởi ticket hỏng
- [x] Bộ kiểm xác nhận lệnh có các giới hạn cứng: không đụng nhánh đích, không push
- [x] Bộ kiểm xác nhận tên agent mà lệnh giao việc khớp tên agent có trong gói

## Kết quả

- Trạng thái: dat
- Số lần sửa đã dùng: 0
- Kết quả test: node --test — 168/168 trên nhánh ticket; sau gộp xanh trên nhánh lô (người điều phối tự chạy)
- Nhận xét review: ĐẠT, 5/5, có thử đột biến. Ghi chú: 'git branch -d' chạy ở gốc repo sẽ lỗi (nhánh gộp vào lo chứ không vào HEAD); chạy lại sau khi ngắt giữa gộp và ghi dat sẽ ghi nhầm hong; tổng kết nên đọc kiem --json để có số lần sửa/model.
- Model: Sonnet 5.5, mức high (thực hiện + review)
- Nhánh: ticket/07 → đã gộp vào lo/ticket-flow
