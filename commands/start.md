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
- Mỗi quy tắc có đơn vị, mốc hay biên phải có một ví dụ số cụ thể (đầu vào và kết quả) do người dùng xác nhận trước khi viết ticket: tự đề xuất ví dụ rồi hỏi người dùng xác nhận hoặc sửa; chưa xác nhận thì grill chưa xong.

Khi grill xong, chọn đường và nói rõ cho người dùng, kèm lý do:

- **Đường nhanh:** việc chỉ chạm một vùng và không còn điều gì cần người quyết. Viết thẳng một ticket tự đủ (mang cả bối cảnh và các quyết định đã chốt, để agent không cần đọc hội thoại hay spec), không viết spec, rồi chờ người dùng duyệt ticket.
- **Đường đầy đủ:** mọi việc còn lại (chạm nhiều vùng, hoặc còn điều cần người quyết): spec, rồi chia ticket như thường lệ.
- Nêu đường đã chọn kèm lý do (vd "đường nhanh: chỉ chạm vùng Lệnh, không còn điều cần quyết"); người dùng đổi được đường, và lệnh làm theo đường người dùng chọn.

## Bước 4: ghi ràng buộc viết spec và ticket

Khi grill đã chốt hết nhánh, ghi vào hội thoại các ràng buộc dưới đây, lấy theo cấu hình, để `/ticket-flow:to-spec` và `/ticket-flow:to-tickets` dùng:

1. Ticket là lát cắt dọc tự kiểm được, chia theo chức năng: mỗi chức năng một ticket đi xuyên các tầng cần thiết, chỉ tách khi hai phần khai vùng chạm rời nhau; làm xong thì tự kiểm được, khai rõ ticket nào chặn nó. Không đặt mức thời gian cho từng ticket.
2. Chỉ đặt `ready-for-agent` khi ticket có ít nhất một tiêu chí `- [ ]` kiểm được bằng lệnh test của repo (`testCommand`). Không có lệnh test hoặc không có tiêu chí như vậy thì đặt `can-nguoi` và ghi lý do.
3. Ticket còn cần người quyết (nghiệp vụ, chọn hướng, duyệt nội dung) thì đặt `can-nguoi`, ghi rõ cần quyết điều gì; không bao giờ đặt `ready-for-agent`.
4. Tiêu chí không dựa vào mạng, dịch vụ ngoài hay thời gian thực; cần thời điểm hay dữ liệu ngoài thì test nhận chúng làm đầu vào cố định.
5. Spec và ticket không ghi đường dẫn tệp hay đoạn code, để không chóng lỗi thời. Ngoại lệ duy nhất: ba mục của ticket được ghi đường dẫn tệp và tên ký hiệu để agent mở đúng chỗ: "Sự kiện đã kiểm" (ràng buộc 9), "Kế hoạch thực hiện" (ràng buộc 17) và "Vùng ảnh hưởng" (ràng buộc 18); mọi phần khác của ticket vẫn không ghi.
6. Chỉ khi `repo.docCoupling` bật: mỗi ticket có một câu nhắc agent, với mỗi tệp code sửa, tìm tài liệu ghép với tệp đó và cập nhật trong cùng commit; khi tài liệu sửa cùng commit (`repo.docUpdateTiming` là `cung-commit`), ticket có thêm mục "Tài liệu ghép phải sửa" liệt kê các tệp tài liệu do người viết ticket dò theo cách repo khai.
7. Chỉ khi `repo.commitHook` bật: mỗi ticket nhắc agent không sửa hook commit và không bỏ qua hook (không dùng `--no-verify` hay biến môi trường tắt hook).
8. Spec ghi ở `<workDir>/<tính-năng>/spec.md`, ticket ở `<workDir>/<tính-năng>/issues/<NN>-<slug>.md`.
9. Mỗi ticket khai loại việc (`thêm mới`, `chuyển đổi`, `logic`, `rà toàn bộ`, `tài liệu`) và có mục theo loại: chuyển đổi có "Hiện trạng phải giữ" (mỗi dòng thành tiêu chí có test), logic có bảng "Ca hỏng" (lỗi lạ hoặc phản hồi không mong đợi, rỗng, hết giờ, gửi lặp, đầu vào ghép vào đường dẫn hay câu truy vấn), rà toàn bộ có "Danh sách" đếm được kèm cách lập. Mọi ticket (trừ loại tài liệu) có mục "Sự kiện đã kiểm": người viết ticket tự đối chiếu với code lúc viết, kèm commit lúc kiểm.
10. Ticket có hành vi nhìn thấy được có mục "Kịch bản thử"; ticket sửa lỗi ghi các bước gây lỗi cũ trong đó.
11. Tiêu chí hành vi không viết dạng "chuỗi X có trong tệp": phải kiểm bằng cách chạy code thật. Tiêu chí bố cục không test được gom vào ticket kiểm mắt của lô, ticket đó chờ vòng tự thử. Tệp tài liệu dùng chung mà ticket chắc chắn sửa được khai thành vùng chạm.
12. Việc soạn bản review bảo mật và soạn hướng dẫn vận hành chia thành ticket cho agent; ticket cần người chỉ gồm ba loại: duyệt, kiểm mắt sau vòng tự thử, việc ngoài repo.
13. Ticket loại logic có mục "Ví dụ đã chốt": các ví dụ số người dùng đã xác nhận ở grill, mỗi quy tắc có đơn vị, mốc hay biên một ví dụ; không có quy tắc như vậy thì ghi "không có quy tắc có đơn vị".
14. Số tiêu chí của ticket là mức gợi ý (`maxCriteria`), không phải giới hạn cứng: vượt chỉ bị công cụ kiểm lô cảnh báo, không bị chặn.
15. Khi biết lệnh test của vùng chạm (từ bản đồ hệ thống hoặc đã dò), ticket ghi dòng "Lệnh test của vùng".
16. Đường nhanh: một ticket duy nhất, tự đủ (mang bối cảnh và quyết định), không có spec; ticket vẫn tuân các ràng buộc trên và chờ người dùng duyệt.
17. Kế hoạch thực hiện: mọi ticket trừ loại `tài liệu` có mục "Kế hoạch thực hiện". Người viết ticket đọc code rồi ghi tệp và ký hiệu phải sửa, tệp tạo mới, pattern sẵn có phải dùng lại, từng test phải viết kèm đầu vào và kết quả, và dòng "Commit lúc lập: <mã commit>". Trước khi trình ticket, chạy lệnh kiểm sự kiện của `tf-lo` (nay kiểm cả kế hoạch) tới khi thoát 0.
18. Vùng ảnh hưởng: với từng ký hiệu ticket sẽ sửa, người viết tự tìm mọi nơi gọi và mọi phụ thuộc, ghi từng nơi với nhãn "phải sửa theo" hoặc "phải giữ" (nơi "phải giữ" kèm test), và ghi cách tìm đã dùng; không có nơi nào thì ghi rõ kèm cách tìm.
19. Mẫu thật đã xem: ticket đọc tệp, bảng hay số liệu có sẵn thì người viết mở mẫu thật hoặc đo hiện trạng rồi ghi cấu trúc đã thấy, không chép nội dung dòng dữ liệu; không có mẫu thì ghi "chưa có mẫu thật".
20. Nguồn sửa: ticket sửa khai dòng "Nguồn sửa" là một trong bốn nguồn (vòng thử, ghi chú review, người dùng báo, nhánh lô cũ); nguồn vòng thử kèm mã lỗi gốc.

## Bước 5: dòng "Bước tiếp theo"

Kết mỗi lượt bằng đúng một dòng nêu lệnh tiếp theo, dạng gọi có tiền tố tên gói:

- Đang grill, còn câu chưa trả lời: `Bước tiếp theo: trả lời các câu hỏi ở trên`.
- Grill xong, đã ghi ràng buộc: `Bước tiếp theo: /ticket-flow:to-spec`.
- Grill xong, đã chọn đường nhanh: viết thẳng một ticket tự đủ bằng skill `to-tickets` (không có spec) rồi chờ duyệt: `Bước tiếp theo: /ticket-flow:to-tickets`.
- Spec đã duyệt: `Bước tiếp theo: /ticket-flow:to-tickets`.
- Ticket đã duyệt: `Bước tiếp theo: /ticket-flow:begin <thư mục lô>`.
- Lô đã chạy xong: `Bước tiếp theo: /ticket-flow:review <thư mục lô>`.
