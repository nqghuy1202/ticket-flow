# 02: Đọc lô ticket và báo lỗi lô

**What to build:** Đưa một thư mục ticket vào, nhận lại danh sách ticket đã đọc hoặc danh sách lỗi của lô, qua một lệnh dòng lệnh mỏng in kết quả ở dạng máy đọc được và dạng người đọc được. Đây là phần logic thuần, không đụng git hay mạng, để `/begin` và `/review` dựa vào thay vì tự suy diễn từ markdown.

Mỗi ticket có: số, tiêu đề, mô tả, danh sách ticket chặn nó, trạng thái, danh sách tiêu chí (đã tích hay chưa). Nhận cả nhãn tiếng Anh của mẫu `to-tickets` (What to build, Blocked by, Status) lẫn nhãn tiếng Việt tương đương (Mô tả, Bị chặn bởi, Trạng thái). "None" và các biến thể nghĩa là không bị chặn. Trạng thái hợp lệ: sẵn sàng cho agent, đang chạy, đạt, hỏng, bị chặn bởi ticket hỏng, cần người; bỏ trống coi là sẵn sàng cho agent.

Lỗi của lô phải báo đủ, theo từng tệp, không dừng ở lỗi đầu: ticket sẵn sàng cho agent mà không có tiêu chí nào; tham chiếu chặn tới số không có trong lô; vòng phụ thuộc; hai ticket trùng số; trạng thái không hợp lệ. Lô có lỗi thì lệnh thoát với mã khác 0.

**Blocked by:** 01

**Status:** dat

- [x] Đọc đúng ticket mẫu viết bằng nhãn tiếng Anh và ticket mẫu viết bằng nhãn tiếng Việt
- [x] Báo lỗi khi ticket sẵn sàng cho agent thiếu tiêu chí, khi tham chiếu chặn không tồn tại, khi có vòng phụ thuộc, khi trùng số
- [x] Lô nhiều lỗi thì báo đủ mọi lỗi kèm tên tệp
- [x] Lệnh dòng lệnh thoát mã 0 với lô hợp lệ và mã khác 0 với lô có lỗi
- [x] Toàn bộ test của ticket này không cần mạng, không cần git

## Kết quả

- Trạng thái: đạt
- Số lần sửa: 1 (review lần 1 TRƯỢT: "Bị chặn bởi" chỉ lấy số đầu, vd "03 và 01" mất 01, lọt vòng phụ thuộc)
- Lệnh test: `node --test` — 59/59 trên nhánh ticket; sau gộp xanh trên nhánh lô (người điều phối tự chạy)
- Review: lần 2 ĐẠT, 5/5. Ghi chú: "01 Tiêu đề có và" không ngoặc nay báo tham-chieu-chan (hiện lỗi, không lọt) — to-tickets nên dặn để tiêu đề trong ngoặc; nhãn needs-triage/needs-info/wontfix chưa có bí danh.
- Model: Sonnet 5.5, mức high (thực hiện + review)
- Nhánh: ticket/02 → đã gộp vào lo/ticket-flow
