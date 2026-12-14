# Lời giao việc do công cụ sinh

Tệp này là phần tách của lệnh chạy lô (`commands/begin.md`) và là phần của chính lệnh đó: mọi chỗ nói "bước N", "mục N" hay mục "…" là của lệnh chạy lô, và người điều phối làm đúng theo tệp này như theo lời chính.

## Lời giao việc do công cụ sinh

Người điều phối KHÔNG tự soạn lời giao việc. Ở các chỗ giao việc (thực hiện: đầu ra của lệnh nhận ticket, bước 3 mục 5; review từng ticket: bước 5 mục 2; review cả lô: bước 5 mục 2; sửa lại: bước 6 mục 2; sửa ghi chú: bước 5 mục 2) gọi lệnh con sinh lời giao với tuỳ chọn `--ra-tep`: công cụ ghi NGUYÊN lời giao vào một tệp trong thư mục lô và chỉ in đường dẫn tệp cùng bốn dòng tóm tắt. Người điều phối không đọc tệp đó và không chép nội dung lời giao vào lời gọi agent: gọi agent bằng MỘT lời ngắn cố định, chỉ gồm đường dẫn tệp lời giao vừa in và câu bảo đọc tệp đó rồi làm theo, đúng mẫu `Đọc tệp lời giao <đường dẫn tệp lời giao> rồi làm đúng theo nội dung trong đó.` (không thêm, không sửa, không bớt chữ nào, không diễn đạt lại). Công cụ chỉ đọc tệp ticket, cấu hình và bản đồ (không gọi git, không xem đồng hồ); đầu ra gồm nguyên văn tệp ticket, đường dẫn tuyệt đối của tệp ticket, spec, thư mục lô và hai nhánh, cấu hình liên quan (lệnh test, ngôn ngữ, hook commit và lệnh kiểm của hook, cách tìm tài liệu ghép và chế độ sửa tài liệu ghép, cờ Astryx, cờ giao diện web kèm đường dẫn bộ quy tắc giao diện), phần trích bản đồ theo vùng chạm của ticket và chỉ dẫn cố định của từng dạng.

Sáu lệnh, mỗi dạng một lệnh (`<lô>/<tệp>` là đường dẫn tệp ticket; đầu ra là đường dẫn tệp lời giao và bốn dòng tóm tắt, thoát 0 mới gọi agent):

- Dạng `thuc-hien`, cho agent thực hiện: lệnh nhận ticket với `--ra-tep` (bước 3 mục 5) đã ghi đúng lời này nên dùng đường dẫn nó in; lệnh dưới chỉ dùng để ghi lại khi cần giao lại cho agent đã nhận ticket (`<worktree>` là worktree của ticket):

  ```sh
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" giao-viec "<lô>/<tệp>" --dang thuc-hien --worktree "<worktree>" --nhanh-lo "lo/<f>" --nhanh-ticket "ticket/<f>/<NN>" --ra-tep
  ```

- Dạng review cả lô, cho agent review (bước 5 mục 2, khi `cach-review` trả `ca-lo`): lời giao review MỌI ticket của lô trong một lượt, bằng diff ba chấm giữa nhánh đích và nhánh lô, ghi số ticket ở mỗi dòng tiêu chí và mỗi dòng lỗi phải sửa, và dặn không chạy test trong thư mục lô (lượt kiểm đầy đủ đang chạy ở đó). `<worktree-lô>` là thư mục lô; dạng này không nhận lý do trượt hay phần trích thêm:

  ```sh
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" giao-viec-lo "<lô>" --worktree "<worktree-lô>" --nhanh-lo "lo/<f>" --nhanh-dich "<đích>" --ra-tep
  ```

- Dạng `review`, cho agent review từng ticket (bước 5 mục 2, khi `cach-review` trả `tung-ticket`). Dạng này chỉ nhận worktree của ticket và hai nhánh: không có chỗ nào để đưa hội thoại hay báo cáo của agent thực hiện vào, và đầu ra bỏ mục `## Kết quả` của tệp ticket:

  ```sh
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" giao-viec "<lô>/<tệp>" --dang review --worktree "<worktree>" --nhanh-lo "lo/<f>" --nhanh-ticket "ticket/<f>/<NN>" --ra-tep
  ```

- Dạng `review-lai`, cho lượt review lại sau một lượt sửa lại (bước 5 mục 2 và bước 6 mục 3): cùng chỗ nhận như dạng `review`, thêm `--ly-do-truot` bắt buộc là lý do trượt của lượt trước nguyên văn, để agent review chỉ soát lỗi cũ đã hết chưa và lần sửa có làm hỏng thêm không, không review lại từ đầu:

  ```sh
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" giao-viec "<lô>/<tệp>" --dang review-lai --worktree "<worktree>" --nhanh-lo "lo/<f>" --nhanh-ticket "ticket/<f>/<NN>" --ly-do-truot "<lý-do-trượt>" --ra-tep
  ```

- Dạng `sua-lai`, cho lượt sửa lại trong worktree của ticket (bước 6 mục 2). `--ly-do-truot` bắt buộc, đưa lý do trượt NGUYÊN VĂN (lý do nhiều dòng hay có dấu nháy thì đặt trong dấu nháy đơn, dấu nháy đơn bên trong nối bằng `'\''`, để shell không đổi ký tự nào):

  ```sh
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" giao-viec "<lô>/<tệp>" --dang sua-lai --worktree "<worktree>" --nhanh-lo "lo/<f>" --nhanh-ticket "ticket/<f>/<NN>" --ly-do-truot "<lý-do-trượt>" --ra-tep
  ```

- Dạng `sua-ghi-chu`, cho lượt sửa các "Ghi chú sửa ngay" sau khi review đạt (bước 5 mục 2), trong worktree của ticket. `--ghi-chu` bắt buộc, lặp được, mỗi ghi chú một tham số chép NGUYÊN VĂN từ kết luận review (ghi chú bắt đầu bằng `-` thì viết `--ghi-chu=<ghi chú>`); lời giao việc dặn sửa đúng các ghi chú đó, tạo một commit mới và chạy lại test liên quan:

  ```sh
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" giao-viec "<lô>/<tệp>" --dang sua-ghi-chu --worktree "<worktree>" --nhanh-lo "lo/<f>" --nhanh-ticket "ticket/<f>/<NN>" --ghi-chu "<ghi chú sửa ngay>" --ra-tep
  ```

Tham số thêm, chỉ cho dạng `thuc-hien` và `sua-lai` (dạng `review` không nhận cả ba):

- `--trich-them "<phần-trích>"`: tham số DUY NHẤT để đưa phần trích bản đồ riêng của repo vào (xem luật dưới).
- Không truyền `--ban-do` và `--repo`: công cụ tự lấy bản đồ hiện hành (`ban-do-cap-nhat.md` cạnh thư mục lô nếu có, không thì `repo.systemMap`; bước 2 mục 5) và cấu hình của repo chứa tệp ticket. Bản đồ do gói lập thì công cụ tự trích theo vùng ticket khai (dòng `**Vùng chạm:**` của tệp ticket), nêu rõ vùng chưa có trong bản đồ và khi ticket không khai vùng hay repo không có bản đồ thì tự ghi "không có phần trích bản đồ" kèm lý do.

Luật cho người điều phối:

- Không thêm sự kiện về code vào lời giao việc: không con số, tên (tệp, hàm, lệnh, trường, nhánh), hiện trạng, hành vi hay thứ tự nào ngoài tệp ticket và đầu ra của công cụ. Mọi sự kiện về code nằm trong tệp ticket. Người điều phối không viết thêm câu nào vào tệp lời giao, và lời gọi agent chỉ có câu cố định nêu ở đầu mục này; mở tệp lời giao chỉ khi cần tìm lỗi của chính lời giao.
- Phần trích bản đồ riêng của repo (bản đồ không do gói lập, bước 2 mục 5) chỉ đi qua `--trich-them`: chép NGUYÊN VĂN đoạn liên quan tới vùng ticket khai, không diễn đạt lại, không thêm; công cụ đặt nó trong khối "Phần người điều phối thêm (không do công cụ sinh từ ticket)". Không có chỗ nào khác để thêm phần trích. Bản đồ do gói lập thì không dùng `--trich-them`.
- Thấy ticket thiếu hay sai thì DỪNG ticket đó và báo người dùng; KHÔNG vá bằng lời giao việc. Ticket thiếu hay sai là một trong: lệnh `giao-viec` thoát khác 0 vì chính tệp ticket (không đọc được, thiếu thông tin cần); ticket có con số, tên hay sự kiện lệch với code thật mà người điều phối thấy; lệnh nhận ticket thoát 3 hay lệnh `kiem-su-kien` thoát 1; agent thực hiện báo ticket lệch code làm một tiêu chí không thể đáp ứng; mục "Đối chiếu sự kiện" của kết luận review ghi lệch làm sai tiêu chí (lỗi nằm ở ticket, gửi sửa lại code không giúp gì). Lệnh thoát khác 0 vì tuỳ chọn người điều phối truyền sai thì sửa lệnh, không phải ticket sai. Cách xử lý: không giao agent và không giao lượt kế tiếp, ghi ticket cần người quyết kèm lý do nêu đúng tệp, tiêu chí và điều lệch, giữ worktree và nhánh ticket nếu đã có (bước 3 mục 6), rồi nói với người dùng ticket nào sai ở đâu và họ cần sửa tệp ticket VÀ đổi dòng `**Status:**` về `ready-for-agent` (ticket đang `can-nguoi` không bao giờ vào frontier, nên chỉ sửa nội dung thì chạy lại lô vẫn bỏ qua nó và lô báo xong), rồi mới chạy lại lô (nhánh và worktree ticket còn thì lệnh nhận ticket dùng lại, không cắt lại). Ticket phụ thuộc vào nó chờ, không ghi `bi-chan`; ticket khác chạy tiếp:

  ```sh
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi "<lô>/<tệp>" --trang-thai can-nguoi --ly-do "<ticket thiếu hay sai ở đâu>"
  ```

- Báo cáo của agent thực hiện có dòng `Test đã chạy: …`; người điều phối dùng dòng đó để ghi ticket được kiểm bằng gì (bước 5 mục 1).
- Lệnh test in sẵn và lời dặn lệnh nặng (công cụ ghi vào đầu ra): khi cấu hình có `submitTestCommand` và ticket kê tệp test (kế hoạch và các dòng "phải giữ"), lời giao việc thực hiện, sửa lại và sửa ghi chú in sẵn một dòng lệnh gồm lệnh đó kèm các tệp test của ticket và dặn chỉ chạy lệnh đó cho việc test; thiếu lệnh hay ticket không kê tệp test thì giữ lời dặn chọn test theo bản đồ. Lời giao review, review lại và review cả lô dặn không chạy lint, typecheck và lệnh test đầy đủ (chỉ review từng ticket và review lại được chạy riêng tệp test để chứng minh một phát hiện). Khi hook nặng (`repo.commitHook` bật, `repo.hookChecks` không trống, `repo.lightCommitGate` tắt), lời giao việc thực hiện, sửa lại và sửa ghi chú thêm lời dặn gom mọi thay đổi, kể cả tài liệu ghép ticket đã kê, trước lần commit đầu và sửa hết các lỗi hook nêu rồi mới commit lại; cờ nhẹ bật hay hook không có lệnh nặng thì không có lời dặn này.
- Hai chế độ sửa tài liệu ghép (công cụ ghi lời dặn của chế độ đang bật vào đầu ra): khi `repo.docCoupling` bật và `repo.docUpdateTiming` là `cung-commit` (mặc định; cách làm hiện tại giữ nguyên) thì lời giao việc dặn với mỗi tệp code đã sửa, tìm tài liệu ghép với tệp đó và cập nhật trong cùng commit. Khi `repo.docUpdateTiming` là `cuoi-lo`, lời giao việc dặn agent KHÔNG sửa tài liệu ghép (lời dặn này thay dòng "cập nhật tài liệu cùng commit" trong tệp agent, vì repo gom việc đó về một bước cuối lô do người điều phối làm, bước 5 mục 6) và báo cáo có mục riêng `Tài liệu cần cập nhật: …`; `repo.docCoupling` tắt thì không có mục này.

