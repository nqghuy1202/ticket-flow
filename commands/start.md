---
description: Chặng suy nghĩ của ticket-flow — tóm tắt yêu cầu, kiểm điều kiện, grill, ghi ràng buộc viết spec và ticket; mỗi lượt một bước rồi nêu đúng lệnh tiếp theo
argument-hint: "<làm gì> | <thế nào> | <kết quả mong muốn>"
model: claude-fable-5-2
effort: medium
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

## Mở đầu mỗi lượt: nhắc model phiên cho chặng suy nghĩ

Đọc cấu hình trước (xem bước 2), rồi mở đầu câu trả lời bằng một dòng nhắc, lấy model và mức suy luận từ `stages.thinking` của cấu hình (mặc định `claude-fable-5-2` mức `medium`, tức Fable 5.2 mức medium):

> Chặng suy nghĩ (grill, spec, ticket) nên chạy bằng model `<stages.thinking.model>` mức suy luận `<stages.thinking.effort>`. Lệnh này tự dùng model đó trong lượt này, nhưng các lượt trả lời sau quay về model của phiên. Hãy đặt model phiên bằng `/model <stages.thinking.model>` và đổi mức suy luận trong cài đặt model.

- Mức suy luận hiện tại đọc được qua biến môi trường `CLAUDE_EFFORT` (chạy `printenv CLAUDE_EFFORT`). Khác mức của cấu hình thì nói rõ đang ở mức nào và cần mức nào; không đọc được thì nói không kiểm được.
- Model của phiên không có cách đọc được ghi trong tài liệu, nên chỉ nhắc, không khẳng định phiên đang chạy model nào.

## Bước 1: xác định đang ở bước nào và tóm tắt yêu cầu

Xác định vị trí trong chặng bằng hội thoại hiện tại và thư mục làm việc `<workDir>/<tính-năng>/`:

- **Chưa có gì:** chưa có thư mục của tính năng, hoặc chưa grill. Đi tiếp bước 2 rồi bước 3.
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

## Bước 4: ghi ràng buộc viết spec và ticket

Khi grill đã chốt hết nhánh, ghi vào hội thoại các ràng buộc dưới đây, lấy theo cấu hình, để `/ticket-flow:to-spec` và `/ticket-flow:to-tickets` dùng:

1. Ticket là lát cắt dọc tự kiểm được: mỗi ticket đi xuyên các tầng cần thiết, làm xong thì tự kiểm được, khai rõ ticket nào chặn nó.
2. Chỉ đặt `ready-for-agent` khi ticket có ít nhất một tiêu chí `- [ ]` kiểm được bằng lệnh test của repo (`testCommand`). Không có lệnh test hoặc không có tiêu chí như vậy thì đặt `can-nguoi` và ghi lý do.
3. Ticket còn cần người quyết (nghiệp vụ, chọn hướng, duyệt nội dung) thì đặt `can-nguoi`, ghi rõ cần quyết điều gì; không bao giờ đặt `ready-for-agent`.
4. Tiêu chí không dựa vào mạng, dịch vụ ngoài hay thời gian thực; cần thời điểm hay dữ liệu ngoài thì test nhận chúng làm đầu vào cố định.
5. Spec và ticket không ghi đường dẫn tệp hay đoạn code, để không chóng lỗi thời. Ngoại lệ duy nhất: mục "Sự kiện đã kiểm" của ticket (ràng buộc 9) được ghi đường dẫn tệp và tên ký hiệu để agent mở đúng chỗ; mọi phần khác của ticket vẫn không ghi.
6. Chỉ khi `repo.docCoupling` bật: mỗi ticket có một câu nhắc agent, với mỗi tệp code sửa, tìm tài liệu ghép với tệp đó và cập nhật trong cùng commit.
7. Chỉ khi `repo.commitHook` bật: mỗi ticket nhắc agent không sửa hook commit và không bỏ qua hook (không dùng `--no-verify` hay biến môi trường tắt hook).
8. Spec ghi ở `<workDir>/<tính-năng>/spec.md`, ticket ở `<workDir>/<tính-năng>/issues/<NN>-<slug>.md`.
9. Mỗi ticket khai loại việc (`thêm mới`, `chuyển đổi`, `logic`, `rà toàn bộ`, `tài liệu`) và có mục theo loại: chuyển đổi có "Hiện trạng phải giữ" (mỗi dòng thành tiêu chí có test), logic có bảng "Ca hỏng" (lỗi lạ hoặc phản hồi không mong đợi, rỗng, hết giờ, gửi lặp, đầu vào ghép vào đường dẫn hay câu truy vấn), rà toàn bộ có "Danh sách" đếm được kèm cách lập. Mọi ticket (trừ loại tài liệu) có mục "Sự kiện đã kiểm": người viết ticket tự đối chiếu với code lúc viết, kèm commit lúc kiểm.
10. Ticket có hành vi nhìn thấy được có mục "Kịch bản thử"; ticket sửa lỗi ghi các bước gây lỗi cũ trong đó.
11. Tiêu chí hành vi không viết dạng "chuỗi X có trong tệp": phải kiểm bằng cách chạy code thật. Tiêu chí bố cục không test được gom vào ticket kiểm mắt của lô, ticket đó chờ vòng tự thử. Tệp tài liệu dùng chung mà ticket chắc chắn sửa được khai thành vùng chạm.
12. Việc soạn bản review bảo mật và soạn hướng dẫn vận hành chia thành ticket cho agent; ticket cần người chỉ gồm ba loại: duyệt, kiểm mắt sau vòng tự thử, việc ngoài repo.

## Bước 5: dòng "Bước tiếp theo"

Kết mỗi lượt bằng đúng một dòng nêu lệnh tiếp theo, dạng gọi có tiền tố tên gói:

- Đang grill, còn câu chưa trả lời: `Bước tiếp theo: trả lời các câu hỏi ở trên`.
- Grill xong, đã ghi ràng buộc: `Bước tiếp theo: /ticket-flow:to-spec`.
- Spec đã duyệt: `Bước tiếp theo: /ticket-flow:to-tickets`.
- Ticket đã duyệt: `Bước tiếp theo: /ticket-flow:begin <thư mục lô>`.
- Lô đã chạy xong: `Bước tiếp theo: /ticket-flow:review <thư mục lô>`.
