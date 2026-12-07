# Chạy lại lô sau khi bị ngắt

Tệp này là phần tách của lệnh chạy lô (`commands/begin.md`) và là phần của chính lệnh đó: mọi chỗ nói "bước N", "mục N" hay mục "…" là của lệnh chạy lô, và người điều phối làm đúng theo tệp này như theo lời chính.

Số đo nằm trong tệp số đo trên đĩa, không nằm trong bộ nhớ của phiên, nên còn nguyên khi lô bị ngắt: ticket đã `dat` ở phiên trước vẫn có đủ thời gian chặng, chờ, tạm dừng và sự cố treo đã ghi, và các lần trượt đã ghi vẫn còn kèm lý do. Khi chạy lại:

- Lệnh `bat-dau-phien` ở bước 1 đóng các chặng, khoảng chờ, khoảng tạm dừng còn mở từ phiên trước và ghi khoảng bị ngắt là gián đoạn (không tính vào chặng nào); mốc bắt đầu lô đã có thì giữ. Ticket không có sự kiện nào trong tệp số đo (vd gộp ở phiên chạy bằng bản cũ) hiện "chưa có" (bước 3 mục 4): không bịa, không ghi `0` thay cho "không biết".
- Lần trượt của phiên trước mà phiên này không biết lý do (đã thấy ticket trượt loại gì nhưng lô bị ngắt trước khi ghi lý do, hay lần trượt chưa được ghi): ghi bằng `ghi-truot` với loại đã biết và lý do "không rõ (phiên trước bị ngắt)"; không bịa lý do.
- Ở chế độ tài liệu ghép cuối lô, danh sách `Tài liệu cần cập nhật` của ticket đã gộp ở phiên trước đọc lại từ tệp số đo (`node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" giay-chang "<lô>" --ticket <NN> --json`, khoá `docs`). Ticket chưa ghi danh sách (khoá `docs` là null, vd gộp ở phiên chạy bằng bản cũ): nhờ người dùng nêu, hoặc hỏi lại agent của ticket đã gộp (nếu còn tiếp tục được bằng công cụ nhắn tin), rồi mới làm bước 5 mục 8; không đoán danh sách.

## Ticket dang-chay còn sót

Trạng thái nằm trên nhánh git trong thư mục lô, không nằm trong bộ nhớ của phiên. Mọi lệnh git chạy trong thư mục lô `<worktree-lô>`.

1. Xem thư mục lô đang ở đâu: `git -C "<worktree-lô>" branch --show-current` và `git -C "<worktree-lô>" status --porcelain`. Đang ở nhánh `ticket/<f>/<NN>` thì đó là nhánh ticket dở (thay đổi chưa commit còn nguyên, agent mới làm tiếp từ đó). Đang ở nhánh lô mà có cất `stash` tên `ticket/<f>/<NN>` (`git -C "<worktree-lô>" stash list`) thì nhánh ticket đó là ticket dở: chuyển vào nhánh rồi `git -C "<worktree-lô>" stash pop` để lấy lại việc dở.
2. Ticket đã gộp (có thể bị ngắt sau khi tua nhanh mà chưa ghi `dat`) khi CẢ HAI đúng. Không dựa vào thông điệp commit.
   - Nhánh ticket nằm trọn trong nhánh lô: `git -C "<worktree-lô>" merge-base --is-ancestor "ticket/<f>/<NN>" "lo/<f>"` thoát 0.
   - Nhánh ticket có ít nhất một commit riêng: điểm cắt `<cắt>` là dòng cuối của `git -C "<worktree-lô>" reflog show --format=%H "ticket/<f>/<NN>"` và `git -C "<worktree-lô>" rev-list --count "<cắt>..ticket/<f>/<NN>"` lớn hơn 0. Nhánh ticket vừa cắt, chưa có commit nào, cũng nằm trong nhánh lô nhưng có 0 commit riêng, nên ra "chưa gộp". Không đọc được reflog thì coi là chưa gộp, không đoán.
   - Lô cũ gộp bằng commit gộp: thay điều thứ hai bằng hai điều, cả hai phải đúng. Trong RIÊNG phần của lô này có một commit gộp `<m>` mà cha thứ hai đúng bằng đầu nhánh ticket (so cột thứ ba của `git -C "<worktree-lô>" log --merges --format="%H %P" "<đích>..lo/<f>"` với `git -C "<worktree-lô>" rev-parse "ticket/<f>/<NN>"`), và nhánh ticket có commit riêng so với nhánh lô lúc gộp: `git -C "<worktree-lô>" rev-list --count "<m>^1..ticket/<f>/<NN>"` lớn hơn 0. Nhánh ticket vừa cắt không được commit gộp nào của lô nhận làm cha thứ hai, nên ra "chưa gộp".
3. Chưa gộp: thư mục lô ở nhánh lô và sạch thì chuyển vào nhánh ticket (`git -C "<worktree-lô>" checkout "ticket/<f>/<NN>"`); đang ở nhánh ticket khác (ngắt giữa lúc đổi) thì cất việc dở của nó như bước 3 mục 6 rồi chuyển. Nhánh ticket không còn thì cắt lại từ đầu nhánh lô (bước 3 mục 5 mục 1).
4. Lô cũ còn worktree theo ticket: xem mục dưới.

## Lô cũ còn worktree theo ticket

Lô chạy bằng bản cũ có worktree riêng cho từng ticket (`git worktree list` có `<thư-mục-cha>/<tên-repo>-worktrees/<f>/<NN>`). Lô đó vẫn được nhận, không bắt chuyển sang luồng mới:

- Dùng chính worktree đó làm `<worktree>` của ticket ấy ở lời giao việc, review và sửa lại; không chuyển nhánh trong thư mục lô cho ticket ấy. Kiểm commit mới và thay đổi chưa commit (bước 4 mục 1) chạy trong worktree đó.
- Gộp vào nhánh lô bằng commit gộp, trong thư mục lô (hook chạy bình thường): `git -C "<worktree-lô>" merge --no-ff "ticket/<f>/<NN>" -m "merge: ticket <NN> <tiêu đề>"`.
- Xung đột khi gộp: huỷ gộp `git -C "<worktree-lô>" merge --abort`, rồi xử lý như một lần trượt loại `xung-dot` (bước 6) với lý do là danh sách tệp xung đột.
- Gộp hỏng mà KHÔNG có xung đột (`git -C "<worktree-lô>" diff --name-only --diff-filter=U` trống; thường là hook commit chặn commit gộp): giữ nguyên đầu ra lỗi của lệnh gộp, huỷ gộp `git -C "<worktree-lô>" merge --abort` (nếu gộp còn dở), rồi xử lý như MỘT lần trượt (bước 6) với lý do là NGUYÊN VĂN đầu ra lỗi của hook, loại `hook`. Không bỏ qua hook, không sửa hook để gộp cho qua.
- Gộp được thì gỡ worktree của ticket (`git worktree remove "<worktree-của-ticket>"`) rồi xoá nhánh ticket như bước 5 mục 7; điểm gộp là commit gộp (`<trước-điểm-gộp>` là cha thứ nhất của nó). Ticket kế vẫn theo luồng một thư mục.

## Điểm gộp sau khi bị ngắt

Điểm gộp và điểm trước của nó (bước 5 mục 4) không lưu ở đâu ngoài git, nên khi bị ngắt đọc lại từ git:

- Ticket gộp tua nhanh: `<điểm-gộp>` là đầu nhánh ticket (`git -C "<worktree-lô>" rev-parse "ticket/<f>/<NN>"`), `<trước-điểm-gộp>` là điểm cắt của nó (dòng cuối reflog như trên). Nhánh ticket đã xoá thì lấy các commit của nhánh lô: thứ tự gộp là thứ tự của `git -C "<worktree-lô>" log --first-parent --format=%H "<đích>..lo/<f>"` từ dòng cuối lên, đối chiếu thông điệp commit của agent với từng ticket.
- Ticket gộp bằng commit gộp (lô cũ): đọc từ `git -C "<worktree-lô>" log --merges --format="%H %P" "<đích>..lo/<f>"`, từ dòng cuối lên; `<điểm-gộp>` là cột đầu, `<trước-điểm-gộp>` là cột thứ hai (cha thứ nhất), và nhánh ticket là cột thứ ba (cha thứ hai); thứ tự gộp là thứ tự các dòng từ cuối lên.
