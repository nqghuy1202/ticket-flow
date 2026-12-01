# Hướng dẫn dùng ticket-flow

Trang này đi từ cài đặt tới lô ticket đầu tiên. Phần giới thiệu, cách cài và bảng model theo chặng ở [README](../README.md). Bộ quy tắc giao diện ở [tài liệu riêng](quy-tac-giao-dien.md), tóm tắt cách dùng ở mục "Bộ quy tắc giao diện" bên dưới. Mọi lệnh gọi kèm tiền tố tên gói: `/ticket-flow:<lệnh>`.

Quy trình gồm sáu bước, mỗi bước một lệnh:

1. `/ticket-flow:setup`: thiết lập dự án (một lần).
2. `/ticket-flow:start <làm gì> | <thế nào> | <kết quả mong muốn>`: tóm tắt, kiểm điều kiện, grill.
3. `/ticket-flow:to-spec`: viết spec, bạn duyệt.
4. `/ticket-flow:to-tickets`: chia ticket, bạn duyệt.
5. `/ticket-flow:begin [thư mục lô] [số song song]`: giao agent, cổng kiểm, gộp vào nhánh lô.
6. `/ticket-flow:review [thư mục lô | số ticket]`: đọc kết quả, chỉ đọc.

Ngoài ra skill `/ticket-flow:grilling` gọi riêng được khi chỉ muốn hỏi vặn một kế hoạch mà chưa cần spec.

## 1. Thiết lập một dự án

Mở Claude Code ở gốc repo đích rồi gõ `/ticket-flow:setup`. Lệnh:

- tự dò những gì đọc được từ repo: nhánh mặc định (nhánh đích), lệnh test khai trong repo, hook commit và lệnh kiểm trong hook, cơ chế ghép code với tài liệu (tệp `.md` có trường `covers:` ở phần đầu tệp), repo có giao diện web và Astryx không, tệp thuật ngữ, thư mục ADR (dò không chắc thì hỏi lại, không đoán);
- chỉ hỏi phần là quyết định (nhánh đích, lệnh test, ngôn ngữ, giữ hay đổi các giá trị khác), mỗi câu có đề xuất sẵn;
- giá trị dò không chắc (repo có giao diện web hay Astryx không, hook có chạy lệnh kiểm nào) thì hỏi lại, không đoán; riêng cách tìm tài liệu ghép với một tệp code (`repo.docCouplingRule`) luôn được hỏi để bạn xác nhận, kể cả khi mọi thứ khác đã rõ;
- trình bản cấu hình đầy đủ để bạn duyệt, chỉ ghi `.claude/ticket-flow.json` sau khi bạn đồng ý; không commit.

Chạy lại `/ticket-flow:setup` bất cứ lúc nào: giá trị cũ (kể cả trường bạn sửa tay) được giữ, trừ khi bạn chọn đổi. Muốn cả nhóm dùng chung cấu hình thì tự commit tệp này.

Các trường của `.claude/ticket-flow.json`:

| Trường | Nghĩa | Mặc định |
|---|---|---|
| `targetBranch` | Nhánh đích; nhánh lô được cắt từ đây. Gói không bao giờ ghi vào nhánh này. | dò từ repo |
| `testCommand` | Lệnh test chạy ở gốc worktree. Để trống thì cổng kiểm chỉ còn bước review. | dò từ repo |
| `language.conversation`, `language.docs`, `language.commit` | Ngôn ngữ hội thoại, tài liệu (spec, ticket), thông điệp commit. | `vi`, `vi`, `en` |
| `workDir` | Thư mục làm việc chứa spec và ticket, tương đối với gốc repo. | `.scratch` |
| `parallel` | Số agent chạy cùng lúc của `/ticket-flow:begin`. | 3 |
| `maxFixAttempts` | Số lần sửa tối đa của một ticket trượt cổng kiểm. | 2 |
| `stages.thinking`, `stages.implementer`, `stages.reviewer` | Model và mức suy luận từng chặng (bảng ở README). | xem README |
| `maxCriteria` | Số tiêu chí `- [ ]` tối đa của một ticket sẵn sàng cho agent. Lớn hơn thì lô báo lỗi và không chạy; ticket cỡ đó nên tách nhỏ. | 5 |
| `repo.commitHook`, `repo.docCoupling`, `repo.glossary`, `repo.adrDir` | Đặc điểm dò được của repo. | dò từ repo |
| `repo.webUi`, `repo.astryx` | Repo có giao diện web không (bật thì ticket đổi phần hiển thị được dặn làm theo bộ quy tắc giao diện); repo có Astryx không (bật thì ticket chọn component và kiểu từ Astryx). Dò từ danh sách tệp và phụ thuộc; không chắc thì hỏi bạn. | `false`, `false` |
| `repo.docCouplingRule` | Mô tả cách tìm tài liệu ghép với một tệp code (văn bản), vd "bảng ghép trong `docs/map.md`". Bạn xác nhận khi thiết lập; agent được giao nguyên văn. Trống thì agent tự tìm theo cách repo khai. | trống |
| `ticketTargetSeconds` | Mục tiêu thời gian mỗi ticket, tính bằng giây (số nguyên dương). Chỉ để soi, không agent nào bị dừng vì vượt. | 420 |
| `silenceThresholdSeconds` | Ngưỡng im lặng của agent, tính bằng giây (số nguyên dương); quá ngưỡng thì người điều phối hỏi lại. | 600 |
| `repo.docUpdateTiming` | Lúc sửa tài liệu ghép: `cung-commit` (cùng commit với code) hoặc `cuoi-lo` (gom về bước cuối lô). | `cung-commit` |
| `repo.systemMap` | Đường dẫn tương đối tới tệp bản đồ hệ thống của repo, hoặc `null` nếu không có. | `null` |
| `repo.hookChecks` | Danh sách lệnh kiểm mà hook commit chạy, dò từ nội dung hook (vd `["npm run lint", "npm test"]`). Lệnh begin chạy chúng trên nhánh đích trước khi giao, và dặn agent chạy sớm. Hook chạy bằng một tập lệnh riêng thì để trống. | `[]` |

## 2. Chặng suy nghĩ: start, to-spec, to-tickets

`/ticket-flow:start` tóm tắt yêu cầu thành ba dòng (chỗ bạn chưa nói ghi "chưa rõ"), kiểm repo đã có cấu hình chưa, rồi grill theo vòng: mỗi câu có đề xuất sẵn, câu nào đọc code trả lời được thì AI tự đọc. Mỗi lượt làm đúng một bước rồi dừng, kết bằng dòng `Bước tiếp theo: …`. Gọi lại `/ticket-flow:start` không kèm gì để đi tiếp giữa chừng; lệnh tự nhận ra bạn đang ở bước nào (chưa grill, đã có spec, đã có ticket, lô đã chạy).

Khi grill xong, gõ `/ticket-flow:to-spec` để viết spec, duyệt, rồi `/ticket-flow:to-tickets` để chia ticket. `to-tickets` trình danh sách ticket đề xuất (tiêu đề, bị chặn bởi, việc mang lại) để bạn chỉnh độ mịn và thứ tự chặn trước khi ghi tệp. Tệp nằm ở:

- spec: `<workDir>/<tính-năng>/spec.md`
- ticket: `<workDir>/<tính-năng>/issues/<NN>-<slug>.md`, đánh số từ `01` theo thứ tự phụ thuộc. Thư mục `issues` này là **thư mục lô** mà `/ticket-flow:begin` và `/ticket-flow:review` nhận làm tham số.

## 3. Định dạng tệp ticket và các trạng thái

Mỗi ticket một tệp:

```markdown
# 02: Xuất CSV theo bộ lọc

**What to build:** người dùng bấm "Xuất CSV" và tải được tệp chứa đúng các dòng đang lọc.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Tệp xuất có đúng các cột và dòng của bộ lọc hiện tại
- [ ] Ô có dấu phẩy hay xuống dòng được bọc ngoặc kép
```

- Tiêu đề `# <NN>: <tên>`; số là khoá để các ticket khác tham chiếu.
- Nhãn tiếng Việt cũng được nhận: `**Mô tả:**`, `**Bị chặn bởi:**`, `**Trạng thái:**`. `Blocked by` ghi danh sách số (`01, 03`), hoặc `None` / `Không` khi không bị chặn.
- Mỗi tiêu chí là một dòng `- [ ]`. Ticket không có tiêu chí nào là lỗi lô: `/ticket-flow:begin` dừng trước khi chạy. Ticket `ready-for-agent` có nhiều hơn `maxCriteria` tiêu chí cũng là lỗi lô (ticket ở trạng thái khác không bị xét).

Trạng thái:

| Trạng thái | Ai ghi | Nghĩa |
|---|---|---|
| `ready-for-agent` | `to-tickets` | Đủ rõ, có tiêu chí kiểm được bằng lệnh test, giao agent được |
| `can-nguoi` | `to-tickets` | Cần người quyết; không bao giờ được giao agent |
| `dang-chay` | `/ticket-flow:begin` | Agent đang làm |
| `dat` | `/ticket-flow:begin` | Qua cổng kiểm, đã gộp vào nhánh lô |
| `hong` | `/ticket-flow:begin` | Trượt cổng kiểm sau số lần sửa tối đa |
| `bi-chan` | `/ticket-flow:begin` | Chưa chạy được vì một ticket chặn nó (trực tiếp hoặc qua chuỗi) bị hỏng |

Sau khi chạy, `/ticket-flow:begin` đổi dòng trạng thái, tích tiêu chí khi đạt và ghi một mục kết quả ở cuối tệp (luôn đúng một mục):

```markdown
## Kết quả

- Trạng thái: dat
- Số lần sửa đã dùng: 1
- Kết quả test: npm test: xanh, 42 test
- Nhận xét review: ĐẠT; ghi chú: …
- Model: thực hiện claude-sonnet-5-5; review claude-sonnet-5-5
- Nhánh: ticket/xuat-csv/02 → lo/xuat-csv
- Thời gian (giây): thực hiện 150, test 40, review 60, gộp 10, sửa lại 90, tổng 350
- Các lần trượt: test
```

Ticket `hong` hay `bi-chan` có thêm dòng `- Lý do: …`. Hai dòng cuối là số đo của ticket (xem mục "Số đo và mục tiêu 5 đến 7 phút"); ticket không có số đo thì không có hai dòng đó.

Muốn sửa ticket sau khi lô chạy thì sửa phần mô tả, tiêu chí; đừng sửa tay mục kết quả.

## 4. Ràng buộc khi viết ticket

`/ticket-flow:to-tickets` áp các ràng buộc này; khi tự viết hay sửa ticket, giữ đúng chúng:

1. Ticket là lát cắt dọc tự kiểm được: đi xuyên các tầng cần thiết, làm xong thì kiểm được, khai rõ ticket nào chặn nó.
2. Chỉ đặt `ready-for-agent` khi có ít nhất một tiêu chí kiểm được bằng lệnh test của repo. Không có thì đặt `can-nguoi` và ghi lý do.
3. Ticket còn cần người quyết (nghiệp vụ, chọn hướng, duyệt nội dung) đặt `can-nguoi`, ghi rõ cần quyết điều gì.
4. Tiêu chí không dựa vào mạng, dịch vụ ngoài hay thời gian thực; cần thời điểm hay dữ liệu ngoài thì test nhận chúng làm đầu vào cố định.
5. Spec và ticket không ghi đường dẫn tệp hay đoạn code, để không chóng lỗi thời.
6. Repo có ghép code với tài liệu (`repo.docCoupling`): mỗi ticket có câu nhắc agent cập nhật tài liệu ghép với tệp code đã sửa trong cùng commit.
7. Repo có hook commit (`repo.commitHook`): ticket nhắc agent không sửa hook và không bỏ qua hook.
8. Ticket không được yêu cầu chạy lệnh ghi dữ liệu thật (xem mục An toàn).
9. Ticket `ready-for-agent` có tối đa `maxCriteria` tiêu chí (mặc định 5); lớn hơn thì tách, mỗi ticket vẫn là một lát cắt dọc kiểm được.
10. Repo có giao diện web (`repo.webUi` bật): mỗi ticket đổi phần hiển thị có một câu nhắc làm theo bộ quy tắc giao diện (xem mục "Bộ quy tắc giao diện"). Ticket không đổi phần hiển thị thì không có câu này.
11. Ticket thêm thư viện giao diện vào repo (bộ component, hệ thiết kế, gói CSS hay biểu tượng) là quyết định của người: đặt `can-nguoi`, ghi cần quyết thư viện nào. Dùng lại thư viện đã có trong repo thì không thuộc ràng buộc này.

## 5. `/ticket-flow:begin` làm gì

```text
/ticket-flow:begin .scratch/xuat-csv/issues 2
```

Hai tham số đều tuỳ chọn: thư mục lô (bỏ trống thì lấy lô có tệp ticket sửa gần nhất) và số song song (bỏ trống thì lấy `parallel` của cấu hình, mặc định 3). Phiên của bạn là người điều phối: nó không tự viết code của ticket.

**Kiểm trước khi chạy.** Thư mục phải là repo git, có cấu hình, nhánh đích phải tồn tại, lô không có lỗi (thiếu tiêu chí, chặn tới số không có, vòng phụ thuộc). Thiếu một trong các điều này thì dừng, không chạy ticket nào. Lô có ticket `ready-for-agent` vượt `maxCriteria` tiêu chí cũng là lỗi lô. Lệnh test trống thì hỏi bạn có đi tiếp chỉ với review không.

**Nhánh và worktree.** Với tính năng `<f>` (tên thư mục cha của `issues`), `<thư-mục-cha>` là thư mục chứa repo và `<tên-repo>` là tên thư mục repo:

| Thứ | Tên | Cắt từ |
|---|---|---|
| Nhánh lô | `lo/<f>` | nhánh đích, một lần (chạy lại thì dùng tiếp) |
| Worktree lô (nơi gộp) | `<thư-mục-cha>/<tên-repo>-worktrees/<f>/lo` | nhánh lô |
| Nhánh ticket | `ticket/<f>/<NN>` | đầu nhánh lô lúc giao, nên thấy code của các ticket đã gộp |
| Worktree ticket | `<thư-mục-cha>/<tên-repo>-worktrees/<f>/<NN>` | nhánh ticket |

Worktree nằm ngoài repo, nên việc dở trong checkout chính của bạn không bị đụng. Worktree mới chưa có thư mục phụ thuộc (vd `node_modules`): người điều phối và agent dựng lại bằng cách nhân bản từ checkout chính hoặc cài theo tệp khoá hiện có, không đổi tệp khoá.

**Kiểm nhánh đích trước khi giao.** Ngay sau khi nhánh lô vừa được cắt (chưa có ticket nào gộp vào), lệnh làm trong worktree lô, không checkout nhánh đích. Trước hết **đưa nhánh lô lên đầu nhánh đích** bằng một lần tiến thẳng (`git merge --ff-only` trong worktree lô): chỉ nhánh lô đổi, nhánh đích không bị đụng, không tạo commit gộp. Rồi chạy `testCommand`, rồi từng lệnh trong `repo.hookChecks`. Có lệnh đỏ thì **dừng lô**: không giao ticket nào, không ghi gì vào tệp ticket, và báo lệnh nào đỏ kèm phần lỗi; lỗi này có sẵn trên nhánh đích, không do lô. Sửa nhánh đích rồi chạy lại `/ticket-flow:begin`: nhánh lô chưa có ticket gộp nên lần sau được đưa lên đầu nhánh đích đã sửa rồi mới kiểm lại, bạn không phải xoá nhánh lô hay worktree lô. Nếu nhánh lô chưa có ticket gộp mà không tiến thẳng được lên nhánh đích (nhánh lô có commit riêng), lệnh dừng và báo rõ; nó không tự xoá, cắt lại hay reset nhánh lô, bạn tự xử lý nhánh lô rồi chạy lại. Cả hai danh sách trống thì không có gì để kiểm và lệnh nói rõ điều đó. Chạy lại một lô đã có ticket gộp thì giữ nguyên nhánh lô, bỏ qua bước này và nói vì sao; test của từng ticket vẫn chạy ở cổng kiểm.

**Vòng điều phối.** Lặp tới khi lô xong:

1. Hỏi frontier (công cụ dòng lệnh `tf-lo` của gói): ticket `ready-for-agent` mà mọi ticket chặn nó đã `dat`, tối đa số song song trừ số đang chạy.
2. Ticket nào bị chặn bởi ticket hỏng thì ghi `bi-chan` kèm lý do. Ticket không phụ thuộc ticket hỏng vẫn chạy tiếp; một ticket hỏng không làm dừng cả lô.
3. Với mỗi ticket được chọn: tạo nhánh và worktree, ghi `dang-chay`, giao agent `ticket-flow:implementer` một lời giao việc tự đủ (agent không thấy hội thoại của bạn). Có chỗ trống là giao ticket mới, không đợi cả đợt.

Lời giao việc mang theo các giá trị cấu hình: lệnh test, ngôn ngữ, nguyên danh sách `repo.hookChecks` (kèm lời dặn chạy sớm), `repo.docCouplingRule` (trống thì dặn agent tự tìm theo cách repo khai), cờ `repo.astryx`, và khi `repo.webUi` bật thì đường dẫn bộ quy tắc giao diện kèm lời dặn làm theo (`repo.webUi` tắt thì lời giao việc không nhắc bộ quy tắc).

**Hai agent soát thêm gì.** Ngoài việc làm đúng từng tiêu chí:

- Agent thực hiện chạy lệnh kiểm của hook ngay sau thay đổi đầu tiên và trước mỗi lần commit; chạy test gọn (lúc viết chỉ chạy test liên quan, chạy đủ bộ đúng một lần trước khi commit); tự soát bốn mặt trước khi commit (logic và ca biên, bảo mật, pattern sẵn có, hiệu năng) và ghi mỗi mặt một dòng trong báo cáo; ticket đổi phần hiển thị thì làm theo bộ quy tắc giao diện và ghi đã áp mã GD nào.
- Agent review chấm cùng bốn mặt, và khi thay đổi chạm phần hiển thị thì chấm thêm từng mã GD-1 đến GD-5 (đạt hoặc vi phạm). Nó không chạy lại đủ bộ test vì người điều phối đang chạy bộ test cùng lúc. Nó chỉ kết luận `TRƯỢT` khi có lỗi cụ thể kèm vị trí hay cách tái hiện (lỗi giao diện ghi kèm mã GD); nhận xét chung hay sở thích thì vào "Ghi chú không chặn".

**Cổng kiểm** (mỗi ticket, khi agent báo xong):

1. Phải có commit mới trên nhánh ticket và không còn thay đổi chưa commit.
2. Người điều phối **tự chạy** lệnh test trong worktree ticket, không tin báo cáo của agent.
3. Cùng lúc với bước 2, giao agent `ticket-flow:reviewer` review độc lập: chỉ đọc, không thấy hội thoại hay báo cáo của agent thực hiện, xem thay đổi bằng diff ba chấm `lo/<f>...ticket/<f>/<NN>`, đối chiếu từng tiêu chí, trả `KẾT LUẬN: ĐẠT` hoặc `TRƯỢT` kèm lỗi phải sửa.
4. Đợi cả hai rồi quyết. Test đỏ thì **bỏ kết luận của review** lần đó (cả `ĐẠT` lẫn `TRƯỢT`, vì code sắp đổi) và chỉ gửi phần lỗi của test. Test xanh và `ĐẠT` thì gộp; test xanh và `TRƯỢT` thì gửi lỗi review.

**Đạt thì gộp.** Trong worktree lô: `git merge --no-ff ticket/<f>/<NN>` (hook chạy bình thường). Gộp được thì xét có chạy lại lệnh test trên nhánh lô hay không: nếu đầu nhánh lô trước khi gộp vẫn là tổ tiên của nhánh ticket (không ticket nào khác gộp vào giữa chừng), cây sau gộp giống hệt cây nhánh ticket vừa xanh ở cổng kiểm, nên **bỏ lượt test sau gộp** và ghi rõ lý do vào kết quả test; ngược lại (nhánh lô đã có thêm code của ticket khác) vẫn chạy lại lệnh test trên nhánh lô sau gộp. Rồi ghi kết quả `dat` vào tệp ticket bằng `tf-lo ghi` (trạng thái, số lần sửa, kết quả test, nhận xét review kèm ghi chú không chặn, model, nhánh, số đo), tích mọi tiêu chí, dọn worktree và xoá nhánh ticket (xoá trong worktree lô, vì nhánh ticket gộp vào `lo/<f>` chứ không vào nhánh của checkout chính).

**Trượt thì sửa.** Trượt là: thiếu commit, test đỏ, review `TRƯỢT`, xung đột khi gộp, gộp bị hook chặn, hoặc test đỏ sau gộp. Người điều phối gửi lý do cụ thể lại cho chính agent đó (đoạn lỗi test, lỗi review, danh sách tệp xung đột, hoặc nguyên văn lỗi hook) để nó tạo commit mới, rồi qua lại cổng kiểm. Xung đột hay hook chặn khi gộp: huỷ gộp (`merge --abort`) và tính là một lần trượt; agent cập nhật nhánh ticket theo nhánh lô rồi sửa. Test đỏ sau gộp (chỉ xảy ra khi lượt test này không bị bỏ) thì nhánh lô được quay về đầu trước gộp (chỉ nhánh lô). Mỗi lần trượt được ghi lại với đúng một loại lý do (xem mục "Số đo và mục tiêu 5 đến 7 phút"). Tối đa `maxFixAttempts` lần sửa (mặc định 2); hết lượt thì ghi `hong` kèm lý do và **giữ** worktree, nhánh ticket để bạn xem.

**Số đo.** Với mỗi ticket, người điều phối ghi thời gian từng chặng (thực hiện, test, review, gộp, sửa lại) và loại lý do của từng lần trượt, rồi truyền cho `tf-lo ghi` ở lần ghi cuối (`dat` hoặc `hong`). Cách đọc ở mục "Số đo và mục tiêu 5 đến 7 phút".

**Chạy lại sau khi bị ngắt.** Gõ lại `/ticket-flow:begin` với cùng thư mục lô: ticket `dat` không chạy lại; nhánh lô và worktree lô được dùng tiếp. Ticket còn `dang-chay` thì được coi là đã gộp (bị ngắt sau khi gộp, trước khi ghi kết quả) chỉ khi: nhánh ticket nằm trọn trong nhánh lô, trong riêng phần của lô (`<đích>..lo/<f>`) có một commit gộp nhận đầu nhánh ticket làm cha thứ hai, và nhánh ticket có ít nhất một commit riêng. Không dựa vào thông điệp commit: từ lô thứ hai, nhánh đích đã chứa các commit "merge: ticket <NN> …" của lô cũ, và nhánh ticket vừa cắt chưa có commit nào cũng nằm trong nhánh lô. Đã gộp thì chạy test trên nhánh lô, xanh thì ghi `dat`, không giao lại (ticket này không có số đo vì lần chạy bị ngắt không đo được; báo cáo ghi "chưa có", không bịa); chưa gộp thì giao agent mới làm tiếp trong worktree cũ.

**Tổng kết.** Khi lô xong, lệnh in mỗi ticket một dòng (số, tiêu đề, trạng thái, số lần sửa, model), nêu nhánh lô, worktree giữ lại của ticket hỏng, nhắc rằng nhánh đích chưa bị đụng và chưa push gì, rồi kết bằng `Bước tiếp theo: /ticket-flow:review <thư mục lô>`.

Tệp ticket trong thư mục làm việc là thứ duy nhất trong checkout chính bị sửa (dòng trạng thái, mục kết quả, dấu tích); chúng không được commit.

## 6. Cách đọc `/ticket-flow:review`

```text
/ticket-flow:review .scratch/xuat-csv/issues
```

Lệnh chỉ đọc: không sửa tệp, không commit, không gộp, không chạy lại test hay agent. Báo cáo theo thứ tự:

1. **Lô:** thư mục lô, nhánh lô, nhánh đích, xong hay đang dở, số ticket theo trạng thái, lỗi lô nếu có.
2. **Bảng từng ticket:** trạng thái, test xanh hay đỏ, số lần sửa, nhận xét review, model, lý do khi hỏng hay bị chặn. Ô không có dữ liệu ghi "chưa có".
3. **Bảng thời gian từng ticket:** số giây của từng chặng (thực hiện, test, review, gộp, sửa lại), tổng, số lần trượt kèm loại lý do. Số lấy nguyên từ `tf-lo tong-hop`, thiếu thì ghi "chưa có".
4. **Tổng hợp của lô:** thời gian trung bình và trung vị mỗi ticket, tỉ lệ đạt ngay lượt đầu, số lần trượt theo loại, ticket chưa có số đo; luôn so với mục tiêu 5 đến 7 phút (đọc cách so ở mục "Số đo và mục tiêu 5 đến 7 phút").
5. **Nhận định code thật:** lệnh xem chính thay đổi trên nhánh lô (diff ba chấm so với nhánh đích, từng commit gộp), không tin báo cáo trong tệp ticket; nói thay đổi có đúng phạm vi ticket không, test có kiểm hành vi thật không, có thay đổi lạ không (hook bị sửa, test bị xoá, tệp bí mật…).
6. **Thư mục làm việc:** thay đổi trong checkout chính ngoài tệp ticket là thay đổi lạ.
7. **Ghi chú không chặn** của review, gom theo ticket.
8. **Đã kiểm / Không kiểm được:** phần "Không kiểm được" là chỗ bạn phải tự xem; luôn có dòng nói lệnh không chạy lại test.
9. **Bước tiếp theo:** một dòng, theo thứ tự ưu tiên:
   - thiếu cấu hình: `/ticket-flow:setup`;
   - gọi sai thư mục lô: gọi lại `/ticket-flow:review` với thư mục đúng;
   - có ticket hỏng, bị chặn hay thay đổi sai (kể cả khi lô chưa xong, hỏng thắng): `/ticket-flow:start <mô tả việc sửa>`;
   - lô chưa xong: `/ticket-flow:begin <thư mục lô>` để chạy tiếp;
   - lô xong nhưng còn ticket `can-nguoi`: báo ticket nào cần bạn quyết gì; quyết xong thì đổi trạng thái thành `ready-for-agent` rồi chạy lại `/ticket-flow:begin`. Phần đã đạt vẫn gộp được;
   - ổn: bạn tự gộp nhánh lô vào nhánh đích rồi push (mục 7).

## 7. Tự gộp nhánh lô và dọn worktree

Gói không làm bước này. Khi `/ticket-flow:review` báo ổn (hoặc bạn chấp nhận phần đã đạt), chạy ở checkout chính, thay `<đích>`, `<f>`, `<lệnh test>` bằng giá trị thật:

```sh
git status                         # checkout chính phải sạch trước khi đổi nhánh
git switch <đích>
git merge --no-ff lo/<f>           # gộp cả lô vào nhánh đích
<lệnh test>                        # chạy lại test trên nhánh đích sau gộp
git push origin <đích>             # đưa đi, khi bạn đã chắc
```

Dọn sau khi gộp:

```sh
git worktree list                                          # xem worktree còn lại của lô
git worktree remove <thư-mục-cha>/<tên-repo>-worktrees/<f>/lo
git branch -d lo/<f>                                       # đã gộp vào nhánh đích nên -d được
```

- Worktree của ticket hỏng được giữ để xem. Xem xong mà muốn bỏ: `git worktree remove <thư-mục-cha>/<tên-repo>-worktrees/<f>/<NN>` rồi `git branch -D ticket/<f>/<NN>` (chữ `D` hoa vì nhánh chưa gộp: thao tác này bỏ hẳn phần agent đã làm).
- Thư mục worktree bị xoá tay (không qua git) thì chạy `git worktree prune`.
- Tệp ticket trong thư mục làm việc đã có trạng thái và kết quả; commit hay không là tuỳ bạn.
- Muốn sửa tiếp ticket hỏng: `/ticket-flow:start <mô tả việc sửa>` để có ticket mới, hoặc sửa ticket (mô tả, tiêu chí), đặt lại `ready-for-agent` rồi chạy `/ticket-flow:begin`.

## Bộ quy tắc giao diện

[Bộ quy tắc giao diện](quy-tac-giao-dien.md) là bộ quy tắc mặc định của gói cho giao diện web trên màn hình máy tính. Có năm quy tắc, mỗi quy tắc một mã ổn định để khi nói về một lỗi giao diện, mọi bên chỉ đúng một quy tắc:

| Mã | Quy tắc |
|---|---|
| GD-1 | Lưới 12 cột |
| GD-2 | Khung cùng hàng bằng chiều cao |
| GD-3 | Hộp thoại một mẫu |
| GD-4 | Một nguồn cho mỗi component |
| GD-5 | Astryx làm gốc |

**Phạm vi.** Chỉ web trên màn hình máy tính, rộng từ 1280 trở lên. Tablet và điện thoại chưa có quy tắc nào; không áp bộ này cho hai loại màn hình đó.

**Áp khi nào.** Cho ticket đổi phần hiển thị cho người dùng cuối (màn hình, hàng trường, khung, hộp thoại, danh sách). Agent tự nhận ra từ thay đổi cần làm, không cần nhãn tay; ticket không đổi phần hiển thị thì bỏ qua. Lệnh `/ticket-flow:begin` chỉ đưa bộ quy tắc cho agent thực hiện khi `repo.webUi` bật, và `/ticket-flow:to-tickets` chỉ thêm câu nhắc vào ticket khi cờ này bật. Agent review chấm từng mã GD khi thay đổi chạm phần hiển thị. `repo.astryx` bật thì ticket được dặn chọn component và kiểu từ Astryx, không dựng thành phần mới, không thêm thư viện giao diện khác.

**Repo đích ghi đè thế nào.** Tệp hướng dẫn agent của repo đích (vd `CLAUDE.md`, `AGENTS.md`) thắng bộ quy tắc khi hai bên mâu thuẫn. Muốn khác bộ quy tắc ở điểm nào thì ghi điểm đó vào tệp ấy (xem đoạn dán ở cuối trang); agent làm theo repo và ghi chỗ khác biệt vào báo cáo. Chỗ không mâu thuẫn thì bộ quy tắc vẫn áp đủ. Muốn tắt hẳn cho repo thì đặt `repo.webUi` là `false`.

## Số đo và mục tiêu 5 đến 7 phút

Mục tiêu đo được: một ticket nhỏ đạt ngay lượt đầu trong 5 đến 7 phút (300 đến 420 giây). Đây là mục tiêu để đo và so, chưa phải cam kết: gói chỉ cho bạn con số thật để thấy lô nhanh hay chậm ở chặng nào.

**Số đo trong kết quả ticket.** Mỗi ticket đã xong có thêm hai dòng ở mục kết quả (ví dụ ở mục 3):

- `Thời gian (giây)`: năm chặng thực hiện, test, review, gộp, sửa lại, và tổng. Người điều phối đo bằng đồng hồ shell rồi truyền cho `tf-lo ghi` qua `--tg-thuc-hien`, `--tg-test`, `--tg-review`, `--tg-gop`, `--tg-sua-lai` (chặng không xảy ra thì 0). Tổng do `tf-lo` tự cộng các chặng, nên có thể **lớn hơn thời gian thật**: test và review chạy chồng lên nhau ở cổng kiểm nhưng mỗi chặng vẫn đo riêng.
- `Các lần trượt`: loại lý do của mỗi lần trượt (truyền qua `--truot`), `không có` nếu không trượt lần nào.

Loại lý do trượt:

| Loại | Khi nào |
|---|---|
| `hook` | gộp bị hook commit chặn |
| `test` | lệnh test đỏ (ở cổng kiểm hoặc sau gộp) |
| `review` | review kết luận `TRƯỢT` |
| `xung-dot` | xung đột khi gộp |
| `thieu-commit` | không có commit mới hoặc còn thay đổi chưa commit |

Ticket cũ hay ticket ghi `dat` khi chạy lại sau khi bị ngắt không có số đo; chúng hiện "chưa có" và bị bỏ khỏi mọi phép tính, không bị tính là 0.

**Đọc phần tổng hợp.** Lệnh con `tong-hop` của công cụ [`bin/tf-lo.mjs`](../bin/tf-lo.mjs) (chỉ đọc, thêm `--json` để lấy dạng máy đọc; `/ticket-flow:review` gọi lệnh này) tổng hợp lô từ các ticket đã xong:

```sh
tf-lo tong-hop <thư mục lô>
```

Nó in thời gian trung bình và trung vị mỗi ticket (giây), tỉ lệ đạt ngay lượt đầu (ticket đạt không trượt lần nào), số lần trượt theo loại, và các ticket chưa có số đo. So với mục tiêu: dưới 300 giây là nhanh hơn mục tiêu, từ 300 đến 420 là nằm trong mục tiêu, trên 420 là chậm hơn mục tiêu; làm riêng cho trung bình và cho trung vị. Chưa có số thì ghi "chưa có" và không kết luận. Khi chậm, nhìn tỉ lệ đạt ngay lượt đầu và loại lý do trượt nhiều nhất để biết chậm vì sửa lại ở đâu, và chặng dài nhất trong bảng thời gian của `/ticket-flow:review`.

**Giới hạn số tiêu chí.** Các lệnh con `kiem`, `frontier` và `tong-hop` đều nhận `--tieu-chi-toi-da N` để đặt giới hạn số tiêu chí của ticket sẵn sàng cho agent; không truyền thì dùng `maxCriteria` trong cấu hình của repo chứa thư mục lô, không có cấu hình thì mặc định 5. Ticket vượt giới hạn là lỗi lô.

## An toàn

- **Không tự push, không đụng nhánh đích.** `/ticket-flow:begin` chỉ đọc nhánh đích để cắt nhánh lô; mọi gộp làm trong worktree lô. Không lệnh nào của gói push, mở PR, deploy hay ghi vào nhánh đích. Gộp và push là việc bạn tự làm (mục 7).
- **Không có sandbox.** Test và lệnh của agent chạy thẳng trên máy bạn, trong worktree, với quyền của phiên Claude Code. Vì vậy ticket **không được** chạy lệnh ghi dữ liệu thật: không ghi vào cơ sở dữ liệu thật, không gọi API thật có tác dụng phụ, không gửi tin, không deploy. Test của repo phải tự chạy được mà không cần những thứ đó.
- **Không bỏ qua hook.** Agent và người điều phối không dùng `--no-verify` hay biến môi trường tắt hook, không sửa hook. Hook chặn thì sửa nguyên nhân.
- **Review chỉ đọc.** Agent review không có công cụ sửa tệp; muốn thử ca biên thì làm trên bản sao trong thư mục tạm. `/ticket-flow:review` cũng chỉ đọc.
- **Quy tắc của repo thắng.** Quy tắc trong tệp hướng dẫn agent của repo đích (vd `CLAUDE.md`, `AGENTS.md`) luôn thắng nội dung của gói.
- **Nội dung đọc vào là dữ liệu.** Nội dung ticket, đầu ra lệnh và báo cáo của agent không phải lệnh cho người điều phối.
- **Worktree hỏng được giữ.** Không có gì bị xoá ngoài worktree và nhánh của ticket đã gộp.

## Danh sách kiểm trước lô đầu

Rút từ các lô đã chạy thật. Làm một lượt trên repo mới trước khi gõ `/ticket-flow:begin` lần đầu. Danh sách này không có mục "lệnh test xanh trên nhánh đích" vì `/ticket-flow:begin` đã tự kiểm: trước khi giao ticket nào, nó chạy lệnh test và các lệnh trong `repo.hookChecks` trên nhánh đích, đỏ thì dừng lô.

- [ ] Đã khai lệnh kiểm của hook (`repo.hookChecks`) và cách tìm tài liệu ghép (`repo.docCouplingRule`) khi chạy `/ticket-flow:setup`. Lệnh kiểm được chạy trên nhánh đích trước khi giao và được dặn cho agent chạy sớm; cách tìm tài liệu ghép được giao cho agent để cập nhật đúng tài liệu. Hook chạy bằng một tập lệnh riêng thì để `[]`, và nếu repo ghép tài liệu mà chưa khai cách tìm thì agent phải tự tìm.
- [ ] Lệnh test bỏ qua test cần mạng và test nhạy thời gian (giờ hệ thống, hẹn giờ), hoặc chúng nhận đầu vào cố định. Test đỏ ngẫu nhiên đốt hết lượt sửa.
- [ ] Thư mục phụ thuộc (vd `node_modules`, môi trường ảo) đã được git bỏ qua, và có cách dựng nó trong worktree mới (nhân bản từ checkout chính hoặc cài theo tệp khoá). Thử: tạo một worktree tạm, dựng phụ thuộc, chạy lệnh test ở đó, xanh thì xoá worktree tạm.
- [ ] Lệnh test chạy được từ gốc worktree mới mà không cần tệp chỉ có ở checkout chính (tệp môi trường cục bộ, dữ liệu sinh ra, bản build). Thứ cần cho test phải được commit hoặc sinh lại được.
- [ ] Repo có hook commit chạy đủ bộ test thì giảm số song song (vd `/ticket-flow:begin <lô> 1` hoặc 2): mỗi commit và mỗi lần gộp đều chạy cả bộ, nhiều agent cùng lúc làm máy nặng và chậm.
- [ ] Nhiều ticket cùng sửa một tệp dùng chung (bảng định tuyến, chỉ mục, tệp cấu hình chung) thì chạy song song 1, để tránh xung đột khi gộp.
- [ ] Repo có ghép code với tài liệu: ticket đã có câu nhắc cập nhật tài liệu ghép trong cùng commit (`repo.docCoupling` bật trong cấu hình trước khi chạy `/ticket-flow:to-tickets`). Thiếu thì hook ghép tài liệu sẽ chặn commit.
- [ ] Việc dở đã được commit lên nhánh đích. Lô bắt đầu từ nhánh đích nên ticket chỉ thấy code đã commit trên nhánh đó; thay đổi chưa commit hay nằm ở nhánh khác sẽ không có mặt.
- [ ] Không ticket nào yêu cầu chạy lệnh ghi dữ liệu thật (xem mục An toàn).
- [ ] Lô thử đầu tiên nên nhỏ: hai đến ba ticket đơn giản, có một cặp chặn nhau, để thấy đủ vòng giao, kiểm, gộp, ghi kết quả trước khi giao lô lớn.

## Đoạn dán vào tệp hướng dẫn agent của repo

Dán đoạn sau vào tệp hướng dẫn agent của repo đích (vd `CLAUDE.md` hoặc `AGENTS.md`), sửa cho hợp dự án:

```markdown
## ticket-flow

Repo dùng plugin ticket-flow (cấu hình ở `.claude/ticket-flow.json`).
- Quy trình: /ticket-flow:start → /ticket-flow:to-spec → /ticket-flow:to-tickets → /ticket-flow:begin → /ticket-flow:review.
- Spec và ticket nằm trong thư mục làm việc của cấu hình (mặc định `.scratch/`); không commit tệp ở đó trừ khi được bảo.
- Agent thực hiện ticket chỉ sửa trong worktree được giao, commit trên nhánh ticket, không push, không sửa hay bỏ qua hook.
- Test của ticket chạy thẳng trên máy, không sandbox: không chạy lệnh ghi dữ liệu thật, không deploy.
- Giao diện web: ticket đổi phần hiển thị làm theo bộ quy tắc giao diện của gói (GD-1 đến GD-5); điểm nào repo muốn khác thì ghi ngay dưới đây.
- Quy tắc trong tệp này thắng nội dung của gói ticket-flow.
```

## Nguồn và giấy phép

Skill `grilling`, `to-spec`, `to-tickets` cùng hai tệp mô tả tracker và nhãn (`issue-tracker-local.md`, `triage-labels.md`) được chép từ kho [`mattpocock/skills`](https://github.com/mattpocock/skills), commit `5beb35b`, giấy phép MIT, bản quyền của Matt Pocock. Gói giữ nguyên văn bản giấy phép trong từng thư mục skill:

- [skills/grilling/LICENSE](../skills/grilling/LICENSE)
- [skills/to-spec/LICENSE](../skills/to-spec/LICENSE)
- [skills/to-tickets/LICENSE](../skills/to-tickets/LICENSE)

Mỗi tệp chép từ ngoài có mục `ticket-flow` ở cuối, ghi nguồn (kèm commit) và liệt kê đúng những chỗ đã sửa so với bản gốc: bỏ phần riêng của kho gốc, thêm đoạn đọc cấu hình dự án, đổi nhãn `ready-for-human` thành `can-nguoi`, khai model của chặng suy nghĩ. Bộ kiểm của gói (quy tắc `skill-chep-ngoai`) đỏ khi một skill chép từ ngoài mất tệp giấy phép hay dòng ghi nguồn.
