---
name: grilling
description: Grill the user relentlessly about a plan, decision, or idea. Use when the user wants to stress-test their thinking, or uses any 'grill' trigger phrases.
---

Interview the user relentlessly until you reach a shared understanding. Map this as a **design tree**: every decision branches into the decisions that hang off it.

Work the tree in **rounds**. The **frontier** is every decision whose prerequisites are already settled: the questions you can ask _now_ without guessing at answers you haven't heard yet. Ask the whole frontier in one round: number each question and give your recommended answer. Then wait for the user's answers before the next round.

Format a round like so:

```
❓ **Q1** - **<question title>**: <question body, might be multiple paragraphs, including multiple choices>

➡️ <your recommended answer>

---

❓ **Q2** - **<question title>**: <question body, might be multiple paragraphs, including multiple choices>

➡️ <your recommended answer>
```

Word each question so "yes" accepts your recommended answer.

Each round the user answers reshapes the tree: settled decisions push the frontier outward and unblock questions that depended on them. Recompute the frontier and ask the next round. A question whose answer depends on another question still open in this round belongs to a _later_ round, not this one.

Finding _facts_ is your job, never the user's. When a frontier question needs a fact from the environment (filesystem, tools, etc.), dispatch a sub-agent to find it; don't ask the user for anything you could look up yourself. Don't block on it: a running exploration is an unsettled prerequisite, so only the questions downstream of it wait for the sub-agent to report; ask the rest of the frontier now. The _decisions_ are the user's: put each to them and wait.

The session is done when the frontier is empty: every branch of the design tree visited, nothing left silently assumed. Do not act on it until the user confirms you have reached a shared understanding.

## ticket-flow

Mục này do gói ticket-flow thêm vào; phần trên là bản gốc, giữ nguyên.

- Nguồn: [`mattpocock/skills`](https://github.com/mattpocock/skills/tree/5beb35b/skills/productivity/grilling), commit `5beb35b`, giấy phép MIT (xem [LICENSE](LICENSE)).
- Thay đổi so với bản gốc: không sửa nội dung gốc; chỉ thêm mục này.

Khi chạy trong gói ticket-flow:

- Đọc cấu hình dự án ở `.claude/ticket-flow.json` trong repo đích để biết ngôn ngữ hội thoại, ngôn ngữ tài liệu, ngôn ngữ commit, thư mục làm việc, tệp thuật ngữ và thư mục ADR (nếu có). Thiếu tệp này thì bảo người dùng chạy `/ticket-flow:setup` trước.
- Hỏi bằng ngôn ngữ hội thoại của cấu hình. Diễn đạt mỗi câu sao cho người dùng trả lời "đồng ý" (hoặc từ tương đương trong ngôn ngữ hội thoại) là nhận đề xuất của bạn.
- Dùng từ của tệp thuật ngữ và tôn trọng các ADR trong thư mục ADR, nếu dự án có.
- Ví dụ số cho mỗi quy tắc có đơn vị, mốc hay biên: trước khi coi grill là xong, mỗi quy tắc có đơn vị (giây, ngày, tiền, phần trăm...), mốc (ngưỡng, hạn, giờ cắt) hay biên (nhỏ nhất, lớn nhất, bao gồm hay không bao gồm đầu mút) phải có một ví dụ số cụ thể (đầu vào và kết quả) do người dùng xác nhận. Tự đề xuất ví dụ rồi hỏi người dùng xác nhận hoặc sửa; chưa xác nhận thì nhánh đó chưa xong. Các ví dụ đã xác nhận được ghi lại để ticket logic chép vào mục "Ví dụ đã chốt".
- Bám thẻ mục tiêu: từ vòng thứ hai, mỗi vòng mở đầu bằng việc in lại thẻ mục tiêu đang chốt (vấn đề, các dòng mục tiêu có mã M1, M2…, kết quả mong muốn, ngoài phạm vi) để người dùng thấy mình đang ở đâu so với việc ban đầu.
- Câu hỏi nào mở thêm việc không thuộc dòng mục tiêu nào thì gắn nhãn `[ngoài mục tiêu]` ở đầu câu, để người dùng biết khi nào phạm vi đang bị kéo rộng và quyết nhận hay bỏ.
- Không tự commit, push hay deploy.
- Quy tắc trong tệp hướng dẫn của repo đích (ví dụ `CLAUDE.md`, `AGENTS.md`) luôn thắng nội dung skill này.
