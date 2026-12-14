# Kiểm sự kiện, số đo của lượt, lỗi lặp và sổ sự kiện

Tệp này là phần tách của lệnh chạy lô (`commands/begin.md`) và là phần của chính lệnh đó: mọi chỗ nói "bước N", "mục N" hay mục "…" là của lệnh chạy lô, và người điều phối làm đúng theo tệp này như theo lời chính.

## Kiểm sự kiện, số đo của lượt, lỗi lặp và sổ sự kiện

Bốn việc ghi lên đĩa bằng công cụ, mỗi việc đúng một lệnh ở đúng mốc; người điều phối không giữ số hay sự kiện trong đầu và không thêm sự kiện của riêng mình.

### Kiểm sự kiện của ticket trước khi giao

Lệnh nhận ticket (bước 3 mục 3) đã tự kiểm sự kiện của ticket với code ở đầu nhánh lô trước khi tạo worktree; lệch thì nó ghi `can-nguoi`, thoát 3 và không giao (bước 3 mục 3). Lệnh `kiem-su-kien` dưới đây chỉ dùng khi cần kiểm lại tay (vd ticket dở sau khi nhánh lô đã đi tiếp), `--repo` là thư mục lô, vì code của các ticket đã gộp có ở đó còn tệp ticket nằm ở checkout chính:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" kiem-su-kien "<lô>/<tệp>" --repo "<worktree-lô>"
```

- Thoát 0: giao như thường (ticket loại tài liệu in "không cần kiểm" cũng thoát 0).
- Thoát 1: ticket lệch code (có ký hiệu không còn trong tệp, tệp không có, hoặc ticket thiếu mục sự kiện). Xử lý như ticket thiếu hay sai (mục "Lời giao việc do công cụ sinh"): không giao, ghi `can-nguoi` kèm lý do nêu đúng dòng lệch của đầu ra, báo người dùng.
- Thoát 2: tuỳ chọn truyền sai; sửa lệnh, không phải ticket sai.

### Số đo của lượt agent

Mỗi lần agent thực hiện, sửa lại hay review trả về, gọi ĐÚNG MỘT lần (ngay sau `dong-chang` của lượt đó; không gọi lại khi agent gửi lặp báo cáo, vì lệnh cộng dồn các lần gọi như các lượt):

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi-luot "<lô>" --ticket <NN> --goi-cong-cu <số> --token <số> --commit <số> --giay-hook <số> --lan-test <số> --lan-typecheck <số>
```

- `--goi-cong-cu` và `--token`: chép đúng số lượt gọi công cụ và số token trong phần thống kê mà công cụ gọi agent con (hay công cụ nhắn tin, khi tiếp tục agent cũ) trả về cho lượt vừa xong, không làm tròn; thống kê chỉ cho số cộng dồn của agent thì lấy hiệu với số đã ghi cho các lượt trước của agent đó.
- `--commit` và `--giay-hook`: lấy từ báo cáo của agent (mục số lần commit của lượt và thời gian mỗi lần commit): số lần commit, và tổng thời gian các lần commit đổi ra số giây nguyên. Lượt review không có commit nên bỏ hai tuỳ chọn này.
- `--lan-test` và `--lan-typecheck`: số lần agent chạy lệnh test và typecheck trong lượt, lấy từ khoá `testRuns` và `typecheckRuns` của `nhan-bao-cao --json` (từ dòng `Lệnh nặng đã chạy: test <N> lần, typecheck <M> lần` của báo cáo); khoá là `null` (báo cáo thiếu dòng hay sai dạng) thì bỏ tuỳ chọn, không điền 0. Tệp ticket cũ chỉ có bốn số đầu vẫn đọc được, hai số mới là "chưa có".
- Số nào thống kê hay báo cáo không có thì bỏ tuỳ chọn đó, không điền 0 và không đoán; phải còn ít nhất một số.

### Lỗi lặp: ghi dấu và làm theo câu trả lời

Mỗi khi agent báo lỗi hook hay lỗi test (trong báo cáo, hoặc khi gộp bị hook chặn) gọi lệnh đầu; mỗi khi agent gửi lại một báo cáo giống báo cáo đã nhận gọi lệnh sau. Đoạn đầu ra lỗi hay nội dung báo cáo chép nguyên văn, đặt trong dấu nháy đơn (dấu nháy đơn bên trong nối bằng `'\''`; bắt đầu bằng dấu `-` thì viết `--dau=<…>`):

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" phat-hien-ket "<lô>" --ticket <NN> --dau "<đoạn đầu ra lỗi nguyên văn>"
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" phat-hien-ket "<lô>" --ticket <NN> --dang bao-cao --dau "<nội dung báo cáo gửi lại>"
```

Công cụ trả một trong ba câu (dòng `Trả lời: …`). Không câu nào bảo dừng agent, và người điều phối cũng không dừng hay thay agent vì lỗi lặp:

- `tiep-tuc`: không làm gì thêm, agent tiếp tục.
- `nhac`: gửi NGUYÊN VĂN câu ở dòng "Câu nhắc gửi nguyên văn cho agent" cho chính agent đó bằng công cụ nhắn tin, không thêm lời; agent vẫn chạy tiếp.
- `danh-dau`: ghi ticket cần người xem kèm lý do là dấu lỗi lặp (lệnh ghi dưới); agent vẫn chạy tiếp, khi nó báo xong thì xử lý như bình thường (đạt thì ghi `dat` đè lên):

  ```sh
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi "<lô>/<tệp>" --trang-thai can-nguoi --ly-do "<dấu lỗi lặp và ticket cần người xem>"
  ```

### Sổ sự kiện sau khi ticket xong

Sau khi ghi kết quả `dat` hoặc `hong` (bước 5 mục 1, bước 6 mục "Hết lượt"), đọc mục "Điều đã phải tự dò" trong báo cáo cuối của agent thực hiện (`<f>` là tên tính-năng):

- Mỗi điều khác "không có" thêm một lần, chép nguyên văn, chỉ cắt cho vừa một dòng tối đa 200 ký tự, không thêm tên hay lệnh nào ngoài báo cáo (công cụ tự tính xác nhận; đủ hai ticket khác nhau thì sự kiện mới vào lời giao việc):

  ```sh
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" su-kien-them "<lô>" --ticket "<f>/<NN>" --su-kien "<một dòng, tối đa 200 ký tự>"
  ```

- Báo cáo nói một sự kiện đã nạp trong lời giao việc là sai thì gỡ nó, sự kiện chép nguyên văn như trong lời giao việc:

  ```sh
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" su-kien-go "<lô>" --ticket "<f>/<NN>" --su-kien "<sự kiện sai nguyên văn>" --ly-do "<một dòng lý do>"
  ```

Lệnh thoát 2 vì sự kiện quá dài, nhiều dòng hay rỗng thì rút lại cho đúng rồi gọi lại, không bỏ điều đó.

