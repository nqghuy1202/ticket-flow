# 04: Ba skill grill, spec, ticket bản dùng chung

**What to build:** Người dùng ở bất kỳ dự án nào gọi được `grilling`, `to-spec`, `to-tickets` từ gói, kèm hai tệp mô tả tracker và nhãn, mà không gặp nội dung riêng của một dự án nào.

Lấy bản gốc từ kho `mattpocock/skills` trên GitHub tại commit `5beb35b` (grilling ở nhóm productivity, to-spec và to-tickets ở nhóm engineering, hai tệp tracker và nhãn cho tracker markdown cục bộ ở skill thiết lập của kho đó). Giữ nguyên nội dung gốc và tệp LICENSE (MIT). Mỗi skill có một mục cuối ghi nguồn, commit, và các thay đổi của gói.

Mục thay đổi của gói nói: đọc cấu hình dự án của ticket-flow để biết ngôn ngữ hội thoại, tài liệu và commit, thư mục làm việc, tệp thuật ngữ và thư mục ADR nếu có; tracker là markdown cục bộ theo hai tệp đi kèm, không cần chạy skill thiết lập của kho gốc; không tự commit, push hay deploy; quy tắc trong tệp hướng dẫn của repo đích thắng nội dung skill. Riêng `to-tickets` thêm các ràng buộc viết ticket: chỉ sẵn sàng cho agent khi có ít nhất một tiêu chí kiểm được bằng lệnh test của repo; ticket cần quyết định của người thì đánh dấu cần người; tiêu chí không dựa vào mạng hay thời gian thực; khi cấu hình bật ghép code với tài liệu thì mỗi ticket có một câu nhắc agent cập nhật tài liệu liên quan tới từng tệp code nó sửa. Riêng `grilling` hỏi bằng ngôn ngữ của cấu hình và diễn đạt để "đồng ý" là nhận đề xuất.

Bổ sung bộ kiểm cấu trúc: skill chép từ ngoài phải còn LICENSE và dòng ghi nguồn có commit.

**Blocked by:** 01

**Status:** dat

- [x] Bộ kiểm xác nhận ba skill tồn tại, đủ phần đầu tệp, mỗi skill có LICENSE và dòng ghi nguồn kèm commit
- [x] Bộ kiểm xác nhận `to-spec` và `to-tickets` có hai tệp tracker và nhãn đi kèm, liên kết tới chúng không gãy
- [x] Bộ kiểm xác nhận không skill nào chứa tên dự án gốc hay nhắc lệnh thiết lập của kho gốc như điều kiện bắt buộc
- [x] Bộ kiểm xác nhận `to-tickets` có đủ bốn ràng buộc viết ticket nêu trên
- [x] Bộ kiểm đỏ khi xoá LICENSE hoặc dòng ghi nguồn của một skill (kiểm bằng dữ liệu mẫu)

## Kết quả

- Trạng thái: đạt
- Số lần sửa: 0
- Lệnh test: `node --test` — 49/49 xanh trên nhánh ticket; sau gộp xanh trên nhánh lô (người điều phối tự chạy)
- Review: ĐẠT, 5/5 tiêu chí; đã diff với bản gốc 5beb35b: chỉ 1–2 dòng đổi có ghi lại, LICENSE nguyên vẹn. Ghi chú: README chưa nhắc skill và quy tắc mới (để ticket 09).
- Model: Sonnet 5.5, mức high (thực hiện + review)
- Nhánh: ticket/04 → đã gộp vào lo/ticket-flow
