# Số đo, mốc và thời gian chờ của lô

Tệp này là phần tách của lệnh chạy lô (`commands/begin.md`) và là phần của chính lệnh đó: mọi chỗ nói "bước N", "mục N" hay mục "…" là của lệnh chạy lô, và người điều phối làm đúng theo tệp này như theo lời chính.

## Đo thời gian và loại lý do trượt

Mỗi ticket ghi số đo để `/ticket-flow:review` so với mục tiêu thời gian của ticket (`ticketTargetSeconds`, mặc định 180 giây, con số này gồm cả thực hiện và review) và so tổng thời gian lô với đích của lô (`batchTargetSeconds`, mặc định 600 giây). Mốc nằm trên đĩa: công cụ đọc lô tự lấy giờ và ghi vào tệp số đo `so-do-lo.json` cạnh các tệp ticket (không phải tệp ticket) khi được gọi. Người điều phối không xem đồng hồ, không giữ bảng ghi chú thời gian hay danh sách lý do trượt trong đầu, và không truyền số giây hay loại trượt ở lần ghi kết quả; ở mỗi mốc chỉ gọi đúng MỘT lệnh (`<NN>` là số ticket, `<lô>` là thư mục lô):

- Chặng của ticket: mở bằng `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" mo-chang "<lô>" --ticket <NN> --chang <chặng>` và đóng bằng `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" dong-chang "<lô>" --ticket <NN> --chang <chặng>`. Năm chặng:
  - `thuc-hien`: từ lúc giao agent thực hiện lần đầu tới lúc nó báo xong.
  - `review`: mọi lần review, từ lúc gọi agent review tới lúc nhận kết luận.
  - `gop`: mọi lần gộp vào nhánh lô, kể cả huỷ gộp và quay nhánh lô về đầu cũ.
  - `sua-lai`: mọi lần sửa lại, từ lúc gửi lý do trượt cho agent tới lúc nó báo xong.
  - `sua-ghi-chu`: mọi lần sửa ghi chú sau review đạt (mục "Ghi chú sửa ngay" của kết luận review, bước 5 mục 2), từ lúc gửi lời giao việc dạng sửa ghi chú tới lúc agent báo xong. Đây không phải lần trượt nên không tính vào số lần sửa.
  - Một chặng mở rồi đóng nhiều lần (làm lại, sửa nhiều lượt) thì công cụ tự cộng dồn. Công cụ từ chối đóng chặng chưa mở, mở chặng đang mở hay ticket không có trong lô: đọc lời báo rồi sửa lệnh, không bỏ qua.
  - Chặng test không có mốc: người điều phối không chạy lệnh test riêng cho từng ticket ở cổng kiểm, nên công cụ ghi 0. Thời gian lượt kiểm đầy đủ cuối lô (bước 5 mục 3), lượt review cả lô (bước 5 mục 2) và các lần chạy lại để truy ticket gây lỗi (bước 5 mục 4) KHÔNG chia vào ticket nào: ghi riêng ở mức lô (mục "Mốc của lô và thời gian lượt kiểm đầy đủ" bên dưới).
  - Lệnh nộp ticket (bước 4) tự đóng chặng thực hiện hay sửa lại đang mở và tự ghi chặng `gop`; người điều phối không gọi `dong-chang` hay `mo-chang` cho hai việc đó.
  - `mo-chang --chang review` tự đóng, tại cùng giờ, mọi chặng thực hiện, sửa lại hay sửa ghi chú đang mở của CHÍNH ticket đó rồi mới mở review (đầu ra nêu chặng vừa đóng; chặng của ticket khác không bị đụng), nên không gọi `dong-chang` trước. Các chặng khác mở như cũ.
  - Lần mở chặng đầu tiên sau một mốc lô xanh (`mo-chang` hay `nhan-ticket`) tự ghi một khoảng nghỉ sau xanh vào tệp mốc; khoảng đó bị trừ khỏi tổng thời gian lô, nên lô mở lại để chạy ticket sửa không bị tính cả thời gian đứng chờ người.
- Lần trượt: NGAY khi một ticket trượt (trước khi gửi sửa lại, bước 6), ghi loại và MỘT dòng lý do tóm tắt, mỗi lần trượt một lần gọi (cùng loại lặp thì gọi lặp):

  ```sh
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi-truot "<lô>" --ticket <NN> --loai <loại> --ly-do "<lý do một dòng, tối đa 200 ký tự>"
  ```

  Lý do là bản tóm tắt để người dùng đọc nhanh sau lô: không rỗng, không xuống dòng, không quá 200 ký tự, giữ nguyên chữ của lỗi, không thêm nhận định. Lý do nguyên văn nhiều dòng vẫn đi vào lời giao việc sửa lại như cũ (`--ly-do-truot`, bước 6 mục 2). Lý do bắt đầu bằng dấu `-` thì viết `--ly-do=<lý do>`. Ghi ngay lúc trượt để lý do không mất nếu lô bị ngắt trước khi ticket xong. Loại:
  - thiếu commit hoặc còn thay đổi chưa commit: `thieu-commit`;
  - test đỏ phát hiện ngoài lượt kiểm đầy đủ sau gộp (kiểm khi nộp đỏ, hoặc agent báo test liên quan đỏ khi nộp việc): `test`;
  - review `TRƯỢT`: `review`;
  - xung đột khi gộp: `xung-dot`;
  - gộp bị hook chặn: `hook`;
  - lượt kiểm đầy đủ sau gộp đỏ và công cụ chỉ ra ticket này là thủ phạm (kiểm đợt gộp): `kiem-dot-gop`.
  - Lệnh nộp ticket tự ghi các lần trượt `thieu-commit`, `xung-dot`, `hook` của chính nó và lần trượt loại `test` khi kết quả kiểm khi nộp đỏ (bước 4); người điều phối không ghi lặp các loại đó.
- `--kiem-bang`: MỘT dòng nói ticket được kiểm bằng gì (review độc lập, test liên quan agent đã chạy theo dòng `Test đã chạy`, hook commit nếu có, review độc lập hoặc review cả lô, và lượt kiểm đầy đủ sau gộp sẽ phủ ticket; xem bước 5 mục 1). Lần ghi `dat` và `hong` truyền nó.
- Ghi kết quả đạt hoặc hỏng (`ghi`, bước 5 mục 1 và bước 6) KHÔNG còn tham số thời gian và danh sách loại trượt: công cụ tự lấy số giây các chặng, thời gian chờ, tạm dừng, sự cố treo, gián đoạn và các lần trượt kèm lý do từ tệp số đo. `--sua` là số lần sửa đã dùng và phải khớp số lần trượt đã ghi (mục "Bước 6"); lệch thì công cụ từ chối và nêu hai con số. Ticket còn chặng hay khoảng chờ đang mở thì công cụ từ chối ghi: đóng chúng trước. Ticket không có sự kiện nào trong tệp số đo vẫn ghi được, số đo hiện "chưa có". Lần ghi `dang-chay`, `bi-chan` và `can-nguoi` không cần số đo.

## Số đo của lô, chờ, tạm dừng và phát hiện treo

Ngoài các chặng, công cụ đọc lô ghi thêm số đo của cả lô (mốc và lượt kiểm đầy đủ, không thuộc ticket nào) và, cho từng ticket, thời gian chờ, thời gian tạm dừng, sự cố treo, gián đoạn và danh sách tài liệu cần cập nhật. Thời gian chờ, thời gian tạm dừng và sự cố treo ghi RIÊNG, KHÔNG cộng vào thời gian làm (tổng các chặng) và không nằm trong chặng nào: mỗi giây chỉ được tính vào một loại, nên khi một khoảng như vậy bắt đầu lúc một chặng đang mở thì đóng chặng đó trước (`dong-chang`) rồi mở lại (`mo-chang`) khi khoảng đó xong.

**Không agent nào bị dừng vì vượt mục tiêu.** Mục tiêu thời gian của ticket (`ticketTargetSeconds`, mặc định 180 giây, gồm cả thực hiện và review) chỉ để soi: dòng "vượt mục tiêu" do `tf-lo ghi` tự ghi vào mục kết quả khi tổng làm lớn hơn mục tiêu, kèm chặng dài nhất. Người điều phối không tự tính và không tự ghi dòng đó, và không dừng, không hối, không thay agent vì vượt mục tiêu.

### Mốc của lô và thời gian lượt kiểm đầy đủ

Ba việc, đều bằng công cụ đọc lô (mốc lô nằm ở `moc-lo.json` cạnh các tệp ticket, không phải tệp ticket; công cụ tự lấy giờ):

- Bắt đầu phiên và mốc bắt đầu lô: gọi ở cuối bước 1 (mục 7), sau khi nhắc giữ máy thức, ở MỌI lần chạy lệnh này:

  ```sh
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" bat-dau-phien "<lô>" --repo "<gốc>" --json
  ```

  Lần đầu chạy lô thì lệnh ghi mốc bắt đầu lô; chạy lại sau khi bị ngắt mà đã có mốc bắt đầu thì GIỮ mốc cũ, không ghi lại, và đóng các chặng dở rồi ghi gián đoạn (mục "Chạy lại lô sau khi bị ngắt"); nói ở tổng kết rằng tổng thời gian lô tính từ lần bắt đầu đầu tiên nên gồm cả khoảng lô bị ngắt. Khi chạy tiếp một lô (không phải lần đầu), đầu ra JSON có khoá `staleLot`: `behind` là số commit nhánh lô đang sau nhánh đích và `ask` là cờ cần hỏi; người điều phối giữ khoá này cho câu hỏi ở bước 2 mục 6, không tự đếm commit. `computed` là `false` (kèm `reason`) thì không có số, không có cờ: nói một dòng rồi chạy tiếp, không đoán.
- Mốc gộp ticket cuối: mỗi lần một ticket gộp vào nhánh lô xong (lệnh nộp ticket trả `da-gop`, bước 4; kể cả bản sửa gộp lại), gọi lại; mỗi lần thay mốc cũ nên khi hết ticket mốc là của ticket gộp cuối:

  ```sh
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" gop-cuoi "<lô>"
  ```

- Mốc lô xanh: chỉ ghi khi công cụ chấp nhận (bước 5 mục 5): công cụ từ chối khi còn ticket đã gộp chưa nằm trong lượt kiểm xanh nào hay lượt gần nhất đỏ; gọi lại thì mốc sau thay mốc trước. Tổng thời gian lô tính tới mốc này và so với đích:

  ```sh
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" lo-xanh "<lô>"
  ```

- Thời gian lượt review cả lô (chỉ khi lô review cả lô, bước 5 mục 2): quanh mỗi lượt gọi lệnh đầu trước khi giao và lệnh sau khi nhận kết luận; công cụ tính độ dài lượt, ở mức lô, không vào ticket nào:

  ```sh
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" bat-dau-review-lo "<lô>"
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ket-thuc-review-lo "<lô>"
  ```

- Thời gian từng lượt kiểm đầy đủ: quanh mỗi lượt chạy bộ lệnh kiểm đầy đủ (bước 5 mục 3, kể cả lượt đỏ, lượt tìm thủ phạm ở từng điểm gộp và lượt kiểm đầu nhánh đích, bước 5 mục 4) gọi hai lệnh, một trước khi chạy và một sau khi chạy xong, kết quả `xanh` hoặc `do`. Công cụ tự tính độ dài lượt và nối thêm một lượt vào danh sách. `--diem-kiem` là mã commit được kiểm (`git -C "<worktree-lô>" rev-parse HEAD`) và `--phu` là các ticket lượt này phủ (số cách nhau dấu phẩy, lấy nguyên từ `tickets` của lệnh hỏi việc kiểm kế tiếp); công cụ dùng chúng để biết ticket nào đã được lượt xanh phủ (điều kiện của `lo-xanh`):

  ```sh
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" bat-dau-kiem "<lô>" --diem-kiem <mã-commit> --phu <số,số>
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ket-thuc-kiem "<lô>" --ket-qua <xanh|do> --diem-kiem <mã-commit> --phu <số,số>
  ```

  Phần tổng hợp của lô cộng thời gian các lượt này riêng, không vào thời gian làm của ticket nào.
- Việc kiểm đầy đủ kế tiếp (chỉ đọc): hỏi công cụ chứ không tự dò thủ phạm bằng tay (mục "Thời điểm lượt kiểm đầy đủ"):

  ```sh
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" kiem-ke-tiep "<lô>" --repo "<gốc>" --json
  ```

### Thời gian chờ của ticket

Thời gian chờ của ticket là tổng các khoảng sau, cộng dồn qua mọi lần làm lại. Mỗi khoảng mở bằng `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" mo-cho "<lô>" --ticket <NN>` và đóng bằng `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" dong-cho "<lô>" --ticket <NN>`, và không được tính vào chặng nào (chặng đã đóng lúc khoảng chờ mở):

- Chờ review: từ lúc agent thực hiện (hoặc sửa lại) báo xong tới lúc gọi agent review, khi chưa gọi review ngay được.
- Chờ gộp: từ lúc review từng ticket ĐẠT tới lúc nộp được, khi ticket phải chờ vì nhánh lô đang bận (thư mục lô chưa sạch hay đang gộp ticket khác).
- Khoảng treo đã phát hiện: mỗi lần hỏi lại vì treo (vòng kiểm treo dưới đây) ghi thành một sự cố treo của ticket, không ghi thành khoảng chờ, và khoảng lặng không nằm trong chặng đang đo của nó, để không bị đếm hai lần.


