# Phát hiện treo, tạm dừng và chạy tiếp

Tệp này là phần tách của lệnh chạy lô (`commands/begin.md`) và là phần của chính lệnh đó: mọi chỗ nói "bước N", "mục N" hay mục "…" là của lệnh chạy lô, và người điều phối làm đúng theo tệp này như theo lời chính. Tệp có hai phần: vòng kiểm treo và tạm dừng theo yêu cầu (kèm chạy tiếp).

## Vòng kiểm treo

Trong lúc có ít nhất một agent đang chạy (thực hiện, sửa lại hoặc review), người điều phối kiểm treo theo chu kỳ. Các ticket chạy cùng lúc, mỗi ticket một agent trong worktree riêng, nên có thể có nhiều agent đang chạy: kiểm TẤT CẢ trong cùng một lần hỏi `treo`, mỗi agent một `--agent`, và hỏi lại riêng từng agent trong `ask`:

- Chu kỳ: bằng ngưỡng im lặng `silenceThresholdSeconds` của cấu hình (mặc định 600 giây). Kiểm mỗi khi nhận thông báo từ agent, mỗi lần tỉnh dậy, và ít nhất mỗi `silenceThresholdSeconds` giây khi còn agent chạy: đặt hẹn giờ đánh thức bằng công cụ hẹn giờ hoặc theo dõi nền của nền tảng nếu có, để không chỉ trông vào việc agent tự báo. Nền tảng không có công cụ nào để hẹn giờ thì nói rõ với người dùng rằng vòng kiểm chỉ chạy khi có thông báo.
- Nguồn của thời điểm hoạt động gần nhất của mỗi agent: lần cuối người điều phối thấy lượt mới của agent (tin nhắn, đầu ra, thông báo tiến độ), hoặc lần cuối lệnh nó đang chạy sinh đầu ra mới (tệp ghi đầu ra nền của agent đổi `mtime`, lấy epoch giây bằng `stat -f %m "<tệp>"` trên macOS hay `stat -c %Y "<tệp>"` trên Linux); lấy thời điểm muộn hơn của hai nguồn. Lúc giao việc là hoạt động đầu tiên. Agent đang chờ một lệnh dài mà lệnh còn sinh đầu ra thì không bị coi là treo. Giữ thời điểm này trong bảng ghi chú theo agent.
- Hỏi công cụ đọc lô agent nào cần hỏi lại, truyền thời điểm hiện tại (`<epoch-bây-giờ>`, lấy bằng `date +%s`; đây là tham số của lệnh hỏi `treo`, không phải mốc đo, không ghi vào đâu) và với mỗi agent đang chạy: tên (`ticket-<NN>`, hoặc `review-<NN>` cho agent review từng ticket, hoặc `review-lo` cho agent review cả lô), thời điểm hoạt động gần nhất và, nếu đã hỏi trong lần im lặng này, thời điểm đã hỏi:

  ```sh
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" treo "<lô>" --bay-gio <epoch-bây-giờ> --agent "<tên>=<hoạt-động-gần-nhất>[,<đã-hỏi-lúc>]" --agent "<tên>=<hoạt-động-gần-nhất>" --json
  ```

  Công cụ thoát 0 kể cả khi không agent nào cần hỏi; khoá `ask` liệt kê agent cần hỏi lại kèm `silentSeconds`. Ngưỡng lấy từ cấu hình; không truyền `--nguong` trừ khi người dùng bảo.
- Với mỗi agent trong `ask`: gửi cho chính agent đó MỘT tin hỏi tình trạng bằng công cụ nhắn tin (SendMessage; tin nêu ticket nào, hỏi nó đang làm gì và có vướng gì không), rồi ghi thời điểm gửi làm `<đã-hỏi-lúc>` của agent đó. Hỏi lại đúng một lần cho mỗi lần im lặng: khi chưa có hoạt động mới sau lần hỏi thì công cụ không đưa agent vào `ask` nữa, nên không hỏi lần hai; khi agent đã có hoạt động mới rồi lại im lặng quá ngưỡng thì là một lần im lặng mới và hỏi lại.
- KHÔNG dừng và KHÔNG thay agent vì treo, kể cả khi hỏi mà chưa thấy trả lời: agent vẫn chạy tiếp; im lặng kéo dài mà không đáp thì nêu cho người dùng để họ quyết, người điều phối không tự dừng hay giao agent khác.
- Agent `review-lo` không thuộc ticket nào: hỏi lại như trên nhưng KHÔNG ghi sự cố treo (không có ticket để ghi), chỉ nêu cho người dùng nếu im lặng kéo dài.
- Ghi sự cố treo vào ticket của agent đó (ticket `<NN>` của tên `ticket-<NN>` hay `review-<NN>`): mỗi lần hỏi lại vì treo ghi MỘT sự cố, kèm `silentSeconds` của agent trong `ask` (mỗi lần gọi thêm một sự cố; không phải lần trượt):

  ```sh
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi-treo "<lô>" --ticket <NN> --giay <silentSeconds>
  ```

  Để khoảng lặng không nằm trong chặng đang đo của ticket: trước lệnh trên, đóng chặng đang mở của ticket tại lúc agent còn hoạt động, `dong-chang "<lô>" --ticket <NN> --chang <chặng-đang-mở> --gio <hoạt-động-gần-nhất>` (`--gio` nhận epoch giây của thời điểm hoạt động gần nhất trong bảng ghi chú theo agent), và ngay sau lệnh trên mở lại chặng đó bằng `mo-chang`.
- Không kiểm treo trong lúc tạm dừng (mục dưới).

## Tạm dừng theo yêu cầu

- Người dùng bảo tạm dừng: chạy `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" tam-dung "<lô>"` để công cụ ghi mốc tạm dừng của cả lô. Từ đó không nhận ticket mới (không chạy lệnh nhận ticket) và không chạy vòng kiểm treo; agent đang chạy không bị gói tự dừng (người dùng muốn dừng hẳn agent thì bảo riêng).
- Người dùng cho chạy tiếp: chạy `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" chay-tiep "<lô>"`; khoảng tạm dừng là từ mốc tạm dừng tới mốc chạy tiếp, do công cụ tính. Công cụ cộng khoảng đó vào thời gian tạm dừng của MỌI ticket đang chạy lúc tạm dừng, tức mọi ticket đang có chặng mở (agent thực hiện, sửa lại hoặc review; lệnh `tam-dung` in danh sách ticket đó), và không cộng cho ticket đã `dat`, `hong`, `bi-chan` hay chưa giao vì chúng không có chặng mở. Cộng dồn nếu tạm dừng nhiều lần; công cụ cộng.
- Khoảng đó KHÔNG vào thời gian làm: ngay sau `tam-dung`, đóng chặng đang mở của từng ticket trong danh sách đó bằng `dong-chang`, và ngay sau `chay-tiep` mở lại các chặng đó bằng `mo-chang`, để mỗi giây chỉ được tính vào một loại. Khoảng chờ đang mở thì cứ để mở: công cụ không tính tạm dừng cho ticket chỉ đang chờ, nên giây đó vẫn chỉ thuộc một loại là chờ.
- Ngay khi chạy tiếp, đặt lại thời điểm hoạt động gần nhất của mọi agent đang chạy bằng giờ lúc chạy tiếp (`date +%s`), để khoảng tạm dừng không bị đo thành im lặng và gây hỏi lại nhầm.
