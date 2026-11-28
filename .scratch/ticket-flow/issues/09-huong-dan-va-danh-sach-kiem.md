# 09: Hướng dẫn và danh sách kiểm trước lô đầu

**What to build:** Một người chưa từng dùng gói đọc tài liệu tiếng Việt và tự đi được từ cài đặt tới lô ticket đầu tiên. README thành trang vào: gói là gì, cài thế nào (kể cả từ repo riêng tư), sáu bước của quy trình kèm ví dụ một dòng cho mỗi lệnh, bảng model theo chặng và cách đổi.

Trang hướng dẫn chi tiết gồm: thiết lập một dự án; định dạng tệp ticket và các trạng thái; ràng buộc khi viết ticket; `/begin` làm gì với worktree, nhánh lô, cổng kiểm, số lần sửa và xung đột; cách đọc `/review`; cách gộp nhánh lô và dọn worktree bằng tay; an toàn (không tự push, test chạy thẳng trên máy không có sandbox nên ticket không được chạy lệnh ghi dữ liệu thật).

Danh sách kiểm trước lô đầu trên repo mới, viết chung không nhắc tên dự án nào: lệnh test chạy xanh trên nhánh đích trước khi giao; lệnh test bỏ qua test cần mạng và test nhạy thời gian; thư mục phụ thuộc đã được git bỏ qua và worktree mới có phụ thuộc để chạy test; repo có hook commit chạy đủ bộ test thì giảm số song song; nhiều ticket cùng sửa một tệp dùng chung thì chạy song song 1; repo có ghép code với tài liệu thì ticket đã có câu nhắc; lô bắt đầu từ nhánh đích nên việc chưa commit sẽ không có mặt; lô thử đầu tiên nên nhỏ.

Ghi nguồn và giấy phép của các skill chép từ ngoài. Một đoạn ngắn để dán vào tệp hướng dẫn agent của repo đích.

**Blocked by:** 06, 07, 08

**Status:** dat

- [x] Bộ kiểm xác nhận README và trang hướng dẫn tồn tại và mọi liên kết nội bộ trỏ tới tệp có thật
- [x] Bộ kiểm xác nhận mọi lệnh của gói đều được nhắc tới trong tài liệu, và tài liệu không nhắc lệnh nào không tồn tại
- [x] Bộ kiểm xác nhận bảng model theo chặng trong tài liệu khớp giá trị mặc định của cấu hình
- [x] Bộ kiểm xác nhận tài liệu có danh sách kiểm trước lô đầu và mục an toàn
- [x] Tài liệu không chứa tên dự án gốc hay đường dẫn máy riêng (bộ kiểm chung vẫn xanh)

## Kết quả

- Trạng thái: dat
- Số lần sửa đã dùng: 1
- Kết quả test: node --test — 209/209 trên nhánh ticket; sau gộp xanh trên nhánh lô (người điều phối tự chạy)
- Nhận xét review: Lần 1 TRƯỢT (điều kiện 'đã gộp' khi chạy lại sai từ lô thứ hai; README thiếu tăng version khi phát hành; README sai về repo riêng tư). Lần 2 ĐẠT, 5/5, đã đối chiếu tài liệu chính thức. Ghi chú: gộp fast-forward hoặc người dùng gộp lô giữa chừng thì ticket đã gộp bị coi là chưa gộp (an toàn, không ghi dat sai).
- Model: Sonnet 5.5, mức high (thực hiện + review)
- Nhánh: ticket/09 → đã gộp vào lo/ticket-flow
