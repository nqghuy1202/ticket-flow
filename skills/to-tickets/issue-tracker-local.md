# Issue tracker: Local Markdown

Issues and specs for this repo live as markdown files in `.scratch/`.

## Conventions

- One feature per directory: `.scratch/<feature-slug>/`
- The spec is `.scratch/<feature-slug>/spec.md`
- Implementation issues are one file per ticket at `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01`, never a single combined tickets file
- Triage state is recorded as a `Status:` line near the top of each issue file (see `triage-labels.md` for the role strings)
- Comments and conversation history append to the bottom of the file under a `## Comments` heading

## When a skill says "publish to the issue tracker"

Create a new file under `.scratch/<feature-slug>/` (creating the directory if needed).

## When a skill says "fetch the relevant ticket"

Read the file at the referenced path. The user will normally pass the path or the issue number directly.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a file with one **child** file per ticket.

- **Map**: `.scratch/<effort>/map.md` (the Notes / Decisions-so-far / Fog body).
- **Child ticket**: `.scratch/<effort>/issues/NN-<slug>.md`, numbered from `01`, with the question in the body. A `Type:` line records the ticket type (`research`/`prototype`/`grilling`/`task`); a `Status:` line records `claimed`/`resolved`.
- **Blocking**: a `Blocked by: NN, NN` line near the top. A ticket is unblocked when every file it lists is `resolved`.
- **Frontier**: scan `.scratch/<effort>/issues/` for files that are open, unblocked, and unclaimed; first by number wins.
- **Claim**: set `Status: claimed` and save before any work.
- **Resolve**: append the answer under an `## Answer` heading, set `Status: resolved`, then append a context pointer (gist + link) to the map's Decisions-so-far in `map.md`.

## ticket-flow

Mục này do gói ticket-flow thêm vào; phần trên là bản gốc, giữ nguyên.

- Nguồn: [`mattpocock/skills`](https://github.com/mattpocock/skills/blob/5beb35b/skills/engineering/setup-matt-pocock-skills/issue-tracker-local.md), commit `5beb35b`, giấy phép MIT (xem [LICENSE](LICENSE)).
- Thay đổi so với bản gốc: không sửa nội dung gốc; chỉ thêm mục này. Skill `to-spec` và `to-tickets` mỗi skill giữ một bản giống hệt nhau.
- `.scratch/` là thư mục làm việc mặc định; nếu cấu hình dự án (`.claude/ticket-flow.json`) khai thư mục làm việc khác thì dùng thư mục đó thay cho `.scratch/`.
- Dòng trạng thái của ticket dùng các giá trị trong [triage-labels.md](triage-labels.md). Lệnh `/ticket-flow:begin` đổi dòng trạng thái và ghi thêm một mục kết quả ở cuối tệp ticket.
- Mục "Wayfinding operations" phục vụ một skill khác của kho gốc; gói ticket-flow không dùng.
