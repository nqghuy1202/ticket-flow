---
description: Thiết lập ticket-flow cho repo hiện tại — tự dò repo, hỏi phần cần quyết định, trình bản cấu hình để duyệt rồi mới ghi .claude/ticket-flow.json
---

# Thiết lập ticket-flow cho repo này

Mục tiêu: repo hiện tại có tệp `.claude/ticket-flow.json` đúng với dự án, người dùng đã duyệt. Mọi lệnh và skill khác của gói đọc tệp này.

Luật chung cho cả lệnh:

- Chỉ ghi đúng một tệp `.claude/ticket-flow.json`, và chỉ ghi sau khi người dùng duyệt bản đề xuất. Không sửa tệp nào khác, không commit, không push.
- Tự dò những gì đọc được từ repo; chỉ hỏi người dùng phần là quyết định. Mỗi câu hỏi kèm đề xuất sẵn để người dùng chỉ cần đồng ý.
- Quy tắc trong tệp hướng dẫn của repo (vd CLAUDE.md) thắng nội dung lệnh này.
- Mọi lệnh dưới đây chạy ở gốc repo. Công cụ: `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs"` (gọi tắt là `tf-config` trong phần mô tả; khi chạy luôn gõ đủ).

## Bước 1: đọc cấu hình cũ

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" show
```

- Mã thoát 1: repo chưa có cấu hình, đây là lần thiết lập đầu.
- Mã thoát 0: đã có cấu hình. Đây là lần chạy lại: mọi giá trị cũ (kể cả trường người dùng đã sửa tay, khoá lạ) là mặc định và được giữ nguyên, trừ khi người dùng chọn đổi.
- Mã thoát 2: tệp hỏng hoặc có giá trị sai. Đọc lỗi (mỗi lỗi nêu tên trường), báo người dùng, đề xuất giá trị sửa rồi dùng `--set` ở các bước sau.

## Bước 2: tự dò repo

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" propose
```

Kết quả là JSON gồm:

- `config`: bản cấu hình đề xuất (giá trị cũ thắng; giá trị dò được điền chỗ còn thiếu; còn lại là mặc định của gói);
- `evidence`: dò từ đâu (nhánh mặc định, lệnh test khai trong repo, hook commit, trường `covers:` của tài liệu);
- `conflicts`: trường mà giá trị dò được khác giá trị cũ;
- `errors`: trường còn sai hoặc còn thiếu (vd nhánh đích trống);
- `notes`: lưu ý (vd repo không có lệnh test).

Những thứ gói tự dò, không hỏi lại nếu đã rõ: nhánh mặc định (`targetBranch`), lệnh test khai trong repo (`testCommand`), hook commit (`repo.commitHook`), cơ chế ghép code với tài liệu (`repo.docCoupling`), tệp thuật ngữ (`repo.glossary`), thư mục ADR (`repo.adrDir`).

## Bước 3: hỏi phần là quyết định

Gom thành một lượt hỏi ngắn, mỗi câu có đề xuất sẵn. Chỉ hỏi:

1. Nhánh đích, khi không dò được hoặc repo có nhiều nhánh dài hạn.
2. Lệnh test, khi không dò được hoặc dò được nhiều ứng viên. Người dùng có thể để trống.
3. Ngôn ngữ hội thoại, tài liệu và commit (`language.conversation`, `language.docs`, `language.commit`). Đề xuất giá trị cũ, chưa có thì mặc định.
4. Với mỗi mục trong `conflicts`: giữ giá trị cũ hay lấy giá trị dò được. Mặc định là giữ giá trị cũ.
5. Một câu gộp cho phần còn lại: giữ nguyên số agent song song (`parallel`), số lần sửa tối đa (`maxFixAttempts`), thư mục làm việc (`workDir`), model và mức suy luận từng chặng (`stages.thinking`, `stages.implementer`, `stages.reviewer`)? Chỉ đi vào từng mục khi người dùng muốn đổi. Mức suy luận hợp lệ: low, medium, high, xhigh, max.

Mỗi quyết định khác với `config` đề xuất thành một tham số `--set khoá=giá-trị`, vd `--set targetBranch=develop`, `--set parallel=1`, `--set 'testCommand=npm run test:unit'`, `--set testCommand=""`.

## Bước 4: trình bản đề xuất để người dùng duyệt

Chạy lại với đúng các quyết định vừa chốt:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" propose --set khoá=giá-trị ...
```

Trình cho người dùng:

- toàn bộ `config` trong một khối JSON, đúng như sẽ ghi vào tệp;
- dòng ngắn nói giá trị nào dò được và dò từ đâu (`evidence`), giá trị nào giữ từ cấu hình cũ;
- nếu `testCommand` trống: nói rõ repo không có lệnh test nên cổng kiểm của mỗi ticket chỉ còn bước review, không có bước chạy test tự động;
- nếu còn `errors`: nêu từng trường và đề xuất sửa, quay lại bước 3. Không trình bản còn lỗi như bản để duyệt.

Hỏi một câu: "Ghi bản cấu hình này vào `.claude/ticket-flow.json`?" rồi dừng, chờ người dùng duyệt. Người dùng muốn sửa thì cập nhật `--set` và trình lại.

## Bước 5: ghi sau khi người dùng duyệt

Chỉ khi người dùng đã đồng ý, chạy lệnh ghi với đúng các tham số `--set` của bản vừa duyệt:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" write --set khoá=giá-trị ...
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" show
```

`write` từ chối ghi khi bản đề xuất còn lỗi (mã thoát 2). Sau khi ghi:

- báo đường dẫn tệp đã ghi và in cấu hình hiệu lực;
- nhắc: tệp chưa được commit; muốn cả nhóm dùng chung thì người dùng tự commit;
- gợi ý bước tiếp theo: `/ticket-flow:start <làm gì> | <thế nào> | <kết quả mong muốn>`.
