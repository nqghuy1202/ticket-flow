# 05: Cấu hình dự án và lệnh thiết lập

**What to build:** Người dùng gõ lệnh thiết lập ở một repo và có một tệp cấu hình ticket-flow trong repo đó, đọc được và sửa tay được. Mọi lệnh và skill khác của gói đọc cấu hình qua cùng một phần logic, nên giá trị mặc định chỉ khai một chỗ.

Cấu hình gồm: lệnh test (có thể trống), nhánh đích, ngôn ngữ hội thoại, tài liệu và commit, thư mục làm việc của ticket, số agent song song (mặc định 3), số lần sửa tối đa (mặc định 2), model và mức suy luận từng chặng (chặng suy nghĩ: Fable 5.2 mức medium; agent thực hiện: Sonnet 5.5 mức high; agent review: Sonnet 5.5 mức high), và các tuỳ chọn dò được: repo có hook commit không, có cơ chế ghép code với tài liệu không, có tệp thuật ngữ và thư mục ADR không.

Phần logic: đọc cấu hình, điền mặc định cho trường thiếu, báo lỗi rõ cho giá trị sai (số song song nhỏ hơn 1, mức suy luận không hợp lệ, nhánh đích trống), và gộp cấu hình mới vào cấu hình cũ mà không mất trường người dùng đã sửa tay. Lệnh dòng lệnh in cấu hình hiệu lực; không có tệp cấu hình thì báo rõ và thoát mã khác 0.

Lệnh thiết lập (lời nhắc): tự dò những gì đọc được từ repo (nhánh mặc định, lệnh test khai trong repo, hook, ghép tài liệu, thuật ngữ, ADR), chỉ hỏi người dùng phần là quyết định, trình bản cấu hình đề xuất để người dùng duyệt rồi mới ghi. Repo không có lệnh test thì nói rõ cổng kiểm chỉ còn review. Chạy lại thì giữ giá trị cũ làm mặc định. Không commit.

**Blocked by:** 01

**Status:** dat

- [x] Đọc cấu hình thiếu trường thì nhận đủ mặc định: song song 3, sửa tối đa 2, đúng ba cặp model và mức suy luận
- [x] Giá trị sai (song song 0, mức suy luận lạ, nhánh đích trống) cho lỗi nêu tên trường
- [x] Gộp cấu hình mới vào cũ giữ nguyên trường người dùng đã sửa
- [x] Lệnh dòng lệnh thoát mã khác 0 và báo rõ khi repo chưa có cấu hình
- [x] Bộ kiểm cấu trúc xác nhận lệnh thiết lập tồn tại, đủ phần đầu tệp, và có bước trình đề xuất trước khi ghi

## Kết quả

- Trạng thái: đạt
- Số lần sửa: 0
- Lệnh test: `node --test` — 64/64 trên nhánh ticket; sau gộp xanh trên nhánh lô (người điều phối tự chạy)
- Review: ĐẠT, 5/5 tiêu chí, có thử tay trên repo tạm. Ghi chú: write dò lại repo thay vì ghi đúng bản đã duyệt; write ghi cả giá trị mặc định nên đổi mặc định của gói sau này không tự áp; JSON hỏng phải sửa tay trước.
- Model: Sonnet 5.5, mức high (thực hiện + review)
- Nhánh: ticket/05 → đã gộp vào lo/ticket-flow
