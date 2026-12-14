---
description: Xem kết quả lô vừa chạy (hoặc đang dở) và báo trung thực từng ticket, chỉ đọc — đọc trạng thái bằng CLI của gói, xem thay đổi thật trên nhánh lô, nói rõ cái gì đã kiểm và cái gì không kiểm được
argument-hint: "[thư mục lô | số ticket]"
---

# Xem kết quả lô: báo cáo trung thực, chỉ đọc

Tham số của người dùng: $ARGUMENTS

Dạng mong đợi: một thư mục lô, hoặc một số ticket (vd `03`) trong lô gần nhất, hoặc bỏ trống để xem lô gần nhất.

Luật chung cho cả lệnh:

- **Lệnh này chỉ đọc.** Không sửa tệp nào (kể cả tệp ticket và mục kết quả của nó), không commit, không gộp nhánh, không push, không chạy lại agent hay ticket, không tạo hay xoá nhánh, không tạo hay dọn worktree, không đổi nhánh đang đứng. Thấy chỗ cần sửa thì chỉ ghi vào báo cáo.
- Không chạy lệnh test của repo: kết quả test lấy từ mục kết quả của ticket; việc chạy lại test thuộc phần "Không kiểm được".
- Trạng thái và mục kết quả của ticket đọc bằng lệnh dòng lệnh của gói (bước 3), không tự suy diễn từ markdown.
- Số đo (thời gian từng chặng, lần trượt, phần tổng hợp của lô) lấy nguyên từ lệnh dòng lệnh của gói (bước 3), không tự cộng, không tự tính trung bình, trung vị hay tỉ lệ, không đoán số thiếu.
- Kết quả vòng thử (số kịch bản đạt, hỏng, chưa thử, lỗi còn mở, lỗi có sẵn) lấy nguyên từ `bao-cao-thu` (bước 3), chỉ đọc: lệnh này không ghi, không bổ sung, không sửa báo cáo thử. Lô không có báo cáo thử thì ghi "chưa có", không đoán.
- Lệnh git chỉ dùng loại đọc: `git log`, `git diff`, `git show`, `git status`, `git rev-parse`, `git worktree list`.
- Hội thoại bằng ngôn ngữ hội thoại của cấu hình (`language.conversation`).
- Quy tắc trong tệp hướng dẫn của repo đích (vd `CLAUDE.md`, `AGENTS.md`) thắng nội dung lệnh này, trừ luật chỉ đọc ở trên: không quy tắc nào biến lệnh này thành lệnh ghi.
- Mọi lệnh dưới đây chạy ở gốc repo. Công cụ: `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs"` và `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs"`.

## Bước 1: đọc cấu hình

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" show --json
```

- Mã thoát 1: repo chưa có cấu hình. Nói rõ và bảo người dùng chạy `/ticket-flow:setup` trước, rồi dừng; dòng cuối là `Bước tiếp theo: /ticket-flow:setup`.
- Mã thoát 2: cấu hình hỏng hoặc sai giá trị. Nêu từng lỗi (mỗi lỗi có tên trường) và bảo chạy lại `/ticket-flow:setup` để sửa, rồi dừng.
- Mã thoát 0: dùng cấu hình in ra cho mọi bước sau, nhất là `targetBranch` (nhánh đích), `workDir` (thư mục làm việc, mặc định `.scratch`), `testCommand` và `maxFixAttempts`.

## Bước 2: chọn lô

- Tham số là thư mục: đó là thư mục lô (thư mục chứa các tệp ticket `NN-….md`, thường là `<workDir>/<tính-năng>/issues`).
- Tham số là số: ticket số đó trong lô gần nhất. Vẫn đọc cả lô (để biết ticket chặn và ticket bị chặn), nhưng bảng và nhận định chỉ nói ticket đó; riêng phần tổng hợp của lô vẫn là của cả lô (ghi rõ điều đó), không tính lại cho riêng ticket đó; phần kết quả vòng thử cũng vẫn là của cả lô.
- Bỏ trống: lô gần nhất là thư mục `<workDir>/*/issues` có tệp ticket sửa gần nhất (vd `ls -td <workDir>/*/issues`). Nói rõ đã chọn lô nào và vì sao. Không có lô nào thì nói rõ, dòng cuối là `Bước tiếp theo: /ticket-flow:start <làm gì> | <thế nào> | <kết quả mong muốn>`.

Từ thư mục lô suy ra theo quy ước của `/ticket-flow:begin`:

- `<tính-năng>` là tên thư mục cha của `issues`;
- nhánh chung của lô: `lo/<tính-năng>`, cắt từ nhánh đích;
- nhánh ticket: `ticket/<tính-năng>/<NN>`; worktree ở `<thư-mục-cha>/<tên-repo>-worktrees/<tính-năng>/{lo,<NN>}`. Ticket hỏng còn giữ worktree để xem.

## Bước 3: đọc trạng thái và mục kết quả bằng CLI của gói

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" kiem <thư mục lô> --json
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" frontier <thư mục lô> --json
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" tong-hop <thư mục lô> --json
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" bao-cao-thu <thư mục lô> --json
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" doc-ngoai-muc-tieu <thư mục lô> --json
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" giay-chang <thư mục lô> --ticket <NN> --json
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" su-kien-xem <thư mục lô> --lo <tính-năng> --vai-tro them --json
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" su-kien-xem <thư mục lô> --lo <tính-năng> --vai-tro du-xac-nhan --json
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" su-kien-xem <thư mục lô> --lo <tính-năng> --vai-tro go --json
```

`kiem`:

- Mã thoát 1: lô có lỗi. Nêu từng lỗi trong `errors` (tệp, mã lỗi, thông báo) ở đầu báo cáo; vẫn báo phần đọc được.
- Mã thoát 2: gọi sai (thư mục không có, không đọc được). Nói rõ rồi dừng, nhưng vẫn kết bằng dòng "Bước tiếp theo" (bước 8, mục "Gọi sai thư mục lô").
- `tickets[]` cho mỗi ticket: `number`, `title`, `status` (trạng thái chuẩn: ready-for-agent, dang-chay, dat, hong, bi-chan, can-nguoi), `blockedBy`, `criteria` (mỗi tiêu chí có `done`), và `result` là vị trí mục `## Kết quả` trong tệp (`result.start`, `result.end`: chỉ số dòng tính từ 0; `null` là ticket chưa có kết quả).

Mục kết quả: chỉ đọc đúng các dòng từ `result.start` tới trước `result.end` của tệp ticket, vị trí do CLI chỉ ra. Mỗi dòng dạng `- <nhãn>: <giá trị>` (giá trị nhiều dòng thì các dòng sau thụt 4 khoảng trắng), nhãn lấy từ danh sách: `Trạng thái`, `Số lần sửa đã dùng`, `Kết quả test`, `Nhận xét review`, `Model`, `Nhánh`, `Lý do`. Không đoán trạng thái hay kết quả từ chỗ khác trong tệp. Trạng thái của ticket là `status` trong JSON; dòng `Trạng thái` của mục kết quả khác `status` thì ghi vào báo cáo là mâu thuẫn. Nhãn thiếu thì ô tương ứng ghi "chưa có", không bịa. Hai dòng số đo trong mục này (`Thời gian (giây)` và `Các lần trượt`) không đọc ở đây: số đo lấy từ `tong-hop` bên dưới.

`tong-hop` (chỉ đọc; lô có lỗi thì thoát 1 và không tính, ghi điều đó vào "Không kiểm được"): nguồn duy nhất của mọi số đo trong báo cáo. Lệnh này không đọc dòng số đo trong tệp ticket, không tự tính lại. Đầu ra JSON:

- `tickets[]`: mỗi ticket có `number`, `file`, `status`, `timing` (`implement`, `test`, `review`, `merge`, `fix`, `notes` (chặng sửa ghi chú sau review đạt) và `total`, đều là số GIÂY; chặng nào không ghi thì không có khoá đó; `null` là ticket không có số đo thời gian) và `failures` (danh sách loại lý do của từng lần trượt: `hook`, `test`, `review`, `conflict`, `no-commit`, `merge-check` (kiểm đợt gộp: lượt kiểm đầy đủ sau gộp đỏ và công cụ chỉ ra ticket này là thủ phạm); danh sách rỗng là không trượt lần nào; `null` là không có số đo).
- `summary`: `finished` (ticket đã xong, tức đạt hoặc hỏng), `measured` (đã xong và có số đo), `unmeasured` (số các ticket đã xong mà thiếu số đo), `timed`, `meanSeconds`, `medianSeconds`, `firstPass`, `firstPassRate`, `failuresByKind`, `failureTotal` và `failureReasons` (các lý do trượt nhóm theo loại, theo thứ tự loại; mỗi mục có `kind`, `reason` nguyên văn và `tickets`, các số ticket có lần trượt đó; `reason` là `null` là lần trượt của lô cũ không ghi lý do: ghi "không có lý do"). `meanSeconds`, `medianSeconds` và `firstPassRate` là `null` khi chưa có dữ liệu; `firstPassRate` là phân số từ 0 đến 1.
- `batch`: số đo ở mức cả lô, đều là số GIÂY. `batchSeconds` là tổng thời gian lô theo đồng hồ (từ mốc bắt đầu tới mốc lô xanh; lô cũ chưa có mốc lô xanh thì tới mốc ticket cuối gộp xong, `batchBasis` nói rõ là mốc nào; đọc từ tệp mốc `moc-lo.json` trong thư mục lô); `workSeconds` là tổng phần làm, `waitSeconds` là tổng phần chờ, `pausedSeconds` là tổng phần tạm dừng (cộng trên ticket đã xong có số đo đó); `workMissing`, `waitMissing`, `pausedMissing` là số các ticket đã xong mà thiếu số đo tương ứng (bị bỏ khỏi tổng); `fullChecks` (mỗi lượt có `seconds` và `result` là `xanh` hay `do`) và `fullCheckSeconds` là các lượt kiểm đầy đủ (lượt cuối lô và các lượt chạy lại sau bản sửa) và tổng thời gian của chúng, không nằm trong thời gian của ticket nào; `overTargetCount` là số ticket vượt mục tiêu và `overTarget` là danh sách của chúng (mỗi ticket có `number`, `phase` là chặng dài nhất, `seconds` của chặng đó, `total` và `target`); `interruptionSeconds` là tổng thời gian gián đoạn (lô bị ngắt rồi chạy lại) và `interruptionCount` là số lần cả lô bị ngắt, đọc từ tệp số đo của lô, không nằm trong phần làm, chờ hay tạm dừng; `greenGapSeconds` và `greenGapCount` (chỉ có khi lô đã xanh rồi được mở lại) là tổng giây và số lần khoảng nghỉ sau xanh (từ một lần xanh tới lần mở chặng đầu tiên sau đó), đã bị trừ khỏi `batchSeconds`: nêu riêng; không có thì bỏ qua dòng này. `batchBasis` cho biết `batchSeconds` tính tới mốc nào (`lo-xanh` là mốc lô xanh, `gop-cuoi` là lô cũ chỉ có mốc gộp ticket cuối, ghi rõ điều đó; `null` khi thiếu mốc); `targetSeconds` là đích thời gian lô của cấu hình; `withinTarget` là `true` khi lô đạt đích (thời gian lô bằng hoặc nhỏ hơn đích), `false` khi vượt, `null` khi chưa có mốc lô xanh để so; `overTargetSeconds` là số giây vượt đích; `reviewCount` và `reviewSeconds` là số lượt và tổng thời gian các lượt review cả lô, ghi riêng, không vào ticket nào; `queueWaitCount` và `queueWaitSeconds` là số lần và tổng thời gian các lệnh nặng của lô chờ trong hàng đợi toàn máy (lệnh xếp hàng ghi khi được gọi với `--lo`), ghi riêng, không vào ticket nào, `queueWaitSeconds` là `null` khi chưa ghi lần nào; `hookSeconds` và `commitCount` là tổng giây hook và tổng số lần commit của lô từ số đo lượt của các ticket (`null` khi không ticket nào có số: ghi "không có"); `parallel` là `true` khi phần làm lớn hơn thời gian lô vì các ticket chạy cùng lúc: khi đó nói rõ hai con số là hai thứ khác nhau. Các số `batchSeconds`, `workSeconds`, `waitSeconds`, `pausedSeconds`, `fullCheckSeconds`, `overTargetCount`, `interruptionSeconds` và `interruptionCount` là `null` khi không có dữ liệu (lô cũ chưa có mốc, chưa có số đo mới hay không có tệp số đo): ghi "không có", không ghi 0 (lô có tệp số đo mà không bị ngắt lần nào cũng là `null`). Cùng cấp với `summary` còn có `marks` (mốc của lô, `null` khi chưa có tệp mốc), `marksError` (chỉ có khi tệp mốc hỏng) và `timelineError` (chỉ có khi tệp số đo hỏng, gián đoạn khi đó là `null`); nêu các lỗi đó trong "Không kiểm được".
- Mỗi ticket trong `tickets[]` còn có `extra`: số đo thêm của ticket (`waitSeconds`, `pausedSeconds`, `hangs`, `overTarget`, `verifiedBy`, mỗi thứ `null` khi ticket không ghi).
- `rework` (cùng cấp `summary`): số đo làm lại của lô, lấy nguyên: `agentCount` (ticket cho agent, trừ ticket cần người), `fixCount` (ticket sửa, tức ticket khai dòng `Nguồn sửa`) và `bySource` (số ticket sửa theo nguồn: `vong-thu` là vòng thử, `ghi-chu-review` là ghi chú review, `nguoi-dung-bao` là người dùng báo, `nhanh-lo-cu` là nhánh lô cũ); `workSeconds`, `reworkSeconds` (giây làm lại: chặng sửa lại của ticket thường cộng tổng thời gian của ticket sửa) và `reworkRate` (tỉ lệ trên phần làm, từ 0 đến 1); `hook` (`medianPerCommit` là trung vị giây hook mỗi commit, `targetSeconds` là mục tiêu thời gian ticket của repo, mặc định 180 giây và con số này gồm cả thực hiện và review, `overTarget` là dài hơn mục tiêu (chỉ để nêu, không quyết định gợi ý), `hookSeconds` là tổng giây hook của lô, `implementSeconds` là tổng giây chặng thực hiện, `hookRate` là tỉ lệ hook của lô (phân số, `null` là chưa có), `suggestLightGate` là `true` khi tỉ lệ hook từ 0,20 trở lên (tính cả đúng 0,20) mà repo chưa bật cổng commit nhẹ `repo.lightCommitGate`, `count` là số ticket có đủ số); `reviewSharePerTicket` (phần review cả lô chia đều cho ticket) và `ticketsOver`. Số nào là `null` hay `medianPerCommit` là `null` là chưa có: ghi "chưa có".
- `heavy` (cùng cấp `summary`): số đo lệnh nặng của lô, lấy nguyên: `hookCommits` (số commit đi qua hook nặng; 0 khi cờ cổng nhẹ bật hoặc hook không có lệnh nặng), `agentTestRuns` và `agentTypecheckRuns` (số lần agent chạy lệnh test và typecheck), `fullChecks` (số lượt kiểm đầy đủ), `hookSeconds` (tổng giây hook) và `hookRate` (tỉ lệ hook, phân số). Số nào là `null` là chưa có: ghi "chưa có", không phải 0.
- `notes` (cùng cấp `summary`): danh sách "Ghi chú đáng thành ticket", mỗi mục có `ticket` và `note`: các ghi chú "để sau" của review đã ghi bằng công cụ; danh sách rỗng ghi "không có".
- `marks.fullChecks` (khoá `marks`, cùng cấp `summary`): các lượt kiểm sau gộp theo thứ tự chạy, mỗi lượt có `result` (`xanh` hay `do`), `seconds`, `commit` (điểm được kiểm) và `tickets` (các ticket lượt đó phủ; lượt không ghi thông tin phủ thì thiếu hai khoá này: ghi "không ghi ticket phủ", không đoán). `marks` là `null` khi chưa có tệp mốc.
- `turns` (cùng cấp `summary`): sáu số đo của lượt agent, mỗi số là `{ count, median, total }` với khoá `toolCalls` (lượt gọi công cụ), `tokens`, `commits`, `hookSeconds` (giây hook), `testRuns` và `typecheckRuns` (số lần agent chạy lệnh test và typecheck): trung vị và tổng của lô, `count` là số ticket có số. `median` và `total` là `null` (count 0) là chưa ticket nào có số: ghi "chưa có".

Thẻ mục tiêu của lô: tệp `muc-tieu.md` nằm ở thư mục cha của thư mục lô (cùng chỗ với spec), đọc nguyên văn bằng công cụ đọc tệp (chỉ đọc; không sửa thẻ, không ghi dấu duyệt). Mã mục tiêu của thẻ là khoá `goalCodes` của `kiem`, và dòng "Phục vụ" của từng ticket là khoá `serves` của `tickets[]` trong `kiem`; không tự suy mã hay dòng phục vụ từ markdown. Không có tệp thẻ (và `goalCodes` rỗng hay thiếu) là lô không có thẻ mục tiêu.

`doc-ngoai-muc-tieu` (chỉ đọc): danh sách việc ngoài mục tiêu của lô, đã ghi trong tệp `ngoai-muc-tieu.md` ở thư mục lô. Đầu ra JSON `entries[]`, mỗi mục có `source` (nguồn: review, vòng thử, agent thực hiện hay người điều phối), `ticket` (số ticket liên quan, `null` khi không có) và `text` (một dòng mô tả). Chưa có tệp thì `entries` rỗng (thoát 0). Lệnh này không ghi gì; lệnh xem kết quả không bao giờ ghi vào danh sách đó.

`charSessions` (khoá của `tong-hop`, cùng cấp `summary`): số ký tự công cụ đã in cho phiên chính, mỗi phần tử một phiên làm việc của lô có `session` (số thứ tự phiên), `chars` (tổng ký tự), `passed` (số ticket đạt trong phiên) và `average` (trung bình mỗi ticket, làm tròn xuống, `null` khi phiên chưa có ticket đạt: ghi "chưa có trung bình"). Danh sách rỗng là lô chưa có nhật ký ký tự.

`giay-chang` (chỉ đọc; chạy một lần cho mỗi ticket cần báo, `<NN>` là số ticket): nguồn của sáu số đo lượt và của lần nhắc, lần đánh dấu từng ticket. Khoá `turns` có `toolCalls`, `tokens`, `commits`, `hookSeconds`, `testRuns` và `typecheckRuns` (số lần agent chạy lệnh test và typecheck) (số nguyên, in không làm tròn; số chưa ghi là `null` hay thiếu khoá: ghi "chưa có", không đọc thành 0); khoá `stuck` có `nudges` (số lần nhắc) và `flags` (số lần đánh dấu cho người), `null` là ticket không bị nhắc hay đánh dấu lần nào: ghi 0 lần nhắc, 0 lần đánh dấu. Ticket thiếu tệp số đo thì lệnh báo lỗi hay không có số: ghi "chưa có".

`su-kien-xem` (chỉ đọc; `<tính-năng>` là tên thư mục cha của `issues`; sổ sự kiện nằm ở thư mục làm việc, dùng chung nhiều lô nên `--lo` chỉ giữ sự kiện mà ticket của lô này thêm, làm đủ xác nhận hay gỡ): ba lần gọi với `--vai-tro them`, `du-xac-nhan` và `go`. Đầu ra JSON `facts[]`, mỗi sự kiện có `state`, `text`, `tickets`, `removedBy` và `reason`. Sổ chưa có thì mỗi lệnh báo sổ trống (thoát 0): ghi "không có sự kiện nào". Thoát 2 (sổ hỏng) thì nêu đúng thông báo, không đoán, ghi vào "Không kiểm được".

Thiếu số đo thì ghi "chưa có", không đoán: ticket có `timing` là `null`, chặng không có khoá, `failures` là `null`, hay số ticket nằm trong `unmeasured` thì ô tương ứng trong báo cáo ghi "chưa có". Không điền 0 hay số ước lượng thay vào, không đưa ticket thiếu số đo vào bất kỳ phép tính nào.

`frontier` (lô có lỗi thì thoát 1 và không tính; ghi điều đó vào "Không kiểm được"):

- `done`: lô đã xong chưa. Chưa xong thì nói rõ đây là báo cáo lô đang dở; ticket `dang-chay` có thể vẫn đang được `/ticket-flow:begin` chạy, nên thay đổi của nó chưa có trên nhánh lô.
- `summary`: số ticket theo trạng thái, đưa vào đầu báo cáo.
- `markBlocked`: ticket đáng lẽ phải ghi `bi-chan` (vì ticket chặn nó hỏng) mà chưa ghi; nêu kèm `reason`.
- `runnable`, `running`, `waiting`: ticket còn chạy được, đang chạy, đang chờ.

`bao-cao-thu` (chỉ đọc; đọc phần tổng hợp của báo cáo thử `bao-cao-thu.json` nằm trong thư mục lô; lệnh này không ghi kết quả thử và không ghi vòng thử xong): nguồn duy nhất của kết quả vòng thử trong báo cáo. Không tự đọc tệp `bao-cao-thu.json`, không tự đếm, không đoán. Đầu ra JSON:

- Mã thoát 1: lô có lỗi, không tổng hợp được; ghi vào "Không kiểm được". Mã thoát 2: báo cáo thử hỏng hoặc không đọc được; nêu đúng thông báo lỗi, không đoán kết quả thử, và coi như chưa kết luận được kết quả vòng thử.
- `hasReport`: `false` là lô không có báo cáo thử. Khi đó phần kết quả vòng thử ghi "chưa có" và nói rõ không có báo cáo thử, không đoán, không coi các kịch bản là đạt.
- `counts`: `dat`, `hong`, `chuaThu` và `total` (số kịch bản đạt, hỏng, chưa thử, tổng; tính theo lượt thử mới nhất của từng kịch bản), lấy nguyên, không tự tính lại.
- `openErrors[]`: các lỗi còn mở của lô, mỗi mục có `code`, `scenarios` (các kịch bản đang hỏng vì mã đó), `fixTickets` (các ticket sửa đã xử lý mã đó, có thể rỗng), `fixCount` và `limitReached` (`true` là mã lỗi đã chạm giới hạn ticket sửa).
- `preExisting[]`: lỗi có sẵn (`co-san`) hoặc không rõ nguồn (`khong-ro`), mỗi mục có `code`, `origin`, `ticket`, `name`, `attempt` và có thể có `evidence`. Không tính vào `openErrors`.
- `maxFixTickets` và `maxFixTicketsSource` (giới hạn ticket sửa cho mỗi mã lỗi và nơi lấy giá trị đó), `roundDone` và `doneRounds` (vòng thử đã ghi xong chưa, và các lượt đã ghi xong), `scenarios[]` (từng kịch bản với `result` mới nhất là `dat`, `hong` hay `chua-thu`, có thể kèm `reason`).
- Báo cáo thử không có trường riêng cho lý do vòng thử dừng sớm, nên chỉ nêu những gì đọc được từ các khoá trên: `limitReached` đúng là dừng vì chạm giới hạn ticket sửa của mã lỗi đó; kịch bản `chua-thu` kèm `reason` thì nêu nguyên văn lý do; `roundDone` sai thì vòng thử chưa ghi xong; `roundDone` đúng mà `openErrors` còn mục thì chỉ nói vòng thử đã ghi xong nhưng còn lỗi mở. Không đọc ra lý do thì ghi "không đọc ra lý do dừng sớm trong báo cáo thử", không đoán.

## Bước 4: xem thay đổi thật trên nhánh lô

Không tin báo cáo trong tệp ticket; xem chính thay đổi trên nhánh lô so với nhánh đích. Dùng ba chấm (`<nhánh đích>...lo/<tính-năng>`) để chỉ thấy thay đổi của lô kể từ điểm cắt, không lẫn thay đổi mới trên nhánh đích.

```sh
git rev-parse --verify lo/<tính-năng>
git log --oneline --first-parent <targetBranch>..lo/<tính-năng>
git diff --stat <targetBranch>...lo/<tính-năng>
git diff <targetBranch>...lo/<tính-năng>
```

- Nhánh lô không có: nói rõ, mọi nhận định về code ghi vào "Không kiểm được".
- Với mỗi commit gộp ticket trên nhánh lô (đọc ở `git log` trên): `git show --stat <commit>` để biết thông điệp, ticket nào, tệp nào; `git diff <commit>^1 <commit>` để thấy đúng phần ticket đó mang vào. Ticket được gộp thẳng không có commit gộp thì `git show <commit>` từng commit của nó.
- Ticket hỏng còn nhánh và worktree: `git log --oneline lo/<tính-năng>..ticket/<tính-năng>/<NN>` và `git diff lo/<tính-năng>...ticket/<tính-năng>/<NN>` để thấy agent đã làm tới đâu.

## Bước 5: nhận định code thật

Với mỗi ticket có thay đổi, đối chiếu thay đổi với mô tả và từng tiêu chí của ticket, dẫn chứng bằng tệp, dòng hoặc commit cụ thể:

- **Đúng phạm vi:** thay đổi làm đúng việc ticket nêu; tiêu chí nào đã tích mà không thấy thay đổi hay test tương ứng thì nói rõ.
- **Test kiểm hành vi thật:** test gọi code thật và kiểm đầu ra hay hành vi; không chỉ kiểm chuỗi có mặt trong tệp, không khẳng định luôn đúng, không giả lập hết phần cần kiểm, không bỏ qua hay đánh dấu tạm hoãn.
- **Thay đổi lạ ngoài phạm vi:** tệp không liên quan tới ticket, hook commit hay cấu hình bị đổi, test cũ bị xoá hoặc nới lỏng, tệp ticket bị sửa ngoài dòng trạng thái, mục kết quả và dấu tích tiêu chí, tệp sinh ra hay tệp bí mật lọt vào commit.

Chỉ nhận định điều thấy được trong thay đổi; chỗ nào không đủ căn cứ thì ghi vào "Không kiểm được".

## Bước 6: thư mục làm việc của người dùng

```sh
git status --short
git worktree list
```

- Thay đổi mong đợi chỉ là tệp ticket của lô do `/ticket-flow:begin` ghi (dòng trạng thái, mục kết quả, dấu tích tiêu chí). Mọi tệp khác đổi, thêm hay xoá là thay đổi lạ: nêu tên tệp, không sửa, không hoàn tác.
- Nêu nhánh đang đứng và các worktree của lô còn lại (worktree của ticket hỏng được giữ để xem).

## Bước 7: báo cáo

Viết báo cáo theo đúng thứ tự dưới đây:

1. **Lô:** thư mục lô, nhánh lô, nhánh đích, lô xong hay đang dở, tổng kết theo trạng thái (từ `summary`), lỗi lô nếu có.
2. **Bảng từng ticket**, một dòng mỗi ticket:

   | Số | Tiêu đề | Trạng thái | Test | Số lần sửa | Nhận xét review | Model | Lý do (hỏng, bị chặn) |
   |---|---|---|---|---|---|---|---|

   Cột "Test" ghi xanh hay đỏ theo `Kết quả test`; ô không có dữ liệu ghi "chưa có".
3. **Bảng thời gian từng ticket**, một dòng mỗi ticket, số lấy nguyên từ `tong-hop` (giây):

   | Số | Thực hiện | Test | Review | Gộp | Sửa lại | Sửa ghi chú | Tổng | Số lần trượt (loại) |
   |---|---|---|---|---|---|---|---|---|

   Cột chặng ghi số giây của chặng đó (`implement`, `test`, `review`, `merge`, `fix`, `notes`), cột "Tổng" ghi `total`, cột cuối ghi số lần trượt kèm loại lý do (vd `2 (hook, test)`; không trượt lần nào ghi `0`). Ô thiếu số đo ghi "chưa có", không đoán.

   Ngay dưới bảng đó, **bảng số đo lượt từng ticket**, một dòng mỗi ticket, số lấy nguyên từ `turns` và `stuck` của `giay-chang` (không tự cộng):

   | Số | Lượt gọi công cụ | Token | Commit | Giây hook | Lần nhắc | Lần đánh dấu |
   |---|---|---|---|---|---|---|

   Ô thiếu số ghi "chưa có"; lần nhắc và lần đánh dấu của ticket không bị nhắc hay đánh dấu ghi `0`. Lần đánh dấu là dấu lỗi lặp báo cho người xem, không phải ticket bị dừng.
4. **Tổng hợp của lô** (từ `summary` của `tong-hop`, không tự tính): thời gian trung bình và trung vị mỗi ticket (giây), tỉ lệ đạt ngay lượt đầu, số lần trượt theo loại (hook, test, review, xung đột, thiếu commit, kiểm đợt gộp: khoá `merge-check` trong `failuresByKind`), và các ticket chưa có số đo (`unmeasured`). Thước đo của lô là thời gian cả lô so với đích của lô (đoạn **Số đo cả lô** ngay dưới); phần này không đặt ngưỡng cố định nào cho trung bình hay trung vị:
   - trung bình và trung vị mỗi ticket: chỉ nêu hai số (giây) như `tong-hop` trả, không kết luận nhanh hay chậm theo ngưỡng nào;
   - tỉ lệ đạt ngay lượt đầu và loại lý do trượt nhiều nhất cho biết chậm vì sửa lại ở đâu; chặng nào dài nhất trong bảng thời gian thì nêu tên chặng đó;
   - `meanSeconds`, `medianSeconds` hay `firstPassRate` là `null` thì ghi "chưa có" và không so sánh; không kết luận đạt hay trượt mục tiêu khi chưa có số.

   Ngay sau dòng số lần trượt theo loại, thêm **Lý do trượt** (`failureReasons` của `summary`, không đọc tay nhật ký hay tệp ticket): liệt kê nhóm theo loại, mỗi dòng gồm loại, lý do nguyên văn và các số ticket có lần trượt đó (`tickets`); lần trượt có `reason` là `null` ghi "không có lý do"; danh sách rỗng thì nói không lần trượt nào.

   Ngay dưới đó thêm đoạn **Số đo cả lô** (từ `batch` của `tong-hop`, không tự cộng, không tự tính). Thước đo chính của lô là tổng thời gian lô, nên đoạn này viết trước các số khác. Phải hiện đủ:
   - **tổng thời gian lô** (`batchSeconds`, theo đồng hồ, từ lúc bắt đầu tới mốc `batchBasis`) **so với đích** (`targetSeconds`): nêu đạt hay vượt đúng theo `withinTarget` (`true` là đạt, `false` là vượt kèm `overTargetSeconds` giây vượt; `null` ghi "không có", không so). Vượt đích chỉ để soi: không chặn lô, không đổi trạng thái ticket nào, không coi là lỗi;
   - **các lượt review cả lô** (`reviewCount` lượt, `reviewSeconds` giây): ghi riêng, không tính vào ticket nào; kèm **cách review lô đã dùng**: chạy `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" cach-review "<thư-mục-lô>" --json` (chỉ đọc) và nêu `mode` (`ca-lo` là review cả lô, `tung-ticket` là review từng ticket) cùng `agentTickets` và `threshold`, không tự đếm ticket hay so ngưỡng; lô không có ticket cho agent thì lệnh thoát 1: ghi "không có";
   - **tổng giây hook** (`hookSeconds`) và **số lần commit** (`commitCount`) của lô; `null` ghi "không có";
   - **thời gian chờ hàng đợi lệnh nặng**: `queueWaitSeconds` giây trên `queueWaitCount` lần (lệnh xếp hàng ghi vào mốc lô khi được gọi với `--lo`; không nằm trong phần chờ `waitSeconds` của ticket nào); `queueWaitSeconds` là `null` thì ghi "không có", không đoán, không đọc từ nơi khác. Nói rõ thời gian chờ này không tính vào thời gian chạy của lượt kiểm đầy đủ;
   - **phần làm** (`workSeconds`), **phần chờ** (`waitSeconds`) và **phần tạm dừng** (`pausedSeconds`): nói rõ chờ và tạm dừng ghi riêng, không nằm trong phần làm, để người đọc biết lô chậm vì việc hay vì chờ;
   - **gián đoạn** (`interruptionSeconds` và `interruptionCount`: tổng giây và số lần cả lô bị ngắt): nói rõ gián đoạn ghi riêng, không nằm trong phần làm, chờ hay tạm dừng, và không vào trung bình, trung vị của ticket nào; không có thì ghi "không có";
   - **các lượt kiểm sau gộp** (mọi lượt kiểm đầy đủ theo thời điểm của cấu hình, kể cả lượt chạy lại sau bản sửa; `fullCheckSeconds` là tổng giây): liệt kê từng lượt theo thứ tự từ `marks.fullChecks` của `tong-hop`, mỗi lượt nêu kết quả (`result`), `seconds`, điểm kiểm (`commit`) và các ticket lượt đó phủ (`tickets`); lượt không có `tickets` ghi "không ghi ticket phủ". Ghi rõ đây không phải thời gian của ticket nào. Ticket đã gộp mà không lượt xanh nào phủ thì nêu riêng là chưa được kiểm sau gộp (đối chiếu `tickets` của các lượt xanh, không đoán);
   - **danh sách ticket vượt mục tiêu** (`overTarget`, kèm `overTargetCount`): mỗi ticket nêu số, chặng dài nhất (`phase` và `seconds`), tổng và mục tiêu của nó; không ticket nào vượt (danh sách rỗng, `overTargetCount` là 0) thì nói không ticket nào vượt. Vượt mục tiêu chỉ để soi, không ticket nào bị dừng hay bị coi là trượt vì vượt;
   - số nào là `null` thì ghi "không có" (lô cũ chưa có mốc hay chưa có số đo mới), không điền 0, không so sánh; ticket trong `workMissing`, `waitMissing`, `pausedMissing` nêu riêng là không tính vào tổng tương ứng.

   Ngay dưới đó thêm **Số đo làm lại** (khoá `rework` của `tong-hop`, không tự cộng, không tự tính tỉ lệ), nêu đủ bốn số:
   - **ticket sửa theo nguồn**: `fixCount` trên `agentCount`, và `bySource` từng nguồn (vòng thử, ghi chú review, người dùng báo, nhánh lô cũ);
   - **giây làm lại** (`reworkSeconds`) kèm **tỉ lệ** trên phần làm (`reworkRate`, đổi ra phần trăm khi nêu); `null` ghi "chưa có";
   - **hook so với mục tiêu**: trung vị giây hook mỗi commit (`hook.medianPerCommit`) so với mục tiêu thời gian ticket (`hook.targetSeconds`, mặc định 180 giây, gồm cả thực hiện và review): nêu dài hơn hay không dài hơn theo `hook.overTarget`; `hook.suggestLightGate` là `true` (tỉ lệ hook của lô từ 0,20 trở lên, tức tổng giây hook từ 20% giây thực hiện; lấy từ công cụ, không tự tính) thì nêu kèm gợi ý bật cổng commit nhẹ (`repo.lightCommitGate`), gói không sửa hook của repo, người dùng tự đặt;
   - **Ghi chú đáng thành ticket** (khoá `notes`): liệt kê từng ghi chú kèm số ticket (`ticket`, `note`); danh sách rỗng ghi "không có". Nói người dùng có thể viết ticket từ danh sách này, và ticket đó khai nguồn sửa là ghi chú review.

   Ngay dưới đó thêm **Số đo lượt của lô** (khoá `turns` của `tong-hop`, không tự tính): với từng số trong sáu số (lượt gọi công cụ, token, commit, giây hook, lần chạy test, lần chạy typecheck) nêu trung vị và tổng của lô kèm số ticket có số (`count`); số nào `count` là 0 thì ghi "chưa có". Nói rõ đây là số của các ticket đã xong có ghi lượt, ticket thiếu số không tính. Lần nhắc và lần đánh dấu của lô là các số ở bảng số đo lượt từng ticket; nêu riêng ticket nào có lần nhắc hay lần đánh dấu lớn hơn 0, không tự cộng thành tổng.

   Rồi **Lệnh nặng của lô** (khoá `heavy` của `tong-hop`, không tự tính): nêu số commit đi qua hook nặng (`hookCommits`), số lần agent chạy test và typecheck (`agentTestRuns`, `agentTypecheckRuns`), số lượt kiểm đầy đủ (`fullChecks`), tổng giây hook (`hookSeconds`) và phần trăm của nó trong thời gian thực hiện (`hookRate`, đổi ra phần trăm một chữ số thập phân khi nêu, vd 20,6%); số nào `null` ghi "chưa có", không ghi 0.

   Rồi **Sổ sự kiện của lô** (ba lần gọi `su-kien-xem` ở bước 3, không tự lọc): ba danh sách riêng, mỗi sự kiện kèm nội dung và các ticket liên quan (`tickets`):
   - **sự kiện thêm** trong lô (`--vai-tro them`), chờ hay đã xác nhận;
   - **sự kiện đủ xác nhận** trong lô (`--vai-tro du-xac-nhan`): sự kiện mà ticket của lô này làm đủ hai ticket khác nhau xác nhận, tức mới vào lời giao việc;
   - **sự kiện gỡ** trong lô (`--vai-tro go`), kèm ticket gỡ (`removedBy`) và `reason`.

   Danh sách nào rỗng thì ghi "không có". Đây là điều gói đã học để người dùng duyệt; lệnh này không sửa hay gỡ sự kiện nào.
5. **Đối chiếu mục tiêu** (từ thẻ `muc-tieu.md`, `goalCodes` và `serves` của `kiem`, bước 3; luôn là của cả lô, kể cả khi người dùng chỉ hỏi một ticket): trả lời câu "lô có làm đúng việc ban đầu không". Lô không có thẻ mục tiêu thì mục này ghi đúng một câu "lô không có thẻ mục tiêu" và không viết gì thêm. Lô có thẻ thì mỗi dòng mục tiêu của thẻ (mỗi mã M1, M2, … trong mục "Làm gì") có đúng một kết luận thuộc đúng ba loại:
   - **đạt**: nêu số các ticket đã đạt (`status` là `dat`) có `serves` chứa mã đó, kèm bằng chứng đã xem (thay đổi thật trên nhánh lô ở bước 4, tệp hay kết quả test của ticket); ticket đạt có dòng phục vụ mã đó nhưng không có bằng chứng nào đã xem thì không kết luận đạt;
   - **chưa đạt**: nêu ticket chưa đạt (hỏng, bị chặn, đang chạy hay chưa chạy) có dòng phục vụ mã đó, hoặc nêu phần còn thiếu của mục tiêu (mã không ticket nào phục vụ cũng là chưa đạt);
   - **không kiểm được**: nêu lý do (vd phần kiểm cần chạy thật mà lệnh này chỉ đọc, nhánh lô không có, lô có lỗi nên không đọc được `kiem`).

   Mục "Kết quả mong muốn" của thẻ (các dòng (a), (b), …) được đối chiếu từng dòng theo cùng ba loại, mỗi dòng một kết luận kèm ticket hay bằng chứng đã xem. Không tự thêm hay sửa dòng của thẻ, không đổi mã; thẻ sai dạng hay không đọc được thì ghi vào "Không kiểm được" và không đoán.
6. **Việc ngoài mục tiêu** (từ `doc-ngoai-muc-tieu`, bước 3, dưới đề mục riêng): liệt kê từng mục `entries` kèm nguồn (`source`), số ticket liên quan (`ticket`, bỏ qua khi `null`) và mô tả (`text`); danh sách rỗng ghi "không có". Kèm câu nhắc: đây là ứng viên cho lô sau, không phải việc dở của lô này. Lệnh này không chuyển mục nào thành ticket và không ghi vào danh sách.
7. **Số đo ký tự theo phiên** (từ `charSessions` của `tong-hop`, bước 3, không tự cộng): mỗi phiên một dòng gồm `session`, `chars` (tổng ký tự), `passed` (số ticket đạt) và `average` (trung bình mỗi ticket; `null` ghi "chưa có trung bình"); danh sách rỗng hay lô có lỗi nên không tính được thì ghi "chưa có". Kèm câu: số này không gồm báo cáo của agent và lời lệnh, chỉ dùng để so giữa các lô.
8. **Kết quả vòng thử** (từ `bao-cao-thu`, không tự đếm, không đoán; luôn là của cả lô, kể cả khi người dùng chỉ hỏi một ticket). Phải hiện đủ:
   - **số kịch bản đạt, hỏng, chưa thử** (`counts.dat`, `counts.hong`, `counts.chuaThu`, kèm `counts.total`);
   - **lỗi còn mở** (`openErrors`): mỗi mã lỗi nêu các kịch bản đang hỏng vì nó và **ticket sửa đã xử lý** nó (`fixTickets`; rỗng thì ghi chưa có ticket sửa), kèm số ticket sửa so với `maxFixTickets` và ghi rõ khi `limitReached`; không còn lỗi mở thì nói không còn;
   - **lỗi có sẵn hoặc không rõ nguồn** (`preExisting`): nêu riêng, ghi rõ nguồn là có sẵn hay không rõ, và nói chúng không tính vào lỗi còn mở;
   - **lý do vòng thử dừng sớm** nếu đọc ra được theo cách đã nêu ở bước 3 (chạm giới hạn ticket sửa, kịch bản chưa thử kèm lý do, vòng thử chưa ghi xong); không đọc ra thì nói rõ không đọc ra lý do, không đoán;
   - lô không có báo cáo thử (`hasReport` là `false`): ghi "chưa có" cho cả phần này; báo cáo thử hỏng (`bao-cao-thu` thoát 2) hay lô có lỗi (thoát 1): ghi lý do không có số và không điền số nào.
9. **Nhận định code thật** (bước 5), theo từng ticket.
10. **Thư mục làm việc** (bước 6).
11. **Ghi chú không chặn:** gom các ghi chú không chặn trong `Nhận xét review` của mọi ticket (ticket đạt vẫn có thể kèm ghi chú), ghi rõ ticket nào.
12. **Đã kiểm / Không kiểm được:** hai danh sách riêng.
   - Đã kiểm: những gì đã đọc và đối chiếu thật (CLI, nhánh, commit, tệp).
   - Không kiểm được: những gì lệnh này không làm hoặc không đọc được, và lý do. Luôn có dòng: không chạy lại lệnh test (lệnh chỉ đọc), kết quả test là theo mục kết quả của ticket. Thêm các chỗ thiếu: nhánh lô không có, lô có lỗi nên không tính frontier và `tong-hop`, cũng không tính `bao-cao-thu`, lô không có báo cáo thử hoặc báo cáo thử hỏng (kết quả vòng thử là "chưa có"), mức suy luận không đọc được, ticket đang chạy chưa có thay đổi.
13. **Bước tiếp theo** (bước 8), dòng cuối cùng của câu trả lời.

## Bước 8: dòng "Bước tiếp theo"

Kết câu trả lời bằng đúng một dòng `Bước tiếp theo: …`, kể cả khi lệnh dừng sớm. Chọn theo kết quả; khi nhiều trường hợp cùng đúng thì lấy trường hợp đứng trước trong thứ tự ưu tiên: thiếu cấu hình → gọi sai thư mục lô → hỏng hoặc thiếu → lô chưa xong → lô xong còn ticket cần người → ổn. Nghĩa là lô vừa có ticket hỏng vừa chưa xong thì hỏng thắng: dòng cuối là `/ticket-flow:start` kèm mô tả việc sửa (có thể nói thêm trong báo cáo rằng các ticket còn lại chạy tiếp được bằng `/ticket-flow:begin`).

- **Ổn** (lô xong, mọi ticket `dat`, không thấy vấn đề ở bước 4 tới 6, và vòng thử không còn lỗi mở: `openErrors` của `bao-cao-thu` rỗng; còn lỗi mở, hoặc báo cáo thử hỏng nên không biết còn lỗi mở hay không, thì KHÔNG phải ổn, thuộc trường hợp "Hỏng hoặc thiếu"; lỗi có sẵn hoặc không rõ nguồn không chặn ổn nhưng vẫn nêu trong báo cáo): người dùng tự gộp nhánh lô vào nhánh đích rồi push. Lệnh này không chạy các lệnh dưới đây; đưa sẵn để người dùng tự chạy (thay chỗ giữ chỗ bằng giá trị thật của lô):

  ```sh
  git switch <targetBranch>
  git merge --no-ff lo/<tính-năng>
  <testCommand>
  git push origin <targetBranch>
  git worktree list
  git worktree remove <đường dẫn worktree còn lại của lô>
  git branch -d lo/<tính-năng>
  ```

  Dòng cuối: `Bước tiếp theo: tự gộp lo/<tính-năng> vào <targetBranch> rồi push (lệnh ở trên), sau đó dọn worktree còn lại`.
- **Hỏng hoặc thiếu** (có ticket `hong`, `bi-chan`, thay đổi sai phạm vi, test không kiểm hành vi thật, thay đổi lạ, lỗi còn mở từ vòng thử trong `openErrors`, hoặc báo cáo thử hỏng): `Bước tiếp theo: /ticket-flow:start <mô tả việc sửa>`, mô tả việc sửa cụ thể theo dạng `<làm gì> | <thế nào> | <kết quả mong muốn>`, nêu ticket nào và sai ở đâu; với lỗi còn mở thì nêu mã lỗi và kịch bản đang hỏng, và nếu `limitReached` là `true` thì nói rõ mã lỗi đã chạm giới hạn ticket sửa nên cần người quyết hướng xử lý.
- **Lô chưa xong** (còn ticket chạy được hoặc đang chạy): `Bước tiếp theo: /ticket-flow:begin <thư mục lô>` để chạy tiếp, hoặc chờ lô chạy xong rồi gọi lại `/ticket-flow:review <thư mục lô>`.
- **Lô xong, còn ticket cần người** (lô xong, không ticket nào `hong` hay `bi-chan`, không thấy vấn đề ở bước 4 tới 6, nhưng còn ticket `can-nguoi`, có thể kèm ticket `ready-for-agent` đang chờ chúng): trong báo cáo nêu từng ticket `can-nguoi`, người phải quyết hay làm gì (lấy đúng lý do ghi trong ticket, không bịa), và ticket nào đang chờ nó. Phần đã `dat` trên nhánh lô vẫn gộp được: đưa sẵn các lệnh tự gộp như trường hợp "Ổn". Dòng cuối: `Bước tiếp theo: quyết định cho ticket <NN> (<cần quyết gì>), đổi trạng thái thành ready-for-agent rồi chạy /ticket-flow:begin <thư mục lô>; phần đã đạt vẫn tự gộp được (lệnh ở trên)`.
- **Gọi sai thư mục lô** (`kiem` thoát 2): `Bước tiếp theo: /ticket-flow:review <thư mục lô>` với một thư mục có thật chứa các tệp `NN-….md`, nêu sẵn thư mục `<workDir>/*/issues` tìm được nếu có.
- **Thiếu cấu hình:** `Bước tiếp theo: /ticket-flow:setup`.
