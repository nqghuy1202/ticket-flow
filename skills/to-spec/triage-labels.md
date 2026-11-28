# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

| Label in mattpocock/skills | Label in our tracker | Meaning                                  |
| -------------------------- | -------------------- | ---------------------------------------- |
| `needs-triage`             | `needs-triage`       | Maintainer needs to evaluate this issue  |
| `needs-info`               | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent`          | `ready-for-agent`    | Fully specified, ready for an AFK agent  |
| `ready-for-human`          | `can-nguoi`          | Requires human implementation            |
| `wontfix`                  | `wontfix`            | Will not be actioned                     |

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from this table.

Edit the "Label in our tracker" column to match whatever vocabulary you actually use.

## ticket-flow

Mục này do gói ticket-flow thêm vào; phần trên là bản gốc, chỉ sửa đúng chỗ ghi dưới đây.

- Nguồn: [`mattpocock/skills`](https://github.com/mattpocock/skills/blob/5beb35b/skills/engineering/setup-matt-pocock-skills/triage-labels.md), commit `5beb35b`, giấy phép MIT (xem [LICENSE](LICENSE)).
- Thay đổi so với bản gốc: ở cột "Label in our tracker", vai trò `ready-for-human` đổi thành `can-nguoi` (theo đúng hướng dẫn sửa cột này của bản gốc); thêm mục này. Skill `to-spec` và `to-tickets` mỗi skill giữ một bản giống hệt nhau.

Trạng thái ticket chuẩn của gói:

| Trạng thái        | Ai ghi                | Nghĩa                                                                    |
| ----------------- | --------------------- | ------------------------------------------------------------------------ |
| `ready-for-agent` | `to-tickets`          | Đủ rõ, có tiêu chí kiểm được bằng lệnh test, giao agent được             |
| `can-nguoi`       | `to-tickets`          | Cần người quyết; `ready-for-human` được hiểu là bí danh của trạng thái này |
| `dang-chay`       | `/ticket-flow:begin`  | Agent đang làm                                                           |
| `dat`             | `/ticket-flow:begin`  | Qua cổng kiểm, đã gộp vào nhánh chung của lô                             |
| `hong`            | `/ticket-flow:begin`  | Trượt cổng kiểm sau số lần sửa tối đa                                    |
| `bi-chan`         | `/ticket-flow:begin`  | Chưa chạy được vì một ticket chặn nó bị hỏng                             |

`to-spec` và `to-tickets` chỉ đặt `ready-for-agent` hoặc `can-nguoi`. Các vai trò `needs-triage`, `needs-info`, `wontfix` gói không dùng.
