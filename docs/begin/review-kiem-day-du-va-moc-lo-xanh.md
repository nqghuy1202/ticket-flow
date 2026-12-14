# Bước 5: ghi đạt, review, kiểm đầy đủ và mốc lô xanh (chi tiết)

Tệp này là phần tách của lệnh chạy lô (`commands/begin.md`) và là phần của chính lệnh đó: mọi chỗ nói "bước N", "mục N" hay mục "…" là của lệnh chạy lô, và người điều phối làm đúng theo tệp này như theo lời chính.

## Bước 5: ghi đạt, review, lượt kiểm đầy đủ cuối lô và mốc lô xanh

1. Ghi kết quả đạt ngay khi `nop-ticket` trả `da-gop` (để ticket phụ thuộc chạy tiếp). Nhớ điểm gộp: `<điểm-gộp>` là điểm gộp in ở đầu ra của lệnh nộp (giữ theo thứ tự gộp, dùng ở mục 4), và `<trước-điểm-gộp>` là điểm gộp của ticket gộp ngay trước (hoặc đầu nhánh đích nếu là ticket đầu); nhánh ticket còn thì điểm cắt của nó cũng là `<trước-điểm-gộp>`: `git -C "<worktree-lô>" reflog show --format=%H "ticket/<f>/<NN>"`, dòng cuối. Mất khi bị ngắt thì đọc lại từ git theo mục "Điểm gộp sau khi bị ngắt" của tệp chạy lại sau khi bị ngắt. Lệnh nộp ticket đã ghi chặng `gop`; gọi lệnh mốc gộp ticket cuối của lô (`gop-cuoi`, mục "Số đo của lô, chờ, tạm dừng và phát hiện treo"). Tích mọi tiêu chí. `--review`: lô review từng ticket thì ghi kết luận review đạt và "Ghi chú không chặn" của nó (ghi `dat` sau khi review đạt, mục 2); lô review cả lô thì ghi "review cả lô chạy cùng lượt kiểm đầy đủ cuối lô; chưa có kết luận lúc ghi" và cập nhật khi có kết luận. `--kiem-bang` nói ticket được kiểm bằng gì, một dòng gồm: review độc lập hoặc review cả lô; test liên quan agent đã chạy (rút từ dòng `Test đã chạy` trong báo cáo của nó); khi repo có hook chạy lệnh test (`repo.commitHook` bật và `repo.hookChecks` có lệnh test) thì thêm rằng commit của agent thành công qua hook; cuối cùng là "lượt kiểm đầy đủ sau gộp sẽ phủ ticket này theo thời điểm của cấu hình", không nói nó đã chạy; lô không có lệnh kiểm nào thì không nhắc lượt kiểm.

   ```sh
   node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi "<lô>/<tệp>" --trang-thai dat --sua <số lần đã sửa> --test "<test liên quan agent đã chạy: kết quả>" --kiem-bang "<được kiểm bằng gì>" --review "<kết luận review hoặc lời ghi ở trên>" --model "thực hiện <model>; review <model>" --nhanh "ticket/<f>/<NN> → lo/<f>" --tich-het
   ```

   `<số lần đã sửa>` là số lần trượt đã ghi của ticket (mục "Bước 6"). Số giây các chặng, thời gian chờ, tạm dừng, sự cố treo, gián đoạn và các lần trượt kèm lý do do công cụ tự lấy từ tệp số đo; không truyền gì thêm. Dòng "vượt mục tiêu" do công cụ tự ghi. Ghi `dat` xong thì đưa điều đã phải tự dò của báo cáo vào sổ sự kiện (mục "Kiểm sự kiện, số đo của lượt, lỗi lặp và sổ sự kiện").
2. Review: hỏi công cụ lô này review theo cách nào, MỘT lần khi bắt đầu lô (bước 1 mục 5) và dùng câu trả lời cho cả lô: `cach-review` trả `mode` là `ca-lo` hay `tung-ticket`, người điều phối không tự đếm ticket hay so ngưỡng.

   ```sh
   node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" cach-review "<lô>" --json
   ```

   - `ca-lo` (review cả lô): ticket nộp xong gộp ngay không chờ review; khi mọi ticket đã gộp (cờ `done`, tài liệu ghép cuối lô nếu có đã làm xong, mục 6), giao MỘT agent `ticket-flow:reviewer` chạy nền review cả lô bằng lời giao `giao-viec-lo` (mục "Lời giao việc do công cụ sinh"), CÙNG LÚC với lượt kiểm khi mọi ticket đã gộp (mục 3): bọc lượt review bằng `bat-dau-review-lo` và `ket-thuc-review-lo`. Agent review cả lô chỉ đọc diff và code, không chạy test trong thư mục lô. Kết luận ghi số ticket ở mỗi dòng tiêu chí và mỗi dòng lỗi phải sửa: người điều phối ghi mỗi lỗi cho ĐÚNG ticket mang số đó (`ghi-truot` loại `review`, lý do là dòng lỗi nguyên văn), rồi giao lại cho agent của ticket đó trong `<worktree>` của nó (bước 6); không giao ticket khác. Sau khi các bản sửa gộp lại, chỉ review lại PHẦN SỬA (diff của các commit sửa, nhờ chính agent review cũ kiểm đúng các ca nó đã dùng) và chạy lại lượt kiểm đầy đủ; không review lại cả lô.
   - `tung-ticket` (review từng ticket): agent báo xong thì nộp kiểm bằng `nop-ticket --chi-kiem` (bước 4), rồi giao agent `ticket-flow:reviewer` chạy NỀN review ticket đó bằng lời giao `review` do công cụ sinh, trong `<worktree>` của ticket, trong lúc ticket khác vẫn đang làm. Review đạt thì nộp ticket (`nop-ticket` không `--chi-kiem`, bước 4) rồi ghi `dat`; review trượt thì sửa lại (bước 6). Chờ review là khoảng chờ của ticket (`mo-cho` lúc agent báo xong và `dong-cho` ngay trước khi gọi review, không vào chặng `review`); mở chặng `review` bằng `mo-chang` lúc gọi và đóng bằng `dong-chang` lúc nhận kết luận, rồi ghi số đo của lượt review bằng `ghi-luot`. KHÔNG đưa hội thoại hay báo cáo của agent thực hiện, và người điều phối không thêm lời nào ngoài đầu ra.
   - Đầu ra lời giao review đã có sẵn: chỉ đọc; diff BA CHẤM; luật test chứng minh hành vi; quy tắc tài liệu ghép (chế độ cuối lô: tài liệu ghép chưa được cập nhật trên nhánh ticket là đúng thiết kế, người điều phối cập nhật ở cuối lô, không trượt vì lý do đó); cờ giao diện web và Astryx.
   - Quy tắc chạy test của agent review (khớp tệp agent review): Không chạy lại đủ bộ test: lượt kiểm đầy đủ chạy sau khi gộp vào nhánh lô nên agent review không nhận và không chạy lệnh test đầy đủ. Chỉ khi nghi một tiêu chí mới chạy riêng test liên quan tới tiêu chí đó ngay trong thư mục lô được giao (worktree của ticket, đã có thư mục phụ thuộc), không dựng bản xuất tạm và không sao chép thư mục; không sửa tệp để thử ca biên, chỉ thử bằng test hay lệnh có sẵn với đầu vào khác.
   - Agent review ghi kết luận vào tệp báo cáo; người điều phối nhận bằng lệnh nhận báo cáo (bước 4, tóm tắt có dòng kết luận) và chỉ mở phần "Lỗi phải sửa" hay "Ghi chú không chặn" của tệp khi cần.
   - Định dạng kết luận là định dạng DUY NHẤT của agent review (mục "Định dạng trả lời" của tệp agent review), trùng nguyên văn với khối dưới đây; người điều phối đọc kết luận theo đúng khối này:

```text
KẾT LUẬN: ĐẠT | TRƯỢT
Tiêu chí:
- [x|✗] <tiêu chí> — <bằng chứng: tệp/test, ca đã thử>
Đối chiếu sự kiện:
- <con số, tên hay sự kiện trong ticket> — khớp code | lệch — <vị trí>, làm sai tiêu chí <tiêu chí> | lệch — <vị trí>, không ảnh hưởng tiêu chí
- không có lệch (chỉ ghi dòng này khi mọi con số, tên và sự kiện đều khớp code)
Danh mục kiểm:
- Bảo mật / Kiểm quyền: đạt | vi phạm — <vị trí> | không áp dụng — <lý do>
- Bảo mật / Dữ liệu vào: đạt | vi phạm — <vị trí> | không áp dụng — <lý do>
- Bảo mật / Bí mật: đạt | vi phạm — <vị trí> | không áp dụng — <lý do>
- Bảo mật / Chèn lệnh và chèn truy vấn: đạt | vi phạm — <vị trí> | không áp dụng — <lý do>
- Hiệu năng / Truy vấn lặp: đạt | vi phạm — <vị trí> | không áp dụng — <lý do>
- Hiệu năng / Tải thừa dữ liệu: đạt | vi phạm — <vị trí> | không áp dụng — <lý do>
- Hiệu năng / Việc nặng trong vòng lặp: đạt | vi phạm — <vị trí> | không áp dụng — <lý do>
Lỗi phải sửa:
- <lỗi cụ thể, cách tái hiện> (ghi "không có" nếu ĐẠT)
Ghi chú không chặn:
- Ghi chú sửa ngay: <ghi chú trong tệp mà thay đổi của ticket đã chạm> (ghi "không có" nếu không có)
- Ghi chú để sau: <mọi ghi chú khác> (ghi "không có" nếu không có)
```

   Khối `Danh mục kiểm:` luôn có đủ bảy dòng; có dòng `vi phạm` thì kết luận phải là TRƯỢT. Kết luận thiếu tiêu đề hay thiếu dòng danh mục thì nhờ chính agent review (công cụ nhắn tin) trả lại đúng định dạng, không tự đoán ĐẠT hay TRƯỢT.
   - Quyết theo kết luận review:
     - `KẾT LUẬN: ĐẠT`: review từng ticket thì nộp ticket (bước 4 mục 1) rồi ghi `dat` (mục 1); review cả lô thì không còn gì phải sửa, sang mục 5. Đọc mục "Ghi chú không chặn" của kết luận và làm hai việc dưới đây (cả hai không là lần trượt):
       - "Ghi chú sửa ngay" khác "không có": mở chặng sửa ghi chú, gửi lời giao việc dạng sửa ghi chú cho agent thực hiện của ticket (cùng worktree, tiếp tục bằng công cụ nhắn tin), đóng chặng khi agent báo xong, ghi số đo lượt bằng `ghi-luot`, rồi nộp lại bằng `nop-ticket` (bước 4, qua kiểm khi nộp; lô review từng ticket thì `--chi-kiem` rồi gộp như cũ). Chặng mở và đóng bằng `mo-chang` và `dong-chang` với `--chang sua-ghi-chu` (mục "Đo thời gian và loại lý do trượt"). Lời giao việc là NGUYÊN đầu ra của lệnh `giao-viec` dạng `sua-ghi-chu` (mục "Lời giao việc do công cụ sinh"), mỗi ghi chú một tham số `--ghi-chu` chép nguyên văn, không thêm lời nào. KHÔNG gọi lại agent review và KHÔNG ghi lần trượt (`ghi-truot`) cho lượt này; kiểm khi nộp đỏ ở lần nộp lại thì là một lần trượt loại `test` như thường, vào luồng sửa lại (bước 6).
       - Mỗi dòng "Ghi chú để sau" khác "không có": ghi bằng công cụ, mỗi ghi chú một lần gọi (một dòng, tối đa 200 ký tự, nguyên văn); tổng kết lô nêu chúng ở danh sách "Ghi chú đáng thành ticket" (bước 8):

         ```sh
         node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi-chu-sau "<lô>" --ticket <NN> --ghi-chu "<ghi chú để sau, một dòng>"
         ```
     - `TRƯỢT`: trượt loại `review` (bước 6) với "Lỗi phải sửa" (review cả lô: mỗi lỗi cho đúng ticket mang số đó). Mục "Đối chiếu sự kiện" ghi chỗ lệch làm sai tiêu chí vì ticket sai (không phải code sai) thì đó là ticket thiếu hay sai: dừng ticket theo mục "Lời giao việc do công cụ sinh", không gửi sửa lại.
3. Lượt kiểm đầy đủ: theo thời điểm của cấu hình, vào lúc lệnh hỏi việc kiểm kế tiếp (`kiem-ke-tiep`) trả `kiem-nhom` hay `tim-thu-pham` (mục "Thời điểm lượt kiểm đầy đủ"), trên nhánh lô, trong thư mục lô, qua hàng đợi lệnh nặng của máy, chạy NỀN để người điều phối tiếp tục nhận, nộp và gộp ticket khác (lượt đang chạy thì `kiem-ke-tiep` trả `khong-co-gi`, nên không chạy chồng hai lượt). Gọi `kiem-ke-tiep` sau mỗi lần gộp xong và sau mỗi lượt kiểm kết thúc, rồi làm đúng việc nó trả. Lượt gồm các lệnh của lượt kiểm đầy đủ (`fullCheckCommands` nếu không trống, trống thì `testCommand` rồi lệnh của `repo.hookChecks` không trùng; lệnh trùng chỉ chạy một lần). Mỗi lệnh chạy qua lệnh hàng đợi `xep-hang` (đủ đường dẫn; mọi thứ sau `--` là lệnh nguyên văn, không qua shell), nên cần tách lệnh thành chương trình và tham số, đặt thư mục lô làm thư mục chạy. Vì lệnh chạy trong thư mục lô, `<lô>` sau `--lo` viết bằng đường dẫn TUYỆT ĐỐI (thư mục chứa tệp ticket nằm ở checkout chính); nhờ `--lo`, số giây chờ hàng đợi được ghi vào mốc lô và hiện ở phần tổng hợp:

   ```sh
   cd "<worktree-lô>" && node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" xep-hang --lo "<lô>" --nhat-ky "<lô>/nhat-ky-kiem.log" -- <lệnh> [tham số…]
   ```

   `--nhat-ky` ghi toàn bộ đầu ra của lệnh vào tệp trong thư mục lô (tệp của lượt sau ghi đè tệp của lượt trước): lệnh xanh thì lệnh `xep-hang` chỉ in một dòng, lệnh đỏ thì in tối đa 20 dòng cuối kèm mã thoát và đường dẫn tệp. Quyết định theo dòng in ra; chỉ mở tệp nhật ký khi cần tìm nguyên nhân, và khi mở thì đọc phần cuối hay tìm đúng chỗ lỗi, không đọc cả tệp. Chạy hết rồi nêu lệnh nào đỏ kèm phần lỗi của đầu ra; lệnh phải qua shell (có `&&`, đường ống) thì dùng `sh -c "<lệnh>"` làm lệnh sau `--`. Gọi `bat-dau-kiem` trước khi chạy lượt và `ket-thuc-kiem --ket-qua <xanh|do>` sau khi chạy hết, cả hai kèm `--diem-kiem` (đầu nhánh lô, hay `point` khi tìm thủ phạm) và `--phu` (các ticket ở `tickets` của lệnh hỏi), ghi bắt đầu và kết thúc kèm điểm kiểm và danh sách ticket (mục "Số đo của lô, chờ, tạm dừng và phát hiện treo"); công cụ tự lấy giờ và tính độ dài lượt. Không chạy riêng lệnh test cho từng ticket.
   - Lô review cả lô: giao agent review cả lô CÙNG LÚC với lượt kiểm khi mọi ticket đã gộp (mục 2), không đợi bên nào xong rồi mới chạy bên kia.
   - Xanh và không còn lỗi review: sang mục 5. Lệnh của lượt kiểm đầy đủ trống: không có lượt; ghi rõ "không có lượt kiểm đầy đủ" vào tổng kết cuối lô (bước 8).
   - Lô chỉ xong khi lượt kiểm đầy đủ cuối cùng xanh và phủ mọi ticket đã gộp (bước 3 mục 3).
4. Lượt kiểm đầy đủ đỏ: nhánh lô đỏ cho tới khi một lượt sau đó xanh. Trong lúc đỏ không nhận ticket mới, không gộp thêm ticket nào (trừ bản sửa của ticket gây lỗi, giao lại cho agent của nó trong worktree của nó như bước 6). Người điều phối KHÔNG tự dò thủ phạm bằng tay (không đối chiếu tệp đỏ với từng ticket, không tự lặp qua các điểm gộp): hỏi công cụ bằng `kiem-ke-tiep` (mục "Thời điểm lượt kiểm đầy đủ") và làm đúng câu trả lời:
   1. `tim-thu-pham`: kiểm đúng điểm gộp `point` công cụ nêu (qua `xep-hang`, có `bat-dau-kiem` và `ket-thuc-kiem` kèm điểm kiểm và danh sách ticket), ghi kết quả, rồi hỏi lại; lặp cho tới khi công cụ trả `da-co-thu-pham`. Luôn quay về nhánh lô sau khi kiểm một điểm gộp (`git -C "<worktree-lô>" checkout "lo/<f>"`).
   2. `da-co-thu-pham` với `culprit` là số ticket: ticket đó là thủ phạm (`reason` nêu nó). Không đoán ticket khác.
   3. `da-co-thu-pham` với `culprit` là `null` ("không tìm ra thủ phạm trong nhóm"): chạy bộ kiểm ở ĐẦU NHÁNH ĐÍCH để tách lỗi có sẵn, như hiện nay. Trong thư mục lô (không checkout nhánh đích, không đổi nhánh đích; chỉ đọc mã commit đầu nhánh đích rồi tách HEAD của thư mục lô ra đúng commit đó): `git -C "<worktree-lô>" rev-parse "<đích>"` cho `<đầu-đích>`, rồi `git -C "<worktree-lô>" checkout --detach "<đầu-đích>"`, chạy các lệnh của lượt kiểm (qua `xep-hang`, có `bat-dau-kiem` và `ket-thuc-kiem`), rồi luôn quay về nhánh lô bằng `git -C "<worktree-lô>" checkout "lo/<f>"`. Đỏ ở đầu nhánh đích thì lỗi có sẵn, không do lô: không có ticket sửa cho nó, nêu cho người dùng quyết (nhánh lô vẫn đỏ vì lỗi đó; lô chưa xong). Xanh ở đầu nhánh đích mà lô đỏ thì lỗi do lô: dừng lô và báo người dùng, không đoán ticket.

   Ticket gây lỗi vào luồng sửa lại (bước 6) với loại trượt `kiem-dot-gop`; số lần sửa tăng như mọi lần trượt. Vì kết quả `dat` đã ghi không còn đúng, ghi lại `--trang-thai dang-chay --nhanh "ticket/<f>/<NN>"` trước khi gửi lý do. Khi ticket sửa xong và qua nộp (bước 4), gộp lại nó rồi hỏi lại việc kiểm kế tiếp và chạy lượt kiểm đó; các ticket gộp sau điểm gây lỗi được kiểm lại ở lượt đó, và chỉ review lại phần sửa (mục 2).
5. Mốc lô xanh: chỉ ghi khi công cụ chấp nhận. Khi lượt kiểm đầy đủ cuối xanh VÀ review đã đạt (review cả lô hết lỗi hay review mọi ticket đạt; lô không có lệnh kiểm thì chỉ cần review đạt), gọi `lo-xanh` (mục "Mốc của lô và thời gian lượt kiểm đầy đủ"), một lần. Công cụ từ chối (còn ticket đã gộp chưa nằm trong lượt kiểm xanh nào, hay lượt gần nhất đỏ) thì không ghi mốc: chạy lượt kiểm cho các ticket còn thiếu mà lỗi từ chối nêu (hỏi `kiem-ke-tiep`, bước 5 mục 3) rồi gọi lại. Trạng thái cuối của nhánh lô đã được lượt kiểm xanh phủ thì không chạy thêm lượt cuối lô. Lỗi review hay lượt đỏ còn mở thì chưa ghi mốc. Mốc này chốt tổng thời gian lô, được so với đích ở tổng kết (bước 8).
6. Cập nhật tài liệu ghép cuối lô: khi `repo.docCoupling` bật và `repo.docUpdateTiming` là `cuoi-lo` (chế độ `cung-commit` không có bước này), đọc `${CLAUDE_PLUGIN_ROOT}/docs/begin/tai-lieu-ghep-cuoi-lo.md` (mục "Cập nhật tài liệu ghép cuối lô") trước khi làm tiếp và làm đúng như tệp đó nói. Bước này làm sau khi MỌI ticket đã gộp và TRƯỚC lượt kiểm đầy đủ cuối cùng.
7. Dọn nhánh và worktree của ticket khi lượt kiểm đầy đủ phủ ticket xanh (hoặc lô không có lượt kiểm và review đã đạt), TRONG thư mục lô: gỡ worktree riêng của ticket rồi xoá nhánh: `git -C "<worktree-lô>" worktree remove "<worktree>"` (không `--force`) rồi `git -C "<worktree-lô>" branch -d "ticket/<f>/<NN>"`. Chưa dọn trước đó vì ticket bị chỉ ra gây lỗi còn cần nhánh và worktree để sửa. Nhánh ticket gộp vào `lo/<f>`, không vào nhánh đang đứng ở checkout chính, nên xoá nhánh từ checkout chính sẽ bị git từ chối là "chưa gộp"; chạy trong thư mục lô (đang đứng ở `lo/<f>`) thì `-d` kiểm đúng nhánh lô. Không dùng `-D`. Quay lại bước 3.

