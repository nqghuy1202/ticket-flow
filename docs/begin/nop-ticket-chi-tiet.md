# Bước 4: nộp ticket (chi tiết)

Tệp này là phần tách của lệnh chạy lô (`commands/begin.md`) và là phần của chính lệnh đó: mọi chỗ nói "bước N", "mục N" hay mục "…" là của lệnh chạy lô, và người điều phối làm đúng theo tệp này như theo lời chính.

## Bước 4: nộp ticket khi agent báo xong

Cổng của từng ticket là ba điều do lệnh nộp ticket kiểm: có commit mới, không còn thay đổi chưa commit, và kết quả kiểm khi nộp (test của tệp test kê trong kế hoạch và lint tệp đã đổi, theo cấu hình) xanh; review là bước 5 mục 2. Người điều phối KHÔNG tự chạy lệnh test cho từng ticket ở đây; việc chạy test của cả lô là lượt kiểm đầy đủ sau gộp (bước 5 mục 3).

Khi `repo.docCoupling` bật và `repo.docUpdateTiming` là `cuoi-lo` (báo cáo của agent có mục `Tài liệu cần cập nhật`), đọc `${CLAUDE_PLUGIN_ROOT}/docs/begin/tai-lieu-ghep-cuoi-lo.md` (mục "Ghi danh sách tài liệu khi nhận báo cáo") trước khi làm tiếp, rồi ghi mục đó lên đĩa ngay khi nhận báo cáo như tệp đó nói.

Nhận báo cáo: mỗi khi có thông báo agent xong, chạy lệnh nhận báo cáo (`nhan-bao-cao "<lô>" --ticket <NN> --dang <dạng giao>`, review cả lô thì `--review-lo`) và làm theo tóm tắt nó in (tối đa 10 dòng: kết luận, đường dẫn tệp báo cáo, các dòng lỗi hay điểm cần hành động). Lệnh báo báo cáo đã nhận từ trước (thông báo trùng) thì bỏ qua thông báo đó, không làm gì thêm. Chưa có tệp báo cáo (thoát 1) thì agent chưa xong thật: đợi thông báo kế tiếp. Chỉ mở tệp báo cáo đầy đủ khi tóm tắt không đủ để quyết định, và khi mở thì chỉ đọc đúng phần cần (vd mục `Test đã chạy`, `Số lần commit`, `Điều đã phải tự dò`, `Tài liệu cần cập nhật`).

Khi agent thực hiện hay sửa lại báo xong, ghi số đo của lượt bằng `ghi-luot` (mục "Kiểm sự kiện, số đo của lượt, lỗi lặp và sổ sự kiện"); chặng thực hiện hay sửa lại do lệnh nộp ticket đóng. Báo cáo có lỗi hook hay lỗi test, hoặc là báo cáo gửi lại, thì ghi dấu bằng `phat-hien-ket` và làm theo câu trả lời (cùng mục). Báo cáo có mục `Tài liệu cần cập nhật` thì ghi nó trước khi nộp (đoạn đọc tệp tách ở trên).

1. Nộp ticket bằng MỘT lệnh nộp ticket, gõ đủ đường dẫn (thư mục lô đang ở nhánh lô và sạch). Lô review từng ticket (bước 5 mục 2) thì thêm `--chi-kiem` ở lần này: chỉ kiểm commit và cây sạch, không gộp, rồi gộp ở lần nộp thứ hai sau khi review đạt:

   ```sh
   node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" nop-ticket "<lô>" --ticket <NN> --checkout-chinh "<gốc>" --thu-muc-lo "<worktree-lô>"
   node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" nop-ticket "<lô>" --ticket <NN> --checkout-chinh "<gốc>" --thu-muc-lo "<worktree-lô>" --chi-kiem
   ```

   Lệnh nộp ticket đóng chặng đang mở, kiểm nhánh ticket có commit mới và worktree của ticket sạch, gộp nhánh ticket vào nhánh lô (tua nhanh khi được, nhánh lô đã đi tiếp thì gộp thường) rồi chạy kiểm khi nộp và trả đúng MỘT trong năm kết quả không đạt hoặc đã gộp; người điều phối không tự chạy `git merge`, `git log` hay `git status` để kiểm thay lệnh. Xử lý từng kết quả (mã thoát; công cụ đã tự ghi lần trượt cho các kết quả không phải `da-gop`, nên không gọi `ghi-truot` lặp, mục "Bước 6"; riêng với `--chi-kiem` công cụ không ghi lần trượt nào, người điều phối tự ghi):
   - `da-gop` (thoát 0): đã gộp; đầu ra có điểm gộp. Làm tiếp bước 5 mục 1. Nộp lặp ticket đã gộp báo đã gộp từ trước, không ghi gì: bỏ qua.
   - `kiem-khi-nop-do` (thoát 8): kết quả kiểm khi nộp đỏ (phần test hay lint, đầu ra có phần cuối lỗi). Đây là một lần trượt loại `test`, vào luồng sửa lại (bước 6) với đầu ra của lệnh là lý do; không gộp. Kết quả `da-gop` hay `du-dieu-kien` có thể kèm dòng "không kiểm" (ticket không kê tệp test, hay lệnh kiểm trống): đọc nó và ghi vào `--kiem-bang` là phần đó chưa được kiểm khi nộp.
   - Bộ test tích luỹ: phần test của kiểm khi nộp chạy lệnh test theo tệp với tệp test của ticket đang nộp (kế hoạch và dòng "phải giữ" của vùng ảnh hưởng), rồi thêm tệp test (cùng hai nguồn) của mọi ticket trong lô đã có điểm gộp ghi trong tệp mốc lô, theo thứ tự gộp, bỏ trùng. Tệp của ticket trước không có trong worktree đang kiểm thì bỏ qua không báo lỗi; tệp của chính ticket đang nộp mà thiếu, hay tệp nào thoát ngoài worktree, vẫn đỏ. Kết quả nêu tổng số tệp đã chạy và số tệp thuộc ticket trước ("test theo tệp xanh (8 tệp, trong đó 6 của ticket trước)"). Khi đỏ ở tệp của ticket đã gộp trước, lý do nêu "đỏ ở tệp test của ticket đã gộp trước" kèm số ticket của từng tệp có tên trong phần cuối đầu ra lỗi (không tệp nào hiện thì nêu danh sách số ticket trước đã chạy); vẫn là `kiem-khi-nop-do` (thoát 8) và vào luồng sửa lại của chính ticket đang nộp. Lệnh test theo tệp trống thì không chạy test nào (kể cả bộ tích luỹ), kết quả vẫn là dòng "không kiểm". Giới hạn đã biết: bộ tích luỹ chỉ bắt được lỗi khi nhánh ticket đang nộp đã chứa thay đổi của ticket trước (nhánh cắt sau khi ticket đó gộp); trường hợp còn lại do lượt kiểm đầy đủ sau gộp (bước 5 mục 3) bắt.
   - `thieu-commit` (thoát 4): nhánh ticket chưa có commit mới. Trượt loại `thieu-commit`: vào luồng sửa lại (bước 6) với đầu ra của lệnh là lý do.
   - `con-thay-doi` (thoát 5): worktree của ticket còn thay đổi chưa commit hay tệp chưa theo dõi. Cũng loại `thieu-commit`: vào luồng sửa lại với đầu ra của lệnh là lý do.
   - `xung-dot` (thoát 6): xung đột khi gộp; công cụ đã huỷ gộp, nhánh lô ở đầu cũ, thư mục lô sạch. Trượt loại `xung-dot`: vào luồng sửa lại, lý do là danh sách tệp xung đột của đầu ra.
   - `hook` (thoát 7): gộp bị hook của repo chặn, đã huỷ gộp. Trượt loại `hook`: vào luồng sửa lại, lý do là nguyên văn đầu ra lỗi của hook; ghi dấu lỗi bằng `phat-hien-ket`.
   - Thoát 2: thư mục lô không sạch hay không ở nhánh lô, hay tuỳ chọn sai: sửa nguyên nhân (không phải ticket trượt) rồi nộp lại. Với `--chi-kiem`, kết quả `du-dieu-kien` (thoát 0) là đủ điều kiện, còn `thieu-commit`, `con-thay-doi` và `kiem-khi-nop-do` cùng mã thoát như trên nhưng công cụ KHÔNG ghi lần trượt: người điều phối tự ghi bằng `ghi-truot` loại `thieu-commit` (hai kết quả đầu) hay `test` (kiểm khi nộp đỏ) (mục "Bước 6").

