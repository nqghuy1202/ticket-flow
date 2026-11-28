# ticket-flow

Plugin Claude Code đóng gói quy trình **grill → spec → ticket → giao agent → review**, chạy trọn trong phiên Claude Code, dùng chung cho mọi dự án.

Trạng thái: đang dựng khung. Gói chưa có lệnh, skill hay agent nào; hướng dẫn đầy đủ sẽ có ở bản sau.

## Cài

```text
/plugin marketplace add <chủ-repo>/ticket-flow
/plugin install ticket-flow@ticket-flow
```

Lệnh của gói được gọi kèm tiền tố: `/ticket-flow:<lệnh>`.

## Chạy bộ kiểm

Cần Node 22 trở lên. Không cài thư viện, không cần mạng. Từ gốc repo:

```sh
node --test
```

(`npm test` chạy đúng lệnh này.)

Bộ kiểm soát toàn bộ gói theo quy tắc chung, nên thêm lệnh, skill hay agent mới là được soát ngay:

- bản kê plugin (`.claude-plugin/plugin.json`) và chợ plugin hợp lệ;
- lệnh (`commands/*.md`) có `description`; skill (`skills/<tên>/SKILL.md`) và agent (`agents/*.md`) có `name`, `description`;
- không tệp nào chứa đường dẫn tuyệt đối của một máy, tên dự án gốc hay dấu vết phần mềm quản lý ticket cũ;
- liên kết nội bộ trong tài liệu trỏ tới tệp có thật;
- mã chỉ dùng mô-đun có sẵn của Node, không dùng mạng.

Thư mục làm việc `.scratch/` (spec, ticket) và `node_modules/` nằm ngoài phạm vi soát.

### Thêm kiểm

- Quy tắc chung cho cả gói: thêm một tệp vào [`lib/check/rules/`](lib/check/rules/) export `id`, `description`, `check(ctx)` (trả mảng `{ file, line?, message }`). Bộ kiểm tự nạp, không phải sửa tệp nào khác.
- Kiểm riêng của một tính năng: viết tệp test mới trong `test/`, dùng lại `checkFixture`, `makeFixture` ở [`lib/check/fixture.mjs`](lib/check/fixture.mjs) và `parseFrontmatter`, `createContext`, `PACKAGE_ROOT` ở [`lib/check/index.mjs`](lib/check/index.mjs).
