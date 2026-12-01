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

- tự dò những gì đọc được từ repo: nhánh mặc định (nhánh đích), lệnh test khai trong repo, hook commit và lệnh kiểm trong hook, cơ chế ghép code với tài liệu (tệp `.md` có trường `covers:` ở phần đầu tệp), repo có giao diện web và Astryx không, tệp thuật ngữ, thư mục ADR, bản đồ hệ thống có sẵn, bằng chứng về lúc sửa tài liệu ghép (dò không chắc thì hỏi lại, không đoán);
- chỉ hỏi phần là quyết định (nhánh đích, lệnh test, ngôn ngữ, giữ hay đổi các giá trị khác), mỗi câu có đề xuất sẵn;
- giá trị dò không chắc (repo có giao diện web hay Astryx không, hook có chạy lệnh kiểm nào) thì hỏi lại, không đoán; riêng cách tìm tài liệu ghép với một tệp code (`repo.docCouplingRule`) luôn được hỏi để bạn xác nhận, kể cả khi mọi thứ khác đã rõ;
- trình bản cấu hình đầy đủ để bạn duyệt, chỉ ghi `.claude/ticket-flow.json` sau khi bạn đồng ý; không commit.

Chạy lại `/ticket-flow:setup` bất cứ lúc nào: giá trị cũ (kể cả trường bạn sửa tay) được giữ, trừ khi bạn chọn đổi. Muốn cả nhóm dùng chung cấu hình thì tự commit tệp này. Repo đang dùng bản trước của gói cần chạy lại lệnh này một lần để nhận các trường mới (mục "Bốn trường cấu hình mới và nâng cấp từ bản trước").

Các trường của `.claude/ticket-flow.json`:

| Trường | Nghĩa | Mặc định |
|---|---|---|
| `targetBranch` | Nhánh đích; nhánh lô được cắt từ đây. Gói không bao giờ ghi vào nhánh này. | dò từ repo |
| `testCommand` | Lệnh test chạy ở gốc worktree. Để trống (và danh sách lệnh kiểm của hook ở hàng dưới cũng trống) thì không có lượt kiểm đầy đủ, mỗi ticket chỉ qua commit và review. | dò từ repo |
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
| `repo.hookChecks` | Danh sách lệnh kiểm mà hook commit chạy, dò từ nội dung hook (vd `["npm run lint", "npm test"]`). Lệnh begin chạy chúng trên nhánh đích trước khi giao và trong lượt kiểm đầy đủ sau mỗi đợt gộp (agent không chạy riêng chúng; hook chạy ở lần commit của agent). Hook chạy bằng một tập lệnh riêng thì để trống. | `[]` |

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
- Kết quả test: test liên quan agent đã chạy: xanh (6 test)
- Nhận xét review: ĐẠT; ghi chú: …
- Model: thực hiện claude-sonnet-5-5; review claude-sonnet-5-5
- Nhánh: ticket/xuat-csv/02 → lo/xuat-csv
- Thời gian (giây): thực hiện 150, test 40, review 60, gộp 10, sửa lại 90, tổng 350
- Các lần trượt: test
- Chờ và tạm dừng (giây): chờ 30, tạm dừng 0
- Sự cố treo: 1 lần, tổng 620 giây
- Được kiểm bằng: review độc lập ĐẠT; test liên quan agent đã chạy; lượt kiểm đầy đủ chạy sau đợt gộp
```

Ticket `hong` hay `bi-chan` có thêm dòng `- Lý do: …`. Từ dòng `Thời gian (giây)` trở xuống là số đo của ticket (xem mục "Số đo và mục tiêu 5 đến 7 phút" và mục "Số đo mới của lô"); ticket không có số đo thì không có các dòng đó, và ticket có tổng thời gian làm vượt mục tiêu còn có dòng `Vượt mục tiêu (giây)`. Dòng `Kết quả test` ghi test liên quan agent đã chạy, không phải lượt kiểm đầy đủ (lượt đó chạy trên nhánh lô, xem mục "Cổng kiểm hai tầng và đánh đổi của nó").

Muốn sửa ticket sau khi lô chạy thì sửa phần mô tả, tiêu chí; đừng sửa tay mục kết quả.

## 4. Ràng buộc khi viết ticket

`/ticket-flow:to-tickets` áp các ràng buộc này; khi tự viết hay sửa ticket, giữ đúng chúng:

1. Ticket là lát cắt dọc tự kiểm được: đi xuyên các tầng cần thiết, làm xong thì kiểm được, khai rõ ticket nào chặn nó.
2. Chỉ đặt `ready-for-agent` khi có ít nhất một tiêu chí kiểm được bằng lệnh test của repo. Không có thì đặt `can-nguoi` và ghi lý do.
3. Ticket còn cần người quyết (nghiệp vụ, chọn hướng, duyệt nội dung) đặt `can-nguoi`, ghi rõ cần quyết điều gì.
4. Tiêu chí không dựa vào mạng, dịch vụ ngoài hay thời gian thực; cần thời điểm hay dữ liệu ngoài thì test nhận chúng làm đầu vào cố định.
5. Spec và ticket không ghi đường dẫn tệp hay đoạn code, để không chóng lỗi thời.
6. Repo có ghép code với tài liệu (`repo.docCoupling`): mỗi ticket có câu nhắc agent cập nhật tài liệu ghép với tệp code đã sửa trong cùng commit. Riêng khi `repo.docUpdateTiming` là `cuoi-lo`, agent không sửa tài liệu ghép mà chỉ liệt kê trong báo cáo; người điều phối sửa một lần ở cuối lô.
7. Repo có hook commit (`repo.commitHook`): ticket nhắc agent không sửa hook và không bỏ qua hook.
8. Ticket không được yêu cầu chạy lệnh ghi dữ liệu thật (xem mục An toàn).
9. Ticket `ready-for-agent` có tối đa `maxCriteria` tiêu chí (mặc định 5); lớn hơn thì tách, mỗi ticket vẫn là một lát cắt dọc kiểm được.
10. Repo có giao diện web (`repo.webUi` bật): mỗi ticket đổi phần hiển thị có một câu nhắc làm theo bộ quy tắc giao diện (xem mục "Bộ quy tắc giao diện"). Ticket không đổi phần hiển thị thì không có câu này.
11. Ticket thêm thư viện giao diện vào repo (bộ component, hệ thiết kế, gói CSS hay biểu tượng) là quyết định của người: đặt `can-nguoi`, ghi cần quyết thư viện nào. Dùng lại thư viện đã có trong repo thì không thuộc ràng buộc này.
12. Ticket `ready-for-agent` khai vùng chạm bằng dòng `**Vùng chạm:** <tên vùng, cách nhau dấu phẩy>` (xem mục "Vùng chạm và xếp lịch theo vùng"). Chỉ tách một việc thành nhiều ticket khi các phần chạm vùng khác nhau và chạy cùng lúc được; các phần nối tiếp trên cùng một vùng thì chung một ticket, miễn không vượt `maxCriteria`.
13. Repo có giao diện web (`repo.webUi` bật) và lô có ticket đổi phần hiển thị: có thêm một ticket kiểm giao diện trên trình duyệt ở cuối lô, bị chặn bởi mọi ticket đổi phần hiển thị. Agent thực hiện từng ticket không mở trình duyệt. Ticket này không có tiêu chí kiểm được bằng lệnh test thì là `can-nguoi`.

## 5. `/ticket-flow:begin` làm gì

```text
/ticket-flow:begin .scratch/xuat-csv/issues 2
```

Hai tham số đều tuỳ chọn: thư mục lô (bỏ trống thì lấy lô có tệp ticket sửa gần nhất) và số song song (bỏ trống thì lấy `parallel` của cấu hình, mặc định 3). Phiên của bạn là người điều phối: nó không tự viết code của ticket.

**Kiểm trước khi chạy.** Thư mục phải là repo git, có cấu hình, nhánh đích phải tồn tại, lô không có lỗi (thiếu tiêu chí, chặn tới số không có, vòng phụ thuộc). Thiếu một trong các điều này thì dừng, không chạy ticket nào. Lô có ticket `ready-for-agent` vượt `maxCriteria` tiêu chí cũng là lỗi lô. Lệnh test và `repo.hookChecks` đều trống thì hỏi bạn có đi tiếp chỉ với review không (không có lượt kiểm đầy đủ). Rồi nhắc giữ máy thức và ghi mốc bắt đầu lô.

**Nhánh và worktree.** Với tính năng `<f>` (tên thư mục cha của `issues`), `<thư-mục-cha>` là thư mục chứa repo và `<tên-repo>` là tên thư mục repo:

| Thứ | Tên | Cắt từ |
|---|---|---|
| Nhánh lô | `lo/<f>` | nhánh đích, một lần (chạy lại thì dùng tiếp) |
| Worktree lô (nơi gộp) | `<thư-mục-cha>/<tên-repo>-worktrees/<f>/lo` | nhánh lô |
| Nhánh ticket | `ticket/<f>/<NN>` | đầu nhánh lô lúc giao, nên thấy code của các ticket đã gộp |
| Worktree ticket | `<thư-mục-cha>/<tên-repo>-worktrees/<f>/<NN>` | nhánh ticket |

Worktree nằm ngoài repo, nên việc dở trong checkout chính của bạn không bị đụng. Worktree mới chưa có thư mục phụ thuộc (vd `node_modules`): người điều phối và agent dựng lại bằng cách nhân bản từ checkout chính hoặc cài theo tệp khoá hiện có, không đổi tệp khoá.

**Kiểm nhánh đích trước khi giao.** Ngay sau khi nhánh lô vừa được cắt (chưa có ticket nào gộp vào), lệnh làm trong worktree lô, không checkout nhánh đích. Trước hết **đưa nhánh lô lên đầu nhánh đích** bằng một lần tiến thẳng (`git merge --ff-only` trong worktree lô): chỉ nhánh lô đổi, nhánh đích không bị đụng, không tạo commit gộp. Rồi chạy `testCommand`, rồi từng lệnh trong `repo.hookChecks`. Có lệnh đỏ thì **dừng lô**: không giao ticket nào, không ghi gì vào tệp ticket, và báo lệnh nào đỏ kèm phần lỗi; lỗi này có sẵn trên nhánh đích, không do lô. Sửa nhánh đích rồi chạy lại `/ticket-flow:begin`: nhánh lô chưa có ticket gộp nên lần sau được đưa lên đầu nhánh đích đã sửa rồi mới kiểm lại, bạn không phải xoá nhánh lô hay worktree lô. Nếu nhánh lô chưa có ticket gộp mà không tiến thẳng được lên nhánh đích (nhánh lô có commit riêng), lệnh dừng và báo rõ; nó không tự xoá, cắt lại hay reset nhánh lô, bạn tự xử lý nhánh lô rồi chạy lại. Cả hai danh sách trống thì không có gì để kiểm và lệnh nói rõ điều đó. Chạy lại một lô đã có ticket gộp thì giữ nguyên nhánh lô, bỏ qua bước này và nói vì sao; lượt kiểm đầy đủ sau mỗi đợt gộp vẫn chạy như thường.

**Vòng điều phối.** Lặp tới khi lô xong:

1. Hỏi frontier (công cụ dòng lệnh `tf-lo` của gói): ticket `ready-for-agent` mà mọi ticket chặn nó đã `dat`, không trùng vùng chạm với ticket đang chạy (mục "Vùng chạm và xếp lịch theo vùng"), tối đa số song song trừ số đang chạy.
2. Ticket nào bị chặn bởi ticket hỏng thì ghi `bi-chan` kèm lý do. Ticket không phụ thuộc ticket hỏng vẫn chạy tiếp; một ticket hỏng không làm dừng cả lô.
3. Với mỗi ticket được chọn: tạo nhánh và worktree, ghi `dang-chay`, giao agent `ticket-flow:implementer` một lời giao việc tự đủ (agent không thấy hội thoại của bạn). Có chỗ trống là giao ticket mới, không đợi cả đợt. Nhánh lô đang đỏ (lượt kiểm đầy đủ gần nhất đỏ) thì chưa giao ticket mới cho tới khi nó xanh lại.
4. Trong lúc còn agent chạy, kiểm treo theo chu kỳ (mục "Phát hiện treo và tạm dừng").

Lời giao việc mang theo các giá trị cấu hình: lệnh test, ngôn ngữ, nguyên danh sách `repo.hookChecks` (để agent biết hook chạy gì, nhưng agent không chạy riêng các lệnh đó), `repo.docCouplingRule` (trống thì dặn agent tự tìm theo cách repo khai), cờ `repo.astryx`, phần trích bản đồ hệ thống của các vùng ticket khai (kèm lệnh test của vùng), và khi `repo.webUi` bật thì đường dẫn bộ quy tắc giao diện kèm lời dặn làm theo (`repo.webUi` tắt thì lời giao việc không nhắc bộ quy tắc). Tài liệu ghép được dặn sửa cùng commit khi `repo.docUpdateTiming` là `cung-commit`; khi là `cuoi-lo` thì lời giao việc thay lời dặn đó: agent không sửa tài liệu ghép mà liệt kê trong báo cáo (mục "Bốn trường cấu hình mới và nâng cấp từ bản trước").

**Hai agent soát thêm gì.** Ngoài việc làm đúng từng tiêu chí:

- Agent thực hiện chạy test gọn: chỉ test của phần đang chạm (lệnh test của vùng trong phần trích bản đồ, hoặc các tệp test nó thêm hay sửa), không chạy cả bộ test và không chạy riêng các lệnh của hook, rồi commit đúng một lần mỗi lượt để hook chạy ở lần commit đó. Nó tự soát bốn mặt trước khi commit (logic và ca biên, bảo mật, pattern sẵn có, hiệu năng) và ghi mỗi mặt một dòng trong báo cáo. Nó sửa tại chỗ, không mở trình duyệt, không dựng máy chủ chạy thử; ticket đổi phần hiển thị thì làm theo bộ quy tắc giao diện bằng cách đọc code và ghi đã áp mã GD nào, còn kiểm trên trình duyệt dồn về ticket cuối lô.
- Agent review chấm cùng bốn mặt, soát danh mục kiểm bắt buộc (mục "Danh mục kiểm của agent review"), và khi thay đổi chạm phần hiển thị thì chấm thêm từng mã GD-1 đến GD-5 (đạt hoặc vi phạm). Nó không chạy lại đủ bộ test vì lượt kiểm đầy đủ chạy trên nhánh lô sau khi gộp. Nó chỉ kết luận `TRƯỢT` khi có lỗi cụ thể kèm vị trí hay cách tái hiện (lỗi giao diện ghi kèm mã GD); nhận xét chung hay sở thích thì vào "Ghi chú không chặn".

**Cổng kiểm của từng ticket** (khi agent báo xong), chỉ còn ba điều:

1. Phải có commit mới trên nhánh ticket.
2. Không còn thay đổi chưa commit.
3. Review độc lập đạt: giao agent `ticket-flow:reviewer`, chỉ đọc, không thấy hội thoại hay báo cáo của agent thực hiện, xem thay đổi bằng diff ba chấm `lo/<f>...ticket/<f>/<NN>`, đối chiếu từng tiêu chí, trả `KẾT LUẬN: ĐẠT` hoặc `TRƯỢT` kèm lỗi phải sửa.

Người điều phối không chạy lệnh test cho từng ticket ở cổng này. Việc chạy test của cả đợt là lượt kiểm đầy đủ ở tầng thứ hai (dưới đây).

**Đạt thì gộp, rồi kiểm đầy đủ.** Trong worktree lô: `git merge --no-ff ticket/<f>/<NN>` (hook chạy bình thường), rồi ghi kết quả `dat` vào tệp ticket bằng `tf-lo ghi` ngay (trạng thái, số lần sửa, kết quả test liên quan agent đã chạy, nhận xét review kèm ghi chú không chặn, ticket được kiểm bằng gì, model, nhánh, số đo) và tích mọi tiêu chí. Sau mỗi đợt gộp, người điều phối chạy MỘT lượt kiểm đầy đủ trên nhánh lô: `testCommand`, rồi từng lệnh trong `repo.hookChecks` không trùng với `testCommand`. Một lô chỉ có một lượt kiểm đầy đủ chạy tại một thời điểm: ticket qua cổng giữa chừng chờ gộp, thành đợt kế tiếp. Lượt xanh thì dọn worktree và xoá nhánh ticket của đợt (xoá trong worktree lô, vì nhánh ticket gộp vào `lo/<f>` chứ không vào nhánh của checkout chính). Lô chỉ xong khi lượt kiểm đầy đủ cuối cùng xanh.

**Lượt kiểm đầy đủ đỏ.** Nhánh lô đỏ cho tới khi một lượt sau đó xanh: không cắt worktree mới và không gộp thêm ticket, agent đang chạy vẫn chạy tiếp. Người điều phối truy ticket gây lỗi trong đợt bằng hai bước: đối chiếu tệp và test đỏ với thay đổi của từng ticket trong đợt; không chỉ ra được thì kiểm lại ở từng điểm gộp theo thứ tự gộp, dừng ở điểm đầu tiên đỏ. Ticket gây lỗi vào luồng sửa lại với loại trượt `kiem-dot-gop`; sửa xong, qua cổng kiểm, nó được gộp lại và lượt kiểm đầy đủ chạy lại. Hết lượt sửa thì ticket `hong` và phần của nó được đảo khỏi nhánh lô.

**Trượt thì sửa.** Trượt là: thiếu commit, review `TRƯỢT`, xung đột khi gộp, gộp bị hook chặn, test liên quan đỏ phát hiện ngoài lượt kiểm đầy đủ, hoặc lượt kiểm đầy đủ đỏ mà ticket bị chỉ ra là gây lỗi. Người điều phối gửi lý do cụ thể lại cho chính agent đó (lỗi review, danh sách tệp xung đột, nguyên văn lỗi hook, hoặc lệnh đỏ cùng phần lỗi của lượt kiểm) để nó tạo commit mới, rồi qua lại cổng kiểm. Xung đột hay hook chặn khi gộp: huỷ gộp (`merge --abort`) và tính là một lần trượt; agent cập nhật nhánh ticket theo nhánh lô rồi sửa. Mỗi lần trượt được ghi lại với đúng một loại lý do (xem mục "Số đo và mục tiêu 5 đến 7 phút"). Tối đa `maxFixAttempts` lần sửa (mặc định 2); hết lượt thì ghi `hong` kèm lý do và **giữ** worktree, nhánh ticket để bạn xem.

**Số đo.** Với mỗi ticket, người điều phối ghi thời gian từng chặng (thực hiện, test, review, gộp, sửa lại), thời gian chờ, thời gian tạm dừng, sự cố treo và loại lý do của từng lần trượt, rồi truyền cho `tf-lo ghi` ở lần ghi cuối (`dat` hoặc `hong`). Số đo của cả lô (mốc bắt đầu, mốc ticket cuối gộp xong, thời gian các lượt kiểm đầy đủ) ghi bằng `tf-lo moc-lo`. Cách đọc ở mục "Số đo và mục tiêu 5 đến 7 phút" và mục "Số đo mới của lô".

**Chạy lại sau khi bị ngắt.** Gõ lại `/ticket-flow:begin` với cùng thư mục lô: ticket `dat` không chạy lại; nhánh lô và worktree lô được dùng tiếp. Ticket còn `dang-chay` thì được coi là đã gộp (bị ngắt sau khi gộp, trước khi ghi kết quả) chỉ khi: nhánh ticket nằm trọn trong nhánh lô, trong riêng phần của lô (`<đích>..lo/<f>`) có một commit gộp nhận đầu nhánh ticket làm cha thứ hai, và nhánh ticket có ít nhất một commit riêng. Không dựa vào thông điệp commit: từ lô thứ hai, nhánh đích đã chứa các commit "merge: ticket <NN> …" của lô cũ, và nhánh ticket vừa cắt chưa có commit nào cũng nằm trong nhánh lô. Đã gộp thì ghi `dat`, không giao lại và không chạy test riêng cho ticket (ticket này không có số đo vì lần chạy bị ngắt không đo được; báo cáo ghi "chưa có", không bịa), rồi đưa nó vào đợt kế tiếp của lượt kiểm đầy đủ. Lô đã có ticket `dat` từ phiên trước thì phiên này vẫn phải có một lượt kiểm đầy đủ xanh của chính nó trước khi coi lô xong, vì phiên trước có thể bị ngắt giữa lúc gộp và lượt kiểm; chưa gộp thì giao agent mới làm tiếp trong worktree cũ.

**Tổng kết.** Khi lô xong, lệnh in mỗi ticket một dòng (số, tiêu đề, trạng thái, số lần sửa, model), nêu kết quả lượt kiểm đầy đủ cuối cùng và số đo của lô (mục "Số đo mới của lô"), nhánh lô, worktree giữ lại của ticket hỏng, nhắc rằng nhánh đích chưa bị đụng và chưa push gì, rồi kết bằng `Bước tiếp theo: /ticket-flow:review <thư mục lô>`.

Tệp ticket trong thư mục làm việc là thứ duy nhất trong checkout chính bị sửa (dòng trạng thái, mục kết quả, dấu tích); chúng không được commit.

## 6. Cách đọc `/ticket-flow:review`

```text
/ticket-flow:review .scratch/xuat-csv/issues
```

Lệnh chỉ đọc: không sửa tệp, không commit, không gộp, không chạy lại test hay agent. Báo cáo theo thứ tự:

1. **Lô:** thư mục lô, nhánh lô, nhánh đích, xong hay đang dở, số ticket theo trạng thái, lỗi lô nếu có.
2. **Bảng từng ticket:** trạng thái, test xanh hay đỏ, số lần sửa, nhận xét review, model, lý do khi hỏng hay bị chặn. Ô không có dữ liệu ghi "chưa có".
3. **Bảng thời gian từng ticket:** số giây của từng chặng (thực hiện, test, review, gộp, sửa lại), tổng, số lần trượt kèm loại lý do. Số lấy nguyên từ `tf-lo tong-hop`, thiếu thì ghi "chưa có".
4. **Tổng hợp của lô:** thời gian trung bình và trung vị mỗi ticket, tỉ lệ đạt ngay lượt đầu, số lần trượt theo loại, ticket chưa có số đo; luôn so với mục tiêu 5 đến 7 phút (đọc cách so ở mục "Số đo và mục tiêu 5 đến 7 phút"). Ngay dưới đó là đoạn **Số đo cả lô**: tổng thời gian lô, phần làm, chờ, tạm dừng, thời gian các lượt kiểm đầy đủ và các ticket vượt mục tiêu (đọc ở mục "Số đo mới của lô"). Số nào chưa có ghi "không có", không điền 0.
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

- `Thời gian (giây)`: năm chặng thực hiện, test, review, gộp, sửa lại, và tổng. Người điều phối đo bằng đồng hồ shell rồi truyền cho `tf-lo ghi` qua `--tg-thuc-hien`, `--tg-test`, `--tg-review`, `--tg-gop`, `--tg-sua-lai` (chặng không xảy ra thì 0). Tổng do `tf-lo` tự cộng các chặng, nên có thể **lệch khỏi thời gian thật**: mỗi chặng đo riêng, và chặng `test` là phần chia của lượt kiểm đầy đủ chung cho cả đợt gộp (số giây của lượt chia đều cho các ticket của đợt, làm tròn xuống), không phải một lần chạy test riêng của ticket.
- `Các lần trượt`: loại lý do của mỗi lần trượt (truyền qua `--truot`), `không có` nếu không trượt lần nào.

Loại lý do trượt:

| Loại | Khi nào |
|---|---|
| `hook` | gộp bị hook commit chặn |
| `test` | test liên quan đỏ phát hiện ngoài lượt kiểm đầy đủ (vd agent báo đỏ khi nộp việc) |
| `review` | review kết luận `TRƯỢT` |
| `xung-dot` | xung đột khi gộp |
| `thieu-commit` | không có commit mới hoặc còn thay đổi chưa commit |
| `kiem-dot-gop` | lượt kiểm đầy đủ sau đợt gộp đỏ và ticket này bị chỉ ra là gây lỗi |

Ticket cũ hay ticket ghi `dat` khi chạy lại sau khi bị ngắt không có số đo; chúng hiện "chưa có" và bị bỏ khỏi mọi phép tính, không bị tính là 0.

**Đọc phần tổng hợp.** Lệnh con `tong-hop` của công cụ [`bin/tf-lo.mjs`](../bin/tf-lo.mjs) (chỉ đọc, thêm `--json` để lấy dạng máy đọc; `/ticket-flow:review` gọi lệnh này) tổng hợp lô từ các ticket đã xong:

```sh
tf-lo tong-hop <thư mục lô>
```

Nó in thời gian trung bình và trung vị mỗi ticket (giây), tỉ lệ đạt ngay lượt đầu (ticket đạt không trượt lần nào), số lần trượt theo loại, và các ticket chưa có số đo. So với mục tiêu: dưới 300 giây là nhanh hơn mục tiêu, từ 300 đến 420 là nằm trong mục tiêu, trên 420 là chậm hơn mục tiêu; làm riêng cho trung bình và cho trung vị. Chưa có số thì ghi "chưa có" và không kết luận. Khi chậm, nhìn tỉ lệ đạt ngay lượt đầu và loại lý do trượt nhiều nhất để biết chậm vì sửa lại ở đâu, và chặng dài nhất trong bảng thời gian của `/ticket-flow:review`.

**Giới hạn số tiêu chí.** Các lệnh con `kiem`, `frontier` và `tong-hop` đều nhận `--tieu-chi-toi-da N` để đặt giới hạn số tiêu chí của ticket sẵn sàng cho agent; không truyền thì dùng `maxCriteria` trong cấu hình của repo chứa thư mục lô, không có cấu hình thì mặc định 5. Ticket vượt giới hạn là lỗi lô.

## Cổng kiểm hai tầng và đánh đổi của nó

Cổng kiểm có hai tầng, để test không bị chạy lặp cho từng ticket:

| Tầng | Chạy ở đâu, khi nào | Gồm gì |
|---|---|---|
| Tầng 1: từng ticket | Khi agent thực hiện báo xong | Có commit mới, không còn thay đổi chưa commit, review độc lập đạt. Người điều phối không chạy test cho từng ticket. |
| Tầng 2: cả đợt gộp | Trên nhánh lô, sau mỗi đợt gộp | Một lượt kiểm đầy đủ: `testCommand` rồi từng lệnh trong `repo.hookChecks` không trùng với `testCommand`. Một lô chỉ có một lượt chạy tại một thời điểm. |

Agent thực hiện chỉ chạy test liên quan tới phần nó chạm và commit đúng một lần mỗi lượt, nên hook chạy một lần ở lần commit đó. Repo có hook chạy test thì commit thành công qua hook là một phần bằng chứng kiểm của ticket, ghi ở dòng `Được kiểm bằng` của kết quả. Nhánh đích vẫn được kiểm một lần trước khi giao ticket đầu tiên (mục 5).

Lượt kiểm đầy đủ đỏ thì người điều phối truy ticket gây lỗi bằng hai bước (đối chiếu test đỏ với thay đổi của từng ticket trong đợt; không chỉ ra được thì kiểm lại ở từng điểm gộp), ghi lần trượt loại `kiem-dot-gop` cho ticket đó và gửi lại để sửa. Trong lúc nhánh lô đỏ, gói không giao ticket mới và không gộp thêm.

**Đánh đổi:** lỗi liên ticket (hai ticket mỗi cái xanh riêng nhưng đỏ khi nằm cạnh nhau) lộ ra muộn hơn, thường vài phút sau khi ticket gộp, thay vì ngay ở cổng của ticket. Đổi lại, lô không chạy lại cả bộ test cho từng ticket. Lô không có lệnh nào để kiểm (`testCommand` và `repo.hookChecks` đều trống) thì không có lượt kiểm đầy đủ; mỗi ticket chỉ qua tầng 1, và tổng kết nói rõ điều đó.

## Vùng chạm và xếp lịch theo vùng

Mỗi ticket `ready-for-agent` khai các vùng nó chạm bằng một dòng, cạnh dòng `**Status:**`:

```markdown
**Vùng chạm:** Cấu hình, Lệnh chạy lô
```

Tên vùng là nhãn, không phải đường dẫn tệp. Có bản đồ hệ thống (`repo.systemMap`) thì dùng đúng tên vùng ở đó; không có thì tự đặt tên và dùng nhất quán trong cả lô. Tên so không phân biệt hoa thường và dấu.

- Hai ticket khai trùng ít nhất một tên vùng thì **không chạy song song**: ticket sau chờ ticket trước xong. Việc này giảm xung đột khi gộp mà không phải hạ số song song của cả lô.
- `tf-lo frontier --json` có khoá `held` liệt kê ticket bị giữ vì trùng vùng, mỗi mục kèm ticket nó đụng và các vùng chung. Ticket bị giữ không hỏng, không `bi-chan`, không bị ghi gì vào tệp; nó tự vào frontier khi ticket nó đụng không còn chạy.
- `tf-lo kiem` cảnh báo (không đổi mã thoát) ticket `ready-for-agent` thiếu dòng vùng chạm: ticket đó không được bảo vệ khỏi xung đột khi chạy song song.

## Bản đồ hệ thống

Bản đồ hệ thống là một tệp Markdown mô tả repo theo từng vùng, để agent không phải dò lại cả repo. Trỏ tới nó bằng `repo.systemMap`. Định dạng của gói (viết tay được; mô tả đầy đủ ở chú thích đầu [`lib/tickets/map.mjs`](../lib/tickets/map.mjs)):

```markdown
**Commit:** 34580bc

## Cấu hình
**Mô tả:** đọc và kiểm tệp cấu hình của repo
**Đường dẫn:** lib/config/, bin/tf-config.mjs
**Tệp chính:** lib/config/index.mjs
**Quy ước:** giá trị mới luôn có mặc định
**Lệnh test:** node --test test/cau-hinh.test.mjs
```

Dòng `**Commit:**` ghi commit lúc lập hoặc cập nhật bản đồ gần nhất; mỗi vùng một mục `## <tên>` có mẫu đường dẫn bắt buộc.

- `/ticket-flow:setup` lập bản đồ (khi repo chưa có và bạn đồng ý, chỉ ghi sau khi bạn duyệt nội dung) hoặc trỏ `repo.systemMap` tới bản đồ repo đã có. Gói không commit tệp này.
- Ba lệnh con của `tf-lo`, đều chỉ đọc: `ban-do` (đọc, kiểm định dạng, in vùng), `ban-do-vung-cu` (từ danh sách tệp đã đổi, cho biết vùng nào cần dò lại), `ban-do-trich` (in phần của vài vùng).
- **Giữ mới:** mỗi lô, `/ticket-flow:begin` chỉ dò lại các vùng có tệp đổi kể từ commit ghi trong bản đồ, không dò lại cả repo. Kết quả ghi vào `<workDir>/<tính-năng>/ban-do-cap-nhat.md` cạnh tệp ticket, không sửa tệp bản đồ của repo và không commit; bạn sao nó đè lên tệp bản đồ rồi commit khi muốn. Tệp đổi mà không thuộc vùng nào được nêu ở tổng kết, gói không tự thêm vùng.
- Mỗi ticket có khai vùng được giao phần trích của các vùng đó (kể cả lệnh test của vùng); phần trích chỉ để định hướng, code thật thắng. Bản đồ riêng của repo (không đúng định dạng của gói) được đọc như tài liệu và không có bước cập nhật theo commit.
- **Hai hạn chế đã biết của bộ đọc bản đồ:** tên vùng viết `## C#` bị cắt thành `C` (dấu `#` ở cuối bị coi là phần đóng tiêu đề); và một dòng nội dung của `**Quy ước:**` bắt đầu bằng chữ in đậm dạng `**Từ lạ**` bị coi là nhãn lạ, nên bị bỏ qua cùng các dòng sau nó. Tránh hai cách viết này trong tên vùng và phần quy ước.

## Danh mục kiểm của agent review

Ngoài bốn mặt chất lượng, agent review soát một danh mục bắt buộc cho MỌI ticket, bằng cách đọc thay đổi, không chạy đủ bộ test. Bảy mục chia hai nhóm:

- Bảo mật (bốn mục): kiểm quyền, dữ liệu vào, bí mật, chèn lệnh và chèn truy vấn.
- Hiệu năng (ba mục): truy vấn lặp, tải thừa dữ liệu, việc nặng trong vòng lặp.

Kết quả nằm trong khối `Danh mục kiểm:` của câu trả lời review, mỗi mục đúng một trong ba kết quả: `đạt`, `vi phạm — <vị trí>`, `không áp dụng — <lý do>` (bắt buộc ghi lý do). Có bất kỳ mục `vi phạm` nào thì kết luận là `TRƯỢT`, và mục đó thành một dòng trong "Lỗi phải sửa" với cùng vị trí; chỗ chỉ đáng ngờ mà không chỉ ra được vị trí thì ghi `đạt` kèm nghi ngờ ở "Ghi chú không chặn".

## Số đo mới của lô

Ngoài năm chặng (mục "Số đo và mục tiêu 5 đến 7 phút"), bản này đo thêm:

- **Từng ticket**, truyền cho `tf-lo ghi` ở lần ghi cuối: `--tg-cho` (thời gian chờ, vd chờ gộp khi đang có lượt kiểm đầy đủ), `--tg-tam-dung` (thời gian tạm dừng theo yêu cầu), `--treo "<số lần>,<tổng giây>"` (sự cố treo, không tính là lần trượt), `--kiem-bang` (một dòng nói ticket được kiểm bằng gì) và `--muc-tieu` (ghi đè mục tiêu thời gian, bỏ qua thì dùng `ticketTargetSeconds`). Chúng hiện ở các dòng `Chờ và tạm dừng (giây)`, `Sự cố treo`, `Được kiểm bằng` của mục kết quả. Chờ và tạm dừng ghi RIÊNG, không nằm trong tổng thời gian làm (tổng các chặng).
- **Cả lô**, ghi bằng `tf-lo moc-lo <thư mục lô>`: `--bat-dau` (mốc bắt đầu lô), `--ket-thuc` (mốc ticket cuối gộp xong) và `--kiem-day-du "<giây>,<xanh|do>"` (một lượt kiểm đầy đủ, lặp được). Dữ liệu nằm trong tệp `moc-lo.json` cạnh các tệp ticket (không phải tệp ticket).
- **Đọc**: `tf-lo tong-hop <thư mục lô> --json` có thêm khoá `batch` và `marks`. `batch` gồm tổng thời gian lô (`batchSeconds`, theo đồng hồ), phần làm (`workSeconds`), chờ (`waitSeconds`), tạm dừng (`pausedSeconds`), thời gian các lượt kiểm đầy đủ (`fullCheckSeconds`) và các ticket vượt mục tiêu (`overTarget`). Số nào chưa có dữ liệu là `null`, đọc là "không có", không đọc là 0. `/ticket-flow:review` hiện các số này ở đoạn "Số đo cả lô".
- **Vượt mục tiêu**: ticket có tổng thời gian làm lớn hơn mục tiêu (`ticketTargetSeconds`, mặc định 420 giây) được ghi thêm dòng `Vượt mục tiêu (giây)` kèm chặng dài nhất. Đây chỉ là dữ liệu để soi: **không agent nào bị dừng, bị hối hay bị thay vì vượt mục tiêu.**

**Đừng cộng làm, chờ, tạm dừng và kiểm đầy đủ.** `--tg-test` của mỗi ticket đã gồm phần chia của lượt kiểm đầy đủ trong đợt của nó, và phần đó nằm trong thời gian làm. `fullCheckSeconds` của lô là tổng các lượt kiểm đầy đủ tách riêng, tức đếm lại chính những giây đó. Vì vậy `workSeconds + waitSeconds + pausedSeconds + fullCheckSeconds` đếm hai lần phần kiểm đầy đủ; coi `fullCheckSeconds` là số để soi (kiểm đầy đủ chiếm bao nhiêu), không phải một phần để cộng. Thời gian tạm dừng rơi giữa một lượt kiểm đầy đủ vẫn nằm trong số giây của lượt đó.

## Phát hiện treo và tạm dừng

Trong lúc còn agent chạy, người điều phối kiểm treo theo chu kỳ bằng ngưỡng im lặng `silenceThresholdSeconds` (mặc định 600 giây), qua lệnh con `tf-lo treo`:

- Đầu vào: thời điểm hiện tại (`--bay-gio`) và, cho mỗi agent đang chạy, thời điểm hoạt động gần nhất (`--agent "<tên>=<hoạt-động-gần-nhất>[,<đã-hỏi-lúc>]"`). Gói không xem đồng hồ; người điều phối lấy mốc bằng `date +%s`. Ngưỡng lấy từ cấu hình hoặc `--nguong`.
- Đầu ra: khoá `ask` liệt kê agent im lặng LỚN HƠN ngưỡng (đúng bằng ngưỡng không tính) mà chưa được hỏi trong lần im lặng này, kèm `silentSeconds`; khoá `agents` liệt kê mọi agent đã xét.
- **Hỏi lại đúng một lần mỗi lần im lặng:** người điều phối gửi agent đó một tin hỏi tình trạng. Agent chưa có hoạt động mới thì không bị hỏi lần hai; có hoạt động mới rồi lại im lặng quá ngưỡng thì là lần im lặng mới và được hỏi lại. Agent đang chờ một lệnh dài mà lệnh còn sinh đầu ra không bị coi là treo.
- **Không dừng, không thay agent vì treo.** Im lặng kéo dài mà không đáp thì nêu cho bạn quyết. Mỗi lần treo được ghi vào ticket (`Sự cố treo`) và khoảng lặng đó chuyển sang thời gian chờ, không nằm trong thời gian làm.
- Bạn bảo tạm dừng thì người điều phối ghi mốc, không giao ticket mới và không kiểm treo; bảo chạy tiếp thì khoảng tạm dừng được cộng vào thời gian tạm dừng của mọi ticket đang chạy và trừ khỏi chặng đang đo của chúng. Agent đang chạy không bị gói tự dừng.
- Lô bắt đầu bằng một dòng nhắc giữ máy thức (mục "Chạy nhiều phiên cùng lúc").

## Bốn trường cấu hình mới và nâng cấp từ bản trước

Bản mới thêm bốn trường vào `.claude/ticket-flow.json` (hàng tương ứng trong bảng ở mục 1):

- `ticketTargetSeconds` (mặc định 420): mục tiêu thời gian mỗi ticket, giây. Chỉ để soi, không agent nào bị dừng vì vượt.
- `silenceThresholdSeconds` (mặc định 600): ngưỡng im lặng của agent, giây; quá ngưỡng thì người điều phối hỏi lại một lần.
- `repo.docUpdateTiming` (mặc định `cung-commit`): lúc sửa tài liệu ghép khi `repo.docCoupling` bật. `cung-commit`: agent sửa tài liệu cùng commit với code. `cuoi-lo`: agent không sửa tài liệu mà liệt kê tài liệu cần cập nhật trong báo cáo, người điều phối sửa một lần thành một commit trên nhánh lô sau khi mọi ticket đã gộp và trước lượt kiểm đầy đủ cuối cùng.
- `repo.systemMap` (mặc định `null`): đường dẫn tới tệp bản đồ hệ thống, hoặc `null` nếu repo chưa có (mục "Bản đồ hệ thống").

`/ticket-flow:setup` dò `repo.docUpdateTiming` từ bằng chứng trong repo: hook commit hoặc tệp hướng dẫn của repo buộc sửa tài liệu cùng commit thì đề xuất `cung-commit`; không thấy bằng chứng buộc thì đề xuất `cuoi-lo`. Vì vậy đề xuất của bước dò có thể khác giá trị mặc định của cấu hình (`cung-commit`, giữ cách làm cũ khi bạn chưa chạy lại thiết lập); bạn duyệt giá trị cuối.

Mức suy luận mặc định của chặng thực hiện (`stages.implementer.effort`) hạ từ `high` xuống `medium`.

**Repo đang dùng bản trước: chạy lại `/ticket-flow:setup`.** Cấu hình cũ vẫn hợp lệ và các giá trị mới nhận mặc định, nên lô vẫn chạy khi bạn chưa làm gì; chạy lại lệnh thiết lập để duyệt từng giá trị mới, để gói lập hoặc trỏ bản đồ hệ thống, và để được hỏi có hạ về `medium` không khi cấu hình cũ đang ghi `high` cho chặng thực hiện. Giá trị bạn đã sửa tay được giữ trừ khi bạn chọn đổi.

## Chạy nhiều phiên cùng lúc

Nhiều phiên Claude Code, hay nhiều lô, chạy trên cùng một máy thì cần lưu ý ba điều:

1. **Nên giữ máy thức.** Máy ngủ làm agent đứng giữa chừng và kéo dài lô. Gói chỉ nhắc (một dòng ở đầu lô) và không tự đổi cài đặt nguồn hay giấc ngủ của máy; bạn tự giữ máy thức tới khi lô xong.
2. **Nhiều lô cùng chạy làm chậm nhau.** Mọi lô chạy bộ kiểm và các lệnh kiểm kiểu typecheck trên cùng một máy nên tranh nhau CPU và đĩa. Lần đo ngày 2026-12-01: ba lô chạy cùng lúc làm mọi lệnh chậm hơn rõ rệt so với chạy riêng từng lô. Chạy thêm lô không làm tổng thời gian ngắn lại tương ứng; nên giữ số lô chạy cùng lúc thấp, và hạ số song song (`/ticket-flow:begin <lô> 1` hoặc 2) khi chạy nhiều lô.
3. **Gói chưa xếp hàng bộ kiểm giữa các phiên.** Việc "một lượt kiểm đầy đủ tại một thời điểm" chỉ áp trong MỘT lô. Các phiên hay lô khác nhau không biết nhau, nên có thể cùng chạy bộ kiểm một lúc; muốn tránh thì tự xếp lịch, chạy lần lượt.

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

- [ ] Đã khai lệnh kiểm của hook (`repo.hookChecks`) và cách tìm tài liệu ghép (`repo.docCouplingRule`) khi chạy `/ticket-flow:setup`. Lệnh kiểm được chạy trên nhánh đích trước khi giao và trong lượt kiểm đầy đủ sau mỗi đợt gộp; cách tìm tài liệu ghép được giao cho agent để cập nhật đúng tài liệu. Hook chạy bằng một tập lệnh riêng thì để `[]`, và nếu repo ghép tài liệu mà chưa khai cách tìm thì agent phải tự tìm.
- [ ] Lệnh test bỏ qua test cần mạng và test nhạy thời gian (giờ hệ thống, hẹn giờ), hoặc chúng nhận đầu vào cố định. Test đỏ ngẫu nhiên đốt hết lượt sửa.
- [ ] Thư mục phụ thuộc (vd `node_modules`, môi trường ảo) đã được git bỏ qua, và có cách dựng nó trong worktree mới (nhân bản từ checkout chính hoặc cài theo tệp khoá). Thử: tạo một worktree tạm, dựng phụ thuộc, chạy lệnh test ở đó, xanh thì xoá worktree tạm.
- [ ] Lệnh test chạy được từ gốc worktree mới mà không cần tệp chỉ có ở checkout chính (tệp môi trường cục bộ, dữ liệu sinh ra, bản build). Thứ cần cho test phải được commit hoặc sinh lại được.
- [ ] Repo có hook commit chạy đủ bộ test thì giảm số song song (vd `/ticket-flow:begin <lô> 1` hoặc 2): mỗi commit và mỗi lần gộp đều chạy cả bộ, nhiều agent cùng lúc làm máy nặng và chậm.
- [ ] Nhiều ticket cùng sửa một tệp dùng chung (bảng định tuyến, chỉ mục, tệp cấu hình chung) thì khai cùng một vùng chạm cho các ticket đó (gói không chạy chúng song song, mục "Vùng chạm và xếp lịch theo vùng"), hoặc chạy song song 1, để tránh xung đột khi gộp.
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
