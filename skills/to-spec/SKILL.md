---
name: to-spec
description: "Turn the current conversation into a spec and publish it to the project issue tracker: no interview, just synthesis of what you've already discussed."
disable-model-invocation: true
---

This skill takes the current conversation context and codebase understanding and produces a spec. Do NOT interview the user; just synthesize what you already know.

The issue tracker and triage label vocabulary are the two files bundled with this skill: [issue-tracker-local.md](issue-tracker-local.md) and [triage-labels.md](triage-labels.md). Project settings live in `.claude/ticket-flow.json` in the target repo (see the `ticket-flow` section at the end); if that file is missing, tell the user to run `/ticket-flow:setup`.

## Process

1. Explore the repo to understand the current state of the codebase, if you haven't already. Use the project's domain glossary vocabulary throughout the spec, and respect any ADRs in the area you're touching.

2. Sketch out the seams at which you're going to test the feature. Existing seams should be preferred to new ones. Use the highest seam possible. If new seams are needed, propose them at the highest point you can. The fewer seams across the codebase, the better - the ideal number is one.

Check with the user that these seams match their expectations.

3. Write the spec using the template below, then publish it to the project issue tracker. Apply the `ready-for-agent` triage label - no need for additional triage.

<spec-template>

## Problem Statement

The problem that the user is facing, from the user's perspective.

## Solution

The solution to the problem, from the user's perspective.

## User Stories

A LONG, numbered list of user stories. Each user story should be in the format of:

1. As an <actor>, I want a <feature>, so that <benefit>

<user-story-example>
1. As a mobile bank customer, I want to see balance on my accounts, so that I can make better informed decisions about my spending
</user-story-example>

This list of user stories should be extremely extensive and cover all aspects of the feature.

## Implementation Decisions

A list of implementation decisions that were made. This can include:

- The modules that will be built/modified
- The interfaces of those modules that will be modified
- Technical clarifications from the developer
- Architectural decisions
- Schema changes
- API contracts
- Specific interactions

Do NOT include specific file paths or code snippets. They may end up being outdated very quickly.

Exception: if a prototype produced a snippet that encodes a decision more precisely than prose can (state machine, reducer, schema, type shape), inline it within the relevant decision and note briefly that it came from a prototype. Trim to the decision-rich parts, not a working demo, just the important bits.

## Testing Decisions

A list of testing decisions that were made. Include:

- A description of what makes a good test (only test external behavior, not implementation details)
- Which modules will be tested
- Prior art for the tests (i.e. similar types of tests in the codebase)

## Out of Scope

A description of the things that are out of scope for this spec.

## Further Notes

Any further notes about the feature.

</spec-template>

## ticket-flow

Mục này do gói ticket-flow thêm vào; phần trên là bản gốc, chỉ sửa đúng chỗ ghi dưới đây.

- Nguồn: [`mattpocock/skills`](https://github.com/mattpocock/skills/tree/5beb35b/skills/engineering/to-spec), commit `5beb35b`, giấy phép MIT (xem [LICENSE](LICENSE)).
- Thay đổi so với bản gốc:
  - Câu gốc bảo người dùng chạy lệnh thiết lập của kho gốc khi chưa có tracker được thay bằng câu trỏ tới hai tệp đi kèm và cấu hình ticket-flow.
  - Thêm hai tệp [issue-tracker-local.md](issue-tracker-local.md) và [triage-labels.md](triage-labels.md), lấy từ skill thiết lập của cùng kho, cùng commit (thay đổi của chúng ghi ở cuối từng tệp).
  - Thêm mục này, gồm luật lấy mục "Problem Statement" và "Out of Scope" từ thẻ mục tiêu, và luật mỗi user story thuộc ít nhất một dòng mục tiêu.

Khi chạy trong gói ticket-flow:

- Đọc cấu hình dự án ở `.claude/ticket-flow.json` trong repo đích để biết ngôn ngữ hội thoại, ngôn ngữ tài liệu, ngôn ngữ commit, thư mục làm việc, tệp thuật ngữ và thư mục ADR (nếu có). Thiếu tệp này thì bảo người dùng chạy `/ticket-flow:setup` trước.
- Tracker là markdown cục bộ theo hai tệp đi kèm; không cần chạy skill thiết lập của kho gốc. Spec ghi ở `<thư mục làm việc>/<tính-năng>/spec.md`; thư mục làm việc mặc định là `.scratch/`.
- Hội thoại bằng ngôn ngữ hội thoại; nội dung spec viết bằng ngôn ngữ tài liệu, giữ nguyên các tiêu đề mục của mẫu.
- "Domain glossary" là tệp thuật ngữ, "ADRs" là thư mục ADR trong cấu hình; dự án không có thì bỏ qua.
- Ràng buộc viết spec và ticket lấy bằng lệnh `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" rang-buoc-viet-ticket .` chạy ở gốc repo đích (theo cấu hình của repo), không dựa vào danh sách chép tay.
- Thẻ mục tiêu: đọc `<thư mục làm việc>/<tính-năng>/muc-tieu.md` (thẻ đã duyệt, không sửa). Mục "Problem Statement" lấy từ mục "Vấn đề cần giải quyết" của thẻ và mục "Out of Scope" lấy từ mục "Ngoài phạm vi" của thẻ; không viết lại cho khác ý. Mỗi user story thuộc ít nhất một dòng mục tiêu của thẻ (ghi mã M1, M2… trong câu); story không thuộc dòng nào thì bỏ.
- Không tự commit, push hay deploy.
- Quy tắc trong tệp hướng dẫn của repo đích (ví dụ `CLAUDE.md`, `AGENTS.md`) luôn thắng nội dung skill này.
