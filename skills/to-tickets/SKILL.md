---
name: to-tickets
description: Break a plan, spec, or the current conversation into a set of tracer-bullet tickets, each declaring its blocking edges, published to the configured tracker (edges as text in one file per ticket locally, or native blocking links on a real tracker).
disable-model-invocation: true
model: claude-fable-5-2
effort: medium
---

# To Tickets

Break a plan, spec, or conversation into a set of **tickets**: tracer-bullet vertical slices, each declaring the tickets that **block** it.

The issue tracker and triage label vocabulary are the two files bundled with this skill: [issue-tracker-local.md](issue-tracker-local.md) and [triage-labels.md](triage-labels.md). Project settings live in `.claude/ticket-flow.json` in the target repo (see the `ticket-flow` section at the end); if that file is missing, tell the user to run `/ticket-flow:setup`.

## Process

### 1. Gather context

Work from whatever is already in the conversation context. If the user passes a reference (a spec path, an issue number or URL) as an argument, fetch it and read its full body and comments.

### 2. Explore the codebase (optional)

If you have not already explored the codebase, do so to understand the current state of the code. Ticket titles and descriptions should use the project's domain glossary vocabulary, and respect ADRs in the area you're touching.

Look for opportunities to prefactor the code to make the implementation easier. "Make the change easy, then make the easy change."

### 3. Draft vertical slices

Break the work into **tracer bullet** tickets.

<vertical-slice-rules>

- Each slice cuts a narrow but COMPLETE path through every layer (schema, API, UI, tests): vertical, NOT a horizontal slice of one layer
- A completed slice is demoable or verifiable on its own
- Each slice is sized to fit in a single fresh context window
- Any prefactoring should be done first

</vertical-slice-rules>

Give each ticket its **blocking edges**: the other tickets that must complete before it can start. A ticket with no blockers can start immediately.

**Wide refactors are the exception to vertical slicing.** A **wide refactor** is one mechanical change (rename a column, retype a shared symbol) whose **blast radius** fans across the whole codebase, so a single edit breaks thousands of call sites at once and no vertical slice can land green. Don't force it into a tracer bullet; sequence it as **expand–contract**. First expand: add the new form beside the old so nothing breaks. Then migrate the call sites over in batches sized by blast radius (per package, per directory), each batch its own ticket blocked by the expand, keeping CI green batch to batch because the old form still exists. Finally contract: delete the old form once no caller remains, in a ticket blocked by every migrate batch. When even the batches can't stay green alone, keep the sequence but let them share an integration branch that all block a final integrate-and-verify ticket; green is promised only there.

### 4. Quiz the user

Present the proposed breakdown as a numbered list. For each ticket, show:

- **Title**: short descriptive name
- **Blocked by**: which other tickets (if any) must complete first
- **What it delivers**: the end-to-end behaviour this ticket makes work

Ask the user:

- Does the granularity feel right? (too coarse / too fine)
- Are the blocking edges correct: does each ticket only depend on tickets that genuinely gate it?
- Should any tickets be merged or split further?

Iterate until the user approves the breakdown.

### 5. Publish the tickets to the configured tracker

Publish the approved tickets. **How** depends on the configured tracker (in ticket-flow: local files, see [issue-tracker-local.md](issue-tracker-local.md)); the tickets are the same either way, only the shape of the blocking edges changes:

- **Local files** → write one file per ticket under `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01` in dependency order (blockers first). Each file's "Blocked by" lists the numbers/titles it depends on. Use the per-ticket file template below: one ticket per file, never a single combined file.
- **A real issue tracker (GitHub, Linear, …)** → publish one issue per ticket in dependency order (blockers first) so each ticket's blocking edges can reference real identifiers. Use the platform's native blocking relationship where it has one; otherwise set each ticket's "Blocked by" to the blocking issues. If the source was an existing issue, make each ticket its sub-issue (tracker doc's operation). Apply the `ready-for-agent` triage label unless instructed otherwise; the tickets are agent-grabbable by construction.

Work the **frontier**: any ticket whose blockers are all done. For a purely linear chain that means top to bottom.

Do NOT close or modify any parent issue.

<local-ticket-template>

# <NN>: <Ticket title>

**What to build:** the end-to-end behaviour this ticket makes work, from the user's perspective, not a layer-by-layer implementation list.

**Blocked by:** the numbers/titles of the tickets that gate this one, or "None (can start immediately)".

**Status:** ready-for-agent

**Vùng chạm:** <tên vùng, cách nhau dấu phẩy>

- [ ] Acceptance criterion 1
- [ ] Acceptance criterion 2

</local-ticket-template>

<issue-template>

## Parent

A reference to the parent issue on the tracker (if the source was an existing issue, otherwise omit this section).

## What to build

The end-to-end behaviour this ticket makes work, from the user's perspective, not layer-by-layer implementation.

## Acceptance criteria

- [ ] Criterion 1
- [ ] Criterion 2

## Blocked by

- A reference to each blocking ticket, or "None (can start immediately)". Omit this section when blockers were set as native edges.

</issue-template>

In either form, avoid specific file paths or code snippets: they go stale fast. Exception: if a prototype produced a snippet that encodes a decision more precisely than prose can (state machine, reducer, schema, type shape), inline it and note briefly that it came from a prototype. Trim to the decision-rich parts, not a working demo, just the important bits.

## ticket-flow

Mục này do gói ticket-flow thêm vào; phần trên là bản gốc, chỉ sửa đúng chỗ ghi dưới đây.

- Nguồn: [`mattpocock/skills`](https://github.com/mattpocock/skills/tree/5beb35b/skills/engineering/to-tickets), commit `5beb35b`, giấy phép MIT (xem [LICENSE](LICENSE)).
- Thay đổi so với bản gốc:
  - Câu gốc bảo người dùng chạy lệnh thiết lập của kho gốc khi chưa có tracker được thay bằng câu trỏ tới hai tệp đi kèm và cấu hình ticket-flow.
  - Ở bước 5, câu "tracker do lệnh thiết lập của kho gốc cấu hình" được thay bằng "tracker đã cấu hình", kèm liên kết tới [issue-tracker-local.md](issue-tracker-local.md).
  - Thêm hai tệp [issue-tracker-local.md](issue-tracker-local.md) và [triage-labels.md](triage-labels.md), lấy từ skill thiết lập của cùng kho, cùng commit (thay đổi của chúng ghi ở cuối từng tệp).
  - Thêm `model: claude-fable-5-2` và `effort: medium` vào phần đầu tệp: model và mức suy luận mặc định của chặng suy nghĩ; chỉ có hiệu lực trong lượt chạy skill, các lượt sau quay về model của phiên.
  - Thêm mục này, gồm các ràng buộc viết ticket của gói: bốn ràng buộc đánh số, rồi ba ràng buộc về cỡ ticket và giao diện: ticket sẵn sàng cho agent có tối đa `maxCriteria` tiêu chí (lớn hơn thì tách), câu nhắc bộ quy tắc giao diện khi cấu hình nói repo có giao diện web (`repo.webUi`), ticket thêm thư viện giao diện vào repo đặt là cần người quyết.
  - Mẫu ticket cục bộ (`local-ticket-template`) có thêm một dòng `**Vùng chạm:** <tên vùng, cách nhau dấu phẩy>` sau dòng `**Status:**`; đây là dòng công cụ đọc lô của gói đọc để xếp lịch theo vùng.
  - Thêm khối ràng buộc chia ticket theo vùng: ticket sẵn sàng cho agent khai vùng chạm (tên vùng lấy từ bản đồ hệ thống khi repo có, không có thì đặt tên nhất quán trong lô); chỉ tách một việc thành nhiều ticket khi các phần chạm vùng khác nhau và chạy cùng lúc được, còn các phần nối tiếp trên cùng một vùng để chung một ticket trong giới hạn số tiêu chí; thêm ticket kiểm giao diện trên trình duyệt ở cuối lô khi repo có giao diện web và lô có ticket đổi phần hiển thị; hai nhánh xử lý tài liệu ghép theo cấu hình `repo.docUpdateTiming` (đưa tên tài liệu ghép dùng chung vào vùng chạm khi sửa cùng commit, không thêm câu nhắc sửa tài liệu vào từng ticket khi sửa cuối lô). Giới hạn số tiêu chí không đổi.

Khi chạy trong gói ticket-flow:

- Đọc cấu hình dự án ở `.claude/ticket-flow.json` trong repo đích để biết ngôn ngữ hội thoại, ngôn ngữ tài liệu, ngôn ngữ commit, thư mục làm việc, lệnh test, tệp thuật ngữ, thư mục ADR (nếu có) và cờ ghép code với tài liệu. Thiếu tệp này thì bảo người dùng chạy `/ticket-flow:setup` trước.
- Tracker là markdown cục bộ theo hai tệp đi kèm; không cần chạy skill thiết lập của kho gốc. Chỉ dùng mẫu ticket cục bộ (`local-ticket-template`): mỗi ticket một tệp `<thư mục làm việc>/<tính-năng>/issues/<NN>-<slug>.md`; thư mục làm việc mặc định là `.scratch/`.
- Hội thoại bằng ngôn ngữ hội thoại; nội dung ticket viết bằng ngôn ngữ tài liệu, giữ nguyên các nhãn của mẫu (`**What to build:**`, `**Blocked by:**`, `**Status:**`, `**Vùng chạm:**`, danh sách `- [ ]`).
- Chỉ đặt hai trạng thái: `ready-for-agent` và `can-nguoi` (cần người quyết; `ready-for-human` là bí danh). Các trạng thái khác (`dang-chay`, `dat`, `hong`, `bi-chan`) do lệnh `/ticket-flow:begin` ghi; skill này không đặt.
- Không tự commit, push hay deploy.
- Quy tắc trong tệp hướng dẫn của repo đích (ví dụ `CLAUDE.md`, `AGENTS.md`) luôn thắng nội dung skill này.

Ràng buộc viết ticket (bắt buộc, thêm vào quy tắc lát cắt dọc ở trên):

1. **Tiêu chí kiểm được bằng lệnh test:** chỉ đặt `ready-for-agent` khi ticket có ít nhất một tiêu chí `- [ ]` kiểm được bằng lệnh test của repo (lệnh test trong cấu hình). Không có tiêu chí như vậy, hoặc dự án chưa khai lệnh test, thì đặt `can-nguoi` và ghi lý do.
2. **Cần người quyết thì đánh dấu cần người:** ticket còn chờ quyết định của người (nghiệp vụ, chọn hướng, duyệt nội dung) đặt `**Status:** can-nguoi`, ghi rõ cần quyết điều gì; không bao giờ đặt `ready-for-agent` cho ticket đó.
3. **Không dựa vào mạng hay thời gian thực:** tiêu chí không được cần mạng, dịch vụ ngoài hay thời gian thực (giờ hệ thống, ngày hôm nay, chờ hẹn giờ). Cần thời điểm hay dữ liệu ngoài thì nêu rằng test cho chúng làm đầu vào cố định.
4. **Ghép code với tài liệu:** khi cấu hình bật cờ ghép code với tài liệu, mỗi ticket có thêm một câu nhắc agent, viết bằng ngôn ngữ tài liệu, ví dụ: "**Tài liệu:** với mỗi tệp code sửa, tìm tài liệu liên quan tới tệp đó và cập nhật trong cùng commit." Cờ tắt thì không thêm câu này.

Ràng buộc chia ticket theo vùng (bắt buộc, cùng hiệu lực với bốn ràng buộc đánh số; đọc `repo.systemMap`, `repo.webUi`, `repo.docCoupling` và `repo.docUpdateTiming` ở `.claude/ticket-flow.json`):

- **Khai vùng chạm:** mỗi ticket đặt `ready-for-agent` phải khai vùng chạm bằng dòng `**Vùng chạm:** <tên vùng, cách nhau dấu phẩy>` của mẫu ticket cục bộ. Tên vùng là nhãn, không phải đường dẫn tệp. Nguồn tên vùng: khi `repo.systemMap` khác null (repo có bản đồ hệ thống) thì đọc tệp bản đồ và dùng đúng tên vùng ở đó; không có bản đồ thì tự đặt tên và dùng nhất quán trong cả lô (cùng một vùng thì cùng một tên ở mọi ticket). Ticket không khai vùng bị lệnh kiểm lô của gói cảnh báo và không được bảo vệ khỏi xung đột khi chạy song song.
- **Chỉ tách khi chạy song song được:** chỉ tách một việc thành nhiều ticket khi các phần chạm vùng khác nhau và chạy cùng lúc được; tách mà các phần vẫn chạm cùng một vùng thì người điều phối phải chạy lần lượt, không rút ngắn được tổng thời gian.
- **Nối tiếp trên cùng một vùng thì chung một ticket:** các phần phải làm nối tiếp trên cùng một vùng để chung một ticket, miễn không vượt `maxCriteria`; chỉ khi vượt giới hạn mới tách theo ràng buộc giới hạn số tiêu chí, và phần sau ghi bị chặn bởi phần trước.
- **Ticket kiểm giao diện trên trình duyệt ở cuối lô:** khi `repo.webUi` là true và lô có ít nhất một ticket đổi phần hiển thị, thêm một ticket kiểm giao diện trên trình duyệt ở cuối lô, bị chặn bởi mọi ticket đổi phần hiển thị trong lô; agent thực hiện từng ticket không mở trình duyệt. Trạng thái của ticket này theo quy tắc sẵn có: không có tiêu chí kiểm được bằng lệnh test thì đặt `can-nguoi`. Repo không có giao diện web, hoặc lô không có ticket đổi phần hiển thị, thì không thêm ticket này.
- **Tài liệu ghép theo thời điểm sửa:** chỉ áp khi `repo.docCoupling` bật. Nếu `repo.docUpdateTiming` là `cung-commit`, đưa tên tài liệu ghép dùng chung (tài liệu mà nhiều ticket cùng phải sửa) vào vùng chạm của các ticket đó, để hai ticket cùng sửa một tài liệu không chạy song song, và giữ câu nhắc **Tài liệu:** của ràng buộc 4. Nếu là `cuoi-lo`, không thêm câu nhắc sửa tài liệu vào từng ticket và không đưa tên tài liệu ghép vào vùng chạm; việc cập nhật tài liệu gom về một bước cuối lô do người điều phối làm.

Ràng buộc về cỡ ticket và giao diện (bắt buộc, cùng hiệu lực với bốn ràng buộc trên; đọc `maxCriteria` và `repo.webUi` ở `.claude/ticket-flow.json`):

- **Giới hạn số tiêu chí:** ticket đặt `ready-for-agent` có tối đa `maxCriteria` tiêu chí `- [ ]` (mặc định 5 khi cấu hình không khai). Lớn hơn thì tách thành nhiều ticket, mỗi ticket vẫn là một lát cắt dọc kiểm được. Lô có ticket sẵn sàng vượt giới hạn bị lệnh kiểm lô của gói báo lỗi trước khi chạy; ticket ở trạng thái khác không bị xét.
- **Câu nhắc giao diện phụ thuộc cấu hình:** khi cấu hình nói repo có giao diện web (`repo.webUi` là true), mỗi ticket đổi phần hiển thị có thêm một câu nhắc agent, viết bằng ngôn ngữ tài liệu, ví dụ: "**Giao diện:** làm theo bộ quy tắc giao diện của gói ticket-flow (GD-1 đến GD-5, tệp `docs/quy-tac-giao-dien.md` trong gói); quy tắc riêng của repo thắng khi mâu thuẫn." Ticket không đổi phần hiển thị, hoặc cấu hình nói repo không có giao diện web, thì không thêm câu này.
- **Thư viện giao diện cần người quyết:** ticket thêm thư viện giao diện vào repo (bộ component, hệ thiết kế, gói CSS hay biểu tượng) là quyết định của người: đặt `**Status:** can-nguoi`, ghi rõ cần quyết thư viện nào và vì sao; không bao giờ đặt `ready-for-agent` cho ticket đó. Dùng lại thư viện đã có trong repo thì không thuộc ràng buộc này.
