---
description: Chặng suy nghĩ của ticket-flow — tóm tắt yêu cầu, kiểm điều kiện, grill, ghi ràng buộc viết spec và ticket; mỗi lượt một bước rồi nêu đúng lệnh tiếp theo
argument-hint: "<làm gì> | <thế nào> | <kết quả mong muốn>"
---

# Chặng suy nghĩ: từ mô tả ngắn tới spec và ticket

Yêu cầu của người dùng: $ARGUMENTS

Dạng mong đợi: `<làm gì> | <thế nào> | <kết quả mong muốn>`. Người dùng có thể bỏ trống phần sau, hoặc gọi lại lệnh không kèm gì để đi tiếp giữa chừng.

Luật chung cho cả lệnh:

- Mỗi lượt làm đúng một bước dưới đây rồi dừng, chờ người dùng trả lời hoặc duyệt. Lượt nào cũng kết bằng dòng "Bước tiếp theo" của bước 5.
- Không viết code, không sửa tệp ngoài thư mục làm việc của ticket (`workDir` trong cấu hình, mặc định `.scratch`). Không commit, không push.
- Hội thoại bằng ngôn ngữ hội thoại của cấu hình (`language.conversation`); spec và ticket viết bằng ngôn ngữ tài liệu (`language.docs`).
- Quy tắc trong tệp hướng dẫn của repo đích (vd `CLAUDE.md`, `AGENTS.md`) thắng nội dung lệnh này.
- Mọi lệnh dưới đây chạy ở gốc repo. Công cụ cấu hình: `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs"`.

## Bước 1: xác định đang ở bước nào và tóm tắt yêu cầu

Xác định vị trí trong chặng bằng hội thoại hiện tại và thư mục làm việc `<workDir>/<tính-năng>/`:

- **Chưa có gì:** chưa có thư mục của tính năng, hoặc chưa grill. Đi tiếp bước 2 rồi bước 3.
- **Đã có thẻ, chưa duyệt:** có `muc-tieu.md` nhưng chưa có `muc-tieu.duyet.json`, hoặc thẻ đã đổi sau lần duyệt. Trình lại thẻ và hỏi người dùng đã duyệt chưa; chưa duyệt thì không sang spec hay ticket.
- **Thẻ đã duyệt, chưa có spec hay ticket:** thẻ đã duyệt, chưa có `spec.md` và chưa có `issues/`. Đi bước 4 rồi bước 5 (đường đầy đủ viết spec, đường nhanh viết thẳng ticket).
- **Đã có spec:** có `spec.md` nhưng chưa có thư mục `issues/`. Hỏi người dùng đã duyệt spec chưa.
- **Đã có ticket:** có `issues/*.md`, mọi ticket còn ở `ready-for-agent` hoặc `can-nguoi`. Hỏi người dùng đã duyệt ticket chưa.
- **Lô đã chạy:** có ticket ở trạng thái `dang-chay`, `dat`, `hong` hoặc `bi-chan`. Nếu gói có công cụ đọc lô `bin/tf-lo.mjs` thì dùng `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" kiem <thư mục lô>` để đọc trạng thái thay vì tự đọc tay.

Khi có yêu cầu mới, tóm tắt đúng ba dòng, chỗ người dùng chưa nói ghi "chưa rõ", không bịa:

```text
Làm gì: …
Thế nào: … (hoặc "chưa rõ")
Kết quả mong muốn: … (hoặc "chưa rõ")
```

## Bước 2: kiểm điều kiện

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" show --json
```

- Mã thoát 1: repo chưa có cấu hình. Nói rõ và bảo người dùng chạy `/ticket-flow:setup` trước, rồi dừng; dòng cuối là `Bước tiếp theo: /ticket-flow:setup`.
- Mã thoát 2: cấu hình hỏng hoặc sai giá trị. Nêu từng lỗi (mỗi lỗi có tên trường) và bảo chạy lại `/ticket-flow:setup` để sửa, rồi dừng.
- Mã thoát 0: dùng cấu hình in ra cho mọi bước sau. Nếu `testCommand` trống: nói rõ repo không có lệnh test nên cổng kiểm của mỗi ticket chỉ còn bước review, không có bước chạy test tự động; hỏi người dùng có đi tiếp không.

## Bước 3: grill

Chưa grill thì gọi skill `grilling`, lấy bản tóm tắt ba dòng ở bước 1 làm hạt giống (gồm cả các chỗ "chưa rõ").

- Câu nào đọc code hoặc tài liệu của repo trả lời được thì tự đọc rồi ghi câu trả lời kèm nguồn; chỉ hỏi người dùng những câu là quyết định.
- Dùng từ của tệp thuật ngữ (`repo.glossary`) và tôn trọng ADR trong `repo.adrDir`, nếu dự án có.
- Grill theo vòng như skill hướng dẫn; mỗi vòng dừng chờ người dùng trả lời.
- Từ vòng thứ hai, mỗi vòng mở đầu bằng việc in lại thẻ mục tiêu đang chốt (bốn mục, dòng mục tiêu có mã); câu hỏi nào mở thêm việc không thuộc dòng mục tiêu nào thì gắn nhãn `[ngoài mục tiêu]` để người dùng quyết có nhận hay không.
- Mỗi quy tắc có đơn vị, mốc hay biên phải có một ví dụ số cụ thể (đầu vào và kết quả) do người dùng xác nhận trước khi viết ticket: tự đề xuất ví dụ rồi hỏi người dùng xác nhận hoặc sửa; chưa xác nhận thì grill chưa xong.

Khi grill xong, chọn đường và nói rõ cho người dùng, kèm lý do:

- **Đường nhanh:** việc chỉ chạm một vùng và không còn điều gì cần người quyết. Viết thẳng một ticket tự đủ (mang cả bối cảnh và các quyết định đã chốt, để agent không cần đọc hội thoại hay spec), không viết spec, rồi chờ người dùng duyệt ticket.
- **Đường đầy đủ:** mọi việc còn lại (chạm nhiều vùng, hoặc còn điều cần người quyết): spec, rồi chia ticket như thường lệ.
- Nêu đường đã chọn kèm lý do (vd "đường nhanh: chỉ chạm vùng Lệnh, không còn điều cần quyết"); người dùng đổi được đường, và lệnh làm theo đường người dùng chọn.

Ghi thẻ mục tiêu (cả đường nhanh, cả đường đầy đủ): khi grill chốt xong, ghi `<workDir>/<tính-năng>/muc-tieu.md` với đúng bốn mục `## Vấn đề cần giải quyết`, `## Làm gì` (mỗi dòng mục tiêu một dòng `- M1: …`, `- M2: …`), `## Kết quả mong muốn`, `## Ngoài phạm vi`. Trình thẻ cho người dùng duyệt rồi dừng, chờ câu trả lời. Chỉ sau khi người dùng đồng ý mới chạy lệnh ghi nhận duyệt:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" duyet-muc-tieu <workDir>/<tính-năng>/muc-tieu.md
```

Chưa duyệt thẻ thì không sang bước spec hay ticket. Người dùng muốn đổi mục tiêu thì sửa thẻ rồi duyệt lại bằng lệnh trên.

## Bước 4: ghi ràng buộc viết spec và ticket

Khi thẻ đã duyệt, chạy lệnh dưới đây ở gốc repo (không chép tay danh sách), rồi ghi nguyên kết quả vào hội thoại để `/ticket-flow:to-spec` và `/ticket-flow:to-tickets` dùng:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" rang-buoc-viet-ticket .
```

Lệnh in các ràng buộc đánh số theo cấu hình của repo: lệnh test, thư mục làm việc, mức gợi ý số tiêu chí (`maxCriteria`), ngưỡng số ticket của lô (`maxTickets`), dòng `**Phục vụ:**` của ticket; ràng buộc về tài liệu ghép và hook commit chỉ có khi `repo.docCoupling` và `repo.commitHook` bật. Hội thoại bị nén làm mất ràng buộc thì chạy lại lệnh này.

## Bước 5: dòng "Bước tiếp theo"

Kết mỗi lượt bằng đúng một dòng nêu lệnh tiếp theo, dạng gọi có tiền tố tên gói:

- Đang grill, còn câu chưa trả lời: `Bước tiếp theo: trả lời các câu hỏi ở trên`.
- Thẻ mục tiêu đã ghi mà chưa được duyệt: `Bước tiếp theo: trả lời để duyệt thẻ mục tiêu`.
- Grill xong, thẻ đã duyệt, đã ghi ràng buộc: `Bước tiếp theo: /ticket-flow:to-spec`.
- Grill xong, thẻ đã duyệt, đã chọn đường nhanh: viết thẳng một ticket tự đủ bằng skill `to-tickets` (không có spec) rồi chờ duyệt: `Bước tiếp theo: /ticket-flow:to-tickets`.
- Spec đã duyệt: `Bước tiếp theo: /ticket-flow:to-tickets`.
- Ticket đã duyệt: `Bước tiếp theo: /ticket-flow:begin <thư mục lô>`.
- Lô đã chạy xong: `Bước tiếp theo: /ticket-flow:review <thư mục lô>`.
