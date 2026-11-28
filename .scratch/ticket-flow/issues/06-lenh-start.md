# 06: Lệnh `/start`

**What to build:** Người dùng gõ `/start <làm gì> | <thế nào> | <kết quả mong muốn>` ở một repo đã thiết lập và được dẫn qua chặng suy nghĩ, mỗi lượt một bước, luôn biết lệnh tiếp theo.

Mỗi lượt lệnh làm đúng một bước rồi dừng chờ duyệt, không viết code, không sửa tệp ngoài thư mục làm việc của ticket: (1) xác định đang ở bước nào bằng cách đọc thư mục làm việc (chưa có gì, đã có spec, đã có ticket, lô đã chạy) và hội thoại; tóm tắt ba dòng làm gì, thế nào, kết quả mong muốn, chỗ chưa nói ghi "chưa rõ"; (2) kiểm điều kiện: repo đã có cấu hình chưa (chưa thì bảo chạy lệnh thiết lập), có lệnh test chưa (chưa thì nói rõ cổng kiểm chỉ còn review); (3) chưa grill thì gọi skill `grilling` với tóm tắt làm hạt giống, câu nào đọc code trả lời được thì tự đọc; (4) ghi các ràng buộc viết spec và ticket vào hội thoại, lấy theo cấu hình (kể cả câu nhắc ghép tài liệu khi cấu hình bật); (5) kết bằng một dòng "Bước tiếp theo" nêu đúng lệnh: grill xong thì to-spec, spec duyệt thì to-tickets, ticket duyệt thì begin, chạy xong thì review.

Model theo chặng (đã tra tài liệu Claude Code, 28/11/2026): phần đầu tệp của lệnh và skill nhận trường model và trường mức suy luận, nhưng chỉ có hiệu lực trong lượt chạy lệnh đó; các lượt trả lời sau (trả lời grill, duyệt) quay về model của phiên. Vì vậy: lệnh `/start`, `/review` và hai skill `to-spec`, `to-tickets` khai model Fable và mức medium ở phần đầu tệp; đồng thời `/start` mở đầu bằng một dòng nhắc người dùng đặt model phiên là Fable 5.2 mức medium cho cả chặng suy nghĩ, kèm cách đổi. Mức suy luận hiện tại đọc được qua biến môi trường của phiên khi chạy công cụ; model của phiên thì không có cách đọc được ghi trong tài liệu, nên phần model chỉ nhắc, không khẳng định. Giá trị lấy từ cấu hình dự án; phần đầu tệp mang giá trị mặc định.

Lệnh trong plugin được gọi kèm tiền tố tên gói; dòng "Bước tiếp theo" phải in đúng dạng gọi có tiền tố.

**Blocked by:** 04, 05

**Status:** dat

- [x] Bộ kiểm cấu trúc xác nhận lệnh tồn tại, đủ phần đầu tệp, có mô tả tham số, khai model Fable và mức medium
- [x] Bộ kiểm xác nhận hai skill `to-spec` và `to-tickets` cũng khai model Fable và mức medium
- [x] Bộ kiểm xác nhận lệnh có đủ năm bước, gọi skill `grilling`, và có dòng "Bước tiếp theo" cho cả bốn trường hợp
- [x] Bộ kiểm xác nhận lệnh có đoạn nhắc đặt model phiên cho chặng suy nghĩ và đoạn bảo chạy lệnh thiết lập khi thiếu cấu hình
- [x] Bộ kiểm xác nhận các lệnh được nhắc trong dòng "Bước tiếp theo" đều tồn tại trong gói

## Kết quả

- Trạng thái: đạt
- Số lần sửa: 0
- Lệnh test: `node --test` — 92/92 trên nhánh ticket; sau gộp xanh trên nhánh lô (người điều phối tự chạy)
- Review: ĐẠT, 5/5. Ghi chú: câu "mỗi lượt một bước" lệch nhẹ với bước 1 đi tiếp bước 2–3 (nên hiểu là dừng ở điểm cần người duyệt); chưa nói cách đặt tên thư mục tính năng; nợ tạm PLANNED={begin,review} trong test, bỏ khi 07, 08 gộp.
- Model: Sonnet 5.5, mức high (thực hiện + review)
- Nhánh: ticket/06 → đã gộp vào lo/ticket-flow
