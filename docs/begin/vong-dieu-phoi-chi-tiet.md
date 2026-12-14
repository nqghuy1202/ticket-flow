# Bước 3: vòng điều phối (chi tiết)

Tệp này là phần tách của lệnh chạy lô (`commands/begin.md`) và là phần của chính lệnh đó: mọi chỗ nói "bước N", "mục N" hay mục "…" là của lệnh chạy lô, và người điều phối làm đúng theo tệp này như theo lời chính.

## Bước 3: vòng điều phối

Lặp tới khi lô xong:

1. Hỏi frontier:

   ```sh
   node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" frontier "<lô>" --json
   ```

   Công cụ đã tính số chỗ: `frontier` chỉ liệt kê tối đa `parallel` của cấu hình trừ số ticket đang chạy (khoá `slots`), nên người điều phối nhận hết ticket trong `frontier` mỗi vòng, không tự đếm chỗ. Công cụ đã tính đụng vùng: ticket khai cùng một vùng chạm với ticket đang chạy, hoặc với ticket đã nhận trước nó trong cùng lượt, không vào `frontier`. Người điều phối chỉ giao ticket có trong `frontier`, không tự tính đụng vùng. Khoá `held` của JSON liệt kê ticket bị giữ vì trùng vùng, mỗi mục kèm `conflicts` (`number` của ticket nó đụng và `areas` là các vùng chung). Mỗi khi `held` có mục và khác lần nêu trước, nêu cho người dùng từng ticket bị giữ và vì sao, dạng "ticket 03 bị giữ vì trùng vùng cấu hình với ticket 01", để họ biết ticket đó chưa chạy vì đụng vùng chứ không phải bị bỏ sót. Ticket bị giữ không hỏng và không bị chặn: không ghi `bi-chan`, không ghi gì vào tệp ticket; nó tự vào `frontier` khi ticket nó đụng không còn chạy.

2. Ticket bị chặn bởi ticket hỏng: với mỗi mục trong `markBlocked`, ghi ngay

   ```sh
   node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi "<lô>/<tệp>" --trang-thai bi-chan --ly-do "<reason>"
   ```

   rồi hỏi frontier lại. Phải ghi `bi-chan` cho mọi mục `markBlocked` TRƯỚC khi tin cờ `done` (cờ `done` không tính các ticket chưa ghi `bi-chan`). Ticket không phụ thuộc ticket hỏng vẫn chạy tiếp bình thường.
3. Có cờ `done` (sau khi đã ghi hết `bi-chan`), không còn agent thực hiện hay sửa lại nào đang chạy, không còn ticket nào chờ nộp, và lượt kiểm đầy đủ cuối cùng xanh (phủ mọi ticket đã gộp, theo lệnh hỏi việc kiểm kế tiếp) cùng review cả lô hay review từng ticket đã đạt (hoặc lô không có lệnh nào để kiểm, bước 1 mục 6): làm vòng tự thử cuối lô (mục "Vòng tự thử cuối lô", đứng giữa bước 7 và bước 8); xong vòng đó (hết lỗi mở, hoặc dừng sớm) mới sang bước 8. Vòng tự thử viết thêm ticket sửa thì quay lại bước này để chạy chúng như mọi ticket. Lô chỉ xong khi lượt kiểm đầy đủ cuối cùng xanh và vòng tự thử đã xong; nhánh lô đang đỏ thì lô chưa xong. Khi cờ `done` lên mà phiên này chưa có lượt kiểm đầy đủ xanh sau ticket gộp cuối, làm phần cuối lô (bước 5 mục 2 đến 6): review cả lô và các lượt kiểm mà `kiem-ke-tiep` còn trả trên nhánh lô (sau bước tài liệu ghép cuối lô nếu có, bước 5 mục 6) rồi mới xét điều kiện trên; đỏ thì hỏi công cụ thủ phạm như bước 5 mục 4. Chạy lại lô đã có ticket `dat` (đã gộp ở phiên trước bị ngắt): lượt kiểm đầy đủ xanh phải là của chính phiên này, vì phiên trước có thể đã bị ngắt giữa lúc gộp và lượt kiểm. Phiên này chưa có lượt kiểm đầy đủ xanh nào thì trước khi coi lô xong, chạy một lượt kiểm đầy đủ trên nhánh lô (bước 5 mục 3), kể cả khi không còn ticket nào để gộp; xanh mới được vào vòng tự thử, đỏ thì hỏi công cụ thủ phạm như bước 5 mục 4 (điểm gộp của ticket đã gộp ở phiên trước đọc như mục "Điểm gộp sau khi bị ngắt" của tệp chạy lại, và lô chưa xong). Lượt này không ghi số đo cho ticket nào. Lô không có lệnh nào để kiểm thì không có lượt.
4. Ticket `dang-chay` còn sót từ lần chạy trước bị ngắt (không có agent nào của phiên này đang làm): làm theo mục "Ticket dang-chay còn sót" của tệp chạy lại sau khi bị ngắt (đã đọc ở mục "Chạy lại lô sau khi bị ngắt") để kiểm nó đã gộp chưa (có thể bị ngắt sau khi gộp mà chưa ghi `dat`) và nhận lại worktree của ticket dở bằng chính lệnh nhận ticket (mục 5; nhận lại ticket đã nhận không tạo gì thêm).
   - Đã gộp: KHÔNG giao lại, KHÔNG ghi `hong`, không chạy lệnh test riêng cho ticket. Ghi `dat` như bước 5 mục 1, với `--sua` bằng số lần trượt đã ghi của ticket trong tệp số đo (đọc bằng `giay-chang`, mục "Bước 6"; ticket chưa có lần trượt nào thì bỏ `--sua`), không có tham số thời gian: số đo là phần đã ghi trong tệp số đo ở phiên trước (chặng dở đã được `bat-dau-phien` đóng), ticket không có sự kiện nào trong tệp thì hiện "chưa có", không bịa; `--review` ghi "đã gộp ở lần chạy trước bị ngắt; không có nhận xét review của lần đó", `--kiem-bang` ghi "đã gộp ở lần chạy trước bị ngắt; chưa rõ review và test liên quan của lần đó; lượt kiểm đầy đủ cuối lô phủ nó", `--model` ghi model không rõ nếu không biết. Ticket chờ lượt kiểm đầy đủ cuối lô cùng mọi ticket đã gộp; lượt đỏ thì truy ticket gây lỗi như bước 5 mục 4.
   - Chưa gộp: nhận lại worktree của ticket dở và giao một agent thực hiện mới làm tiếp (không tính là một lần sửa) bằng lệnh nhận ticket như mục 5; lời giao việc là tệp lệnh đó ghi (`--ra-tep`), giao bằng lời ngắn cố định. Các khoảng đã đo của ticket vẫn còn và cộng dồn.
5. Với ticket trong `frontier` (mỗi vòng nhận hết ticket có trong `frontier`, theo số chỗ công cụ đã tính), trừ khi nhánh lô đang đỏ (lượt kiểm đầy đủ cuối lô đỏ, chưa có lượt xanh sau đó, bước 5 mục 4): khi đó KHÔNG nhận ticket mới, chỉ ticket gây lỗi được sửa lại, và quay lại nhận khi nhánh lô xanh trở lại. Mỗi ticket MỘT lệnh nhận ticket, gõ đủ đường dẫn; lệnh làm hết việc dựng chỗ làm việc của ticket (kiểm sự kiện, tạo worktree `<worktree>` và nhánh `ticket/<f>/<NN>` cắt từ đầu nhánh lô, dựng phụ thuộc, ghi `dang-chay`, mở chặng `thuc-hien`) và ghi lời giao việc dạng `thuc-hien` vào tệp (`--ra-tep`) và in đường dẫn tệp:

   ```sh
   node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" nhan-ticket "<lô>" --ticket <NN> --checkout-chinh "<gốc>" --thu-muc-lo "<worktree-lô>" --ra-tep
   ```

   Người điều phối không tự tạo worktree, không tự `git checkout -b`, không tự ghi `dang-chay`, không tự gọi `kiem-su-kien` hay `mo-chang` cho việc nhận, và không dùng chế độ worktree tự động của agent (nó cắt từ nhánh mặc định của repo). Thư mục lô luôn đứng ở nhánh lô, không agent nào làm việc trong đó.
   1. Thoát 0: lệnh đã ghi lời giao việc vào một tệp và in đường dẫn tệp cùng bốn dòng tóm tắt (mục "Lời giao việc do công cụ sinh"). Gọi agent `ticket-flow:implementer` chạy NỀN, trong `<worktree>` của ticket, bằng đúng lời ngắn cố định chỉ gồm đường dẫn tệp lời giao và câu bảo đọc tệp đó rồi làm theo; không chép nội dung lời giao vào lời gọi. Rồi nhận ticket kế trong `frontier` ngay, không đợi agent này.
   2. Thoát 3: ticket lệch code (sự kiện đã kiểm hay kế hoạch thực hiện của ticket không khớp code ở đầu nhánh lô), công cụ đã ghi `can-nguoi` kèm dòng lệch, không tạo gì, không mở chặng. Kế hoạch lệch code thì ticket thành cần người như ca sự kiện lệch. Không giao; xử lý như ticket sai (mục "Lời giao việc do công cụ sinh"): báo chủ dự án đúng các dòng lệch, không tự sửa kế hoạch và không tự sửa ticket. Thoát 1: ticket không nhận được (trạng thái không cho nhận, nhánh lô không có, dựng phụ thuộc lỗi): nêu đầu ra cho người dùng, không giao. Thoát 2: tuỳ chọn truyền sai, sửa lệnh.
6. Ticket hỏng hoặc dừng vì ticket thiếu hay sai (`can-nguoi`): GIỮ worktree và nhánh ticket để xem lại (việc chưa commit của agent nằm trong worktree của ticket, không cần cất); không nhận ticket nào thay chỗ trong lúc nhánh lô đỏ. Thư mục lô vẫn ở nhánh lô và sạch.
7. Trong lúc có agent đang chạy, chạy vòng kiểm treo theo chu kỳ bằng ngưỡng im lặng (mục "Vòng kiểm treo"): hỏi công cụ đọc lô agent nào cần hỏi lại rồi gửi agent đó một tin hỏi tình trạng, không dừng và không thay agent. Người dùng bảo tạm dừng hay cho chạy tiếp thì xử lý như mục "Tạm dừng theo yêu cầu".

