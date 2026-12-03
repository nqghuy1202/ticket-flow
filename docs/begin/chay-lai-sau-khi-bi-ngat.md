# Chạy lại lô sau khi bị ngắt

Tệp này là phần tách của lệnh chạy lô (`commands/begin.md`) và là phần của chính lệnh đó: mọi chỗ nói "bước N", "mục N" hay mục "…" là của lệnh chạy lô, và người điều phối làm đúng theo tệp này như theo lời chính.

Số đo nằm trong tệp số đo trên đĩa, không nằm trong bộ nhớ của phiên, nên còn nguyên khi lô bị ngắt: ticket đã `dat` ở phiên trước vẫn có đủ thời gian chặng, chờ, tạm dừng và sự cố treo đã ghi, và các lần trượt đã ghi vẫn còn kèm lý do. Khi chạy lại:

- Lệnh `bat-dau-phien` ở bước 1 đóng các chặng, khoảng chờ, khoảng tạm dừng còn mở từ phiên trước và ghi khoảng bị ngắt là gián đoạn (không tính vào chặng nào); mốc bắt đầu lô đã có thì giữ. Ticket không có sự kiện nào trong tệp số đo (vd gộp ở phiên chạy bằng bản cũ) hiện "chưa có" (bước 3 mục 4): không bịa, không ghi `0` thay cho "không biết".
- Lần trượt của phiên trước mà phiên này không biết lý do (đã thấy ticket trượt loại gì nhưng lô bị ngắt trước khi ghi lý do, hay lần trượt chưa được ghi): ghi bằng `ghi-truot` với loại đã biết và lý do "không rõ (phiên trước bị ngắt)"; không bịa lý do.
- Ở chế độ tài liệu ghép cuối lô, danh sách `Tài liệu cần cập nhật` của ticket đã gộp ở phiên trước đọc lại từ tệp số đo (`node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" giay-chang "<lô>" --ticket <NN> --json`, khoá `docs`). Ticket chưa ghi danh sách (khoá `docs` là null, vd gộp ở phiên chạy bằng bản cũ): nhờ người dùng nêu, hoặc hỏi lại agent của ticket đã gộp (nếu còn tiếp tục được bằng công cụ nhắn tin), rồi mới làm bước 5 mục 8; không đoán danh sách.
