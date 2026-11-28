# 02: Đọc lô ticket và báo lỗi lô

**What to build:** Đưa một thư mục ticket vào, nhận lại danh sách ticket đã đọc hoặc danh sách lỗi của lô, qua một lệnh dòng lệnh mỏng in kết quả ở dạng máy đọc được và dạng người đọc được. Đây là phần logic thuần, không đụng git hay mạng, để `/begin` và `/review` dựa vào thay vì tự suy diễn từ markdown.

Mỗi ticket có: số, tiêu đề, mô tả, danh sách ticket chặn nó, trạng thái, danh sách tiêu chí (đã tích hay chưa). Nhận cả nhãn tiếng Anh của mẫu `to-tickets` (What to build, Blocked by, Status) lẫn nhãn tiếng Việt tương đương (Mô tả, Bị chặn bởi, Trạng thái). "None" và các biến thể nghĩa là không bị chặn. Trạng thái hợp lệ: sẵn sàng cho agent, đang chạy, đạt, hỏng, bị chặn bởi ticket hỏng, cần người; bỏ trống coi là sẵn sàng cho agent.

Lỗi của lô phải báo đủ, theo từng tệp, không dừng ở lỗi đầu: ticket sẵn sàng cho agent mà không có tiêu chí nào; tham chiếu chặn tới số không có trong lô; vòng phụ thuộc; hai ticket trùng số; trạng thái không hợp lệ. Lô có lỗi thì lệnh thoát với mã khác 0.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Đọc đúng ticket mẫu viết bằng nhãn tiếng Anh và ticket mẫu viết bằng nhãn tiếng Việt
- [ ] Báo lỗi khi ticket sẵn sàng cho agent thiếu tiêu chí, khi tham chiếu chặn không tồn tại, khi có vòng phụ thuộc, khi trùng số
- [ ] Lô nhiều lỗi thì báo đủ mọi lỗi kèm tên tệp
- [ ] Lệnh dòng lệnh thoát mã 0 với lô hợp lệ và mã khác 0 với lô có lỗi
- [ ] Toàn bộ test của ticket này không cần mạng, không cần git
