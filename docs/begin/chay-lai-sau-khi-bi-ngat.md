# Chạy lại lô sau khi bị ngắt

Tệp này là phần tách của lệnh chạy lô (`commands/begin.md`) và là phần của chính lệnh đó: mọi chỗ nói "bước N", "mục N" hay mục "…" là của lệnh chạy lô, và người điều phối làm đúng theo tệp này như theo lời chính.

Số đo nằm trong tệp số đo trên đĩa, không nằm trong bộ nhớ của phiên, nên còn nguyên khi lô bị ngắt: ticket đã `dat` ở phiên trước vẫn có đủ thời gian chặng, chờ, tạm dừng và sự cố treo đã ghi, và các lần trượt đã ghi vẫn còn kèm lý do. Khi chạy lại:

- Lệnh `bat-dau-phien` ở bước 1 đóng các chặng, khoảng chờ, khoảng tạm dừng còn mở từ phiên trước và ghi khoảng bị ngắt là gián đoạn (không tính vào chặng nào); mốc bắt đầu lô đã có thì giữ. Ticket không có sự kiện nào trong tệp số đo (vd gộp ở phiên chạy bằng bản cũ) hiện "chưa có" (bước 3 mục 4): không bịa, không ghi `0` thay cho "không biết".
- Lần trượt của phiên trước mà phiên này không biết lý do (đã thấy ticket trượt loại gì nhưng lô bị ngắt trước khi ghi lý do, hay lần trượt chưa được ghi): ghi bằng `ghi-truot` với loại đã biết và lý do "không rõ (phiên trước bị ngắt)"; không bịa lý do.
- Ở chế độ tài liệu ghép cuối lô, danh sách `Tài liệu cần cập nhật` của ticket đã gộp ở phiên trước đọc lại từ tệp số đo (`node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" giay-chang "<lô>" --ticket <NN> --json`, khoá `docs`). Ticket chưa ghi danh sách (khoá `docs` là null, vd gộp ở phiên chạy bằng bản cũ): nhờ người dùng nêu, hoặc hỏi lại agent của ticket đã gộp (nếu còn tiếp tục được bằng công cụ nhắn tin), rồi mới làm bước 5 mục 6; không đoán danh sách.

## Ticket dang-chay còn sót

Trạng thái nằm trên nhánh git trong thư mục lô, không nằm trong bộ nhớ của phiên. Mọi lệnh git chạy trong thư mục lô `<worktree-lô>`.

1. Xem các worktree còn lại: `git -C "<worktree-lô>" worktree list` và thư mục lô vẫn ở nhánh lô (`git -C "<worktree-lô>" branch --show-current`, `git -C "<worktree-lô>" status --porcelain` trống; không sạch thì xử lý như thư mục lô bị bỏ dở trước khi nộp hay nhận ticket). Mỗi ticket `dang-chay` có worktree riêng `<worktree>` = `<thư-mục-cha>/<tên-repo>-worktrees/<f>/<NN>`, nằm trên nhánh `ticket/<f>/<NN>`; thay đổi chưa commit của agent còn nguyên trong đó, agent mới làm tiếp từ đó. Nhiều ticket dở thì làm lần lượt từng ticket theo các mục dưới, mỗi ticket độc lập với nhau.
2. Ticket đã gộp (có thể bị ngắt sau khi tua nhanh mà chưa ghi `dat`) khi CẢ HAI đúng. Không dựa vào thông điệp commit.
   - Nhánh ticket nằm trọn trong nhánh lô: `git -C "<worktree-lô>" merge-base --is-ancestor "ticket/<f>/<NN>" "lo/<f>"` thoát 0.
   - Nhánh ticket có ít nhất một commit riêng: điểm cắt `<cắt>` là dòng cuối của `git -C "<worktree-lô>" reflog show --format=%H "ticket/<f>/<NN>"` và `git -C "<worktree-lô>" rev-list --count "<cắt>..ticket/<f>/<NN>"` lớn hơn 0. Nhánh ticket vừa cắt, chưa có commit nào, cũng nằm trong nhánh lô nhưng có 0 commit riêng, nên ra "chưa gộp". Không đọc được reflog thì coi là chưa gộp, không đoán.
   - Lô cũ gộp bằng commit gộp: thay điều thứ hai bằng hai điều, cả hai phải đúng. Trong RIÊNG phần của lô này có một commit gộp `<m>` mà cha thứ hai đúng bằng đầu nhánh ticket (so cột thứ ba của `git -C "<worktree-lô>" log --merges --format="%H %P" "<đích>..lo/<f>"` với `git -C "<worktree-lô>" rev-parse "ticket/<f>/<NN>"`), và nhánh ticket có commit riêng so với nhánh lô lúc gộp: `git -C "<worktree-lô>" rev-list --count "<m>^1..ticket/<f>/<NN>"` lớn hơn 0. Nhánh ticket vừa cắt không được commit gộp nào của lô nhận làm cha thứ hai, nên ra "chưa gộp".
3. Chưa gộp: nhận lại ticket bằng chính lệnh nhận ticket (bước 3 mục 5). Lệnh nhận lại worktree và nhánh đã có (không tạo thêm), giữ nguyên việc dở trong worktree, ghi lại `dang-chay`, mở khoảng mới của chặng `thuc-hien` (các khoảng đã đo vẫn còn và cộng dồn) và in lại lời giao việc dạng `thuc-hien` để giao cho agent thực hiện mới làm tiếp (không tính là một lần sửa). Có nhánh ticket mà worktree đã mất thì lệnh tạo lại worktree trên nhánh sẵn có. Nhận lại ticket nào thì giao agent của ticket đó chạy nền, mỗi ticket một agent, trong số chỗ `parallel`.
4. Lệnh nhận ticket thoát 3 (ticket lệch code so với đầu nhánh lô hiện tại) thì xử lý như ticket sai (mục "Lời giao việc do công cụ sinh").
5. Ticket đã báo xong ở phiên trước mà chưa nộp (worktree sạch và nhánh có commit mới): sau khi nhận lại và agent xác nhận không còn việc, nộp bằng lệnh nộp ticket (bước 4); lệnh kiểm commit mới và cây sạch nên không nộp nhầm ticket chưa commit.

## Lô cũ của bản 0.6.0

Lô chạy bằng bản 0.6.0 (nhánh ticket đứng ngay trong thư mục lô, không có worktree riêng cho từng ticket) vẫn được nhận, không bắt chuyển sang luồng mới:

- Thư mục lô đang ở nhánh `ticket/<f>/<NN>` (`git -C "<worktree-lô>" branch --show-current`): đó là nhánh ticket dở của bản cũ, thay đổi chưa commit còn nguyên. Cất việc dở bằng `git -C "<worktree-lô>" stash push --include-untracked -m "ticket/<f>/<NN>"` (chỉ khi `git -C "<worktree-lô>" status --porcelain` có dòng), rồi `git -C "<worktree-lô>" checkout "lo/<f>"` để thư mục lô về nhánh lô, sạch.
- Đang ở nhánh lô mà có cất `stash` tên `ticket/<f>/<NN>` (`git -C "<worktree-lô>" stash list`): nhận lại ticket bằng lệnh nhận ticket (tạo worktree riêng trên nhánh ticket sẵn có), rồi lấy lại việc dở trong worktree đó bằng `git -C "<worktree>" stash pop`.
- Ticket của lô cũ gộp bằng commit gộp (không tua nhanh) đọc điểm gộp ở mục "Điểm gộp sau khi bị ngắt". Gộp thêm ticket của lô cũ vẫn bằng lệnh nộp ticket: lệnh tự huỷ gộp khi xung đột hay hook chặn và tự ghi lần trượt `xung-dot` hay `hook`, hook chạy bình thường, không bỏ qua hook, không sửa hook để gộp cho qua.

## Điểm gộp sau khi bị ngắt

Điểm gộp và điểm trước của nó (bước 5 mục 4) không lưu ở đâu ngoài git, nên khi bị ngắt đọc lại từ git:

- Ticket gộp tua nhanh: `<điểm-gộp>` là đầu nhánh ticket (`git -C "<worktree-lô>" rev-parse "ticket/<f>/<NN>"`), `<trước-điểm-gộp>` là điểm cắt của nó (dòng cuối reflog như trên). Nhánh ticket đã xoá thì lấy các commit của nhánh lô: thứ tự gộp là thứ tự của `git -C "<worktree-lô>" log --first-parent --format=%H "<đích>..lo/<f>"` từ dòng cuối lên, đối chiếu thông điệp commit của agent với từng ticket.
- Ticket gộp bằng commit gộp (lô cũ): đọc từ `git -C "<worktree-lô>" log --merges --format="%H %P" "<đích>..lo/<f>"`, từ dòng cuối lên; `<điểm-gộp>` là cột đầu, `<trước-điểm-gộp>` là cột thứ hai (cha thứ nhất), và nhánh ticket là cột thứ ba (cha thứ hai); thứ tự gộp là thứ tự các dòng từ cuối lên.

## Chạy tiếp sau mốc nghỉ sạch

Người dùng xoá context theo đề nghị ở mốc nghỉ sạch (mục "Giữ context sạch" của lời chính) rồi gọi lại lệnh chạy lô với cùng thư mục lô: phiên mới KHÔNG dựa vào hội thoại cũ (đã mất) và đọc lại trạng thái từ công cụ, như một lô chạy lại:

- Chạy `bat-dau-phien` ở bước 1 như mọi lần (mốc bắt đầu lô giữ nguyên) và hỏi `frontier "<lô>" --json`, `kiem-ke-tiep "<lô>" --repo "<gốc>" --json`, `giay-chang "<lô>" --ticket <NN> --json` để biết ticket nào đã `dat`, đang chạy, hay chờ lượt kiểm; không đoán từ trí nhớ, không hỏi lại người dùng điều công cụ trả lời được.
- Mốc nghỉ đã ghi nhận bằng `ghi-moc-nghi` ở phiên trước nằm trong tệp mốc của lô nên không bị nhắc lại; hai câu hỏi một lần (bước 2 mục 6) đã có câu trả lời cũng không hỏi lại.
- Agent còn chạy ở phiên trước (chế độ nhắc) hay đã báo xong mà chưa nhận: ticket nào có tệp báo cáo mà chưa nhận thì gọi `nhan-bao-cao` (báo cáo đã nhận từ trước thì lệnh tự báo trùng và bỏ qua), rồi làm tiếp như các mục trên của tệp này.
