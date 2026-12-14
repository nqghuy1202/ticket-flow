---
name: to-tickets
description: Break a plan, spec, or the current conversation into a set of tracer-bullet tickets, each declaring its blocking edges, published to the configured tracker (edges as text in one file per ticket locally, or native blocking links on a real tracker).
disable-model-invocation: true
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

**Phục vụ:** M1, M2

**Blocked by:** the numbers/titles of the tickets that gate this one, or "None (can start immediately)".

**Status:** ready-for-agent

**Vùng chạm:** <tên vùng, cách nhau dấu phẩy>

**Loại việc:** <thêm mới | chuyển đổi | logic | rà toàn bộ | tài liệu>

**Nguồn sửa:** <vòng thử | ghi chú review | người dùng báo | nhánh lô cũ; chỉ cho ticket sửa, xóa dòng này khi không phải ticket sửa; nguồn vòng thử kèm dòng **Mã lỗi gốc:** là mã lỗi của báo cáo thử>

**Lệnh test của vùng:** <lệnh test của vùng chạm, lấy từ bản đồ hệ thống hoặc do người viết ticket dò; bỏ dòng này khi không biết>

## Hiện trạng phải giữ

- <một hành vi hiện tại phải giữ nguyên, mỗi dòng một hành vi>

## Ca hỏng

| Ca | Kết quả mong đợi |
| --- | --- |
| <lỗi lạ hoặc phản hồi không mong đợi, rỗng, hết giờ, gửi lặp, đầu vào ghép vào đường dẫn hay câu truy vấn> | <điều phải xảy ra> |

## Ví dụ đã chốt

- <ví dụ số do người dùng xác nhận: đầu vào và kết quả, mỗi dòng một ví dụ; ticket loại logic bắt buộc có mục này, không có quy tắc có đơn vị thì ghi "không có quy tắc có đơn vị">

## Tài liệu ghép phải sửa

- <tệp tài liệu ghép với tệp code ticket sửa, mỗi dòng một tệp; chỉ khi repo bật ghép code với tài liệu và sửa cùng commit; được ghi đường dẫn như mục "Sự kiện đã kiểm">

## Danh sách

Số lượng: <N>
Cách lập: <cách lập danh sách này để người khác lập lại được>

- <mục 1>
- <mục 2>

## Sự kiện đã kiểm

- <con số, tên hay vị trí đã đối chiếu với code>
- Commit lúc kiểm: <mã commit>

## Kế hoạch thực hiện

- `<tệp phải sửa>`: `<ký hiệu phải sửa>`
- `<tệp tạo mới>` (tạo mới): <mô tả tệp>
- Pattern sẵn có dùng lại: `<tệp>`: `<ký hiệu>`
- `<tệp test>`: đầu vào <đầu vào cụ thể>, kết quả <kết quả mong đợi>
- Commit lúc lập: <mã commit>

## Vùng ảnh hưởng

- `<tệp>`: `<ký hiệu>` — phải sửa theo
- `<tệp>`: `<ký hiệu>` — phải giữ (test: `<tệp test>`)
- Cách tìm: <lệnh tìm đã dùng>

## Mẫu thật đã xem

- <cấu trúc đã thấy của tệp, bảng hay số liệu có sẵn, không chép nội dung dòng dữ liệu; hoặc "không đọc dữ liệu có sẵn"; hoặc "chưa có mẫu thật">

## Kịch bản thử

### <tên kịch bản>

**Vai trò:** <vai trò cần đăng nhập, hoặc "Không">

1. <bước thử>
2. <bước ghi dữ liệu> (ghi dữ liệu)

**Kết quả mong đợi:** <điều người thử thấy>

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
  - Thêm mục này, gồm các ràng buộc viết ticket của gói: bốn ràng buộc đánh số, rồi ba ràng buộc về cỡ ticket và giao diện: ticket sẵn sàng cho agent nên có tối đa `maxCriteria` tiêu chí (mức gợi ý, vượt chỉ bị cảnh báo), câu nhắc bộ quy tắc giao diện khi cấu hình nói repo có giao diện web (`repo.webUi`), ticket thêm thư viện giao diện vào repo đặt là cần người quyết.
  - Mẫu ticket cục bộ (`local-ticket-template`) có thêm một dòng `**Vùng chạm:** <tên vùng, cách nhau dấu phẩy>` sau dòng `**Status:**`; đây là dòng công cụ đọc lô của gói đọc để xếp lịch theo vùng.
  - Thêm khối ràng buộc chia ticket theo vùng: ticket sẵn sàng cho agent khai vùng chạm (tên vùng lấy từ bản đồ hệ thống khi repo có, không có thì đặt tên nhất quán trong lô); chỉ tách một việc thành nhiều ticket khi các phần chạm vùng khác nhau và chạy cùng lúc được, còn các phần nối tiếp trên cùng một vùng để chung một ticket; thêm ticket kiểm giao diện trên trình duyệt ở cuối lô khi repo có giao diện web và lô có ticket đổi phần hiển thị; hai nhánh xử lý tài liệu ghép theo cấu hình `repo.docUpdateTiming` (đưa tên tài liệu ghép dùng chung vào vùng chạm khi sửa cùng commit, không thêm câu nhắc sửa tài liệu vào từng ticket khi sửa cuối lô). Mức gợi ý số tiêu chí đổi ở lần sửa sau cùng, ghi ở dòng dưới.
  - Thêm khối dạng dòng sự kiện: quy định dạng dòng của mục "Sự kiện đã kiểm" (tệp và tên ký hiệu, không số dòng) và việc chạy lệnh-con `kiem-su-kien` trước khi trình ticket; mặc định của mức gợi ý số tiêu chí trong câu ràng buộc là 3 theo cấu hình.
  - Lần sửa chặng suy nghĩ đường nhanh: bỏ mức thời gian cố định cho từng ticket; chia ticket theo chức năng (mỗi chức năng một ticket xuyên các tầng, chỉ tách khi hai phần khai vùng chạm rời nhau); giới hạn số tiêu chí thành mức gợi ý chỉ sinh cảnh báo; mẫu ticket có thêm mục `## Ví dụ đã chốt`, mục `## Tài liệu ghép phải sửa` và dòng `**Lệnh test của vùng:**`, kèm luật khi nào cần từng mục.
  - Mẫu ticket cục bộ có thêm dòng `**Loại việc:**` và các mục `## Hiện trạng phải giữ`, `## Ca hỏng`, `## Danh sách`, `## Sự kiện đã kiểm`, `## Kịch bản thử`, đúng dạng công cụ kiểm lô của gói chấp nhận (loại việc nào cần mục nào, xem khối luật mới ở dưới).
  - Thêm khối luật chia ticket theo loại việc, bằng chứng và người: khai loại việc và ba mục theo loại, mục "Sự kiện đã kiểm" kèm commit (luật không ghi đường dẫn chỉ nới riêng cho mục này), mục "Kịch bản thử" (ticket sửa lỗi ghi các bước gây lỗi cũ), cấm tiêu chí hành vi dạng dò chuỗi trong mã nguồn, gom tiêu chí bố cục không test được vào ticket kiểm mắt chờ vòng tự thử, khai tài liệu dùng chung thành vùng, chia việc soạn review bảo mật và hướng dẫn vận hành cho agent, ticket cần người chỉ ba loại. Luật "avoid specific file paths" của khối này nới riêng cho mục "Sự kiện đã kiểm"; hai mục mới ở dòng dưới được nới thêm.
  - Thêm khối luật thẻ mục tiêu: mẫu ticket cục bộ có thêm dòng `**Phục vụ:**` (đặt sau `**What to build:**`), kèm luật loại ticket không gắn được dòng mục tiêu nào khỏi lô, luật dừng hỏi người dùng khi lô vượt ngưỡng số ticket `maxTickets`, và việc lấy ràng buộc viết ticket bằng lệnh-con `rang-buoc-viet-ticket` của `tf-lo`.
  - Thêm khối luật kế hoạch thực hiện, vùng ảnh hưởng, mẫu thật và nguồn sửa (lần sửa này): mẫu ticket cục bộ có thêm dòng `**Nguồn sửa:**` (tuỳ chọn, chỉ cho ticket sửa) và ba mục `## Kế hoạch thực hiện`, `## Vùng ảnh hưởng`, `## Mẫu thật đã xem`; khối luật nêu kế hoạch (tệp, ký hiệu, pattern, test kèm đầu vào và kết quả, commit lúc lập), vùng ảnh hưởng kèm cách tìm, mẫu thật không chép dòng dữ liệu, bốn nguồn sửa, ngoại lệ ghi đường dẫn cho hai mục mới, và việc chạy lệnh kiểm sự kiện (nay kiểm cả kế hoạch) tới khi thoát 0 trước khi trình.

Khi chạy trong gói ticket-flow:

- Đọc cấu hình dự án ở `.claude/ticket-flow.json` trong repo đích để biết ngôn ngữ hội thoại, ngôn ngữ tài liệu, ngôn ngữ commit, thư mục làm việc, lệnh test, tệp thuật ngữ, thư mục ADR (nếu có) và cờ ghép code với tài liệu. Thiếu tệp này thì bảo người dùng chạy `/ticket-flow:setup` trước.
- Tracker là markdown cục bộ theo hai tệp đi kèm; không cần chạy skill thiết lập của kho gốc. Chỉ dùng mẫu ticket cục bộ (`local-ticket-template`): mỗi ticket một tệp `<thư mục làm việc>/<tính-năng>/issues/<NN>-<slug>.md`; thư mục làm việc mặc định là `.scratch/`.
- Hội thoại bằng ngôn ngữ hội thoại; nội dung ticket viết bằng ngôn ngữ tài liệu, giữ nguyên các nhãn của mẫu (`**What to build:**`, `**Blocked by:**`, `**Status:**`, `**Vùng chạm:**`, `**Loại việc:**`, các đề mục `## Hiện trạng phải giữ`, `## Ca hỏng`, `## Danh sách`, `## Sự kiện đã kiểm`, `## Kịch bản thử`, danh sách `- [ ]`).
- Chỉ đặt hai trạng thái: `ready-for-agent` và `can-nguoi` (cần người quyết; `ready-for-human` là bí danh). Các trạng thái khác (`dang-chay`, `dat`, `hong`, `bi-chan`) do lệnh `/ticket-flow:begin` ghi; skill này không đặt.
- Không tự commit, push hay deploy.
- Quy tắc trong tệp hướng dẫn của repo đích (ví dụ `CLAUDE.md`, `AGENTS.md`) luôn thắng nội dung skill này.

Ràng buộc viết ticket (bắt buộc, thêm vào quy tắc lát cắt dọc ở trên):

1. **Tiêu chí kiểm được bằng lệnh test:** chỉ đặt `ready-for-agent` khi ticket có ít nhất một tiêu chí `- [ ]` kiểm được bằng lệnh test của repo (lệnh test trong cấu hình). Không có tiêu chí như vậy, hoặc dự án chưa khai lệnh test, thì đặt `can-nguoi` và ghi lý do.
2. **Cần người quyết thì đánh dấu cần người:** ticket còn chờ quyết định của người (nghiệp vụ, chọn hướng, duyệt nội dung) đặt `**Status:** can-nguoi`, ghi rõ cần quyết điều gì; không bao giờ đặt `ready-for-agent` cho ticket đó.
3. **Không dựa vào mạng hay thời gian thực:** tiêu chí không được cần mạng, dịch vụ ngoài hay thời gian thực (giờ hệ thống, ngày hôm nay, chờ hẹn giờ). Cần thời điểm hay dữ liệu ngoài thì nêu rằng test cho chúng làm đầu vào cố định.
4. **Ghép code với tài liệu:** khi cấu hình bật cờ ghép code với tài liệu, mỗi ticket có thêm một câu nhắc agent, viết bằng ngôn ngữ tài liệu, ví dụ: "**Tài liệu:** với mỗi tệp code sửa, tìm tài liệu liên quan tới tệp đó và cập nhật trong cùng commit." Cờ tắt thì không thêm câu này.

Luật chia ticket theo loại việc, bằng chứng và người (bắt buộc, cùng hiệu lực với bốn ràng buộc đánh số; mẫu ticket cục bộ ở trên có sẵn mọi dòng và mục này, xóa mục không thuộc loại việc của ticket; công cụ kiểm lô của gói, lệnh-con `kiem` của `tf-lo`, từ chối ticket thiếu mục bắt buộc, và lệnh-con `kich-ban` in các kịch bản thử của lô):

- **Khai loại việc:** mỗi ticket có dòng `**Loại việc:** <loại>` ngay dưới dòng `**Vùng chạm:**`, giá trị là một trong năm loại `thêm mới`, `chuyển đổi`, `logic`, `rà toàn bộ`, `tài liệu`; chọn theo việc chính của ticket. Loại việc quyết định ticket phải có mục nào ở ba bullet dưới đây; ticket cũ không khai loại việc vẫn chạy nhưng ticket viết mới phải khai.
- **Ticket chuyển đổi có mục hiện trạng phải giữ:** ticket `chuyển đổi` (đổi cách làm mà hành vi ngoài giữ nguyên) có mục `## Hiện trạng phải giữ`, mỗi dòng một hành vi hiện tại phải giữ nguyên; mỗi dòng thành một tiêu chí `- [ ]` có test khóa hành vi đó (agent viết test khóa hiện trạng trước khi sửa). Trong mục chỉ dùng gạch đầu dòng thường: dòng `- [ ]` nằm trong mục bị đọc là tiêu chí và đóng mục.
- **Ticket logic có bảng ca hỏng:** ticket `logic` có mục `## Ca hỏng` dạng bảng hai cột (ca, kết quả mong đợi), gồm các ca: lỗi lạ hoặc phản hồi không mong đợi, rỗng, hết giờ, gửi lặp, đầu vào ghép vào đường dẫn hay câu truy vấn; mỗi ca có kết quả mong đợi, ca nào không áp dụng thì ghi lý do thay vì bỏ im lặng; ca đáng kiểm thành tiêu chí có test.
- **Ticket logic có ví dụ đã chốt:** ticket `logic` có mục `## Ví dụ đã chốt`: mỗi quy tắc có đơn vị, mốc hay biên có một ví dụ số (đầu vào và kết quả) do người dùng xác nhận ở bước grill, mỗi dòng một ví dụ; ví dụ đó thành ca kiểm của ticket. Ticket logic không có quy tắc có đơn vị, mốc hay biên thì ghi "không có quy tắc có đơn vị" thay vì bỏ mục; công cụ kiểm lô từ chối ticket logic thiếu mục. Loại việc khác chỉ thêm mục khi ticket có quy tắc như vậy.
- **Tài liệu ghép phải sửa:** khi `repo.docCoupling` bật và `repo.docUpdateTiming` là `cung-commit`, ticket có mục `## Tài liệu ghép phải sửa` liệt kê tệp tài liệu ghép với các tệp code ticket sửa, do người viết ticket dò theo cách repo khai (`repo.docCouplingRule`); mục này được ghi đường dẫn như mục "Sự kiện đã kiểm", và agent sửa các tài liệu đó ngay trong lần commit đầu. Cờ ghép tắt hoặc `repo.docUpdateTiming` là `cuoi-lo` thì xóa mục này.
- **Lệnh test của vùng:** khi biết lệnh test của vùng chạm (từ bản đồ hệ thống hoặc do người viết ticket dò), ghi một dòng `**Lệnh test của vùng:** <lệnh>` để agent chạy ngay; không biết thì bỏ dòng, không đoán.
- **Ticket rà toàn bộ có danh sách đếm được:** ticket `rà toàn bộ` (mọi trang, mọi danh sách, mọi nơi gọi) có mục `## Danh sách` với dòng `Số lượng: <N>`, dòng `Cách lập:` nói cách lập danh sách để người khác lập lại ra cùng kết quả, rồi mỗi mục một dòng; chữ "mọi" trong tiêu chí trỏ về danh sách này, không để "mọi" mơ hồ.
- **Sự kiện đã kiểm:** mọi ticket trừ loại `tài liệu` có mục `## Sự kiện đã kiểm`. Người viết ticket tự đối chiếu với code thật lúc viết (đọc code, không lấy từ trí nhớ hay từ spec) mọi con số, tên hàm, lệnh, trường và vị trí mà ticket dựa vào, ghi mỗi sự kiện một dòng, kèm một dòng `Commit lúc kiểm: <mã commit>` với mã băm của commit hiện tại trên nhánh. Người điều phối không thêm sự kiện về code vào lời giao việc, nên ticket thiếu sự kiện thì agent phải tự đoán. Công cụ kiểm lô báo lỗi khi thiếu mục hoặc thiếu commit. Ngoại lệ về đường dẫn: luật "avoid specific file paths" của mẫu chỉ nới cho mục này và hai mục "Kế hoạch thực hiện", "Vùng ảnh hưởng" (khối luật kế hoạch ở dưới), được ghi đường dẫn tệp và tên ký hiệu để agent mở đúng chỗ; mọi phần khác của ticket (mô tả, tiêu chí, hiện trạng, ca hỏng, danh sách, kịch bản) vẫn không ghi đường dẫn tệp hay đoạn code.
- **Kịch bản thử:** ticket có hành vi nhìn thấy được (người dùng cuối, hoặc người chạy lệnh, thấy kết quả) có mục `## Kịch bản thử`: mỗi kịch bản một đề mục `###` (tên), dòng `**Vai trò:**` (bỏ dòng này hoặc ghi "Không" nếu không cần đăng nhập), các bước đánh số (bước ghi dữ liệu có đuôi "(ghi dữ liệu)"), dòng `**Kết quả mong đợi:**`. Ticket không có hành vi nhìn thấy được ghi dưới đề mục đó `Không có kịch bản thử. Lý do: <lý do>`. Ticket sửa lỗi có ít nhất một kịch bản ghi các bước gây lỗi cũ (từ lúc mở đến lúc lỗi hiện ra) với kết quả mong đợi là lỗi không còn, để vòng tự thử kiểm đúng lỗi đó đã hết. Không viết bước dạng `- [ ]`.
- **Tiêu chí hành vi không dò chuỗi trong mã nguồn:** không viết tiêu chí hành vi dạng "chuỗi X có trong tệp Y" hay "tệp Y chứa Z"; tiêu chí hành vi phải kiểm bằng cách chạy code thật (gọi hàm, chạy lệnh trên dữ liệu tạm) rồi kiểm đầu ra, mã thoát hay tệp được ghi. Chỉ tiêu chí nói về chính văn bản (nội dung skill, lệnh hay tài liệu là sản phẩm của ticket) mới được kiểm bằng dò nội dung văn bản.
- **Tiêu chí bố cục không test được:** tiêu chí về bố cục, khoảng cách, màu, cảm giác nhìn mà lệnh test không kiểm được không được viết thành tiêu chí giả kiểm bằng test tĩnh; gom chúng vào một ticket kiểm mắt ở cuối lô (`can-nguoi`), bị chặn bởi mọi ticket sinh ra phần hiển thị đó, và ghi rõ trong phần "What to build" của ticket kiểm mắt rằng ticket chờ vòng tự thử của lô, chỉ mở cho người khi vòng tự thử đã xong.
- **Tài liệu dùng chung khai thành vùng:** khi ticket chắc chắn sửa một tệp tài liệu dùng chung (hướng dẫn sử dụng, phần giới thiệu, bảng định tuyến, chỉ mục), vùng chạm của ticket có tên vùng cho tài liệu đó, và mọi ticket sửa tài liệu đó dùng cùng tên vùng, để hai ticket không chạy song song trên cùng một tệp. Luật này áp cả khi repo không bật ghép code với tài liệu; tên vùng vẫn là nhãn, không phải đường dẫn.
- **Việc soạn review bảo mật và hướng dẫn vận hành chia cho agent:** việc soạn bản review bảo mật và soạn hướng dẫn vận hành là việc agent làm được: chia thành ticket `ready-for-agent` (loại `tài liệu`, hoặc loại khác khi có kèm kiểm bằng test), không đặt `can-nguoi`. Người chỉ còn bước duyệt bản đã soạn, là ticket `can-nguoi` riêng bị chặn bởi ticket soạn.
- **Ticket cần người chỉ ba loại:** ticket `can-nguoi` chỉ thuộc một trong ba loại: duyệt (duyệt bản đã soạn, quyết định nghiệp vụ hay chọn hướng), kiểm mắt sau vòng tự thử (ticket kiểm mắt ở trên), và việc ngoài repo (cài đặt, tài khoản, phát hành, việc phải làm ở máy hay dịch vụ khác). Việc nào agent làm được trong repo thì không đặt `can-nguoi`: tách phần agent làm được thành ticket riêng. Ghi loại của ticket cần người ngay đầu "What to build".

Ràng buộc chia ticket theo vùng (bắt buộc, cùng hiệu lực với bốn ràng buộc đánh số; đọc `repo.systemMap`, `repo.webUi`, `repo.docCoupling` và `repo.docUpdateTiming` ở `.claude/ticket-flow.json`):

- **Khai vùng chạm:** mỗi ticket đặt `ready-for-agent` phải khai vùng chạm bằng dòng `**Vùng chạm:** <tên vùng, cách nhau dấu phẩy>` của mẫu ticket cục bộ. Tên vùng là nhãn, không phải đường dẫn tệp. Nguồn tên vùng: khi `repo.systemMap` khác null (repo có bản đồ hệ thống) thì đọc tệp bản đồ và dùng đúng tên vùng ở đó; không có bản đồ thì tự đặt tên và dùng nhất quán trong cả lô (cùng một vùng thì cùng một tên ở mọi ticket). Ticket không khai vùng bị lệnh kiểm lô của gói cảnh báo và không được bảo vệ khỏi xung đột khi chạy song song.
- **Mỗi chức năng một ticket:** chia theo chức năng, không chia theo tầng: mỗi chức năng một ticket đi xuyên các tầng cần thiết (dữ liệu, logic, giao diện, test), để một agent giữ trọn ngữ cảnh của chức năng đó. Không chia theo thời lượng: không đặt mức thời gian cho từng ticket.
- **Chỉ tách khi chạy song song được:** chỉ tách một việc thành nhiều ticket khi hai phần khai vùng chạm rời nhau và chạy cùng lúc được; tách mà các phần vẫn chạm cùng một vùng thì người điều phối phải chạy lần lượt, không rút ngắn được tổng thời gian.
- **Nối tiếp trên cùng một vùng thì chung một ticket:** các phần phải làm nối tiếp trên cùng một vùng để chung một ticket, kể cả khi số tiêu chí vượt mức gợi ý `maxCriteria` (chỉ bị cảnh báo); nếu vẫn tách vì lý do khác thì phần sau ghi bị chặn bởi phần trước.
- **Ticket kiểm giao diện trên trình duyệt ở cuối lô:** khi `repo.webUi` là true và lô có ít nhất một ticket đổi phần hiển thị, thêm một ticket kiểm giao diện trên trình duyệt ở cuối lô, bị chặn bởi mọi ticket đổi phần hiển thị trong lô; agent thực hiện từng ticket không mở trình duyệt. Trạng thái của ticket này theo quy tắc sẵn có: không có tiêu chí kiểm được bằng lệnh test thì đặt `can-nguoi`. Repo không có giao diện web, hoặc lô không có ticket đổi phần hiển thị, thì không thêm ticket này.
- **Tài liệu ghép theo thời điểm sửa:** chỉ áp khi `repo.docCoupling` bật. Nếu `repo.docUpdateTiming` là `cung-commit`, đưa tên tài liệu ghép dùng chung (tài liệu mà nhiều ticket cùng phải sửa) vào vùng chạm của các ticket đó, để hai ticket cùng sửa một tài liệu không chạy song song, và giữ câu nhắc **Tài liệu:** của ràng buộc 4. Nếu là `cuoi-lo`, không thêm câu nhắc sửa tài liệu vào từng ticket và không đưa tên tài liệu ghép vào vùng chạm; việc cập nhật tài liệu gom về một bước cuối lô do người điều phối làm.

Dạng dòng sự kiện (cùng hiệu lực với các khối trên): mỗi dòng của mục "Sự kiện đã kiểm" ghi theo tệp và tên ký hiệu, không ghi số dòng (số dòng lệch ngay khi code đổi). Mỗi dòng một tệp, đúng dạng lệnh kiểm sự kiện đọc được, ví dụ:
- `lib/tickets/facts.mjs`: `parseFactLines`, `checkFacts`
Dòng "Commit lúc kiểm" và dòng mô tả không có tệp thì viết như cũ. Người viết ticket chạy `tf-lo kiem-su-kien <tệp-ticket>` (lệnh-con của công cụ `bin/tf-lo.mjs` trong gói) trước khi trình ticket và sửa mọi dòng lệch tới khi lệnh thoát 0.

Luật kế hoạch thực hiện, vùng ảnh hưởng, mẫu thật và nguồn sửa (bắt buộc, cùng hiệu lực với các khối trên; mẫu ticket cục bộ có sẵn dòng và ba mục này, xóa mục không thuộc ticket; công cụ kiểm lô đọc đúng dạng dưới đây):

- **Kế hoạch thực hiện:** mọi ticket trừ loại `tài liệu` có mục `## Kế hoạch thực hiện`. Người viết ticket đọc code rồi ghi, mỗi dòng một việc: tệp và ký hiệu phải sửa (`` `lib/a.mjs`: `hàm` ``), tệp tạo mới (dòng có chữ "tạo mới"), pattern sẵn có phải dùng lại (tìm trong repo trước, không dựng mới), từng test phải viết kèm đầu vào cụ thể và kết quả mong đợi (`` `test/a.test.mjs`: đầu vào …, kết quả … ``), và dòng `Commit lúc lập: <mã commit>`; thiếu dòng commit thì công cụ kiểm lô báo lỗi.
- **Vùng ảnh hưởng:** mọi ticket trừ loại `tài liệu` có mục `## Vùng ảnh hưởng`. Với từng ký hiệu sẽ sửa, người viết tự tìm mọi nơi gọi và mọi phụ thuộc (không chờ agent tìm), ghi mỗi nơi một dòng với nhãn `phải sửa theo` hoặc `phải giữ`; dòng `phải giữ` kèm tệp test chứng minh (`(test: tệp)`). Ghi cách tìm bằng dòng `Cách tìm: <lệnh đã dùng>` (vd lệnh `grep -rn` trên tên ký hiệu); không có nơi nào thì ghi dòng `không có nơi gọi nào` kèm dòng "Cách tìm". Thiếu dòng "Cách tìm" hoặc dòng `phải giữ` thiếu test thì công cụ kiểm lô báo lỗi.
- **Mẫu thật đã xem:** ticket đọc tệp, bảng hay số liệu có sẵn (tệp cấu hình, dữ liệu, đầu ra của công cụ) thì người viết mở mẫu thật hoặc đo hiện trạng rồi ghi cấu trúc đã thấy (tên cột, trường, dạng giá trị, số lượng) vào mục `## Mẫu thật đã xem`; không chép nội dung dòng dữ liệu (có thể là dữ liệu thật hay bí mật). Ticket không đọc dữ liệu có sẵn ghi "không đọc dữ liệu có sẵn"; chưa có mẫu thì ghi "chưa có mẫu thật" (công cụ kiểm lô cảnh báo, không chặn).
- **Nguồn sửa:** ticket sửa (sửa lỗi hay làm lại việc đã có) khai dòng `**Nguồn sửa:**` là một trong bốn nguồn: `vòng thử`, `ghi chú review`, `người dùng báo`, `nhánh lô cũ`. Nguồn `vòng thử` kèm dòng `**Mã lỗi gốc:**` ghi mã lỗi của báo cáo thử. Ticket không phải ticket sửa thì bỏ dòng này (tuỳ chọn); giá trị ngoài bốn nguồn bị công cụ kiểm lô báo lỗi.
- **Ngoại lệ ghi đường dẫn:** luật "avoid specific file paths" của mẫu nới thêm cho hai mục `## Kế hoạch thực hiện` và `## Vùng ảnh hưởng`, ngoài mục "Sự kiện đã kiểm": ba mục này được ghi đường dẫn tệp và tên ký hiệu; mọi phần khác của ticket vẫn không ghi.
- **Chạy lệnh kiểm trước khi trình:** trước khi trình ticket, chạy `tf-lo kiem-su-kien <tệp-ticket>` (nay kiểm cả mục "Kế hoạch thực hiện" lẫn "Sự kiện đã kiểm" với code thật) và `tf-lo kiem` trên lô, sửa mọi dòng lệch tới khi lệnh thoát 0.

Ràng buộc về cỡ ticket và giao diện (bắt buộc, cùng hiệu lực với bốn ràng buộc trên; đọc `maxCriteria` và `repo.webUi` ở `.claude/ticket-flow.json`):

- **Mức gợi ý số tiêu chí:** ticket đặt `ready-for-agent` nên có tối đa `maxCriteria` tiêu chí `- [ ]` (mặc định 3 khi cấu hình không khai). Đây chỉ là mức gợi ý, không phải trần cứng: vượt thì lệnh kiểm lô của gói chỉ sinh cảnh báo, lô vẫn hợp lệ; ticket của một chức năng đi xuyên các tầng được vượt khi không tách được mà vẫn là lát cắt dọc kiểm được. Ticket ở trạng thái khác không bị xét.
- **Câu nhắc giao diện phụ thuộc cấu hình:** khi cấu hình nói repo có giao diện web (`repo.webUi` là true), mỗi ticket đổi phần hiển thị có thêm một câu nhắc agent, viết bằng ngôn ngữ tài liệu, ví dụ: "**Giao diện:** làm theo bộ quy tắc giao diện của gói ticket-flow (GD-1 đến GD-5, tệp `docs/quy-tac-giao-dien.md` trong gói); quy tắc riêng của repo thắng khi mâu thuẫn." Ticket không đổi phần hiển thị, hoặc cấu hình nói repo không có giao diện web, thì không thêm câu này.
- **Thư viện giao diện cần người quyết:** ticket thêm thư viện giao diện vào repo (bộ component, hệ thiết kế, gói CSS hay biểu tượng) là quyết định của người: đặt `**Status:** can-nguoi`, ghi rõ cần quyết thư viện nào và vì sao; không bao giờ đặt `ready-for-agent` cho ticket đó. Dùng lại thư viện đã có trong repo thì không thuộc ràng buộc này.

Luật thẻ mục tiêu (bắt buộc, cùng hiệu lực với các ràng buộc trên):

- **Ràng buộc lấy từ công cụ:** trước khi chia ticket, chạy `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" rang-buoc-viet-ticket .` ở gốc repo đích và làm theo danh sách in ra (theo cấu hình của repo), không dựa vào danh sách chép tay hay trí nhớ của hội thoại.
- **Dòng phục vụ:** dòng `**Phục vụ:** M1, M2` của mẫu ticket chỉ là ví dụ dạng dòng: thay bằng mã thật của thẻ. Đọc thẻ mục tiêu `<thư mục làm việc>/<tính-năng>/muc-tieu.md` (đã duyệt, không sửa). Mỗi ticket, kể cả ticket sửa, có dòng `**Phục vụ:** M1, M2…` nêu mã các dòng mục tiêu của thẻ mà nó phục vụ; mã phải có trong thẻ.
- **Loại ticket không gắn được mục tiêu:** ticket không gắn được dòng mục tiêu nào thì loại khỏi lô, không viết tệp cho nó, và nêu cho người dùng ticket nào bị loại cùng lý do.
- **Dừng hỏi khi vượt ngưỡng:** đếm số ticket sẽ vào lô. Vượt số ticket tối đa `maxTickets` của cấu hình (mặc định 8; chia ra 9 ticket với ngưỡng 8 là vượt) thì dừng và hỏi người dùng tách lô hay xác nhận giữ, trước khi viết bất kỳ tệp ticket nào; chia ra đúng bằng ngưỡng (8 ticket với ngưỡng 8) hoặc ít hơn thì đi tiếp.
