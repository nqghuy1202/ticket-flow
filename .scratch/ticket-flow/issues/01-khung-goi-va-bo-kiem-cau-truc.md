# 01: Khung gói và bộ kiểm cấu trúc

**What to build:** Người dùng cài được `ticket-flow` như một plugin Claude Code (lúc này chưa có lệnh nào) và chạy một lệnh test duy nhất để biết gói có hợp lệ không. Bộ kiểm cấu trúc là lưới an toàn cho mọi ticket sau: thêm lệnh, skill hay agent nào vào gói thì bộ kiểm tự soát, không phải sửa bộ kiểm cho từng tệp.

Bộ kiểm soát toàn bộ gói theo quy tắc chung: bản kê plugin hợp lệ; mọi lệnh, skill và agent (khi có) đủ phần đầu tệp bắt buộc của loại đó; không tệp nào của gói chứa đường dẫn tuyệt đối của một máy cụ thể, tên dự án gốc ("AMS") hay nhắc tới phần mềm bảng ticket; mọi liên kết nội bộ trong tài liệu trỏ tới tệp có thật. Thư mục làm việc chứa spec và ticket không thuộc phạm vi soát.

Dùng trình chạy test có sẵn của Node, không thêm thư viện, không cần mạng, không dựa vào thời gian thực. Có README ngắn nêu gói là gì và cách chạy bộ kiểm. Tra tài liệu plugin của Claude Code để đặt bản kê và thư mục đúng chuẩn, không đoán.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Chạy lệnh test của gói thì xanh trên gói rỗng
- [ ] Bộ kiểm đỏ khi bản kê plugin thiếu trường bắt buộc (kiểm bằng dữ liệu mẫu trong test)
- [ ] Bộ kiểm đỏ khi một lệnh, skill hoặc agent mẫu thiếu phần đầu tệp bắt buộc
- [ ] Bộ kiểm đỏ khi một tệp mẫu chứa đường dẫn tuyệt đối của máy, tên dự án gốc, hoặc liên kết nội bộ gãy
- [ ] Lệnh test không cần mạng và không cài thêm thư viện
