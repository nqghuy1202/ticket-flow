# Tài liệu ghép cuối lô

Tệp này là phần tách của lệnh chạy lô (`commands/begin.md`) và là phần của chính lệnh đó: mọi chỗ nói "bước N", "mục N" hay mục "…" là của lệnh chạy lô, và người điều phối làm đúng theo tệp này như theo lời chính. Tệp có hai phần: ghi danh sách tài liệu khi nhận báo cáo của agent (thuộc bước 4) và cập nhật tài liệu ghép cuối lô (bước 5 mục 6). Cả hai chỉ áp dụng khi `repo.docCoupling` bật và `repo.docUpdateTiming` là `cuoi-lo`.

## Ghi danh sách tài liệu khi nhận báo cáo

Chế độ tài liệu ghép cuối lô (`repo.docCoupling` bật và `repo.docUpdateTiming` là `cuoi-lo`): báo cáo của agent có mục `Tài liệu cần cập nhật`. Ghi mục đó lên đĩa ngay khi nhận bằng công cụ đọc lô, mỗi tài liệu một `--tai-lieu` (không có tài liệu nào thì gọi không kèm `--tai-lieu`; báo cáo sau thay danh sách của báo cáo trước); bước 5 mục 6 gom từ tệp số đo, không phải từ trí nhớ của phiên:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi-tai-lieu "<lô>" --ticket <NN> --tai-lieu "<tài liệu>" --tai-lieu "<tài liệu>"
```

Báo cáo thiếu mục này thì nhắc agent bổ sung, không tính là trượt.

## Cập nhật tài liệu ghép cuối lô

Cập nhật tài liệu ghép cuối lô: chỉ khi `repo.docCoupling` bật và `repo.docUpdateTiming` là `cuoi-lo`. Chế độ `cung-commit` không có bước này (agent đã sửa tài liệu cùng commit với code). Chọn một cách và giữ nguyên: người điều phối tự làm MỘT bước này, trong worktree lô, trên nhánh lô, thành MỘT commit; không giao agent và không cắt worktree riêng, vì việc chỉ là sửa tài liệu theo danh sách đã có, không đáng thêm một lượt agent, review và gộp.

- Thời điểm: sau khi MỌI ticket đã gộp và TRƯỚC lượt kiểm đầy đủ cuối cùng (và trước khi giao agent review cả lô, để review thấy luôn commit tài liệu). Mọi ticket đã gộp khi frontier có cờ `done` (sau khi đã ghi hết `bi-chan`), không còn agent nào đang chạy và không còn ticket nào chờ nộp; khi đó làm bước này rồi mới chạy lượt kiểm đầy đủ cuối lô (bước 5 mục 3), để lượt đó phủ cả commit tài liệu: `bat-dau-kiem` và `ket-thuc-kiem` kèm `--diem-kiem` là đầu nhánh lô sau commit tài liệu. Các lượt kiểm sau gộp chạy trước đó theo thời điểm của cấu hình (bước 5 mục 3) không chờ bước này.
- Gom danh sách: từ tệp số đo (`giay-chang "<lô>" --ticket <NN> --json`, khoá `docs`; bước 4), lấy mục `Tài liệu cần cập nhật` của mọi ticket đã gộp (bỏ ticket hỏng đã gỡ khỏi nhánh lô), gộp trùng theo tài liệu và giữ tệp code gây ra. Danh sách trống: nói rõ một dòng "không có tài liệu cần cập nhật" và bỏ bước.
- Làm: với mỗi tài liệu trong danh sách, đọc tài liệu và thay đổi thật của các tệp code liên quan trên nhánh lô (`git -C "<worktree-lô>" diff "<trước-điểm-gộp>" "<điểm-gộp>"` của ticket gây ra), rồi sửa tài liệu cho khớp code. Chỉ sửa tài liệu trong danh sách: không sửa code, không sửa hook. Mục agent liệt kê mà thật ra không cần sửa thì bỏ qua và nói lý do ở tổng kết.
- Commit: một commit trên nhánh lô, thông điệp theo quy ước commit của repo (`language.commit`, kể cả dòng đồng tác giả nếu repo dùng), ví dụ `docs: update coupled docs for <f>`. Hook chạy bình thường, không bỏ qua; hook chặn thì sửa nguyên nhân (tài liệu) rồi commit lại. Hook chặn vì chính luật "tài liệu phải nằm cùng commit với code" thì bước này không thoả được: dừng và báo người dùng đặt `repo.docUpdateTiming` thành `cung-commit` (chạy lại `/ticket-flow:setup`).
- Làm lại khi cần: lượt kiểm đầy đủ đỏ rồi bản sửa của ticket gây lỗi gộp lại (bước 5 mục 4), hoặc ticket gây lỗi bị gỡ khỏi nhánh lô (bước 6), thì danh sách tài liệu đổi: lấy lại danh sách từ tệp số đo và làm một commit tài liệu MỚI cho phần khác biệt (không sửa lịch sử, tài liệu đã cập nhật cho ticket bị gỡ thì hoàn lại) trước lượt kiểm đầy đủ kế tiếp.
- Thời gian của bước này không ghi vào số đo của ticket nào.
