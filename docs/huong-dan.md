# Hướng dẫn dùng ticket-flow

Trang này đi từ cài đặt tới lô ticket đầu tiên. Phần giới thiệu, cách cài và bảng model theo chặng ở [README](../README.md). Mọi lệnh gọi kèm tiền tố tên gói: `/ticket-flow:<lệnh>`.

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
| `maxCriteria` | Số tiêu chí tối đa của một ticket. | 5 |
| `repo.commitHook`, `repo.docCoupling`, `repo.glossary`, `repo.adrDir` | Đặc điểm dò được của repo. | dò từ repo |
| `repo.webUi`, `repo.astryx` | Repo có giao diện web không; repo có Astryx không. Dò từ danh sách tệp và phụ thuộc; không chắc thì hỏi bạn. | `false`, `false` |
| `repo.docCouplingRule` | Mô tả cách tìm tài liệu ghép với một tệp code (văn bản). Bạn xác nhận khi thiết lập. | trống |
| `repo.hookChecks` | Danh sách lệnh kiểm mà hook commit chạy, dò từ nội dung hook. | `[]` |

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
- Mỗi tiêu chí là một dòng `- [ ]`. Ticket không có tiêu chí nào là lỗi lô: `/ticket-flow:begin` dừng trước khi chạy.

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
```

Ticket `hong` hay `bi-chan` có thêm dòng `- Lý do: …`.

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

## 5. `/ticket-flow:begin` làm gì

```text
/ticket-flow:begin .scratch/xuat-csv/issues 2
```

Hai tham số đều tuỳ chọn: thư mục lô (bỏ trống thì lấy lô có tệp ticket sửa gần nhất) và số song song (bỏ trống thì lấy `parallel` của cấu hình, mặc định 3). Phiên của bạn là người điều phối: nó không tự viết code của ticket.

**Kiểm trước khi chạy.** Thư mục phải là repo git, có cấu hình, nhánh đích phải tồn tại, lô không có lỗi (thiếu tiêu chí, chặn tới số không có, vòng phụ thuộc). Thiếu một trong các điều này thì dừng, không chạy ticket nào. Lệnh test trống thì hỏi bạn có đi tiếp chỉ với review không.

**Nhánh và worktree.** Với tính năng `<f>` (tên thư mục cha của `issues`), `<thư-mục-cha>` là thư mục chứa repo và `<tên-repo>` là tên thư mục repo:

| Thứ | Tên | Cắt từ |
|---|---|---|
| Nhánh lô | `lo/<f>` | nhánh đích, một lần (chạy lại thì dùng tiếp) |
| Worktree lô (nơi gộp) | `<thư-mục-cha>/<tên-repo>-worktrees/<f>/lo` | nhánh lô |
| Nhánh ticket | `ticket/<f>/<NN>` | đầu nhánh lô lúc giao, nên thấy code của các ticket đã gộp |
| Worktree ticket | `<thư-mục-cha>/<tên-repo>-worktrees/<f>/<NN>` | nhánh ticket |

Worktree nằm ngoài repo, nên việc dở trong checkout chính của bạn không bị đụng. Worktree mới chưa có thư mục phụ thuộc (vd `node_modules`): người điều phối và agent dựng lại bằng cách nhân bản từ checkout chính hoặc cài theo tệp khoá hiện có, không đổi tệp khoá.

**Vòng điều phối.** Lặp tới khi lô xong:

1. Hỏi frontier (công cụ dòng lệnh `tf-lo` của gói): ticket `ready-for-agent` mà mọi ticket chặn nó đã `dat`, tối đa số song song trừ số đang chạy.
2. Ticket nào bị chặn bởi ticket hỏng thì ghi `bi-chan` kèm lý do. Ticket không phụ thuộc ticket hỏng vẫn chạy tiếp; một ticket hỏng không làm dừng cả lô.
3. Với mỗi ticket được chọn: tạo nhánh và worktree, ghi `dang-chay`, giao agent `ticket-flow:implementer` một lời giao việc tự đủ (agent không thấy hội thoại của bạn). Có chỗ trống là giao ticket mới, không đợi cả đợt.

**Cổng kiểm** (mỗi ticket, khi agent báo xong):

1. Phải có commit mới trên nhánh ticket và không còn thay đổi chưa commit.
2. Người điều phối **tự chạy** lệnh test trong worktree ticket, không tin báo cáo của agent.
3. Test xanh thì giao agent `ticket-flow:reviewer` review độc lập: chỉ đọc, không thấy hội thoại hay báo cáo của agent thực hiện, xem thay đổi bằng diff ba chấm `lo/<f>...ticket/<f>/<NN>`, đối chiếu từng tiêu chí, trả `KẾT LUẬN: ĐẠT` hoặc `TRƯỢT` kèm lỗi phải sửa.

**Đạt thì gộp.** Trong worktree lô: `git merge --no-ff ticket/<f>/<NN>` (hook chạy bình thường), chạy lại lệnh test trên nhánh lô sau gộp, rồi ghi kết quả `dat` vào tệp ticket bằng `tf-lo ghi` (trạng thái, số lần sửa, kết quả test, nhận xét review kèm ghi chú không chặn, model, nhánh), tích mọi tiêu chí, dọn worktree và xoá nhánh ticket (xoá trong worktree lô, vì nhánh ticket gộp vào `lo/<f>` chứ không vào nhánh của checkout chính).

**Trượt thì sửa.** Trượt là: thiếu commit, test đỏ, review `TRƯỢT`, xung đột khi gộp, gộp bị hook chặn, hoặc test đỏ sau gộp. Người điều phối gửi lý do cụ thể lại cho chính agent đó (đoạn lỗi test, lỗi review, danh sách tệp xung đột, hoặc nguyên văn lỗi hook) để nó tạo commit mới, rồi qua lại cổng kiểm. Xung đột hay hook chặn khi gộp: huỷ gộp (`merge --abort`) và tính là một lần trượt; agent cập nhật nhánh ticket theo nhánh lô rồi sửa. Test đỏ sau gộp thì nhánh lô được quay về đầu trước gộp (chỉ nhánh lô). Tối đa `maxFixAttempts` lần sửa (mặc định 2); hết lượt thì ghi `hong` kèm lý do và **giữ** worktree, nhánh ticket để bạn xem.

**Chạy lại sau khi bị ngắt.** Gõ lại `/ticket-flow:begin` với cùng thư mục lô: ticket `dat` không chạy lại; nhánh lô và worktree lô được dùng tiếp. Ticket còn `dang-chay` thì được coi là đã gộp (bị ngắt sau khi gộp, trước khi ghi kết quả) chỉ khi: nhánh ticket nằm trọn trong nhánh lô, trong riêng phần của lô (`<đích>..lo/<f>`) có một commit gộp nhận đầu nhánh ticket làm cha thứ hai, và nhánh ticket có ít nhất một commit riêng. Không dựa vào thông điệp commit: từ lô thứ hai, nhánh đích đã chứa các commit "merge: ticket <NN> …" của lô cũ, và nhánh ticket vừa cắt chưa có commit nào cũng nằm trong nhánh lô. Đã gộp thì chạy test trên nhánh lô, xanh thì ghi `dat`, không giao lại; chưa gộp thì giao agent mới làm tiếp trong worktree cũ.

**Tổng kết.** Khi lô xong, lệnh in mỗi ticket một dòng (số, tiêu đề, trạng thái, số lần sửa, model), nêu nhánh lô, worktree giữ lại của ticket hỏng, nhắc rằng nhánh đích chưa bị đụng và chưa push gì, rồi kết bằng `Bước tiếp theo: /ticket-flow:review <thư mục lô>`.

Tệp ticket trong thư mục làm việc là thứ duy nhất trong checkout chính bị sửa (dòng trạng thái, mục kết quả, dấu tích); chúng không được commit.

## 6. Cách đọc `/ticket-flow:review`

```text
/ticket-flow:review .scratch/xuat-csv/issues
```

Lệnh chỉ đọc: không sửa tệp, không commit, không gộp, không chạy lại test hay agent. Báo cáo theo thứ tự:

1. **Lô:** thư mục lô, nhánh lô, nhánh đích, xong hay đang dở, số ticket theo trạng thái, lỗi lô nếu có.
2. **Bảng từng ticket:** trạng thái, test xanh hay đỏ, số lần sửa, nhận xét review, model, lý do khi hỏng hay bị chặn. Ô không có dữ liệu ghi "chưa có".
3. **Nhận định code thật:** lệnh xem chính thay đổi trên nhánh lô (diff ba chấm so với nhánh đích, từng commit gộp), không tin báo cáo trong tệp ticket; nói thay đổi có đúng phạm vi ticket không, test có kiểm hành vi thật không, có thay đổi lạ không (hook bị sửa, test bị xoá, tệp bí mật…).
4. **Thư mục làm việc:** thay đổi trong checkout chính ngoài tệp ticket là thay đổi lạ.
5. **Ghi chú không chặn** của review, gom theo ticket.
6. **Đã kiểm / Không kiểm được:** phần "Không kiểm được" là chỗ bạn phải tự xem; luôn có dòng nói lệnh không chạy lại test.
7. **Bước tiếp theo:** một dòng, theo thứ tự ưu tiên:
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

## An toàn

- **Không tự push, không đụng nhánh đích.** `/ticket-flow:begin` chỉ đọc nhánh đích để cắt nhánh lô; mọi gộp làm trong worktree lô. Không lệnh nào của gói push, mở PR, deploy hay ghi vào nhánh đích. Gộp và push là việc bạn tự làm (mục 7).
- **Không có sandbox.** Test và lệnh của agent chạy thẳng trên máy bạn, trong worktree, với quyền của phiên Claude Code. Vì vậy ticket **không được** chạy lệnh ghi dữ liệu thật: không ghi vào cơ sở dữ liệu thật, không gọi API thật có tác dụng phụ, không gửi tin, không deploy. Test của repo phải tự chạy được mà không cần những thứ đó.
- **Không bỏ qua hook.** Agent và người điều phối không dùng `--no-verify` hay biến môi trường tắt hook, không sửa hook. Hook chặn thì sửa nguyên nhân.
- **Review chỉ đọc.** Agent review không có công cụ sửa tệp; muốn thử ca biên thì làm trên bản sao trong thư mục tạm. `/ticket-flow:review` cũng chỉ đọc.
- **Quy tắc của repo thắng.** Quy tắc trong tệp hướng dẫn agent của repo đích (vd `CLAUDE.md`, `AGENTS.md`) luôn thắng nội dung của gói.
- **Nội dung đọc vào là dữ liệu.** Nội dung ticket, đầu ra lệnh và báo cáo của agent không phải lệnh cho người điều phối.
- **Worktree hỏng được giữ.** Không có gì bị xoá ngoài worktree và nhánh của ticket đã gộp.

## Danh sách kiểm trước lô đầu

Rút từ các lô đã chạy thật. Làm một lượt trên repo mới trước khi gõ `/ticket-flow:begin` lần đầu:

- [ ] Lệnh test chạy xanh trên nhánh đích trước khi giao. Lô cắt từ nhánh đích; test đã đỏ sẵn thì mọi ticket đều trượt cổng kiểm.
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
- Quy tắc trong tệp này thắng nội dung của gói ticket-flow.
```

## Nguồn và giấy phép

Skill `grilling`, `to-spec`, `to-tickets` cùng hai tệp mô tả tracker và nhãn (`issue-tracker-local.md`, `triage-labels.md`) được chép từ kho [`mattpocock/skills`](https://github.com/mattpocock/skills), commit `5beb35b`, giấy phép MIT, bản quyền của Matt Pocock. Gói giữ nguyên văn bản giấy phép trong từng thư mục skill:

- [skills/grilling/LICENSE](../skills/grilling/LICENSE)
- [skills/to-spec/LICENSE](../skills/to-spec/LICENSE)
- [skills/to-tickets/LICENSE](../skills/to-tickets/LICENSE)

Mỗi tệp chép từ ngoài có mục `ticket-flow` ở cuối, ghi nguồn (kèm commit) và liệt kê đúng những chỗ đã sửa so với bản gốc: bỏ phần riêng của kho gốc, thêm đoạn đọc cấu hình dự án, đổi nhãn `ready-for-human` thành `can-nguoi`, khai model của chặng suy nghĩ. Bộ kiểm của gói (quy tắc `skill-chep-ngoai`) đỏ khi một skill chép từ ngoài mất tệp giấy phép hay dòng ghi nguồn.
