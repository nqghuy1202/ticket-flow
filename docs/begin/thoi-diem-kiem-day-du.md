# Thời điểm lượt kiểm đầy đủ

Tệp này là phần tách của lệnh chạy lô (`commands/begin.md`) và là phần của chính lệnh đó: mọi chỗ nói "bước N", "mục N" hay mục "…" là của lệnh chạy lô, và người điều phối làm đúng theo tệp này như theo lời chính.

## Thời điểm lượt kiểm đầy đủ

Lượt kiểm đầy đủ chạy theo thời điểm của cấu hình (`fullCheckTiming`: `moi-dot` là kiểm sau mỗi đợt gộp, `cuoi-lo` là kiểm một lần khi mọi ticket đã gộp). Người điều phối không tự chọn lúc kiểm và không tự tính nhóm ticket: sau MỖI lần một ticket gộp xong (lệnh nộp ticket trả `da-gop`, bước 4) và sau mỗi lượt kiểm kết thúc, hỏi công cụ việc kiểm kế tiếp bằng `kiem-ke-tiep` (mục "Mốc của lô và thời gian lượt kiểm đầy đủ") rồi làm đúng việc đó, và chỉ việc đó:

- `khong-co-gi`: chưa có gì để kiểm (chưa ticket nào gộp, đang có lượt chạy, mọi ticket đã gộp đã nằm trong lượt xanh, hay thời điểm `cuoi-lo` mà còn ticket chưa gộp). Không chạy gì.
- `kiem-nhom`: kiểm trạng thái mới nhất của nhánh lô cho các ticket ở `tickets` (các ticket chưa được lượt xanh nào phủ). Điểm kiểm là đầu nhánh lô.
- `tim-thu-pham`: kiểm đúng điểm gộp ở `point` (`git -C "<worktree-lô>" checkout --detach "<point>"`, chạy lượt kiểm, rồi LUÔN quay về nhánh lô bằng `git -C "<worktree-lô>" checkout "lo/<f>"`, kể cả khi lỗi giữa chừng); điểm kiểm là `point`.
- `da-co-thu-pham` với `culprit` là số ticket: ticket đó là thủ phạm, vào luồng sửa lại với loại trượt `kiem-dot-gop` (bước 5 mục 4).
- `da-co-thu-pham` với `culprit` là `null` ("không tìm ra thủ phạm trong nhóm"): kiểm đầu nhánh đích để tách lỗi có sẵn, như bước 5 mục 4 mục con 3.

Chặng "kiểm kế tiếp" chạy nền qua hàng đợi lệnh nặng (bước 5 mục 3), không chặn ticket khác: người điều phối vẫn nhận, nộp và gộp ticket khác trong lúc đó. Mỗi lượt ghi bắt đầu và kết thúc kèm điểm kiểm và danh sách ticket (`bat-dau-kiem` và `ket-thuc-kiem` với `--diem-kiem` và `--phu`). Không có lượt kiểm nhánh đích trước khi giao ticket (bước 2 mục 4); lượt kiểm trước khi giao chỉ có khi chủ dự án đồng ý gộp nhánh đích vào nhánh lô (bước 2 mục 6).

- Lệnh của một lượt kiểm đầy đủ: `fullCheckCommands` của cấu hình nếu không trống; trống thì `testCommand` rồi từng lệnh trong `repo.hookChecks` không trùng với `testCommand`. Mọi chỗ dưới đây nói "lệnh của lượt kiểm đầy đủ" là danh sách này; danh sách trống thì lô không có lệnh nào để kiểm.
- Lượt chạy qua hàng đợi lệnh nặng của máy (bước 5 mục 3), để nhiều lô hay nhiều phiên cùng chạy không giẫm lên nhau.
- Khi mọi ticket đã gộp (frontier có cờ `done` sau khi đã ghi hết `bi-chan`, không còn agent thực hiện hay sửa lại nào chạy, không còn ticket nào chờ nộp), lô có bước tài liệu ghép cuối lô thì làm bước đó trước (bước 5 mục 6), để lượt kiểm cuối phủ cả commit tài liệu; rồi hỏi `kiem-ke-tiep` như trên cho tới khi trả `khong-co-gi` vì mọi ticket đã nằm trong lượt xanh.
- Lượt đỏ thì công cụ chỉ ra ticket gây lỗi (bước 5 mục 4): người điều phối không tự dò thủ phạm bằng tay. Ticket thủ phạm vào luồng sửa lại với loại trượt `kiem-dot-gop` (bước 6); gộp bản sửa rồi hỏi lại việc kiểm kế tiếp, và chỉ review lại phần sửa.
- Nhánh và worktree của ticket chỉ dọn sau khi lượt kiểm phủ chúng xanh (bước 5 mục 7), tức giữ tới khi lượt phủ chúng xanh, để ticket bị chỉ ra gây lỗi còn chỗ để sửa.
- Dòng `--kiem-bang` của ticket ghi đạt trước khi có lượt kiểm nói lượt kiểm đầy đủ sau gộp sẽ phủ nó theo thời điểm của cấu hình (bước 5 mục 1), không nói nó đã chạy.
- Vòng tự thử chỉ bắt đầu khi lượt kiểm đầy đủ gần nhất xanh và phủ mọi ticket đã gộp (bước 3 mục 3): chưa có lượt đó thì chưa vào vòng.
- Lô không có lệnh nào để kiểm (bước 1 mục 6): không có lượt kiểm đầy đủ; review vẫn chạy như thường, và nhánh ticket giữ tới khi review đạt (bước 5 mục 7).

