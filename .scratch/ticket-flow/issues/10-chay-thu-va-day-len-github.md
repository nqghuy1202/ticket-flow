# 10: Chạy thử trên repo mẫu và đẩy lên GitHub

**What to build:** Bằng chứng gói chạy trọn quy trình ngoài đời, rồi repo riêng tư `ticket-flow` trên tài khoản GitHub của người dùng có code. Phần lời nhắc (grill, viết spec, giao agent) không kiểm tự động được, nên ticket này là chỗ kiểm chúng.

Cài gói từ thư mục cục bộ; tạo một repo mẫu nhỏ có lệnh test; đi đủ thiết lập, `/start`, `/to-spec`, `/to-tickets`, `/begin`, `/review` với một lô hai hoặc ba ticket, trong đó có một ticket bị chặn. Ghi lại vào tài liệu: cái gì chạy đúng, cái gì phải sửa, model thực tế từng chặng. Sửa các lỗi lộ ra. Sau đó người dùng duyệt và cho phép tạo repo riêng tư rồi push.

Cần người: cài plugin, đổi model phiên, duyệt kết quả chạy thử, cho phép push.

**Blocked by:** 09

**Status:** ready-for-human

- [ ] Lô mẫu chạy tới cuối: ticket đạt được gộp vào nhánh lô, ticket bị chặn chạy sau ticket chặn nó
- [ ] Agent thực hiện và agent review chạy đúng model và mức suy luận đã quy định
- [ ] Kết quả chạy thử được ghi vào tài liệu của gói
- [ ] Lệnh test của gói xanh trên nhánh chính
- [ ] Repo riêng tư trên GitHub của người dùng có toàn bộ code, sau khi người dùng cho phép push
