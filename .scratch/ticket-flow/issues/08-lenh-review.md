# 08: Lệnh `/review`

**What to build:** Sau khi một lô chạy xong (hoặc đang dở), người dùng gõ `/review` và nhận báo cáo trung thực về từng ticket mà không có gì bị thay đổi. Tham số tuỳ chọn: một số ticket hoặc thư mục lô; bỏ trống là lô gần nhất.

Lệnh chỉ đọc: không sửa tệp, không commit, không gộp, không chạy lại agent. Dùng lệnh dòng lệnh của gói để lấy trạng thái và mục kết quả từng ticket (không tự suy diễn từ markdown), rồi xem thay đổi thật trên nhánh chung của lô so với nhánh đích.

Báo cáo gồm: bảng từng ticket (trạng thái, test xanh hay đỏ, số lần sửa, nhận xét review, model đã dùng, lý do nếu hỏng hoặc bị chặn); nhận định về code thật (có đúng phạm vi ticket không, test agent viết có kiểm hành vi thật không, có thay đổi lạ ngoài phạm vi không); thư mục làm việc của người dùng có thay đổi lạ không; và một mục riêng nói rõ cái gì đã kiểm, cái gì không kiểm được. Kết thúc bằng dòng "Bước tiếp theo": ổn thì người dùng tự gộp nhánh lô vào nhánh đích rồi push; hỏng hoặc thiếu thì `/start` kèm mô tả việc sửa. Lệnh chạy ở chặng suy nghĩ nên kiểm model phiên theo cấu hình như các lệnh chặng đó.

**Blocked by:** 03, 05

**Status:** dat

- [x] Bộ kiểm cấu trúc xác nhận lệnh tồn tại, đủ phần đầu tệp, có mô tả tham số
- [x] Bộ kiểm xác nhận lệnh nêu rõ chỉ đọc và cấm sửa, commit, gộp, chạy lại
- [x] Bộ kiểm xác nhận lệnh gọi lệnh dòng lệnh của gói để đọc trạng thái ticket
- [x] Bộ kiểm xác nhận lệnh có mục "đã kiểm / không kiểm được" và kết bằng dòng "Bước tiếp theo"

## Kết quả

- Trạng thái: dat
- Số lần sửa đã dùng: 0
- Kết quả test: node --test — 167/167 trên nhánh ticket; sau gộp xanh trên nhánh lô (người điều phối tự chạy)
- Nhận xét review: ĐẠT, 4/4; đã đối chiếu khoá JSON với CLI thật. Ghi chú: Bước tiếp theo chưa có nhánh cho lô xong mà còn ticket can-nguoi, và khi kiem thoát 2; chọn lô gần nhất theo mtime thư mục; bố cục worktree cần khớp ticket 07.
- Model: Sonnet 5.5, mức high (thực hiện + review)
- Nhánh: ticket/08 → đã gộp vào lo/ticket-flow
