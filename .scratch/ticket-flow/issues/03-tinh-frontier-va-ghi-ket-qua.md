# 03: Tính frontier và ghi kết quả vào ticket

**What to build:** Người điều phối hỏi "giờ chạy được ticket nào" và nhận câu trả lời đúng theo phụ thuộc, trạng thái hiện tại và giới hạn song song; sau mỗi ticket thì ghi trạng thái cùng kết quả vào chính tệp ticket để phiên khác đọc lại được. Mở rộng phần logic và lệnh dòng lệnh của ticket 02.

Frontier: ticket sẵn sàng cho agent mà mọi ticket chặn nó đã đạt, trừ đi số ticket đang chạy, không vượt giới hạn song song (mặc định lấy từ cấu hình, 3 nếu không có). Ticket có ticket chặn bị hỏng (trực tiếp hay gián tiếp) được xác định là bị chặn bởi ticket hỏng, kèm số ticket gây ra. Ticket cần người không bao giờ vào frontier. Có câu trả lời riêng cho "lô đã xong chưa" (không còn gì chạy được và không còn gì đang chạy) kèm tổng kết theo trạng thái.

Ghi kết quả: đổi dòng trạng thái và thêm hoặc thay một mục kết quả cuối tệp gồm trạng thái, số lần sửa đã dùng, kết quả lệnh test, nhận xét review, model đã dùng, tên nhánh, lý do nếu hỏng. Ghi lại nhiều lần chỉ có một mục kết quả. Mọi phần khác của tệp (tiêu đề, mô tả, tiêu chí) giữ nguyên từng ký tự. Tích tiêu chí đã đạt là một thao tác riêng.

**Blocked by:** 02

**Status:** dat

- [x] Frontier đúng với chuỗi thẳng, hình thoi, và lô có nhiều ticket không bị chặn
- [x] Frontier tôn trọng giới hạn song song 1 và 3, có tính ticket đang chạy
- [x] Ticket hỏng làm mọi ticket phụ thuộc nó (trực tiếp và gián tiếp) thành bị chặn bởi ticket hỏng, ticket không phụ thuộc vẫn chạy được
- [x] Sau khi ghi kết quả rồi đọc lại, frontier tiếp tục đúng (chạy lại sau khi ngắt)
- [x] Ghi kết quả hai lần chỉ có một mục kết quả và phần còn lại của tệp không đổi

## Kết quả

- Trạng thái: dat
- Số lần sửa đã dùng: 0
- Kết quả test: node --test — 139/139 trên nhánh ticket; sau gộp xanh trên nhánh lô (người điều phối tự chạy)
- Nhận xét review: ĐẠT, 5/5, có thử ca biên trên bản sao. Ghi chú: done không tính ticket nên ghi bi-chan — /begin phải ghi bi-chan trước khi tin done; mục Kết quả giữa tệp được thay tại chỗ.
- Model: Sonnet 5.5, mức high (thực hiện + review)
- Nhánh: ticket/03 → đã gộp vào lo/ticket-flow
