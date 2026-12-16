# Hướng dẫn dùng ticket-flow

Trang này đi từ cài đặt tới lô ticket đầu tiên. Phần giới thiệu, cách cài và bảng model theo chặng ở [README](../README.md). Bộ quy tắc giao diện ở [tài liệu riêng](quy-tac-giao-dien.md), tóm tắt cách dùng ở mục "Bộ quy tắc giao diện" bên dưới. Mọi lệnh gọi kèm tiền tố tên gói: `/ticket-flow:<lệnh>`.

Quy trình gồm sáu bước, mỗi bước một lệnh:

1. `/ticket-flow:setup`: thiết lập dự án (một lần).
2. `/ticket-flow:start <làm gì> | <thế nào> | <kết quả mong muốn>`: tóm tắt, kiểm điều kiện, grill.
3. `/ticket-flow:to-spec`: viết spec, bạn duyệt.
4. `/ticket-flow:to-tickets`: chia ticket, bạn duyệt.
5. `/ticket-flow:begin [thư mục lô]`: nhận ticket vào worktree riêng và giao agent chạy song song theo số chỗ, nộp (kiểm khi nộp) và gộp vào nhánh lô, review, kiểm đầy đủ sau gộp chạy nền.
6. `/ticket-flow:review [thư mục lô | số ticket]`: đọc kết quả, chỉ đọc.

Ngoài ra skill `/ticket-flow:grilling` gọi riêng được khi chỉ muốn hỏi vặn một kế hoạch mà chưa cần spec.

Từ bản 0.4 gói có thêm phần "chính xác và tự thử": loại việc cùng các mục mới của ticket, luật test chứng minh hành vi, lời giao việc do công cụ sinh, mục môi trường thử và giới hạn ticket sửa trong cấu hình, vòng tự thử cuối lô cùng báo cáo thử, và ba loại ticket cần người. Mỗi phần có mục riêng bên dưới (từ mục "Loại việc và các mục mới của ticket" tới mục "Ba loại ticket cần người"). Yêu cầu Node và những việc gói không làm (không dựng môi trường thử, không đổi hook commit) ở mục "Yêu cầu và những việc gói không làm".

Từ bản 0.5 gói có thêm phần "rút ngắn thời gian lô": số đo nằm trên đĩa do công cụ ghi (mục "Tệp số đo của lô và các lệnh ghi mốc"), lô bị ngắt thì chạy lại được mà không mất số đo (mục "Bắt đầu phiên, gián đoạn và chạy lại sau khi bị ngắt"), mỗi lần trượt có lý do (mục "Lý do trượt và chỗ xem lý do"), lượt kiểm đầy đủ (từ bản 0.8 chạy nền sau gộp theo `fullCheckTiming`, mục "Hai lớp kiểm của mỗi ticket"), và lời lệnh chạy lô tách thành lời chính cùng bốn tệp tình huống (mục "Lời lệnh chạy lô: lời chính và bốn tệp tình huống"). Đang dùng bản cũ thì đọc mục "Nâng cấp lên 0.5.0" trước khi nâng bản.

Từ bản 0.6 gói có hook nhẹ còn kiểm nặng ở lượt kiểm đầy đủ riêng, sổ sự kiện của repo và kiểm sự kiện trước khi giao (mục "Sổ sự kiện của repo và kiểm sự kiện trước khi giao"), phát hiện kẹt (mục "Phát hiện kẹt"), và bốn số đo mới của mỗi ticket (mục "Số đo của lượt agent"). Đang dùng bản cũ thì đọc mục "Nâng cấp lên 0.6.0": có việc phải làm ở repo đích và cách nghiệm thu bằng một lô thật.

Từ bản 0.7 gói đặt đích cho cả lô: một lô cỡ hai chức năng xong trong khoảng 600 giây (10 phút) tính từ lúc gọi lệnh chạy lô tới lúc nhánh lô qua review và lượt kiểm đầy đủ xanh (đích chỉ để soi, không agent nào bị dừng vì vượt). Để tới đó gói đổi: chặng suy nghĩ có đường nhanh và đường đầy đủ (mục "Đường nhanh và đường đầy đủ của chặng suy nghĩ"), ticket chia theo chức năng (mục "Chia ticket theo chức năng"), các ticket không đụng vùng chạy song song, mỗi ticket một worktree (mục "Chạy song song, mỗi ticket một worktree"), hai cách review (mục "Hai cách review"), lượt kiểm đầy đủ qua hàng đợi (mục "Hai lớp kiểm của mỗi ticket"), hàng đợi lệnh nặng toàn máy (mục "Hàng đợi lệnh nặng toàn máy"), năm trường cấu hình mới (mục "Năm trường cấu hình mới") và cổng commit nhẹ ở repo đích (mục "Cổng commit nhẹ ở repo đích"). Đang dùng bản 0.6.0 thì đọc mục "Chuyển từ 0.6.0 lên 0.7.0".

Từ bản 0.8 gói nhắm làm đúng ngay lượt đầu: phần suy nghĩ dời lên lúc viết ticket (ba mục mới của ticket và dòng nguồn sửa, mục "Ba mục mới của ticket và nguồn sửa"), công cụ kiểm kế hoạch còn khớp code lúc nhận ticket (mục "Kiểm kế hoạch lúc nhận ticket"), mỗi ticket qua hai lớp kiểm là kiểm khi nộp và kiểm đầy đủ sau gộp có gom nhóm và tìm thủ phạm (mục "Hai lớp kiểm của mỗi ticket"), ghi chú của review được sửa ngay hoặc gom lại để chọn một lần (mục "Ghi chú của review"), lệnh chạy lô hỏi hai câu một lần (mục "Hai câu hỏi một lần của lệnh chạy lô") và tổng kết lô đo việc làm lại (mục "Số đo làm lại và đích 180 giây"). Gói không hứa không lỗi (mục "Gói không hứa không lỗi"). Đang dùng bản 0.7.0 thì đọc mục "Chuyển từ 0.7.0".

Từ bản 0.9 gói giữ lô bám mục tiêu và giữ context phiên điều phối sạch: thẻ mục tiêu được duyệt và khoá, mỗi ticket khai dòng phục vụ, việc ngoài mục tiêu ghi riêng, lời giao và báo cáo của agent đi qua tệp, log lượt kiểm nằm trong tệp, lô có mốc nghỉ sạch, và `/ticket-flow:review` đối chiếu từng dòng mục tiêu kèm số đo ký tự (mục "Giữ mục tiêu và context sạch (bản 0.9.0)"). Đang dùng bản 0.8.0 thì đọc mục "Chuyển từ 0.8.0".

## 1. Thiết lập một dự án

Mở Claude Code ở gốc repo đích rồi gõ `/ticket-flow:setup`. Lệnh:

- tự dò những gì đọc được từ repo: nhánh mặc định (nhánh đích), lệnh test khai trong repo, hook commit và lệnh kiểm trong hook, cơ chế ghép code với tài liệu (tệp `.md` có trường `covers:` ở phần đầu tệp), repo có giao diện web và Astryx không, tệp thuật ngữ, thư mục ADR, bản đồ hệ thống có sẵn, bằng chứng về lúc sửa tài liệu ghép (dò không chắc thì hỏi lại, không đoán);
- chỉ hỏi phần là quyết định (nhánh đích, lệnh test, ngôn ngữ, giữ hay đổi các giá trị khác), mỗi câu có đề xuất sẵn;
- giá trị dò không chắc (repo có giao diện web hay Astryx không, hook có chạy lệnh kiểm nào) thì hỏi lại, không đoán; riêng cách tìm tài liệu ghép với một tệp code (`repo.docCouplingRule`) luôn được hỏi để bạn xác nhận, kể cả khi mọi thứ khác đã rõ;
- trình bản cấu hình đầy đủ để bạn duyệt, chỉ ghi `.claude/ticket-flow.json` sau khi bạn đồng ý; không commit.

Chạy lại `/ticket-flow:setup` bất cứ lúc nào: giá trị cũ (kể cả trường bạn sửa tay) được giữ, trừ khi bạn chọn đổi. Muốn cả nhóm dùng chung cấu hình thì tự commit tệp này. Repo đang dùng bản trước của gói cần chạy lại lệnh này một lần để nhận các trường mới (mục "Bốn trường cấu hình mới và nâng cấp từ bản trước" và mục "Môi trường thử và giới hạn ticket sửa"). Cấu hình cũ không có các trường mới vẫn hợp lệ và nhận mặc định.

Các trường của `.claude/ticket-flow.json`:

| Trường | Nghĩa | Mặc định |
|---|---|---|
| `targetBranch` | Nhánh đích; nhánh lô được cắt từ đây. Gói không bao giờ ghi vào nhánh này. | dò từ repo |
| `testCommand` | Lệnh test chạy ở gốc worktree. Để trống (và danh sách lệnh kiểm của hook ở hàng dưới cũng trống) thì không có lượt kiểm đầy đủ, mỗi ticket chỉ qua commit và review. | dò từ repo |
| `language.conversation`, `language.docs`, `language.commit` | Ngôn ngữ hội thoại, tài liệu (spec, ticket), thông điệp commit. | `vi`, `vi`, `en` |
| `workDir` | Thư mục làm việc chứa spec và ticket, tương đối với gốc repo. | `.scratch` |
| `maxFixAttempts` | Số lần sửa tối đa của một ticket trượt cổng kiểm. | 2 |
| `stages.implementer`, `stages.reviewer` | Model và mức suy luận của hai agent (bảng ở README). Chặng suy nghĩ chạy theo model của phiên. | xem README |
| `maxCriteria` | Số tiêu chí `- [ ]` tối đa của một ticket sẵn sàng cho agent. Mức gợi ý: lớn hơn thì `tf-lo kiem` chỉ in cảnh báo, không báo lỗi và không chặn lô. | 3 |
| `depDirs` | Danh sách thư mục phụ thuộc cần liên kết vào thư mục lô (đường dẫn tương đối, không thoát ra ngoài repo); khai thêm thư mục phụ thuộc lồng trong dịch vụ con (vd `api/node_modules`) để test của dịch vụ con không đỏ vì thiếu gói. | `["node_modules"]` |
| `typecheckCommand` | Lệnh typecheck; agent thực hiện chạy đúng một lần ngay trước commit. Trống thì bỏ bước này. | trống |
| `fullCheckCommands` | Danh sách lệnh của lượt kiểm đầy đủ (lint, typecheck, test); trống thì dùng lệnh test cộng lệnh kiểm của hook. Hook đã làm nhẹ thì khai đủ ba lệnh ở đây (mục "Nâng cấp lên 0.6.0"). | `[]` |
| `repo.commitHook`, `repo.docCoupling`, `repo.glossary`, `repo.adrDir` | Đặc điểm dò được của repo. | dò từ repo |
| `repo.webUi`, `repo.astryx` | Repo có giao diện web không (bật thì ticket đổi phần hiển thị được dặn làm theo bộ quy tắc giao diện); repo có Astryx không (bật thì ticket chọn component và kiểu từ Astryx). Dò từ danh sách tệp và phụ thuộc; không chắc thì hỏi bạn. | `false`, `false` |
| `repo.docCouplingRule` | Mô tả cách tìm tài liệu ghép với một tệp code (văn bản), vd "bảng ghép trong `docs/map.md`". Bạn xác nhận khi thiết lập; agent được giao nguyên văn. Trống thì agent tự tìm theo cách repo khai. | trống |
| `maxFixTickets` | Số ticket sửa tối đa cho MỘT mã lỗi tìm thấy ở vòng tự thử cuối lô (số nguyên dương). Chạm giới hạn thì vòng thử dừng, lỗi còn nguyên và được báo cho bạn (mục "Vòng tự thử cuối lô và báo cáo thử"). | 3 |
| `testEnv.target` | Môi trường thử của vòng tự thử: địa chỉ để mở (vd `http://localhost:3000`) hoặc lệnh bật môi trường thử (vd `npm run dev`). Trống nghĩa là repo chưa có môi trường thử; gói không dựng nó giúp bạn. | trống |
| `testEnv.login` | Cách đăng nhập vào môi trường thử: đường dẫn tới tệp tài khoản thử do bạn tự giữ, hoặc đúng chuỗi `người dùng tự đăng nhập`. Đã có `testEnv.target` thì không được trống. | trống |
| `testEnv.allowWrite` | Cho phép bước ghi dữ liệu trong kịch bản thử chạy hay không. Tắt thì kịch bản có bước ghi được ghi là chưa thử. | `false` |
| `ticketTargetSeconds` | Mục tiêu thời gian mỗi ticket, tính bằng giây (số nguyên dương), gồm cả thực hiện và review (mục "Số đo làm lại và đích 180 giây"). Chỉ để soi, không agent nào bị dừng vì vượt. | 180 |
| `silenceThresholdSeconds` | Ngưỡng im lặng của agent, tính bằng giây (số nguyên dương); quá ngưỡng thì người điều phối hỏi lại. | 600 |
| `fullCheckTiming` | Thời điểm lượt kiểm đầy đủ: `moi-dot` là kiểm sau mỗi lần một ticket gộp, `cuoi-lo` là kiểm một lần khi mọi ticket đã gộp (mục "Hai lớp kiểm của mỗi ticket"). Trường có tác dụng từ bản 0.8; repo muốn giữ đúng một lượt cuối lô như bản 0.7.0 thì đặt `cuoi-lo`. | `moi-dot` |
| `submitTestCommand` | Lệnh chạy test theo danh sách tệp, để kiểm khi nộp: công cụ nối các tệp test kê trong kế hoạch và vùng ảnh hưởng của ticket vào sau lệnh (dạng danh sách tham số, không qua shell), vd `node --test`. Trống thì bỏ phần này và kết quả nộp ghi "không kiểm khi nộp". | trống |
| `submitLintCommand` | Lệnh lint theo danh sách tệp, để kiểm khi nộp: công cụ nối các tệp ticket đã sửa vào sau lệnh, vd `npx eslint`. Trống thì bỏ phần này. | trống |
| `generatedFilePatterns` | Danh sách mẫu tên tệp do hook hay công cụ sinh ra (vd `["*.tsbuildinfo", "dist/"]`). Worktree của ticket chỉ bẩn vì các tệp này thì lệnh nộp trả chúng về như cũ rồi kiểm tiếp; tệp bẩn khác vẫn bị từ chối. | `[]` |
| `maxTickets` | Số ticket tối đa của một lô (số nguyên dương). | 8 |
| `cleanBreakEvery` | Khoảng ticket đạt giữa hai mốc nghỉ sạch (số nguyên dương). | 5 |
| `cleanBreakMode` | Chế độ mốc nghỉ: `nhac` (chỉ nhắc rồi chạy tiếp) hoặc `dung` (dừng hẳn ở điểm an toàn). | `nhac` |
| `laneSmallTargetSeconds` | Đích thời gian của một làn việc nhỏ (1 mốc), giây (số nguyên dương); mục "Một làn (bản chạy thử)". | 480 |
| `laneMediumTargetSeconds` | Đích thời gian của một làn việc vừa (2 đến 5 mốc), giây (số nguyên dương). | 1200 |
| `laneParallelChecks` | `true` thì lượt kiểm đầy đủ của làn chạy các lệnh kiểm cùng lúc; `false` thì lần lượt. | `false` |
| `batchTargetSeconds` | Đích thời gian của cả lô, giây (số nguyên dương). Chỉ để soi; lệnh xem kết quả so thời gian lô với số này. | 600 |
| `batchReviewThreshold` | Ngưỡng review cả lô, tính bằng số ticket cho agent (số nguyên dương): không quá ngưỡng thì review cả lô, lớn hơn thì review từng ticket (mục "Hai cách review"). | 3 |
| `parallel` | Số chỗ song song (số nguyên dương): số ticket chạy cùng lúc. | 1 |
| `heavySlots` | Số lệnh nặng chạy cùng lúc của cả máy qua hàng đợi (số nguyên dương; mục "Hàng đợi lệnh nặng toàn máy"). Tách khỏi `parallel`. | 1 |
| `repo.lightCommitGate` | `true` khi hook commit của repo đích chạy nhẹ trên nhánh ticket (không chạy test và typecheck): lời giao việc dặn agent tự chạy test liên quan và typecheck một lần trước commit (mục "Cổng commit nhẹ ở repo đích"). | `false` |
| `repo.docUpdateTiming` | Lúc sửa tài liệu ghép: `cung-commit` (cùng commit với code) hoặc `cuoi-lo` (gom về bước cuối lô). | `cung-commit` |
| `repo.systemMap` | Đường dẫn tương đối tới tệp bản đồ hệ thống của repo, hoặc `null` nếu không có. | `null` |
| `repo.hookChecks` | Danh sách lệnh kiểm mà hook commit chạy, dò từ nội dung hook (vd `["npm run lint", "npm test"]`). Lệnh begin chạy chúng trong lượt kiểm đầy đủ sau gộp khi `fullCheckCommands` trống (agent không chạy riêng chúng; hook chạy ở lần commit của agent). Hook đã bỏ phần chạy lệnh, hay chạy bằng một tập lệnh riêng, thì để trống. | `[]` |

Cấu hình cũ thiếu các trường mới vẫn đọc được và nhận mặc định; `/ticket-flow:setup` hỏi lại để bạn duyệt. Cấu hình mới có `ticketTargetSeconds` là 180 và `maxCriteria` là 3; cấu hình cũ giữ giá trị đã ghi.

## 2. Chặng suy nghĩ: start, to-spec, to-tickets

`/ticket-flow:start` tóm tắt yêu cầu thành ba dòng (chỗ bạn chưa nói ghi "chưa rõ"), kiểm repo đã có cấu hình chưa, rồi grill theo vòng: mỗi câu có đề xuất sẵn, câu nào đọc code trả lời được thì AI tự đọc. Mỗi lượt làm đúng một bước rồi dừng, kết bằng dòng `Bước tiếp theo: …`. Gọi lại `/ticket-flow:start` không kèm gì để đi tiếp giữa chừng; lệnh tự nhận ra bạn đang ở bước nào (chưa grill, đã có spec, đã có ticket, lô đã chạy).

Từ bản 0.9.0, grill kết thúc bằng thẻ mục tiêu: lệnh ghi `muc-tieu.md`, bạn duyệt, rồi gọi `tf-lo duyet-muc-tieu` để khoá thẻ trước khi sang spec hay ticket (mục "Giữ mục tiêu và context sạch (bản 0.9.0)"). Mỗi vòng grill in lại thẻ đang chốt và đánh dấu câu hỏi mở thêm việc ngoài mục tiêu; ràng buộc viết spec và ticket lấy lại được bằng `tf-lo rang-buoc-viet-ticket` nên không mất khi hội thoại bị nén.

Khi grill xong, gõ `/ticket-flow:to-spec` để viết spec, duyệt, rồi `/ticket-flow:to-tickets` để chia ticket. `to-tickets` trình danh sách ticket đề xuất (tiêu đề, bị chặn bởi, việc mang lại) để bạn chỉnh độ mịn và thứ tự chặn trước khi ghi tệp. Tệp nằm ở:

- spec: `<workDir>/<tính-năng>/spec.md`
- ticket: `<workDir>/<tính-năng>/issues/<NN>-<slug>.md`, đánh số từ `01` theo thứ tự phụ thuộc. Thư mục `issues` này là **thư mục lô** mà `/ticket-flow:begin` và `/ticket-flow:review` nhận làm tham số.

### Đường nhanh và đường đầy đủ của chặng suy nghĩ

Sau grill, `/ticket-flow:start` chọn một trong hai đường và nêu lý do để bạn đổi được khi không đồng ý:

- **Đường nhanh:** việc chỉ chạm một vùng và không còn điều gì cần bạn quyết. Lệnh viết thẳng MỘT ticket (đủ mọi mục của ticket, mang cả phần bối cảnh và quyết định mà bình thường nằm ở spec) rồi dừng chờ bạn duyệt một lần; không có bước spec và bước chia ticket riêng. Lô không có tệp `spec.md` vẫn kiểm, giao việc (lời giao việc ghi "lô không có spec"), chạy và xem kết quả được.
- **Đường đầy đủ:** việc lớn hơn đi như trước: `/ticket-flow:to-spec` rồi `/ticket-flow:to-tickets`.

Cả hai đường dùng luật grill mới: mỗi quy tắc có đơn vị, mốc hay biên phải có một ví dụ số do bạn xác nhận. Ticket loại `logic` ghi các ví dụ đó ở mục `## Ví dụ đã chốt` (mỗi dòng một ví dụ đầu vào và kết quả; ticket không có quy tắc như vậy ghi rõ "không có quy tắc có đơn vị"); công cụ kiểm lô báo lỗi khi ticket `logic` thiếu mục này.

### Chia ticket theo chức năng

Mỗi chức năng một ticket đi xuyên các tầng cần thiết (dữ liệu, logic, giao diện, tài liệu). Chỉ tách thành hai ticket khi hai phần khai vùng chạm rời nhau, vì khi đó việc tách đổi lấy chạy song song chứ không chỉ thêm chi phí cố định (mỗi ticket thêm một agent đọc lại code từ đầu và một lượt hook). Ticket ghi sẵn tệp và ký hiệu cần sửa (mục `## Sự kiện đã kiểm`), tài liệu ghép phải sửa khi repo bật ghép tài liệu (mục `## Tài liệu ghép phải sửa`, được phép ghi đường dẫn; tệp tài liệu dùng chung nằm trong vùng chạm) và lệnh test của vùng (dòng `**Lệnh test của vùng:**`) để agent bớt dò. Số tiêu chí vượt `maxCriteria` chỉ sinh cảnh báo.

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
| `can-nguoi` | `to-tickets`; `/ticket-flow:begin` khi dừng ticket thiếu hay sai | Cần người quyết; không bao giờ được giao agent. Chỉ thuộc ba loại (mục "Ba loại ticket cần người"). Ticket bị `begin` dừng vì thiếu hay sai: bạn sửa ticket rồi đổi `Status` về `ready-for-agent`, nếu không chạy lại lô vẫn bỏ qua nó |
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
- Thời gian (giây): thực hiện 150, test 0, review 60, gộp 10, sửa lại 90, sửa ghi chú 20, tổng 330
- Các lần trượt: test (test đỏ ở tiêu chí một)
- Chờ và tạm dừng (giây): chờ 30, tạm dừng 0
- Gián đoạn (giây): 1600, 1 lần
- Sự cố treo: 1 lần, tổng 620 giây
- Được kiểm bằng: review độc lập ĐẠT; test liên quan agent đã chạy; lượt kiểm đầy đủ sau gộp sẽ phủ ticket
```

Ticket `hong` hay `bi-chan` có thêm dòng `- Lý do: …`. Từ dòng `Thời gian (giây)` trở xuống là số đo của ticket (xem mục "Số đo và mục tiêu 600 giây", mục "Số đo của lượt agent", mục "Số đo mới của lô" và mục "Tệp số đo của lô và các lệnh ghi mốc"); dòng `Các lần trượt` ghi loại kèm lý do của từng lần (mục "Lý do trượt và chỗ xem lý do"), dòng `Gián đoạn` chỉ có khi lớn hơn 0; ticket không có số đo thì không có các dòng đó, và ticket có tổng thời gian làm vượt mục tiêu còn có dòng `Vượt mục tiêu (giây)`. Dòng `Kết quả test` ghi test liên quan agent đã chạy, không phải lượt kiểm đầy đủ (lượt đó chạy trên nhánh lô, xem mục "Cổng kiểm hai tầng và đánh đổi của nó").

Muốn sửa ticket sau khi lô chạy thì sửa phần mô tả, tiêu chí; đừng sửa tay mục kết quả.

## 4. Ràng buộc khi viết ticket

`/ticket-flow:to-tickets` áp các ràng buộc này; khi tự viết hay sửa ticket, giữ đúng chúng:

1. Ticket là lát cắt dọc tự kiểm được: đi xuyên các tầng cần thiết, làm xong thì kiểm được, khai rõ ticket nào chặn nó.
2. Chỉ đặt `ready-for-agent` khi có ít nhất một tiêu chí kiểm được bằng lệnh test của repo. Không có thì đặt `can-nguoi` và ghi lý do.
3. Ticket còn cần người quyết (nghiệp vụ, chọn hướng, duyệt nội dung) đặt `can-nguoi`, ghi rõ cần quyết điều gì.
4. Tiêu chí không dựa vào mạng, dịch vụ ngoài hay thời gian thực; cần thời điểm hay dữ liệu ngoài thì test nhận chúng làm đầu vào cố định.
5. Spec và ticket không ghi đường dẫn tệp hay đoạn code, để không chóng lỗi thời. Ngoại lệ: ba mục `## Sự kiện đã kiểm`, `## Kế hoạch thực hiện` và `## Vùng ảnh hưởng` được ghi đường dẫn tệp và tên ký hiệu để agent mở đúng chỗ; mọi phần khác vẫn không ghi.
6. Repo có ghép code với tài liệu (`repo.docCoupling`): mỗi ticket có mục `## Tài liệu ghép phải sửa` và câu nhắc agent cập nhật tài liệu ghép với tệp code đã sửa trong cùng commit. Riêng khi `repo.docUpdateTiming` là `cuoi-lo`, agent không sửa tài liệu ghép mà chỉ liệt kê trong báo cáo; người điều phối sửa một lần ở cuối lô.
7. Repo có hook commit (`repo.commitHook`): ticket nhắc agent không sửa hook và không bỏ qua hook.
8. Ticket không được yêu cầu chạy lệnh ghi dữ liệu thật (xem mục An toàn).
9. Ticket `ready-for-agent` nên có tối đa `maxCriteria` tiêu chí (mặc định 3): đó là mức gợi ý, vượt thì công cụ chỉ cảnh báo. Mỗi chức năng là một ticket xuyên các tầng; chỉ tách khi hai phần khai vùng chạm rời nhau.
10. Repo có giao diện web (`repo.webUi` bật): mỗi ticket đổi phần hiển thị có một câu nhắc làm theo bộ quy tắc giao diện (xem mục "Bộ quy tắc giao diện"). Ticket không đổi phần hiển thị thì không có câu này.
11. Ticket thêm thư viện giao diện vào repo (bộ component, hệ thiết kế, gói CSS hay biểu tượng) là quyết định của người: đặt `can-nguoi`, ghi cần quyết thư viện nào. Dùng lại thư viện đã có trong repo thì không thuộc ràng buộc này.
12. Ticket `ready-for-agent` khai vùng chạm bằng dòng `**Vùng chạm:** <tên vùng, cách nhau dấu phẩy>` (xem mục "Vùng chạm và xếp lịch theo vùng"). Vùng chạm dùng để xếp lịch song song (ticket cùng vùng chạy lần lượt) và chọn phần trích bản đồ giao cho agent. Các phần nối tiếp trên cùng một vùng chung một ticket (điều 18).
13. Repo có giao diện web (`repo.webUi` bật) và lô có ticket đổi phần hiển thị: có thêm một ticket kiểm giao diện trên trình duyệt ở cuối lô, bị chặn bởi mọi ticket đổi phần hiển thị. Agent thực hiện từng ticket không mở trình duyệt. Ticket này không có tiêu chí kiểm được bằng lệnh test thì là `can-nguoi`.
14. Mỗi ticket viết mới khai `**Loại việc:**` và có mục theo loại, kèm mục `## Sự kiện đã kiểm` (trừ loại `tài liệu`): xem mục "Loại việc và các mục mới của ticket".
15. Ticket có hành vi nhìn thấy được có mục `## Kịch bản thử`; ticket sửa lỗi ghi các bước gây lỗi cũ trong đó (mục "Vòng tự thử cuối lô và báo cáo thử").
16. Tiêu chí hành vi không viết dạng "chuỗi X có trong tệp Y": phải kiểm bằng cách chạy code thật (mục "Luật test chứng minh hành vi"). Tiêu chí bố cục không test được gom vào một ticket kiểm mắt ở cuối lô. Tệp tài liệu dùng chung mà ticket chắc chắn sửa được khai thành vùng chạm, kể cả khi repo không bật ghép code với tài liệu.
17. Việc soạn bản review bảo mật và soạn hướng dẫn vận hành chia thành ticket cho agent; ticket cần người chỉ gồm ba loại (mục "Ba loại ticket cần người").
18. Chia theo chức năng, không chia theo tầng: mỗi chức năng một ticket đi xuyên các tầng; chỉ tách khi hai phần khai vùng chạm rời nhau và chạy cùng lúc được. Gói không đặt mức thời gian hay số tệp cho từng ticket.
19. Mục `## Sự kiện đã kiểm` ghi mỗi sự kiện theo tệp và tên ký hiệu, không ghi số dòng, đúng dạng mà lệnh kiểm sự kiện đọc được (mục "Sổ sự kiện của repo và kiểm sự kiện trước khi giao").
20. Mọi ticket trừ loại `tài liệu` có thêm ba mục `## Kế hoạch thực hiện`, `## Vùng ảnh hưởng`, `## Mẫu thật đã xem`; ticket sửa khai dòng `**Nguồn sửa:**` (mục "Ba mục mới của ticket và nguồn sửa"). Người viết tự tìm nơi gọi và mở mẫu thật trước khi viết, không chờ agent dò.

## 5. `/ticket-flow:begin` làm gì

```text
/ticket-flow:begin .scratch/xuat-csv/issues
```

Một tham số, tuỳ chọn: thư mục lô (bỏ trống thì lấy lô có tệp ticket sửa gần nhất). Số ticket chạy cùng lúc lấy từ `parallel` của cấu hình (mục "Chạy song song, mỗi ticket một worktree"). Phiên của bạn là người điều phối: nó không tự viết code của ticket. Từ bản 0.9.0 người điều phối chỉ chuyển đường dẫn và vài dòng tóm tắt: lời giao việc và báo cáo của agent nằm trong tệp, đầu ra lượt kiểm đầy đủ nằm trong tệp log, và sau mỗi `cleanBreakEvery` ticket đạt có mốc nghỉ sạch để bạn xoá context rồi gọi lại lệnh (mục "Giữ mục tiêu và context sạch (bản 0.9.0)").

**Kiểm trước khi chạy.** Thư mục phải là repo git, có cấu hình, nhánh đích phải tồn tại, lô không có lỗi (thiếu tiêu chí, chặn tới số không có, vòng phụ thuộc, ticket loại `logic` thiếu `## Ví dụ đã chốt`). Thiếu một trong các điều này thì dừng, không chạy ticket nào. Lô có ticket vượt `maxCriteria` tiêu chí chỉ bị cảnh báo. Lệnh test và `repo.hookChecks` đều trống thì hỏi bạn có đi tiếp chỉ với review không (không có lượt kiểm đầy đủ). Rồi nhắc giữ máy thức và ghi mốc bắt đầu lô.

**Nhánh và thư mục lô.** Với tính năng `<f>` (tên thư mục cha của `issues`), `<thư-mục-cha>` là thư mục chứa repo và `<tên-repo>` là tên thư mục repo:

| Thứ | Tên | Cắt từ |
|---|---|---|
| Nhánh lô | `lo/<f>` | nhánh đích, một lần (chạy lại thì dùng tiếp) |
| Thư mục lô (nơi gộp, kiểm đầy đủ và review cả lô) | `<thư-mục-cha>/<tên-repo>-worktrees/<f>/lo` | worktree của nhánh lô |
| Nhánh ticket | `ticket/<f>/<NN>` | đầu nhánh lô lúc nhận, nên thấy code của các ticket đã gộp |
| Worktree của ticket (nơi agent làm) | `<thư-mục-cha>/<tên-repo>-worktrees/<f>/<NN>` | worktree của nhánh ticket |

Mọi worktree nằm ngoài repo, nên việc dở trong checkout chính của bạn không bị đụng. Thư mục phụ thuộc (vd `node_modules`) của mỗi worktree là liên kết tới bản của checkout chính; agent không cài và không chép nó (mục "Chạy song song, mỗi ticket một worktree").

**Không kiểm nhánh đích trước khi giao.** Lô bắt đầu làm ngay. Chỉ có một bước nhẹ: khi nhánh lô vừa được cắt (chưa có ticket nào gộp vào), lệnh **đưa nhánh lô lên đầu nhánh đích** bằng một lần tiến thẳng (`git merge --ff-only` trong thư mục lô): chỉ nhánh lô đổi, nhánh đích không bị đụng, không tạo commit gộp. Nhánh lô chưa có ticket gộp mà không tiến thẳng được (nhánh lô có commit riêng) thì lệnh dừng và báo rõ; nó không tự xoá, cắt lại hay reset nhánh lô. Chạy lại một lô đã có ticket gộp thì giữ nguyên nhánh lô, bỏ qua bước này và nói vì sao. Lỗi có sẵn trên nhánh đích, nếu có, chỉ được tách khi một lượt kiểm đầy đủ đỏ (mục "Hai lớp kiểm của mỗi ticket").

**Vòng điều phối.** Lặp tới khi lô xong:

1. Hỏi frontier (công cụ dòng lệnh `tf-lo` của gói): ticket `ready-for-agent` mà mọi ticket chặn nó đã `dat`. Frontier chỉ liệt kê tối đa `parallel` trừ số ticket đang chạy, và giữ ticket đụng vùng với ticket đang chạy (khoá `held`, nêu ticket nó trùng).
2. Ticket nào bị chặn bởi ticket hỏng thì ghi `bi-chan` kèm lý do. Ticket không phụ thuộc ticket hỏng vẫn chạy tiếp; một ticket hỏng không làm dừng cả lô.
3. Với mỗi ticket trong frontier: một lệnh `tf-lo nhan-ticket` (kiểm sự kiện, dựng worktree và nhánh ticket, dựng phụ thuộc, ghi `dang-chay`, mở chặng, in lời giao việc; lệch code thì thoát 3 và dừng ticket, mục "Sổ sự kiện của repo và kiểm sự kiện trước khi giao"; từ bản 0.8 lệnh cũng kiểm mục kế hoạch, mục "Kiểm kế hoạch lúc nhận ticket"), rồi giao agent `ticket-flow:implementer` chạy nền trong worktree của ticket với nguyên đầu ra làm lời giao việc tự đủ (agent không thấy hội thoại của bạn; mục "Lời giao việc do công cụ sinh"). Nhận ticket kế ngay, không đợi agent này. Nhánh lô đang đỏ (một lượt kiểm đầy đủ đỏ) thì chưa nhận ticket mới cho tới khi nó xanh lại.
4. Mỗi lần agent trả về, ghi số đo của lượt bằng `tf-lo ghi-luot` (mục "Số đo của lượt agent") và, khi báo cáo có lỗi hook hay lỗi test hoặc là báo cáo gửi lại, ghi dấu bằng `tf-lo phat-hien-ket` (mục "Phát hiện kẹt"). Ticket xong thì đưa điều agent đã phải tự dò vào sổ sự kiện.
5. Trong lúc còn agent chạy, kiểm treo theo chu kỳ (mục "Phát hiện treo và tạm dừng").
6. Hết việc của agent, trạng thái cuối của nhánh lô đã qua một lượt kiểm đầy đủ xanh và review đạt thì ghi mốc lô xanh (`tf-lo lo-xanh`: thời gian lô tính tới mốc này và so với `batchTargetSeconds`; công cụ từ chối khi còn ticket đã gộp chưa nằm trong lượt xanh nào), rồi làm vòng tự thử cuối lô trước khi tổng kết (mục "Vòng tự thử cuối lô và báo cáo thử"). Vòng thử viết thêm ticket sửa thì quay lại bước 1 để chạy chúng như mọi ticket.

Lời giao việc (do công cụ sinh từ tệp ticket và cấu hình, người điều phối không soạn hay thêm câu nào; lô không có spec thì ghi "lô không có spec") mang theo các giá trị cấu hình: lệnh test, lệnh typecheck (dặn chạy qua hàng đợi lệnh nặng), lời dặn cổng commit nhẹ khi `repo.lightCommitGate` bật (mục "Cổng commit nhẹ ở repo đích"), tài liệu ghép phải sửa và lệnh test của vùng khi ticket ghi, ngôn ngữ, nguyên danh sách `repo.hookChecks` (để agent biết hook chạy gì, nhưng agent không chạy riêng các lệnh đó), các sự kiện đã được hai ticket xác nhận ở sổ sự kiện (bỏ mục khi không có), `repo.docCouplingRule` (trống thì dặn agent tự tìm theo cách repo khai), cờ `repo.astryx`, phần trích bản đồ hệ thống của các vùng ticket khai (kèm lệnh test của vùng), và khi `repo.webUi` bật thì đường dẫn bộ quy tắc giao diện kèm lời dặn làm theo (`repo.webUi` tắt thì lời giao việc không nhắc bộ quy tắc). Tài liệu ghép được dặn sửa cùng commit khi `repo.docUpdateTiming` là `cung-commit`; khi là `cuoi-lo` thì lời giao việc thay lời dặn đó: agent không sửa tài liệu ghép mà liệt kê trong báo cáo (mục "Bốn trường cấu hình mới và nâng cấp từ bản trước"). Từ bản 0.8 lời giao việc dạng thực hiện chép nguyên mục kế hoạch và vùng ảnh hưởng của ticket và dặn: làm theo kế hoạch; mỗi dòng ca hỏng và mỗi ví dụ đã chốt có một test; mỗi nơi "phải sửa theo" được sửa; mỗi test của nơi "phải giữ" được chạy và còn xanh. Repo khai cổng commit nhẹ thì lời giao việc dặn thêm chạy test kê trong vùng ảnh hưởng và lint trên các tệp đã sửa trước commit.

**Hai agent soát thêm gì.** Ngoài việc làm đúng từng tiêu chí:

- Agent thực hiện chạy test gọn: chỉ test của phần đang chạm (lệnh test của vùng trong phần trích bản đồ, hoặc các tệp test nó thêm hay sửa), không chạy lint, không chạy cả bộ test và không chạy riêng các lệnh của hook; khi repo có `typecheckCommand` thì chạy typecheck đúng một lần ngay trước commit; rồi commit đúng một lần mỗi lượt để hook chạy ở lần commit đó. Nó gọi lệnh commit và lệnh test với thời hạn 600000 ms để lệnh không bị đẩy xuống nền, và không viết vòng chờ bằng `sleep` hay `pgrep`. Nó làm trong worktree riêng của ticket trên nhánh ticket đã dựng sẵn, không kéo nhánh lô vào nhánh ticket (việc đó, khi cần, là của người điều phối). Nó tự soát bốn mặt trước khi commit (logic và ca biên, bảo mật, pattern sẵn có, hiệu năng) và ghi mỗi mặt một dòng trong báo cáo. Nó sửa tại chỗ, không mở trình duyệt, không dựng máy chủ chạy thử; ticket đổi phần hiển thị thì làm theo bộ quy tắc giao diện bằng cách đọc code và ghi đã áp mã GD nào, còn kiểm trên trình duyệt dồn về ticket cuối lô. Từ bản 0.8 nó làm theo kế hoạch của ticket thay vì tự dò, bảng tự soát có thêm một dòng cho từng ca hỏng và từng ví dụ đã chốt, và báo cáo có mục "Lệch kế hoạch" nêu chỗ làm khác kế hoạch kèm lý do (không lệch thì ghi "không").
- Agent review đọc tệp ticket gốc, đối chiếu mọi con số, tên và sự kiện trong ticket với code (mục "Đối chiếu sự kiện" của kết luận), chấm cùng bốn mặt, soát danh mục kiểm bắt buộc (mục "Danh mục kiểm của agent review"), và khi thay đổi chạm phần hiển thị thì chấm thêm từng mã GD-1 đến GD-5 (đạt hoặc vi phạm). Nó chỉ đọc (không sửa tệp, không đổi nhánh), và nghi một tiêu chí thì chạy riêng test liên quan trong worktree của ticket (review cả lô không chạy test trong thư mục lô); nó không chạy lại đủ bộ test vì lượt kiểm đầy đủ chạy trên nhánh lô khi mọi ticket đã gộp. Nó chỉ kết luận `TRƯỢT` khi có lỗi cụ thể kèm vị trí hay cách tái hiện (lỗi giao diện ghi kèm mã GD); nhận xét chung hay sở thích thì vào "Ghi chú không chặn". Từ bản 0.8 nó làm thêm ba việc bắt buộc: tự tìm lại nơi gọi và phụ thuộc của các ký hiệu đã sửa rồi so với mục vùng ảnh hưởng; đối chiếu từng dòng ca hỏng và ví dụ đã chốt với test; xem mục "Lệch kế hoạch" của báo cáo. Ba lý do trượt mới: dòng ca hỏng hay ví dụ thiếu test; nơi bị ảnh hưởng bị sót hoặc sai nhãn làm hành vi sai; lệch kế hoạch làm một tiêu chí sai. Danh mục bảo mật, logic, pattern, cách tổ chức code và hiệu năng giữ nguyên.

**Cổng kiểm của từng ticket** (khi agent báo xong), do `tf-lo nop-ticket` kiểm: phải có commit mới trên nhánh ticket và không còn thay đổi chưa commit (tệp khớp `generatedFilePatterns` được trả về như cũ trước), rồi kiểm khi nộp (test kê trong kế hoạch và vùng ảnh hưởng, lint trên tệp đã sửa; mục "Hai lớp kiểm của mỗi ticket"). Review độc lập theo một trong hai cách (mục "Hai cách review"): agent `ticket-flow:reviewer` chỉ đọc, không thấy hội thoại hay báo cáo của agent thực hiện, đối chiếu từng tiêu chí, trả `KẾT LUẬN: ĐẠT` hoặc `TRƯỢT` kèm lỗi phải sửa.

Người điều phối không chạy lệnh test cho từng ticket ở cổng này. Việc chạy test của cả lô là lượt kiểm đầy đủ sau gộp (tầng thứ hai, mục "Cổng kiểm hai tầng và đánh đổi của nó").

**Đạt thì nộp và gộp, rồi kiểm đầy đủ chạy nền.** `tf-lo nop-ticket` gộp nhánh ticket vào nhánh lô (tua nhanh khi được, không thì gộp thường), rồi người điều phối ghi kết quả `dat` vào tệp ticket bằng `tf-lo ghi` ngay (trạng thái, số lần sửa, kết quả test liên quan agent đã chạy, nhận xét review kèm ghi chú không chặn, ticket được kiểm bằng gì, model, nhánh, số đo) và tích mọi tiêu chí. Ticket đạt mà có ghi chú nhóm "sửa ngay" thì được sửa ghi chú trước khi gộp (mục "Ghi chú của review"). Sau mỗi lần gộp, người điều phối hỏi công cụ việc kiểm kế tiếp (`tf-lo kiem-ke-tiep`) và chạy lượt kiểm đầy đủ nền trên nhánh lô, trong thư mục lô, qua hàng đợi lệnh nặng, không chặn ticket khác (mục "Hai lớp kiểm của mỗi ticket"). Lô chỉ xong khi trạng thái cuối của nhánh lô đã qua một lượt kiểm đầy đủ xanh và review đạt; worktree và nhánh của ticket chỉ dọn sau khi lượt kiểm phủ chúng xanh.

**Lượt kiểm đầy đủ đỏ.** Nhánh lô đỏ cho tới khi một lượt sau đó xanh: không nhận ticket mới và không gộp thêm ticket (trừ bản sửa của ticket gây lỗi). Công cụ chỉ ra ticket gây lỗi (`tf-lo kiem-ke-tiep` trả trạng thái cần kiểm tiếp, cho tới khi ra thủ phạm); người điều phối không tự dò bằng tay. Ticket gây lỗi vào luồng sửa lại với loại trượt `kiem-dot-gop`; sửa xong, nộp lại, chỉ review lại phần sửa và lượt kiểm đầy đủ chạy lại. Công cụ không tìm ra thủ phạm trong nhóm thì người điều phối chạy bộ kiểm ở đầu nhánh đích để tách lỗi có sẵn (đỏ cũng thì báo lỗi có sẵn và dừng lô). Hết lượt sửa thì ticket `hong` và phần của nó được đảo khỏi nhánh lô.

**Trượt thì sửa.** Trượt là: thiếu commit hay còn thay đổi chưa commit, review `TRƯỢT`, xung đột khi gộp, gộp bị hook chặn, kiểm khi nộp đỏ hay test liên quan đỏ phát hiện ngoài lượt kiểm đầy đủ, hoặc lượt kiểm đầy đủ đỏ mà ticket bị chỉ ra là gây lỗi. Lượt sửa ghi chú của review không phải là trượt. Người điều phối gửi lý do cụ thể lại cho chính agent đó, trong worktree của ticket (lỗi review ghi cho đúng ticket gây ra, nguyên văn đầu ra lỗi gộp hay lỗi hook, hoặc lệnh đỏ cùng phần lỗi của lượt kiểm) để nó tạo commit mới, rồi nộp lại. Xung đột khi gộp: công cụ huỷ gộp và ghi lần trượt `xung-dot`; người điều phối đưa nhánh lô vào nhánh ticket trong worktree của ticket trước khi gửi sửa lại, đó là việc của người điều phối, không phải của agent. Mỗi lần trượt được ghi lại với đúng một loại lý do (xem mục "Số đo và mục tiêu 600 giây"). Tối đa `maxFixAttempts` lần sửa (mặc định 2); hết lượt thì ghi `hong` kèm lý do, **giữ** nhánh và worktree của ticket để bạn xem.

**Số đo.** Với mỗi ticket, người điều phối ghi mốc thời gian từng chặng (thực hiện, review, gộp, sửa lại, sửa ghi chú), thời gian chờ, thời gian tạm dừng, sự cố treo và loại lý do của từng lần trượt bằng các lệnh ghi mốc của `tf-lo` (`mo-chang`, `dong-chang`, `mo-cho`, `dong-cho`, `tam-dung`, `chay-tiep`, `ghi-treo`, `ghi-truot`); `tf-lo ghi` tự lấy số đo từ tệp số đo ở lần ghi cuối (`dat` hoặc `hong`). Số đo của cả lô (mốc bắt đầu, mốc ticket cuối gộp xong, mốc lô xanh, thời gian các lượt kiểm đầy đủ và lượt review cả lô) ghi bằng `tf-lo bat-dau-lo`, `gop-cuoi`, `lo-xanh`, `bat-dau-kiem`, `ket-thuc-kiem`, `bat-dau-review-lo`, `ket-thuc-review-lo`. Công cụ tự lấy giờ ở mọi lệnh ghi mốc, người điều phối không xem đồng hồ (mục "Tệp số đo của lô và các lệnh ghi mốc"). Bốn số đo của lượt agent (số lần commit, thời gian hook, lượt gọi công cụ, token) ghi bằng `tf-lo ghi-luot` (mục "Số đo của lượt agent"). Cách đọc ở mục "Số đo và mục tiêu 600 giây" và mục "Số đo mới của lô".

**Chạy lại sau khi bị ngắt.** Gõ lại `/ticket-flow:begin` với cùng thư mục lô; lệnh bắt đầu bằng `tf-lo bat-dau-phien` để đóng mốc còn mở của phiên trước và ghi khoảng bị ngắt (mục "Bắt đầu phiên, gián đoạn và chạy lại sau khi bị ngắt"). Ticket `dat` không chạy lại; nhánh lô và thư mục lô được dùng tiếp, và nhiều ticket dở ở nhiều worktree cùng lúc được nhận lại bằng chính lệnh nhận ticket (nhận lại không tạo gì thêm, việc dở trong worktree được giữ). Ticket còn `dang-chay` thì được coi là đã gộp (bị ngắt sau khi gộp, trước khi ghi kết quả) chỉ khi nhánh ticket nằm trọn trong nhánh lô và có ít nhất một commit riêng; điều kiện chi tiết (kể cả lô cũ gộp bằng commit gộp) ở [tệp tình huống chạy lại sau khi bị ngắt](begin/chay-lai-sau-khi-bi-ngat.md). Không dựa vào thông điệp commit: từ lô thứ hai, nhánh đích đã chứa các commit "merge: ticket <NN> …" của lô cũ, và nhánh ticket vừa cắt chưa có commit nào cũng nằm trong nhánh lô. Đã gộp thì ghi `dat`, không giao lại và không chạy test riêng cho ticket (số đo của nó là phần đã ghi trong tệp số đo ở phiên trước; không có sự kiện nào thì báo cáo ghi "chưa có", không bịa), rồi để nó vào lượt kiểm đầy đủ kế tiếp. Lô đã có ticket `dat` từ phiên trước thì phiên này vẫn phải có một lượt kiểm đầy đủ xanh của chính nó trước khi coi lô xong, vì phiên trước có thể bị ngắt giữa lúc gộp và lượt kiểm; chưa gộp thì nhận lại worktree của ticket dở và giao agent mới làm tiếp.

**Tổng kết.** Khi lô xong, lệnh in mỗi ticket một dòng (số, tiêu đề, trạng thái, số lần sửa, model), nêu kết quả lượt kiểm đầy đủ cuối cùng, kết quả vòng tự thử (đọc từ báo cáo thử), số đo của lô so với đích `batchTargetSeconds` (tổng thời gian lô tới mốc lô xanh, mục "Số đo mới của lô"), số đo làm lại (mục "Số đo làm lại và đích 180 giây") và danh sách "Ghi chú đáng thành ticket" (mục "Ghi chú của review"), nhánh lô, thư mục lô (đã dọn khi mọi ticket đã gộp, còn giữ kèm lý do khi có ticket hỏng, bị chặn hay cần người) và nhánh cùng worktree giữ lại của ticket hỏng, nhắc rằng nhánh đích chưa bị đụng và chưa push gì, rồi kết bằng `Bước tiếp theo: /ticket-flow:review <thư mục lô>`.

Tệp ticket trong thư mục làm việc là thứ duy nhất trong checkout chính bị sửa (dòng trạng thái, mục kết quả, dấu tích); chúng không được commit.

## 6. Cách đọc `/ticket-flow:review`

```text
/ticket-flow:review .scratch/xuat-csv/issues
```

Lệnh chỉ đọc: không sửa tệp, không commit, không gộp, không chạy lại test hay agent. Báo cáo theo thứ tự:

1. **Lô:** thư mục lô, nhánh lô, nhánh đích, xong hay đang dở, số ticket theo trạng thái, lỗi lô nếu có.
2. **Bảng từng ticket:** trạng thái, test xanh hay đỏ, số lần sửa, nhận xét review, model, lý do khi hỏng hay bị chặn. Ô không có dữ liệu ghi "chưa có".
3. **Bảng thời gian từng ticket:** số giây của từng chặng (thực hiện, test, review, gộp, sửa lại, sửa ghi chú), tổng, số lần trượt kèm loại lý do. Số lấy nguyên từ `tf-lo tong-hop`, thiếu thì ghi "chưa có".
4. **Tổng hợp của lô:** thời gian trung bình và trung vị mỗi ticket, tỉ lệ đạt ngay lượt đầu, số lần trượt theo loại, các lý do trượt nhóm theo loại (mục "Lý do trượt và chỗ xem lý do"), ticket chưa có số đo; luôn so với mục tiêu thời gian của ticket (mặc định 180 giây, gồm cả review; mục "Số đo làm lại và đích 180 giây") và của cả lô (mục "Số đo và mục tiêu 600 giây"), kèm trung vị và tổng của bốn số đo lượt agent (mục "Số đo của lượt agent"). Ngay dưới đó là đoạn **Số đo cả lô**: tổng thời gian lô, phần làm, chờ, tạm dừng, gián đoạn cùng số lần lô bị ngắt, thời gian các lượt kiểm đầy đủ và các ticket vượt mục tiêu (đọc ở mục "Số đo mới của lô"). Số nào chưa có ghi "không có", không điền 0. Từ bản 0.8 phần tổng hợp thêm số đo làm lại (số ticket sửa trên tổng ticket cho agent, chia theo nguồn, giây làm lại và tỉ lệ, giây hook so với đích) và danh sách "Ghi chú đáng thành ticket" (mục "Số đo làm lại và đích 180 giây" và mục "Ghi chú của review").
5. **Đối chiếu mục tiêu:** trả lời câu "lô có làm đúng việc ban đầu không". Mỗi dòng mục tiêu của thẻ (M1, M2, …) có đúng một kết luận: **đạt** (kèm số các ticket đã đạt có dòng `Phục vụ` mã đó và bằng chứng lệnh đã xem), **chưa đạt** (nêu ticket chưa đạt hoặc phần còn thiếu) hoặc **không kiểm được** (nêu lý do). Mục "Kết quả mong muốn" của thẻ được đối chiếu từng dòng theo cùng ba loại. Lô không có thẻ thì mục này chỉ có một câu "lô không có thẻ mục tiêu".
6. **Việc ngoài mục tiêu:** danh sách đọc bằng `tf-lo doc-ngoai-muc-tieu`, dưới đề mục riêng, kèm câu nhắc đây là ứng viên cho lô sau, không phải việc dở của lô này.
7. **Số đo ký tự theo phiên:** mỗi phiên một dòng (tổng ký tự, số ticket đạt, trung bình mỗi ticket), lấy từ `tf-lo tong-hop`; số này không gồm báo cáo của agent và lời lệnh, chỉ dùng để so giữa các lô.
8. **Kết quả vòng thử:** lấy nguyên từ `bao-cao-thu`, luôn của cả lô, không tự đếm: số kịch bản đạt, hỏng, chưa thử; lỗi còn mở kèm ticket sửa đã xử lý và số ticket sửa so với `maxFixTickets` (ghi rõ khi chạm giới hạn); lỗi có sẵn hoặc không rõ nguồn nêu riêng và không tính vào lỗi còn mở; lý do vòng thử dừng sớm nếu đọc ra được. Lô không có báo cáo thử thì ghi "chưa có", không điền số nào.
9. **Nhận định code thật:** lệnh xem chính thay đổi trên nhánh lô (diff ba chấm so với nhánh đích, từng commit gộp), không tin báo cáo trong tệp ticket; nói thay đổi có đúng phạm vi ticket không, test có kiểm hành vi thật không, có thay đổi lạ không (hook bị sửa, test bị xoá, tệp bí mật…).
10. **Thư mục làm việc:** thay đổi trong checkout chính ngoài tệp ticket là thay đổi lạ.
11. **Ghi chú không chặn** của review, gom theo ticket.
12. **Đã kiểm / Không kiểm được:** phần "Không kiểm được" là chỗ bạn phải tự xem; luôn có dòng nói lệnh không chạy lại test.
13. **Bước tiếp theo:** một dòng, theo thứ tự ưu tiên:
   - thiếu cấu hình: `/ticket-flow:setup`;
   - gọi sai thư mục lô: gọi lại `/ticket-flow:review` với thư mục đúng;
   - có ticket hỏng, bị chặn, thay đổi sai hay lỗi còn mở từ vòng thử (kể cả khi lô chưa xong, hỏng thắng): `/ticket-flow:start <mô tả việc sửa>`; lỗi còn mở đã chạm giới hạn ticket sửa thì cần bạn quyết hướng xử lý;
   - lô chưa xong: `/ticket-flow:begin <thư mục lô>` để chạy tiếp;
   - lô xong nhưng còn ticket `can-nguoi`: báo ticket nào cần bạn quyết gì; quyết xong thì đổi trạng thái thành `ready-for-agent` rồi chạy lại `/ticket-flow:begin`. Phần đã đạt vẫn gộp được;
   - ổn: bạn tự gộp nhánh lô vào nhánh đích rồi push (mục 7).

## 7. Tự gộp nhánh lô và dọn thư mục lô

Gói không gộp nhánh lô vào nhánh đích. Khi `/ticket-flow:review` báo ổn (hoặc bạn chấp nhận phần đã đạt), chạy ở checkout chính, thay `<đích>`, `<f>`, `<lệnh test>` bằng giá trị thật:

```sh
git status                         # checkout chính phải sạch trước khi đổi nhánh
git switch <đích>
git merge --no-ff lo/<f>           # gộp cả lô vào nhánh đích
<lệnh test>                        # chạy lại test trên nhánh đích sau gộp
git push origin <đích>             # đưa đi, khi bạn đã chắc
```

Thư mục lô do `/ticket-flow:begin` tự dọn ở cuối lô khi mọi ticket đã gộp (bằng `git worktree remove`, không `--force`); còn ticket hỏng, bị chặn hay cần người thì thư mục lô được giữ. Worktree của ticket đã gộp được dọn khi lượt kiểm phủ nó xanh; còn worktree của ticket hỏng thì giữ. Dọn tay khi cần, rồi xoá nhánh lô sau khi đã gộp vào nhánh đích:

```sh
git worktree list                                          # xem worktree còn lại của lô
git worktree remove <thư-mục-cha>/<tên-repo>-worktrees/<f>/lo
git branch -d lo/<f>                                       # đã gộp vào nhánh đích nên -d được
```

- Nhánh của ticket hỏng được giữ để xem (cùng thư mục lô). Xem xong mà muốn bỏ: `git branch -D ticket/<f>/<NN>` (chữ `D` hoa vì nhánh chưa gộp: thao tác này bỏ hẳn phần agent đã làm), sau khi bỏ worktree của nó bằng `git worktree remove <thư-mục-cha>/<tên-repo>-worktrees/<f>/<NN>`, rồi dọn thư mục lô như trên.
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

## Số đo và mục tiêu 600 giây

Thước đo chính của lô là thời gian cả lô: một lô cỡ hai chức năng xong trong khoảng 600 giây (10 phút), tính từ mốc bắt đầu phiên đầu tiên tới mốc lô xanh (lượt kiểm đầy đủ cuối xanh và review đã đạt; `tf-lo lo-xanh`). Đích nằm ở `batchTargetSeconds` (mặc định 600) và chỉ để soi: không agent nào bị dừng vì vượt. Khi nhiều ticket chạy cùng lúc, tổng thời gian làm của các ticket có thể lớn hơn thời gian lô theo đồng hồ; phần tổng hợp nói rõ hai con số là hai thứ khác nhau. Vòng tự thử, thời gian chờ, tạm dừng và gián đoạn ghi riêng. Đích này là mục tiêu để đo và so, chưa phải cam kết. Mục tiêu của từng ticket (`ticketTargetSeconds`, mặc định 180, gồm cả thực hiện và review) chỉ để soi từng ticket (mục "Số đo làm lại và đích 180 giây"). Mốc cũ để so là lô 7365 giây của bản trước.

**Số đo trong kết quả ticket.** Mỗi ticket đã xong có thêm hai dòng ở mục kết quả (ví dụ ở mục 3):

- `Thời gian (giây)`: sáu chặng thực hiện, test, review, gộp, sửa lại, sửa ghi chú, và tổng. Chặng sửa ghi chú là lượt sửa các ghi chú của review sau khi ticket đã đạt (mục "Ghi chú của review"): nó nằm trong tổng thời gian của ticket nhưng không phải lần trượt. Người điều phối ghi mốc mở và đóng từng chặng bằng `tf-lo mo-chang` và `tf-lo dong-chang` (`--chang thuc-hien`, `review`, `gop`, `sua-lai`, `sua-ghi-chu`; công cụ tự lấy giờ), `tf-lo ghi` tự tính số giây từ tệp số đo (chặng không có mốc thì 0). Tổng do `tf-lo` tự cộng các chặng, nên có thể **lệch khỏi thời gian thật**: mỗi chặng đo riêng. Chặng `test` của ticket luôn là 0, vì người điều phối không chạy test riêng cho từng ticket; thời gian lượt kiểm đầy đủ chung cho cả lô không chia vào ticket nào mà ghi riêng ở mức lô.
- `Các lần trượt`: loại lý do của mỗi lần trượt (ghi bằng `tf-lo ghi-truot`, kèm một dòng lý do), `không có` nếu không trượt lần nào.

Loại lý do trượt:

| Loại | Khi nào |
|---|---|
| `hook` | gộp bị hook commit chặn |
| `test` | test liên quan đỏ phát hiện ngoài lượt kiểm đầy đủ (vd agent báo đỏ khi nộp việc) |
| `review` | review kết luận `TRƯỢT` |
| `xung-dot` | gộp tua nhanh hỏng (nhánh lô đã đi tiếp) hay xung đột khi gộp |
| `thieu-commit` | không có commit mới hoặc còn thay đổi chưa commit |
| `kiem-dot-gop` | lượt kiểm đầy đủ sau gộp đỏ và ticket này bị chỉ ra là thủ phạm |

Ticket của lô chạy bằng bản cũ, hay ticket không có sự kiện nào trong tệp số đo (vd gộp ở phiên chạy bằng bản cũ), không có số đo; chúng hiện "chưa có" và bị bỏ khỏi mọi phép tính, không bị tính là 0.

**Đọc phần tổng hợp.** Lệnh con `tong-hop` của công cụ [`bin/tf-lo.mjs`](../bin/tf-lo.mjs) (chỉ đọc, thêm `--json` để lấy dạng máy đọc; `/ticket-flow:review` gọi lệnh này) tổng hợp lô từ các ticket đã xong:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" tong-hop "<lô>"
```

Nó in thời gian trung bình và trung vị mỗi ticket (giây), tỉ lệ đạt ngay lượt đầu (ticket đạt không trượt lần nào), số lần trượt theo loại, và các ticket chưa có số đo. Nó cũng in trung vị, tổng và số ticket có số của bốn số đo lượt agent (mục "Số đo của lượt agent"); lô cũ không có bốn số này vẫn tổng hợp được và hiện "chưa có". Với cả lô: thời gian lô bằng hay nhỏ hơn `batchTargetSeconds` là đạt đích, lớn hơn là vượt; chưa có mốc lô xanh thì ghi "chưa có" và không kết luận. Trung bình và trung vị mỗi ticket chỉ nêu số, không kết luận theo ngưỡng nào. Phần tổng hợp còn nêu thời gian lượt kiểm đầy đủ, thời gian lượt review cả lô (mức lô), tổng giây hook và số lần commit của lô. Khi chậm, nhìn tỉ lệ đạt ngay lượt đầu và loại lý do trượt nhiều nhất để biết chậm vì sửa lại ở đâu, và chặng dài nhất trong bảng thời gian của `/ticket-flow:review`.

**Giới hạn số tiêu chí.** Các lệnh con `kiem`, `frontier` và `tong-hop` đều nhận `--tieu-chi-toi-da N` để đặt giới hạn số tiêu chí của ticket sẵn sàng cho agent; không truyền thì dùng `maxCriteria` trong cấu hình của repo chứa thư mục lô, không có cấu hình thì mặc định 3. Ticket vượt mức này chỉ bị cảnh báo: không báo lỗi, không chặn lô.

## Cổng kiểm hai tầng và đánh đổi của nó

Cổng kiểm có hai tầng, để test không bị chạy lặp cho từng ticket:

| Tầng | Chạy ở đâu, khi nào | Gồm gì |
|---|---|---|
| Tầng 1: từng ticket | Khi agent thực hiện báo xong | Có commit mới, không còn thay đổi chưa commit; kiểm khi nộp (test kê trong kế hoạch và vùng ảnh hưởng, lint trên tệp đã sửa; mục "Hai lớp kiểm của mỗi ticket"); review độc lập đạt (cả lô hoặc từng ticket, mục "Hai cách review"). Người điều phối không chạy test cho từng ticket. |
| Tầng 2: cả lô | Trên nhánh lô, chạy nền sau mỗi lần gộp (`fullCheckTiming` là `moi-dot`) hoặc một lần khi mọi ticket đã gộp (`cuoi-lo`); chạy lại sau mỗi bản sửa được gộp | Một lượt kiểm đầy đủ: `testCommand` rồi từng lệnh trong `repo.hookChecks` không trùng với `testCommand`; khi `fullCheckCommands` khai thì lượt chạy các lệnh đó (lint, typecheck, test) thay cho hai danh sách trên. Lượt chạy qua hàng đợi lệnh nặng toàn máy. |

Hook của repo đích nên nhẹ trên nhánh ticket (chỉ các kiểm nhanh như bí mật, tài liệu, mojibake) còn lint, typecheck và toàn bộ test chạy ở tầng 2 (mục "Cổng commit nhẹ ở repo đích"); phần test và lint của riêng ticket đã chạy ở lần kiểm khi nộp. Agent thực hiện chỉ chạy test liên quan tới phần nó chạm, typecheck đúng một lần ngay trước commit (khi có `typecheckCommand`) và commit đúng một lần mỗi lượt, nên hook chạy một lần ở lần commit đó. Repo có hook chạy test thì commit thành công qua hook là một phần bằng chứng kiểm của ticket, ghi ở dòng `Được kiểm bằng` của kết quả. Nhánh đích không còn được kiểm trước khi giao ticket (mục 5).

Lượt kiểm đầy đủ đỏ thì công cụ chỉ ra ticket gây lỗi (mục "Hai lớp kiểm của mỗi ticket": gom nhóm và tìm thủ phạm), người điều phối ghi lần trượt loại `kiem-dot-gop` cho ticket đó và gửi lại để sửa; không tìm ra thủ phạm thì chạy bộ kiểm ở đầu nhánh đích để tách lỗi có sẵn. Trong lúc nhánh lô đỏ, gói không giao ticket mới và không gộp thêm.

**Đánh đổi:** lỗi liên ticket (hai ticket mỗi cái xanh riêng nhưng đỏ khi nằm cạnh nhau) lộ ra ở lượt kiểm đầy đủ sau gộp chứ không ở cổng của ticket; với `cuoi-lo` nó lộ muộn, ở cuối lô. Đổi lại, lô không chạy lại cả bộ test cho từng ticket: nhiều ticket gộp trong lúc một lượt đang chạy được gom vào một lượt kế tiếp. Lô không có lệnh nào để kiểm (`testCommand` và `repo.hookChecks` đều trống) thì không có lượt kiểm đầy đủ; mỗi ticket chỉ qua tầng 1, và tổng kết nói rõ điều đó.

## Vùng chạm và xếp lịch theo vùng

Mỗi ticket `ready-for-agent` khai các vùng nó chạm bằng một dòng, cạnh dòng `**Status:**`:

```markdown
**Vùng chạm:** Cấu hình, Lệnh chạy lô
```

Tên vùng là nhãn, không phải đường dẫn tệp. Có bản đồ hệ thống (`repo.systemMap`) thì dùng đúng tên vùng ở đó; không có thì tự đặt tên và dùng nhất quán trong cả lô. Tên so không phân biệt hoa thường và dấu.

- Ticket chạy song song (mục "Chạy song song, mỗi ticket một worktree") khi không đụng vùng nhau; ticket đụng vùng, kể cả cùng sửa một tệp tài liệu dùng chung, chạy lần lượt để không có xung đột khi gộp. Vùng chạm còn chọn phần trích của bản đồ hệ thống giao cho agent (kèm lệnh test của vùng).
- `tf-lo frontier --json` có khoá `held` liệt kê ticket bị giữ vì trùng vùng với ticket đang chạy, mỗi mục kèm ticket nó đụng và các vùng chung. Ticket bị giữ không hỏng, không `bi-chan`, không bị ghi gì vào tệp; nó tự vào frontier khi ticket nó đụng không còn chạy.
- `tf-lo kiem` cảnh báo (không đổi mã thoát) ticket `ready-for-agent` thiếu dòng vùng chạm: ticket đó không nhận được phần trích bản đồ.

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

Ngoài các chặng (mục "Số đo và mục tiêu 600 giây") và bốn số đo của lượt agent (mục "Số đo của lượt agent"), bản này đo thêm:

- **Từng ticket**: `tf-lo mo-cho` và `tf-lo dong-cho` (thời gian chờ, vd chờ gộp khi đang có lượt kiểm đầy đủ), `tf-lo tam-dung` và `tf-lo chay-tiep` (thời gian tạm dừng theo yêu cầu), `tf-lo ghi-treo` (sự cố treo, không tính là lần trượt); truyền cho `tf-lo ghi` ở lần ghi cuối: `--kiem-bang` (một dòng nói ticket được kiểm bằng gì) và `--muc-tieu` (ghi đè mục tiêu thời gian, bỏ qua thì dùng `ticketTargetSeconds`). Chúng hiện ở các dòng `Chờ và tạm dừng (giây)`, `Sự cố treo`, `Được kiểm bằng` của mục kết quả. Chờ và tạm dừng ghi RIÊNG, không nằm trong tổng thời gian làm (tổng các chặng).
- **Cả lô**, ghi bằng `tf-lo bat-dau-lo <thư mục lô>` (mốc bắt đầu lô), `tf-lo gop-cuoi` (mốc ticket cuối gộp xong) và `tf-lo bat-dau-kiem` rồi `tf-lo ket-thuc-kiem --ket-qua <xanh|do>` (một lượt kiểm đầy đủ; công cụ tự lấy giờ và tính độ dài). Dữ liệu nằm trong tệp `moc-lo.json` cạnh các tệp ticket (không phải tệp ticket).
- **Đọc**: `tf-lo tong-hop <thư mục lô> --json` có thêm khoá `batch` và `marks`. `batch` gồm tổng thời gian lô (`batchSeconds`, theo đồng hồ), phần làm (`workSeconds`), chờ (`waitSeconds`), tạm dừng (`pausedSeconds`), gián đoạn (`interruptionSeconds`) cùng số lần lô bị ngắt (`interruptionCount`), thời gian các lượt kiểm đầy đủ (`fullCheckSeconds`) và các ticket vượt mục tiêu (`overTarget`). Lô đã xanh rồi được mở lại thì tổng thời gian lô chỉ cộng các khoảng lô thật sự chạy: khoảng nghỉ sau xanh (từ một lần xanh tới lần mở chặng đầu tiên sau đó, ghi vào tệp mốc) bị trừ, và `batch` có thêm `greenGapSeconds` cùng `greenGapCount`. Mở chặng `review` bằng `mo-chang` tự đóng, tại cùng giờ, chặng thực hiện, sửa lại hay sửa ghi chú đang mở của chính ticket đó. Số nào chưa có dữ liệu là `null`, đọc là "không có", không đọc là 0. `/ticket-flow:review` hiện các số này ở đoạn "Số đo cả lô".
- **Vượt mục tiêu**: ticket có tổng thời gian làm lớn hơn mục tiêu (`ticketTargetSeconds`, mặc định 180 giây, gồm cả thực hiện và review; mục "Số đo làm lại và đích 180 giây") được ghi thêm dòng `Vượt mục tiêu (giây)` kèm chặng dài nhất. Đây chỉ là dữ liệu để soi: **không agent nào bị dừng, bị hối hay bị thay vì vượt mục tiêu.**

**Kiểm đầy đủ tính riêng ở mức lô.** Chặng `test` của mỗi ticket luôn là 0, nên `workSeconds` không chứa giây nào của lượt kiểm đầy đủ. `fullCheckSeconds` của lô là tổng các lượt kiểm đầy đủ, một số riêng không thuộc ticket nào; `workSeconds`, `waitSeconds`, `pausedSeconds` và `fullCheckSeconds` là bốn số tách bạch, không đếm trùng nhau (trừ phần tạm dừng rơi giữa một lượt kiểm đầy đủ: phần đó vẫn nằm trong số giây của lượt đó).

## Tệp số đo của lô và các lệnh ghi mốc

Người điều phối không xem đồng hồ và không giữ mốc trong bộ nhớ của phiên. Ở mỗi mốc nó gọi một lệnh của `tf-lo`; công cụ tự lấy giờ hệ thống và ghi ngay xuống đĩa, nên lô bị ngắt thì số đo đã ghi không mất. Mọi lệnh ghi mốc nhận thêm `--gio <epoch giây>` (số nguyên từ 0 trở lên): có `--gio` thì công cụ dùng giờ đó và không xem đồng hồ, để chạy thử lặp lại được; bình thường bạn không truyền.

Dữ liệu nằm ở hai tệp trong thư mục lô, cạnh các tệp ticket (tên không theo mẫu `NN-….md` nên không bị nhầm là ticket; không commit):

- `so-do-lo.json`: số đo theo ticket (mốc mở và đóng từng chặng, khoảng chờ, tạm dừng, sự cố treo, gián đoạn, từng lần trượt kèm lý do, danh sách tài liệu cần cập nhật) cùng mốc mở của lượt kiểm đầy đủ đang chạy.
- `moc-lo.json`: mốc của cả lô (bắt đầu, ticket cuối gộp xong) và các lượt kiểm đầy đủ; định dạng như bản trước.

Chặng của ticket là `thuc-hien`, `review`, `gop`, `sua-lai`, `sua-ghi-chu` (chặng cuối là lượt sửa ghi chú của review, không phải lần trượt). Một chặng được mở rồi đóng nhiều lần (làm lại sau khi ngắt, sửa lại nhiều lượt); số giây của chặng là tổng các khoảng đã đóng. Chặng `test` luôn là 0 và vẫn hiện trong dòng thời gian của mục kết quả, để dòng đó giữ chỗ của chặng test như lô cũ.

Mốc của cả lô và của lượt kiểm đầy đủ (`<lô>` là thư mục lô): `bat-dau-lo` (bắt đầu lô), `bat-dau-kiem` rồi `ket-thuc-kiem` (một lượt kiểm đầy đủ), `gop-cuoi` (ticket cuối gộp xong). Gọi lại `bat-dau-lo` hay `gop-cuoi` thì thay mốc cũ.

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" bat-dau-lo "<lô>"
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" bat-dau-kiem "<lô>"
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ket-thuc-kiem "<lô>" --ket-qua xanh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" gop-cuoi "<lô>"
```

`ket-thuc-kiem` nhận `--ket-qua xanh` hoặc `--ket-qua do` (lượt đỏ cũng ghi) và tự tính độ dài lượt từ mốc bắt đầu. Mốc của ticket `<NN>`: `mo-chang` và `dong-chang` (chặng), `mo-cho` và `dong-cho` (khoảng chờ, vd chờ gộp khi đang có lượt kiểm đầy đủ), `tam-dung` và `chay-tiep` (tạm dừng của cả lô), `ghi-treo` (sự cố treo, kèm số giây), và `ghi-tai-lieu` (danh sách tài liệu cần cập nhật cuối lô, ví dụ ở mục dưới):

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" mo-chang "<lô>" --ticket <NN> --chang thuc-hien
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" dong-chang "<lô>" --ticket <NN> --chang thuc-hien
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" mo-cho "<lô>" --ticket <NN>
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" dong-cho "<lô>" --ticket <NN>
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" mo-chang "<lô>" --ticket <NN> --chang review
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" tam-dung "<lô>"
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" chay-tiep "<lô>"
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" dong-chang "<lô>" --ticket <NN> --chang review
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi-treo "<lô>" --ticket <NN> --giay 620
```

Khoảng tạm dừng (từ `tam-dung` tới `chay-tiep`) tính cho mọi ticket đang có chặng mở lúc tạm dừng, như luật ở mục "Phát hiện treo và tạm dừng". Sự cố treo không phải lần trượt. Đọc lại số đo của một ticket bằng `giay-chang` (chỉ đọc; chặng chưa có khoảng đóng nào hiện "chưa có", không hiện 0):

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" giay-chang "<lô>" --ticket <NN>
```

Lệnh sai thứ tự bị từ chối (thoát 2, không ghi): đóng chặng chưa mở, mở chặng đang mở, ticket không có trong lô, chặng ngoài các chặng trên, giờ sai. Tệp số đo hỏng (không phải JSON hợp lệ, thiếu trường, mốc âm, mốc đóng trước mốc mở) cũng thoát 2 và nêu tên trường; công cụ không ghi đè nó.

Khi ghi kết quả `dat` hay `hong` (mục "Lý do trượt và chỗ xem lý do"), `tf-lo ghi` tự tính số giây từng chặng, chờ, tạm dừng, sự cố treo, gián đoạn và các lần trượt từ tệp số đo; ticket còn chặng hay khoảng đang mở thì bị từ chối, nêu tên chặng. Ticket không có sự kiện nào trong tệp số đo (vd gộp ở phiên chạy bằng bản cũ) vẫn ghi được và phần số đo hiện "chưa có", không ghi 0 thay cho không biết.

## Bắt đầu phiên, gián đoạn và chạy lại sau khi bị ngắt

`/ticket-flow:begin` mở đầu mỗi lần chạy bằng lệnh `bat-dau-phien`:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" bat-dau-phien "<lô>"
```

- Lần đầu chạy lô: lệnh chỉ ghi mốc bắt đầu lô nếu chưa có (đã có thì giữ, không ghi lại).
- Lô bị ngắt (máy ngủ, hết ngữ cảnh, bạn đóng phiên) rồi chạy lại: nếu còn chặng, khoảng chờ, khoảng tạm dừng hay lượt kiểm đầy đủ đang mở từ phiên trước, lệnh đóng chúng tại mốc cuối cùng có trong tệp số đo và tệp mốc của lô (lượt kiểm đang mở bị bỏ, không ghi thành một lượt), rồi ghi khoảng từ mốc đó tới giờ hiện tại là **gián đoạn**: một lần cho cả lô và cho từng ticket có chặng hay khoảng bị đóng.
- Gián đoạn không tính vào chặng nào, cũng không vào chờ hay tạm dừng, và không vào trung bình hay trung vị của ticket. Mục kết quả của ticket có dòng `Gián đoạn (giây)` khi lớn hơn 0; phần tổng hợp của lô in tổng gián đoạn và số lần lô bị ngắt, nên bạn phân biệt được lô chậm vì làm chậm hay vì bị ngắt. Gọi lệnh lặp không ghi thêm gián đoạn; giờ sớm hơn mốc cuối cùng trên đĩa bị từ chối.

**Chạy lại thì còn gì.** Ticket `dat` ở phiên trước giữ đủ thời gian chặng, chờ, tạm dừng và sự cố treo đã ghi. Ticket đang chạy dở giữ phần thời gian của các chặng đã xong; được giao làm tiếp trên nhánh ticket dở thì mở một khoảng mới của cùng chặng (cộng dồn, và không tính là một lần sửa). Danh sách tài liệu cần cập nhật cuối lô của từng ticket (khi `repo.docUpdateTiming` là `cuoi-lo`) cũng nằm trên đĩa, ghi bằng `ghi-tai-lieu` và đọc lại bằng `giay-chang`, nên gói không hỏi lại bạn hay đoán danh sách:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi-tai-lieu "<lô>" --ticket <NN> --tai-lieu "docs/huong-dan.md" --tai-lieu "README.md"
```

Lần trượt của phiên trước mà phiên này không biết lý do (đã thấy ticket trượt loại gì nhưng lô bị ngắt trước khi ghi lý do) thì ghi với lý do đặc biệt, không bịa lý do:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi-truot "<lô>" --ticket <NN> --loai test --ly-do "không rõ (phiên trước bị ngắt)"
```

**Lưu ý: số đo của ticket bị ngắt có thể thấp hơn thực tế.** Khoảng gián đoạn tính từ mốc cuối cùng có trên đĩa, nên phần việc agent đã làm sau mốc cuối cùng trên đĩa mà chưa kịp có mốc đóng bị tính vào gián đoạn chứ không vào chặng. Số đo của ticket bị ngắt vì vậy chỉ là cận dưới; phần chậm vì bị ngắt đã tách riêng ở dòng gián đoạn. Cách người điều phối làm khi chạy lại (gồm cả việc nhận ra ticket đã gộp) ở [tệp tình huống chạy lại sau khi bị ngắt](begin/chay-lai-sau-khi-bi-ngat.md).

## Lý do trượt và chỗ xem lý do

Mỗi lần trượt được ghi NGAY lúc trượt (nên lý do không mất nếu lô bị ngắt trước khi ticket xong) bằng lệnh `ghi-truot`: loại (`hook`, `test`, `review`, `xung-dot`, `thieu-commit`, `kiem-dot-gop`, bảng ở mục "Số đo và mục tiêu 600 giây") kèm một dòng lý do:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi-truot "<lô>" --ticket <NN> --loai review --ly-do "<lý-do-trượt>"
```

Lý do phải là một dòng, không rỗng, không xuống dòng, không quá 200 ký tự (đếm theo ký tự); sai thì thoát 2 và không ghi. Lý do giữ nguyên văn. Mỗi lần gọi thêm một lần trượt, kể cả khi trùng loại và lý do với lần trước.

Khi ghi kết quả cuối, công cụ từ chối nếu số lần trượt đã ghi không khớp `--sua`: ticket `dat` thì `--sua` bằng số lần trượt đã ghi; ticket `hong` thì số lần trượt bằng `--sua` cộng một (lần trượt cuối không được sửa). Lệch thì từ chối, nêu hai con số và không ghi:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi "<lô>/<tệp>" --trang-thai dat --sua 2 --review "ĐẠT" --tich-het
```

Xem lý do ở bốn chỗ:

- Mục kết quả của ticket: dòng `Các lần trượt`, mỗi lần ghi `<loại> (<lý do>)`.
- `tf-lo giay-chang <lô> --ticket <NN>`: các lần trượt đúng thứ tự ghi, lý do nguyên văn.
- `tf-lo tong-hop`: phần tổng hợp của lô giữ dòng đếm theo loại và thêm `Lý do trượt theo loại` (khoá `summary.failureReasons` khi thêm `--json`), nhóm theo loại, mỗi dòng kèm số ticket; nhìn đó thấy nhóm lỗi lặp lại để sửa ở lô sau.
- `/ticket-flow:review`: báo cáo in phần "Lý do trượt" lấy nguyên từ `tong-hop`.

Ticket của lô chạy bằng bản cũ chỉ có loại trượt, không có lý do: vẫn đọc được và hiện "không có lý do".

## Hai lớp kiểm của mỗi ticket

Từ bản 0.8 mỗi ticket qua hai lớp kiểm, để lỗi lộ ngay ở ticket gây ra nó thay vì dồn về cuối lô. Lớp nào đỏ thì đúng ticket đó được gửi lại sửa. Không có lượt kiểm nhánh đích trước khi giao ticket (trừ khi bạn đồng ý gộp nhánh đích vào nhánh lô, mục "Hai câu hỏi một lần của lệnh chạy lô").

**Lớp 1: kiểm khi nộp (trước review).** Lệnh `tf-lo nop-ticket` chạy, trước khi cho gộp, trong worktree của ticket:

- `submitTestCommand` với các tệp test kê trong mục kế hoạch và mục vùng ảnh hưởng của ticket (công cụ nối danh sách tệp vào sau lệnh, truyền dạng danh sách tham số, không qua shell);
- `submitLintCommand` với các tệp ticket đã sửa so với nhánh lô (bỏ tệp đã xoá).

Phần nào thoát khác 0, không chạy được, hay tệp test kê trong ticket không có thì kết quả là `kiem-khi-nop-do` (thoát 8): công cụ in phần cuối đầu ra, ghi MỘT lần trượt loại `test`, không gộp, và ticket được gửi lại sửa. Trường lệnh trống hay ticket không kê tệp test thì bỏ phần đó và kết quả nói rõ "không kiểm khi nộp" (JSON có `submitCheck` và `notChecked`). Typecheck vẫn do agent chạy đúng một lần trước commit. Thời gian kiểm khi nộp nằm trong chặng đang mở nên tính vào thời gian của ticket. Lô review từng ticket (`--chi-kiem`) cũng chạy kiểm này ở lần nộp đầu, trước review; ở dạng đó công cụ không tự ghi lần trượt mà người điều phối ghi. Trước khi kiểm, nếu worktree chỉ bẩn vì tệp khớp `generatedFilePatterns` (tệp do hook hay công cụ sinh ra) thì lệnh trả chúng về như cũ; tệp bẩn khác vẫn bị từ chối và in tên tệp.

**Lớp 2: kiểm đầy đủ sau gộp.** Trường `fullCheckTiming` có tác dụng trở lại: `moi-dot` là kiểm sau mỗi lần một ticket gộp, `cuoi-lo` là kiểm một lần khi mọi ticket cho agent đã gộp (repo muốn giữ đúng một lượt cuối lô như bản 0.7.0 thì đặt `cuoi-lo`). Người điều phối không tự chọn lúc kiểm: sau mỗi lần gộp và sau mỗi lượt kiểm kết thúc, nó hỏi `tf-lo kiem-ke-tiep` rồi làm đúng việc công cụ trả về.

- **Lệnh của lượt:** `fullCheckCommands` khi khai; trống thì `testCommand` rồi từng lệnh trong `repo.hookChecks` không trùng với `testCommand`. Lượt chạy nền qua hàng đợi lệnh nặng toàn máy (mục "Hàng đợi lệnh nặng toàn máy"), không chặn ticket khác; thời gian chờ trong hàng đợi được ghi riêng, không tính vào thời gian chạy của lượt. Lượt kiểm đầy đủ không thuộc thời gian ticket nào nhưng vẫn tính vào thời gian lô.
- **Gom nhóm:** mỗi lúc chỉ một lượt kiểm đầy đủ chạy cho một lô. Khi lượt đang chạy kết thúc mà có nhiều ticket đã gộp đang chờ, lượt kế tiếp (`kiem-nhom`) kiểm trạng thái mới nhất của nhánh lô cho cả nhóm; xanh thì cả nhóm xong. Ví dụ: ticket 02 đang được kiểm, ticket 03 và 04 gộp xong trong lúc đó; lượt của 02 xanh thì việc kế tiếp là kiểm một lần cho 03 và 04.
- **Tìm thủ phạm:** lượt gom nhóm đỏ với nhóm từ hai ticket trở lên thì công cụ trả về việc kế tiếp (`tim-thu-pham`): kiểm trạng thái ngay sau khi gộp từng ticket của nhóm, theo thứ tự gộp; ticket đầu tiên có trạng thái đỏ là thủ phạm. Với ví dụ trên, nhóm 03 và 04 đỏ thì việc kế tiếp là kiểm điểm gộp của 03: đỏ thì thủ phạm là 03, xanh thì thủ phạm là 04. Nhóm một ticket đỏ thì ticket đó là thủ phạm. Mọi điểm gộp của nhóm đều xanh mà trạng thái nhóm đỏ thì công cụ nói không tìm ra thủ phạm trong nhóm và người điều phối kiểm nhánh đích để tách lỗi có sẵn.
- **Gửi lại:** ticket thủ phạm được ghi một lần trượt loại `kiem-dot-gop` và gửi lại sửa trên một nhánh ticket mới cắt từ đầu nhánh lô; số lần sửa tối đa áp như các loại trượt khác (`maxFixAttempts`). Bản sửa gộp xong là một mục mới trong thứ tự gộp, chưa được phủ, nên được kiểm tiếp.
- **Lô xanh:** `tf-lo lo-xanh` chỉ ghi được khi trạng thái hiện tại của nhánh lô đã có một lượt kiểm đầy đủ xanh; còn ticket đã gộp chưa nằm trong lượt xanh nào, hay lượt gần nhất bị đỏ thì công cụ từ chối và nêu các ticket chưa được phủ. Trạng thái cuối đã được kiểm xanh trong lượt sau gộp thì không chạy thêm lượt cuối lô. Lô cũ không có thông tin phủ vẫn ghi lô xanh như trước.
- **Chạy cùng review:** lô review cả lô (mục "Hai cách review") khởi lượt review và lượt kiểm đầy đủ cùng lúc, không chờ cái này xong mới chạy cái kia.
- **Cái giá:** nhánh và worktree của ticket giữ tới khi lượt phủ chúng xanh, vì ticket gây lỗi cần chỗ để sửa. `moi-dot` cho lỗi lộ sớm và thủ phạm hẹp nhưng nhiều lượt hơn; `cuoi-lo` ít lượt hơn nhưng lỗi lộ muộn. Repo có bộ test nặng tự cân.
- **Sau lượt kiểm:** vòng tự thử chỉ bắt đầu khi lượt kiểm đầy đủ gần nhất xanh và phủ mọi ticket đã gộp; dòng `Được kiểm bằng` của ticket nói lượt kiểm đầy đủ sau gộp sẽ phủ nó. Lô không có lệnh kiểm nào (không lệnh test, không lệnh kiểm của hook) thì không có lượt này, chỉ có cổng commit và review.

## Hai cách review

Lệnh `tf-lo cach-review <lô> --json` cho biết lô review theo cách nào (`mode` là `ca-lo` hoặc `tung-ticket`), người điều phối không tự đếm. Ngưỡng là `batchReviewThreshold` (mặc định 3): lô có số ticket cho agent không quá ngưỡng thì review cả lô, lớn hơn thì review từng ticket.

| | Review cả lô (`ca-lo`, lô nhỏ) | Review từng ticket (`tung-ticket`, lô lớn) |
|---|---|---|
| Khi nào | Khi mọi ticket đã gộp, cùng lúc với lượt kiểm đầy đủ | Ngay khi agent thực hiện báo xong, chạy nền trong worktree của ticket |
| Cổng của ticket | Commit mới và cây sạch thì gộp ngay | `nop-ticket --chi-kiem` kiểm commit và cây sạch, review đạt rồi mới nộp thật |
| Agent review đọc | Nguyên văn mọi ticket của lô và diff ba chấm giữa nhánh đích và nhánh lô (lời giao do `giao-viec-lo` sinh); chấm từng tiêu chí của từng ticket kèm số ticket, và đủ bảy mục bảo mật và hiệu năng | Một ticket, diff ba chấm `lo/<f>...ticket/<f>/<NN>` |
| Trượt | Mỗi lỗi ghi thành một lần trượt loại `review` của ticket được nêu; lỗi giao lại agent của ticket đó trong worktree của nó (đã đưa nhánh lô vào), nộp lại, rồi agent review cũ chỉ kiểm lại phần sửa và các ca đã chứng minh lỗi | Ticket trượt được giao lại agent của nó; ticket khác vẫn chạy trong lúc đó |

Agent review cả lô chỉ đọc và không chạy test trong thư mục lô khi lượt kiểm đầy đủ đang chạy ở đó; cần chạy test liên quan thì chạy trong worktree của ticket tương ứng. Thời gian các lượt review cả lô ghi ở mức lô (`bat-dau-review-lo`, `ket-thuc-review-lo`), không vào ticket nào. Đổi ngưỡng bằng `batchReviewThreshold` trong cấu hình.

## Hàng đợi lệnh nặng toàn máy

Trình test chạy song song gần hết số nhân của máy, nên nhiều phiên cùng chạy bộ kiểm làm mọi ticket cùng chậm. Lệnh `tf-lo xep-hang [--so-cho N] [--thu-muc-khoa <thư-mục>] [--cho-toi-da <giây>] [--lo <thư-mục-lô>] -- <lệnh> [tham số…]` chạy một lệnh nặng qua hàng đợi chung của cả máy:

- Mọi phiên dùng chung một thư mục khoá (mặc định `~/.ticket-flow/hang-doi`, tự tạo). Tại một thời điểm chỉ có `--so-cho` lệnh chạy; không truyền thì lấy `heavySlots` của cấu hình (mặc định 1). Lệnh khác chờ tới lượt. Khoá của tiến trình đã chết được nhận lại.
- Lệnh chạy đúng như bạn gõ sau dấu `--` (không qua shell), đầu ra và mã thoát được chuyển nguyên; số giây đã chờ in ra stderr; truyền `--lo <thư-mục-lô>` thì số đó được nối vào mốc lô và `tong-hop` cộng ở `queueWaitSeconds` (kèm số lần `queueWaitCount`), không tính vào ticket nào. Chỗ luôn được trả khi lệnh xong, kể cả khi lỗi hay bị ngắt.
- Lượt kiểm đầy đủ luôn chạy qua hàng đợi; lời giao việc dặn agent chạy typecheck qua hàng đợi, còn test liên quan của agent chạy thẳng.
- Hàng đợi chỉ có tác dụng với lệnh chạy qua công cụ của gói: hook của repo đích và phiên không dùng gói nằm ngoài. Số chỗ của hàng đợi là trường riêng `heavySlots`, không phải `parallel`: đặt `parallel` là 3 thì ba ticket chạy cùng lúc nhưng mỗi lúc vẫn chỉ một lệnh nặng chạy.

## Lời lệnh chạy lô: lời chính và bốn tệp tình huống

Lời lệnh `/ticket-flow:begin` (`commands/begin.md`) chỉ giữ đường đi thường gặp của một lô. Phần máy móc (xem giờ, trừ mốc, cộng dồn, giữ bảng ghi chú trong đầu, truyền đủ tham số thời gian ở lần ghi cuối) đã thành lời gọi các lệnh ghi mốc của công cụ. Bốn tình huống ít gặp tách ra tệp riêng; ở đúng chỗ tình huống có thể xảy ra, lời chính có một câu nêu điều kiện và tệp phải đọc:

| Tình huống | Tệp | Người điều phối đọc khi |
|---|---|---|
| Vòng tự thử cuối lô | [begin/vong-tu-thu.md](begin/vong-tu-thu.md) | lô hết việc của agent và lượt kiểm đầy đủ gần nhất xanh |
| Tài liệu ghép cuối lô | [begin/tai-lieu-ghep-cuoi-lo.md](begin/tai-lieu-ghep-cuoi-lo.md) | `repo.docCoupling` bật và `repo.docUpdateTiming` là `cuoi-lo` |
| Phát hiện treo, tạm dừng và chạy tiếp | [begin/phat-hien-treo-va-tam-dung.md](begin/phat-hien-treo-va-tam-dung.md) | có agent đang chạy, hoặc bạn bảo tạm dừng hay chạy tiếp |
| Chạy lại sau khi bị ngắt | [begin/chay-lai-sau-khi-bi-ngat.md](begin/chay-lai-sau-khi-bi-ngat.md) | chạy lại một lô đã bị ngắt |
| Số đo, mốc và thời gian chờ của lô | [begin/so-do-va-moc-lo.md](begin/so-do-va-moc-lo.md) | cần ghi chặng, lần trượt, khoảng chờ hay mốc của lô |
| Sự kiện, số đo của lượt, lỗi lặp và sổ sự kiện | [begin/su-kien-so-do-luot-va-so-su-kien.md](begin/su-kien-so-do-luot-va-so-su-kien.md) | ghi số đo của lượt, dấu lỗi lặp hay sổ sự kiện |
| Thời điểm lượt kiểm đầy đủ | [begin/thoi-diem-kiem-day-du.md](begin/thoi-diem-kiem-day-du.md) | hỏi việc kiểm kế tiếp hay làm một lượt kiểm đầy đủ |
| Nhánh chung của lô (bước 2) | [begin/nhanh-chung-cua-lo.md](begin/nhanh-chung-cua-lo.md) | tạo hay dùng lại nhánh lô, bản đồ hệ thống, hai câu hỏi một lần |
| Vòng điều phối (bước 3) | [begin/vong-dieu-phoi-chi-tiet.md](begin/vong-dieu-phoi-chi-tiet.md) | hỏi frontier, ticket bị giữ vì trùng vùng, nhận ticket |
| Lời giao việc do công cụ sinh | [begin/loi-giao-viec-do-cong-cu-sinh.md](begin/loi-giao-viec-do-cong-cu-sinh.md) | giao việc cho agent ở mọi dạng giao |
| Nộp ticket (bước 4) | [begin/nop-ticket-chi-tiet.md](begin/nop-ticket-chi-tiet.md) | xử lý kết quả của lệnh nộp ticket |
| Review, kiểm đầy đủ và mốc lô xanh (bước 5) | [begin/review-kiem-day-du-va-moc-lo-xanh.md](begin/review-kiem-day-du-va-moc-lo-xanh.md) | ghi đạt, review, lượt kiểm đầy đủ, mốc lô xanh, dọn nhánh |
| Sửa lại, ticket bị chặn và tổng kết (bước 6 đến 8) | [begin/sua-lai-va-tong-ket.md](begin/sua-lai-va-tong-ket.md) | ticket trượt, ticket bị chặn hoặc tổng kết lô |

Các tệp này nằm ngoài thư mục lệnh nên nền tảng không nhận chúng thành lệnh: việc tách không có lệnh mới nào, danh sách lệnh của bạn không đổi. Mọi hành vi của lệnh chạy lô còn nguyên; mỗi tệp là phần của chính lệnh đó và người điều phối làm đúng theo nó như theo lời chính. Bạn không cần đọc các tệp này để dùng gói. Bộ kiểm của gói soát cả chúng (liên kết nội bộ, nội dung cấm, phần đầu tệp nếu có).

## Chạy song song, mỗi ticket một worktree

Từ bản 0.7 mỗi ticket đang chạy có một worktree riêng, ngoài checkout chính của bạn và đặt cạnh thư mục lô, trên nhánh ticket cắt từ đầu nhánh lô lúc nhận. Các ticket không đụng vùng nhau chạy cùng lúc theo số chỗ `parallel`, nên thời gian lô gần bằng ticket dài nhất chứ không bằng tổng các ticket. Thư mục lô (worktree của nhánh lô) chỉ dùng để gộp, chạy lượt kiểm đầy đủ và review cả lô; không agent nào làm việc trong đó. Lý do bản 0.6.0 từng chạy cả lô trong một thư mục (dựng phụ thuộc cho từng worktree quá chậm) không còn: phụ thuộc của mỗi worktree nay là liên kết do một lệnh riêng dựng.

- **Dựng thư mục lô và phụ thuộc.** Thư mục lô là worktree của nhánh lô (`<thư-mục-cha>/<tên-repo>-worktrees/<f>/lo`), phần git do `/ticket-flow:begin` làm. Phần phụ thuộc do `tf-lo dung-thu-muc-lo` lo: với mỗi đường dẫn trong `depDirs` (mặc định `node_modules`, thêm thư mục lồng của dịch vụ con nếu repo khai) nó tạo một liên kết tuyệt đối tới bản ở checkout chính, tạo thư mục cha nếu thiếu. Chạy lặp không đổi gì: liên kết đã đúng đích thì giữ và báo đã sẵn sàng. Công cụ không xoá, không ghi đè, không cài gói, không gọi mạng; liên kết sai đích, liên kết vòng, thư mục hay tệp thật ở chỗ cần liên kết, hay checkout chính thiếu thư mục phụ thuộc thì báo lỗi nêu đường dẫn và thoát 1 (lô dừng, bạn sửa chỗ đó rồi chạy lại); đường dẫn khai thoát ra ngoài repo thì thoát 2.
- **Nhận ticket bằng một lệnh.** `tf-lo nhan-ticket <lô> --ticket <NN> --checkout-chinh <gốc> --thu-muc-lo <thư-mục-lô>` kiểm sự kiện của ticket với code ở đầu nhánh lô, tạo worktree `<thư-mục-cha>/<tên-repo>-worktrees/<f>/<NN>` và nhánh `ticket/<f>/<NN>` (hoặc nhận lại cái đã có, không tạo thêm), dựng phụ thuộc, ghi `dang-chay`, mở chặng thực hiện và in lời giao việc. Ticket lệch code thì không tạo gì, ghi `can-nguoi` kèm dòng lệch và thoát 3. Số ticket chạy cùng lúc tối đa `parallel`; ticket đụng vùng với ticket đang chạy được giữ lại, và khoá `held` của `tf-lo frontier --json` nói nó trùng với ticket nào.
- **Nộp ticket bằng một lệnh.** `tf-lo nop-ticket <lô> --ticket <NN> --checkout-chinh <gốc> --thu-muc-lo <thư-mục-lô>` đóng chặng đang mở, kiểm nhánh ticket có commit mới và worktree của ticket sạch, rồi gộp vào nhánh lô: tua nhanh khi được, nhánh lô đã đi tiếp thì gộp thường (có commit gộp). Bốn kết quả, mỗi kết quả một mã thoát: `da-gop`, `thieu-commit`, `con-thay-doi`, `xung-dot` (và `hook` khi hook của repo chặn lúc gộp); các kết quả không phải `da-gop` tự ghi lần trượt đúng loại.
- **Tham số cũ đã bỏ.** Tham số `--song-song` của `tf-lo frontier` và `--chay-song-song` của `giao-viec` bị báo đã bỏ (thoát 2): số chỗ lấy từ `parallel` của cấu hình.
- **Xung đột.** Công cụ huỷ gộp và ghi một lần trượt `xung-dot`; người điều phối đưa nhánh lô vào nhánh ticket trong worktree của ticket rồi giao lại agent của ticket đó giải quyết.
- **Ticket hỏng.** Worktree và nhánh của nó được giữ để bạn xem; việc chưa commit nằm nguyên trong worktree riêng, không lẫn vào nhánh lô.
- **Dọn.** Worktree và nhánh của ticket chỉ dọn khi ticket đã gộp và lượt kiểm đầy đủ phủ nó xanh. Thư mục lô dọn ở cuối lô bằng `git worktree remove` (không `--force`; git từ chối vì cây không sạch thì thư mục được giữ và lệnh nói lý do). Còn ticket hỏng, bị chặn hay cần người thì giữ thư mục lô và nhánh của chúng; nhánh lô luôn giữ.
- **Tên và đường dẫn do bạn viết** (tên tính năng, số ticket, nhánh) được kiểm theo mẫu ký tự cho phép trước khi dùng, mọi lệnh git của công cụ truyền tham số dạng danh sách (không ghép chuỗi qua shell), và worktree của ticket phải nằm trong thư mục worktree của repo.
- **Checkout chính** không bị đổi nhánh hay sửa tệp trong lúc lô chạy, ngoài tệp ticket, tệp số đo, báo cáo thử, bản đồ cập nhật và sổ sự kiện.
- **Chạy lại sau khi bị ngắt** đọc trạng thái git của các worktree ticket dở (nhiều ticket dở cùng lúc được); chi tiết ở [tệp tình huống chạy lại sau khi bị ngắt](begin/chay-lai-sau-khi-bi-ngat.md).
- **Lô của bản 0.6.0** (nhánh ticket đứng trong thư mục lô) vẫn kiểm, tổng hợp, xem kết quả và chạy lại được; các lệnh rời `dung-thu-muc-lo`, `giao-viec`, `mo-chang` vẫn giữ để chạy lại lô cũ và xử lý ca lệch.

## Sổ sự kiện của repo và kiểm sự kiện trước khi giao

Hai việc để agent không phải dò lại điều đã biết và để ticket lệch code bị bắt trước khi giao.

**Kiểm sự kiện.** Mục `## Sự kiện đã kiểm` của ticket ghi mỗi sự kiện theo tệp và tên ký hiệu (hàm, thành phần, hằng, khoá), không ghi số dòng (số dòng lệch ngay khi code đổi vài dòng). Mỗi dòng đúng dạng: `` - `tệp`: `ký hiệu`, `ký hiệu` ``. Trước khi giao agent thực hiện, người điều phối chạy `tf-lo kiem-su-kien <tệp-ticket> --repo <thư-mục-lô>` (gốc đối chiếu là thư mục lô vì đó là đầu nhánh lô mới nhất): tệp phải có và chứa mỗi ký hiệu như một từ trọn. Mọi ký hiệu có thì thoát 0; có lệch thì in từng dòng lệch (tệp không có, ký hiệu không thấy) và thoát khác 0, ticket bị dừng như ticket sai (ghi `can-nguoi` kèm lý do). Ticket thiếu mục hay mục không có dòng đọc được cũng thoát khác 0 kèm lời báo; ticket loại `tài liệu` thì báo không cần kiểm và thoát 0. Đường dẫn tuyệt đối hay thoát ra ngoài gốc repo (kể cả qua liên kết) không được đọc và bị báo lệch.

**Sổ sự kiện.** Mỗi repo có một sổ ngắn các điều agent phải tự dò (lệnh đúng của repo, bẫy, mẫu lặp lại mà ticket không nói). Báo cáo của agent thực hiện có mục `Điều đã phải tự dò`; sau khi ticket xong (đạt hay hỏng) người điều phối đưa từng điều vào sổ:

- `tf-lo su-kien-them <lô> --ticket <f>/<NN> --su-kien "<nội dung>"`: nội dung một dòng, tối đa 200 ký tự, không rỗng. Sự kiện mới ở trạng thái chờ xác nhận; thêm lại cùng nội dung (không phân biệt hoa thường và khoảng trắng thừa) từ ticket khác là một lần xác nhận, một ticket chỉ tính một lần, và đủ hai ticket khác nhau thì thành đã xác nhận. Sự kiện rỗng, nhiều dòng, quá dài, ticket sai dạng, sự kiện đã gỡ hay sổ hỏng định dạng thì thoát 2 và không ghi gì (sổ hỏng không bị ghi đè).
- `tf-lo su-kien-go <lô> --ticket <f>/<NN> --su-kien "<sự kiện>" --ly-do "<lý do>"`: khi báo cáo nói một sự kiện đã nạp là sai. Trạng thái thành đã gỡ kèm ticket và lý do; dòng vẫn còn trong sổ.
- `tf-lo su-kien-xem <lô>`: chỉ đọc, in sự kiện theo trạng thái (`--trang-thai`), hoặc những sự kiện một lô đã thêm, làm đủ xác nhận, xác nhận thêm hay gỡ (`--lo`, `--vai-tro`). `/ticket-flow:review` dùng nó để liệt kê điều gói mới học trong lô.

Chỉ sự kiện đã được hai ticket xác nhận mới vào lời giao việc của các ticket sau (dạng thực hiện và sửa lại), nên một lần nhầm của một agent không lan ra cả lô. Sổ là tệp chữ đọc được tên `su-kien-cua-repo.md`, nằm ở `<workDir>/<tính-năng>/su-kien-cua-repo.md` cạnh thư mục `issues`; bạn tự xem, sửa hay xoá. Hiện mỗi thư mục tính năng có một sổ riêng; muốn lô của tính năng khác hưởng điều đã học thì sao chép tệp sổ sang.

## Phát hiện kẹt

Agent gặp cùng một lỗi hook hay test nhiều lần, hay gửi lặp cùng một báo cáo, thì người điều phối biết ngay thay vì đọc lại nhật ký. Mỗi khi agent báo lỗi hook hay lỗi test (kể cả gộp bị hook chặn), người điều phối chép đoạn đầu ra lỗi vào `tf-lo phat-hien-ket <lô> --ticket <NN> --dau "<đoạn lỗi>"`. Công cụ chuẩn hoá dấu (bỏ số, đường dẫn tuyệt đối và đường dẫn tạm, dấu thời gian, khoảng trắng thừa; chỉ giữ 200 ký tự đầu) nên cùng một lỗi in khác vài con số vẫn là một dấu, đếm theo ticket và lưu trong `so-do-lo.json`, nên chạy lại sau khi bị ngắt vẫn đếm đúng. Nó trả lời đúng một trong ba:

- `tiep-tuc`: dấu gặp lần 1 hay 2, không làm gì thêm.
- `nhac`: dấu gặp lần thứ ba. Công cụ in kèm câu nhắc mẫu cố định; người điều phối gửi nguyên văn cho chính agent đó, agent vẫn chạy tiếp.
- `danh-dau`: dấu còn gặp lại sau khi đã nhắc. Người điều phối ghi ticket cần người xem kèm lý do là dấu lỗi lặp (`tf-lo ghi` với `--trang-thai can-nguoi`); công cụ không tự đổi trạng thái ticket, và agent vẫn chạy tiếp.

Agent gửi lặp cùng một báo cáo được tính như một dấu riêng: chạy lệnh với `--dang bao-cao` và nội dung báo cáo; lần thứ hai cùng nội dung công cụ trả `nhac` (nhắc dừng gửi), gặp lại sau đó thì `danh-dau`. **Không bao giờ tự dừng agent.** Công cụ không có câu trả lời dừng agent, người điều phối cũng không dừng hay thay agent vì lỗi lặp; quyết định dừng luôn là của bạn. Số lần nhắc và lần đánh dấu hiện trong mục kết quả của ticket (khi lớn hơn 0), trong `tf-lo giay-chang` và trong phần tổng hợp của `/ticket-flow:review`, nên bạn biết ticket nào từng kẹt.

## Số đo của lượt agent

Mỗi ticket có thêm bốn số đo để biết thời gian đi đâu mà không phải đào nhật ký phiên: số lần commit, tổng thời gian hook (giây), số lượt gọi công cụ và số token (gồm cả phần đọc lại từ bộ nhớ đệm). Mỗi lần agent thực hiện, sửa lại hay review trả về, người điều phối gọi `tf-lo ghi-luot <lô> --ticket <NN>` đúng một lần cho mỗi lượt (không gọi lại khi agent gửi lặp báo cáo: lệnh cộng dồn các lần gọi như các lượt) với bốn tuỳ chọn, mỗi tuỳ chọn là số nguyên không âm:

| Tuỳ chọn | Lấy từ đâu |
|---|---|
| `--goi-cong-cu` | số lượt gọi công cụ trong phần thống kê mà công cụ gọi agent con trả về khi agent xong |
| `--token` | số token trong cùng phần thống kê |
| `--commit` | số lần commit của lượt, trong báo cáo của agent (lượt review không có) |
| `--giay-hook` | tổng thời gian các lần commit (giây), trong báo cáo của agent (lượt review không có) |

Số nào thống kê hay báo cáo không có thì bỏ tuỳ chọn đó: không điền 0 và không ước lượng. Công cụ từ chối số âm, số thập phân hay không phải số (nêu tên tham số), và gọi không kèm số nào. Ticket sửa lại nhiều lượt cộng dồn qua các lượt; `tf-lo ghi` tự lấy tổng vào mục kết quả (dòng `Số đo lượt agent`). Ticket không có lần ghi nào của một số thì số đó là "chưa có", không phải 0.

Phần tổng hợp của lô (`tf-lo tong-hop`, khoá `turns` với `toolCalls`, `tokens`, `commits` và `hookSeconds`) in trung vị và tổng của từng số trên các ticket có số, kèm số ticket có số; `/ticket-flow:review` in thêm bảng bốn số của từng ticket. Lô cũ không có bốn số này vẫn tổng hợp được và hiện "chưa có", nên bạn so được lô mới với bốn lô chạy bằng bản 0.5.0.

## Năm trường cấu hình mới

Bản 0.7.0 thêm vào `.claude/ticket-flow.json` (hàng tương ứng trong bảng ở mục 1; cấu hình cũ thiếu chúng vẫn hợp lệ và nhận mặc định, giá trị sai bị từ chối kèm tên trường):

- `batchTargetSeconds` (mặc định 600): đích thời gian của cả lô, giây. Chỉ để soi.
- `batchReviewThreshold` (mặc định 3): ngưỡng chọn giữa review cả lô và review từng ticket (mục "Hai cách review").
- `parallel` (mặc định 1): số ticket chạy cùng lúc (mục "Chạy song song, mỗi ticket một worktree"). Trường này được đưa lại sau khi bản 0.6.0 bỏ nó.
- `heavySlots` (mặc định 1): số lệnh nặng chạy cùng lúc của cả máy qua hàng đợi (mục "Hàng đợi lệnh nặng toàn máy"); tách khỏi `parallel`.
- `repo.lightCommitGate` (mặc định `false`): repo có cổng commit nhẹ trên nhánh ticket (mục "Cổng commit nhẹ ở repo đích").

`/ticket-flow:setup` hỏi từng trường, kèm gợi ý đặt `parallel` khoảng một phần ba số nhân của máy. Thời điểm lượt kiểm đầy đủ (`fullCheckTiming`) cũng được hỏi (từ bản 0.8 nó có tác dụng trở lại).

## Cổng commit nhẹ ở repo đích

Mỗi ticket commit đúng một lần cho mỗi lượt làm, nhưng hook của repo đích thường chạy lint, typecheck và toàn bộ test ở mỗi commit, và việc đó chiếm một phần lớn thời gian làm của lô. Cách giảm: đặt cổng commit nhẹ trên nhánh ticket, còn cổng đầy đủ giữ cho nhánh lô và nhánh đích, rồi khai `repo.lightCommitGate` là `true`. Khi đó lời giao việc dặn: hook không chạy test và typecheck trên nhánh ticket, agent tự chạy test liên quan và typecheck đúng một lần trước commit. Khi `false` thì lời dặn như trước.

Cách đặt (việc của bạn ở repo đích; gói không sửa hook của repo đích và không bỏ qua hook):

1. Trong hook commit, đọc tên nhánh hiện tại bằng `git rev-parse --abbrev-ref HEAD`.
2. Tên khớp mẫu `ticket/*` (dạng `ticket/<tính-năng>/<NN>`) thì hook chỉ chạy phần nhẹ (định dạng, lint tệp đã sửa, các kiểm nhanh) và bỏ qua test và typecheck.
3. Nhánh khác (nhánh lô, nhánh đích) giữ cổng đầy đủ như cũ.
4. Đặt `repo.lightCommitGate` là `true` (chạy lại `/ticket-flow:setup`, hoặc `--set repo.lightCommitGate=true`).

Kiểm khi nộp và lượt kiểm đầy đủ sau gộp bù lại phần test và typecheck không chạy ở hook của nhánh ticket; repo khai cổng nhẹ thì lời giao việc còn dặn agent chạy test kê trong vùng ảnh hưởng và lint trên các tệp đã sửa trước commit.

## Giữ mục tiêu và context sạch (bản 0.9.0)

Bản 0.9.0 giải hai vấn đề của bản trước: lô đi lệch khỏi việc ban đầu, và phiên điều phối đầy context.

**Thẻ mục tiêu và khoá.** Cuối grill, `/ticket-flow:start` ghi thẻ `muc-tieu.md` vào thư mục cha của thư mục lô (cùng chỗ với spec), gồm bốn mục: "Vấn đề cần giải quyết", "Làm gì" (các dòng mục tiêu `- M1: …`, `- M2: …`), "Kết quả mong muốn" và "Ngoài phạm vi". Bạn duyệt thẻ trước khi viết spec; lệnh ghi nhận duyệt là `tf-lo duyet-muc-tieu <tệp thẻ>`, lưu dấu vân tay của thẻ vào `muc-tieu.duyet.json`. Từ lúc duyệt thẻ bị khoá: `tf-lo kiem` báo lỗi khi thẻ chưa từng duyệt hoặc đã đổi sau khi duyệt, và hết lỗi khi bạn duyệt lại. Lô đi đường nhanh (không có spec) vẫn có thẻ.

**Dòng phục vụ.** Mỗi ticket khai `**Phục vụ:** M1, M2`; lô có thẻ thì ticket thiếu dòng này hay trỏ tới mã không có trong thẻ là lỗi lô, lô không có thẻ chỉ bị một cảnh báo. Ticket sửa cũng phải khai dòng này. Số ticket vượt `maxTickets` bị cảnh báo, và skill chia ticket dừng hỏi bạn (tách lô hay giữ) trước khi trình danh sách.

**Việc ngoài mục tiêu.** Việc đáng làm mà không phục vụ dòng mục tiêu nào được ghi bằng `tf-lo ghi-ngoai-muc-tieu` (nguồn, số ticket liên quan, mô tả một dòng) vào `ngoai-muc-tieu.md` trong thư mục lô; nó không tự thành ticket. Lỗi do chính lô gây ra vẫn được sửa trong lô. `/ticket-flow:review` in danh sách này như ứng viên cho lô sau.

**Lời giao và báo cáo ra tệp.** `tf-lo nhan-ticket` và các lệnh giao việc với `--ra-tep` ghi lời giao vào `loi-giao/` trong thư mục lô và chỉ in đường dẫn kèm bốn dòng tóm tắt; lời giao mang thẻ mục tiêu và đường dẫn đầy đủ của công cụ. Agent ghi báo cáo đầy đủ vào `bao-cao/` và trả tối đa 10 dòng; `tf-lo nhan-bao-cao` in tóm tắt lần đầu và bỏ qua báo cáo gửi lặp.

**Log lượt kiểm.** Lượt kiểm đầy đủ chạy qua `tf-lo xep-hang --nhat-ky <tệp>`: toàn bộ đầu ra vào tệp log, lượt xanh in đúng một dòng, lượt đỏ in tối đa 20 dòng cuối kèm đường dẫn log.

**Mốc nghỉ sạch.** Khi số ticket đạt chạm bội số của `cleanBreakEvery`, `tf-lo kiem-ke-tiep` trả thêm tín hiệu nghỉ. Chế độ `nhac` (mặc định): người điều phối in một dòng nhắc rồi chạy tiếp. Chế độ `dung`: chờ các agent đang chạy xong, không giao thêm, in hướng dẫn xoá context rồi gọi lại lệnh chạy lô; lô chạy tiếp đúng chỗ, kể cả thẻ mục tiêu và các ràng buộc viết ticket (`tf-lo rang-buoc-viet-ticket`).

**Số đo ký tự.** Công cụ cộng số ký tự mọi lệnh con đã in cho phiên chính, theo từng phiên (`tf-lo tong-hop` trả `charSessions`: tổng ký tự, số ticket đạt, trung bình làm tròn xuống). Số này không gồm báo cáo của agent và lời lệnh, chỉ dùng để so giữa các lô.

## Kiểm nặng một lần mỗi lô (bản 0.10.0)

Bản 0.10.0 giải một vấn đề: lô chậm vì lệnh nặng chạy quá nhiều lần. Mục tiêu là lệnh test đầy đủ chạy đúng một lần cho cả lô (hai lần nếu lượt kiểm cuối đỏ một lần), mà độ chính xác không giảm.

**Vì sao hook nặng làm lô chậm.** Hook commit của repo đích thường chạy lint, typecheck và cả bộ test ở mỗi commit. Mỗi ticket commit 3 đến 9 lần vì bị hook chặn rồi commit lại, nên một lô 4 ticket với 20 lần commit có thể chạy cả bộ tới 20 lần, cộng một lượt kiểm cuối. Ở ba lô đã đo, phần hook chiếm từ vài chục phút mỗi lô, hơn hẳn thời gian dò code (khoảng 4 phút) và bước gộp (0 giây).

**Bật cổng commit nhẹ bằng lệnh thiết lập.** `/ticket-flow:setup` dò hook commit của repo rồi chạy `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" cong-nhe` ở chế độ xem (không ghi gì). Lệnh in bản sửa: tệp hook, từng dòng sẽ đổi (trước và sau) và lệnh nặng tương ứng. Nhánh dạng `ticket/*` bỏ qua lint, typecheck và lệnh test; mọi phần kiểm nhẹ của hook (ghép tài liệu, quét bí mật) giữ nguyên; nhánh lô và nhánh đích chạy đủ như cũ. Bạn duyệt bản sửa; chỉ khi bạn đồng ý, lệnh thiết lập mới chạy `cong-nhe --ghi` để ghi vào tệp hook (chưa commit, tệp hook là tệp của repo, bạn tự commit) và đặt `repo.lightCommitGate` là `true`. Không được duyệt thì không sửa hook và không đặt cờ. Muốn trả hook về như cũ thì chạy `cong-nhe --go`. Gói không sửa hook khi chưa được duyệt, và lệnh chạy lô (`/ticket-flow:begin`) không bao giờ sửa hay bỏ qua hook.

**Các ca công cụ từ chối ghi.** Lệnh `cong-nhe --ghi` từ chối (thoát 3, không ghi gì) khi: không có lệnh nặng nào để bọc; tệp hook là cấu hình của công cụ quản hook khác (lefthook, pre-commit framework); lệnh nặng nằm trên dòng mở cấu trúc nhiều dòng hoặc dòng nối bằng dấu gạch chéo ngược, không bọc được từng dòng; hay không tìm thấy dòng câu lệnh đơn gọi đúng lệnh nặng. Hook sau khi sửa mà hỏng cú pháp shell thì công cụ ghi lại nội dung cũ (thoát 2). Ca từ chối thì sửa hook bằng tay theo cùng ý: trong hook đọc tên nhánh bằng `git rev-parse --abbrev-ref HEAD`, nhánh khớp `ticket/*` thì bỏ qua các lệnh nặng, rồi đặt `repo.lightCommitGate` (mục "Cổng commit nhẹ ở repo đích").

**Luật lệnh bù cuối lô.** Khi cổng nhẹ bật, phần hook đã bỏ được bù đúng một lần mỗi lô: lượt kiểm đầy đủ cuối lô phải gồm mọi lệnh hook bỏ qua trên nhánh ticket (lấy từ `repo.hookChecks`). Thiếu lệnh nào trong `fullCheckCommands` thì `tf-lo kiem` báo lỗi `thieu-lenh-bu` nêu đúng lệnh thiếu, trước khi lô chạy. Ví dụ: hook bỏ qua `npm run lint`, `npm run typecheck`, `npm test` mà lượt kiểm chỉ khai `npm test` thì báo thiếu hai lệnh đầu và lô không chạy.

**Bộ test tích luỹ ở cổng nộp.** Phần test của kiểm khi nộp chạy lệnh test theo tệp (`submitTestCommand`) với tệp test của ticket đang nộp (kế hoạch và các dòng "phải giữ" của vùng ảnh hưởng), rồi thêm tệp test của mọi ticket đã gộp trước đó trong lô, bỏ trùng. Lô 4 ticket, mỗi ticket 2 tệp riêng: ticket 1 chạy 2 tệp, ticket 2 chạy 4, ticket 3 chạy 6, ticket 4 chạy 8. Đỏ thì chính agent của ticket đang nộp sửa. Lệnh test theo tệp trống thì cổng nộp không chạy được test nào và nói rõ như vậy. Giới hạn đã biết: bộ tích luỹ chỉ bắt được lỗi khi nhánh ticket đang nộp đã chứa thay đổi của ticket trước (nhánh cắt sau khi ticket đó gộp); phần còn lại do lượt kiểm đầy đủ sau gộp bắt.

**Agent không chạy lệnh nặng.** Agent thực hiện chỉ chạy các tệp test của ticket bằng lệnh test theo tệp và typecheck tối đa một lần; agent review không chạy lint, typecheck hay cả bộ test. Lời giao do công cụ sinh nêu sẵn lệnh cho từng agent.

**Đọc khối số đo lệnh nặng.** Tổng kết lô (`tf-lo tong-hop`, khoá `heavy`) nêu số lần lệnh nặng đã chạy theo nguồn: `hookCommits` (commit đi qua hook nặng; 0 khi cổng nhẹ bật), `agentTestRuns` và `agentTypecheckRuns` (agent tự chạy), `fullChecks` (lượt kiểm đầy đủ), cùng `hookSeconds` (tổng giây hook) và `hookRate` (phần của nó trong thời gian thực hiện). Số nào là `null` là chưa có, không phải 0. Ngưỡng gợi ý: khi tổng giây hook của lô gần nhất từ 20% tổng giây thực hiện trở lên (tính cả đúng 20%) mà cổng nhẹ chưa bật thì công cụ gợi ý bật. Ví dụ: 1.151 trên 5.582 giây (20,6%) và 1.000 trên 5.000 giây (đúng 20%) thì gợi ý; 900 trên 5.000 giây (18%) thì không.

**Cảnh báo đầu lô.** Khi cổng nhẹ chưa bật mà hook nặng, lệnh chạy lô in một dòng "Cảnh báo hook nặng" ở đầu lô, kèm số đo hook của lô gần nhất nếu có, và lời giao dặn agent gom mọi thay đổi (kể cả tài liệu ghép ticket đã kê) rồi commit một lần mỗi lượt.

## Một làn (bản chạy thử)

`/ticket-flow:lan <mô tả việc>` là cách chạy thử một chức năng bằng một agent trong một worktree, thay cho ba cổng duyệt của đường start, to-spec, to-tickets. Nó nằm cạnh `/ticket-flow:begin`; ba lệnh còn lại không đổi hành vi.

**Khi nào dùng.** Việc từ 1 đến 5 mốc (1 mốc là việc nhỏ, 2 đến 5 mốc là việc vừa). Việc trên 5 mốc bị công cụ từ chối và lệnh đề nghị tách đôi. Việc lớn có phần độc lập vẫn dùng `/ticket-flow:begin`.

**Sáu bước.**

1. Phiên chính đọc cấu hình và code liên quan, soạn trang `mot-lan.md` trong thư mục tính năng (vấn đề, kết quả mong muốn, ví dụ đã chốt, quyết định đã chốt, ngoài phạm vi, các mốc; mỗi mốc có test chứng minh và cờ nhạy cảm), chỉ hỏi điều thật sự là quyết định, gộp một lượt. Quy tắc có đơn vị hay mốc phải kèm ví dụ số.
2. Bạn đồng ý rõ ràng trên trang, rồi lệnh mới chạy `duyet` (bắt đầu tính giờ). Sửa trang sau khi duyệt thì phải duyệt lại.
3. Lệnh chạy `nhan` (mở nhánh và worktree của làn, ghi hai tệp lời giao) và giao `ticket-flow:lane-implementer` chạy nền.
4. Phiên chính chạy `cho` ở nền. Mỗi mốc xong thì `ticket-flow:lane-reviewer` đọc phần thay đổi của mốc đó (cùng một reviewer suốt làn); mốc nhạy cảm phải được review xong rồi agent mới làm mốc sau. Agent hỏi thì câu hỏi tới bạn, thời gian chờ không tính vào đích. Chạm đích mà chưa xong thì bạn được báo một lần phần xong, phần còn lại và lý do.
5. Xong hết mốc, `kiem-day-du` và kết luận cuối của reviewer chạy cùng lúc. Có lỗi thì gom hết gửi chính agent thực hiện một lần, rồi kiểm lại và review phần sửa.
6. `xong` thoát 0 thì lệnh báo hoàn thành: việc đã làm, cách tự mở xem, số phút so với đích, điều chưa kiểm được.

**Đích thời gian.** Việc nhỏ 8 phút, việc vừa 20 phút (đổi được theo cấu hình; repo có hook nặng có thể đặt 12 và 25 phút), tính từ lúc duyệt trừ thời gian chờ bạn. Bằng đúng đích là đạt: việc vừa duyệt 9:00, xong 9:20 là đạt, 9:21 là trượt.

**Đây là bản chạy thử.** Bản này chưa có vòng tự thử cuối lô như `/ticket-flow:begin`: bạn tự mở xem kết quả. Gói chưa đổi cách mặc định; chỉ đổi khi bản thử thắng (ít nhất 2 trong 3 việc đạt đích và không có lỗi nghiêm trọng lọt qua review). Phiên bị ngắt thì chạy lại lệnh với thư mục tính năng và đi tiếp theo `xem`. Phiên chính không viết code, không gộp, không push, không deploy, không đụng nhánh đích.

**Hai agent của làn.** `ticket-flow:lane-implementer` (Sonnet 5.5, mức medium) làm lần lượt các mốc, mỗi mốc một commit kèm test liên quan, gọi `xong-moc` sau mỗi mốc, không chạy lint, typecheck hay cả bộ test, cập nhật tài liệu một lần ở mốc cuối (trừ khi luật của repo bắt đi cùng commit) và báo cáo cuối tối đa 10 dòng. `ticket-flow:lane-reviewer` (Sonnet 5.5, mức high) chỉ đọc, ghi kết luận bằng `ghi-review`, chỉ trượt vì lỗi thật có tình huống cụ thể. Hai agent này riêng với hai agent của `/ticket-flow:begin`, vì hai agent đó chỉ nhận một ticket và bắt buộc báo cáo dài.

## Chuyển từ 0.9.0

Bản 0.10.0 không có trường cấu hình mới. Repo đã có cấu hình chạy như cũ cho tới khi chủ dự án bật cổng nhẹ: hook không bị đụng, `repo.lightCommitGate` vẫn `false`, và lệnh kiểm chỉ thêm cảnh báo đầu lô khi hook nặng. Muốn bật cổng nhẹ thì chạy lại `/ticket-flow:setup`, duyệt bản sửa hook, và bảo đảm lượt kiểm đầy đủ khai đủ lệnh trong `repo.hookChecks`. Cập nhật gói bằng `/plugin marketplace update ticket-flow`, rồi `/reload-plugins` hoặc mở phiên mới.

## Chuyển từ 0.8.0

Bản 0.9.0 không đòi sửa tay gì ở repo đích trước khi chạy; ba điểm chuyển dưới đây đều có đường lui.

1. **Lô đang dở không có thẻ vẫn chạy tiếp.** `tf-lo kiem` chỉ cảnh báo một lần cho cả lô (không thẻ thì không ticket nào bị đòi dòng `Phục vụ`), không chặn lô.
2. **Ba trường cấu hình mới đều có mặc định:** `maxTickets` (số ticket tối đa của một lô, mặc định 8), `cleanBreakEvery` (số ticket đạt giữa hai mốc nghỉ sạch, mặc định 5) và `cleanBreakMode` (`nhac` hoặc `dung`, mặc định `nhac`). Cấu hình cũ thiếu chúng vẫn hợp lệ; chạy lại `/ticket-flow:setup` để được hỏi từng trường, giá trị cũ của các trường đã có được giữ.
3. **Thêm thẻ cho lô đang dở, nếu muốn:** viết `muc-tieu.md` cạnh thư mục ticket với bốn mục (mục "Làm gì" có các dòng `- M1: …`), chạy `tf-lo duyet-muc-tieu <tệp thẻ>`, rồi thêm dòng `**Phục vụ:** M1` vào từng ticket. Từ lúc có thẻ, ticket thiếu dòng đó là lỗi lô, và `/ticket-flow:review` có mục "Đối chiếu mục tiêu" cho lô.

Việc nên làm: cập nhật gói (`/plugin marketplace update ticket-flow`, rồi `/reload-plugins` hoặc mở phiên mới), rồi chạy một lô thật và đọc ba mục mới của `/ticket-flow:review`.

## Chuyển từ 0.7.0

Bản 0.8.0 không đòi sửa tay gì ở repo đích trước khi chạy: bốn điểm chuyển dưới đây đều có đường lui, và lô đang dở vẫn chạy tiếp.

1. **Lô đang dở vẫn chạy tiếp.** Ticket của lô cũ thiếu ba mục mới (`## Kế hoạch thực hiện`, `## Vùng ảnh hưởng`, `## Mẫu thật đã xem`) chỉ bị `tf-lo kiem` cảnh báo, không bị chặn, và bước kiểm kế hoạch lúc nhận bỏ qua chúng. Ticket khai "sinh từ vòng thử" vẫn đọc được và được tính là nguồn vòng thử trong số đo làm lại. Lô cũ không có dòng nguồn sửa vẫn tổng hợp được.
2. **Ba trường cấu hình mới mặc định trống:** `submitTestCommand` (trống), `submitLintCommand` (trống) và `generatedFilePatterns` (`[]`). Trống nghĩa là không kiểm khi nộp và không trả tệp máy sinh về như cũ; cấu hình cũ thiếu ba trường vẫn hợp lệ. Chạy lại `/ticket-flow:setup` để được hỏi từng trường (dò được thì lệnh đề xuất, không chắc thì để trống).
3. **Mặc định mục tiêu thời gian ticket đổi từ 600 xuống 180 giây, và nay gồm cả review.** Cấu hình đã ghi `ticketTargetSeconds` giữ giá trị cũ; muốn đích mới thì chạy lại `/ticket-flow:setup` hoặc sửa tay. Đích chỉ để đo và báo, không ticket nào bị dừng vì vượt (mục "Số đo làm lại và đích 180 giây").
4. **Trường thời điểm kiểm đầy đủ có tác dụng trở lại.** `fullCheckTiming` là `moi-dot` (kiểm sau mỗi lần gộp) hoặc `cuoi-lo` (một lần khi mọi ticket đã gộp). Giá trị mặc định là `moi-dot`; repo muốn giữ một lượt cuối lô như bản 0.7.0 thì đặt `cuoi-lo` (`--set fullCheckTiming=cuoi-lo`).

Việc nên làm: cập nhật gói (`/plugin marketplace update ticket-flow`, rồi `/reload-plugins` hoặc mở phiên mới), chạy lại `/ticket-flow:setup` một lần, rồi viết ticket mới theo mục "Ba mục mới của ticket và nguồn sửa". Bản này còn sửa ba lỗi vặt của công cụ: lệnh in lời giao việc không ghi gì ra đầu ra chuẩn khi thoát khác 0 và nhận lý do trượt bắt đầu bằng dấu gạch ngang; lệnh nộp ticket trả tệp máy sinh (khớp `generatedFilePatterns`) về như cũ; lệnh dựng thư mục lô nêu cách xử lý khi gặp thư mục phụ thuộc thật. Chạy một lô thật rồi đọc hai số đo của mục "Gói không hứa không lỗi".

## Chuyển từ 0.6.0 lên 0.7.0

Lô đang chạy dở bằng bản 0.6.0 phải chạy xong trước khi nâng bản (lô cũ vẫn kiểm, tổng hợp, xem kết quả và chạy lại được, mục "Chạy song song, mỗi ticket một worktree"). Các bước chuyển:

1. Cập nhật gói (`/plugin marketplace update ticket-flow`, rồi `/reload-plugins` hoặc mở phiên mới) để có bản 0.7.0.
2. Chạy lại `/ticket-flow:setup` một lần: lệnh hỏi năm trường mới (mục "Năm trường cấu hình mới"); bạn duyệt từng giá trị. Cấu hình cũ vẫn hợp lệ; `fullCheckTiming` còn ghi thì giữ nguyên (bản 0.7.0 bỏ qua nó, từ bản 0.8 nó có tác dụng trở lại, mục "Chuyển từ 0.7.0").
3. Đặt cổng commit nhẹ ở repo đích và khai `repo.lightCommitGate` (mục "Cổng commit nhẹ ở repo đích").
4. Khi viết ticket mới: chia theo chức năng, việc chỉ chạm một vùng đi đường nhanh (mục 2); ticket loại `logic` thêm mục `## Ví dụ đã chốt`; repo bật ghép tài liệu thì ticket có mục `## Tài liệu ghép phải sửa`.
5. Chạy một lô thật (cỡ hai chức năng) bằng `/ticket-flow:begin <thư mục lô>` rồi `/ticket-flow:review <thư mục lô>`: so thời gian lô với `batchTargetSeconds` và với mốc 7365 giây của lô cũ.

## Nâng cấp lên 0.6.0

Bản 0.6.0 thêm ba trường cấu hình (`depDirs`, `typecheckCommand`, `fullCheckCommands`) và đổi hai mặc định (`ticketTargetSeconds` và `maxCriteria` thành 3; mục tiêu thời gian của ticket đổi tiếp ở bản 0.8, mục "Chuyển từ 0.7.0"). Cách chạy lô của bản 0.6.0 đã đổi ở bản 0.7.0 (mục "Chuyển từ 0.6.0 lên 0.7.0"). Lô đang chạy dở bằng bản cũ phải chạy xong trước khi nâng bản. Gói không sửa hook hay cấu hình của repo đích thay bạn; năm việc dưới đây làm ở repo đích, theo thứ tự:

1. **Làm nhẹ hook commit.** Hook commit của repo đích thường gọi một cổng kiểm chạy lint, typecheck và toàn bộ test: khoảng 190 giây mỗi commit, mỗi ticket 1 đến 6 lần. Bỏ phần chạy lệnh của cổng kiểm bằng cách đặt danh sách lệnh của cổng kiểm thành rỗng trong cấu hình của chính cổng đó; hook chỉ còn các kiểm nhanh (bí mật, tài liệu, mojibake). Gói giữ luật không bỏ qua hook: kiểm nhanh của hook vẫn chạy ở mọi commit, và gói không sửa hook.
2. **Khai lại lệnh kiểm của hook.** Hook không còn chạy lệnh nào thì đặt `repo.hookChecks` là `[]` (chạy lại `/ticket-flow:setup` để duyệt).
3. **Khai lệnh typecheck.** Đặt `typecheckCommand` (vd `npm run typecheck`); agent thực hiện chạy nó đúng một lần ngay trước commit. Trống thì bỏ bước này.
4. **Khai lệnh của lượt kiểm đầy đủ.** Đặt `fullCheckCommands` là lint, typecheck, test (vd `["npm run lint","npm run typecheck","npm test"]`). Lượt kiểm đầy đủ phải chạy cả ba kể cả khi `repo.hookChecks` trống; lượt này chạy trên nhánh lô sau khi ticket gộp.
5. **Khai thư mục phụ thuộc lồng.** Repo có dịch vụ con với `node_modules` riêng thì thêm vào `depDirs` (vd `["node_modules","api/node_modules"]`) để `tf-lo dung-thu-muc-lo` liên kết cả chúng và test của dịch vụ con không đỏ vì thiếu gói. Checkout chính phải đã cài phụ thuộc.

Chạy lại `/ticket-flow:setup` một lần: lệnh dò typecheck, thư mục phụ thuộc lồng và đề xuất lệnh của lượt kiểm đầy đủ, bạn duyệt từng giá trị. Cấu hình cũ vẫn hợp lệ: giá trị đã ghi được giữ (muốn mặc định mới thì sửa tay hoặc chọn đổi khi chạy lại lệnh thiết lập). Lô cũ vẫn kiểm, tổng hợp và xem kết quả được; bốn số đo mới của chúng hiện "chưa có".

**Nghiệm thu bằng một lô thật.** Bản mới đạt đích khi một lô thật ở repo đích cho trung vị tổng thời gian mỗi ticket khoảng 600 giây (đích của bản 0.6.0; từ bản 0.8 đích mỗi ticket là 180 giây):

1. Làm đủ năm việc trên, rồi chạy một lô thật (vài ticket nhỏ) bằng `/ticket-flow:begin <thư mục lô>`.
2. Chạy `tf-lo tong-hop <thư mục lô>` (hoặc `/ticket-flow:review <thư mục lô>`): so trung vị mỗi ticket với đích của bản đó và với mốc cũ 1193 đến 1707 giây của bốn lô chạy bằng bản 0.5.0.
3. Xem bốn số đo mới để biết thời gian đi đâu nếu chưa tới đích: số lần commit gần 1 mỗi ticket, thời gian hook nhỏ sau khi làm nhẹ, số lượt gọi công cụ và số token cao bất thường là ticket quá to hay agent dò quá nhiều (tách ticket tiếp); xem thêm chặng dài nhất và các ticket kẹt.

## Nâng cấp lên 0.5.1

Chặng suy nghĩ (lệnh `start`, `review`, skill `grilling`, `to-spec`, `to-tickets`) không còn ép model `claude-fable-5-2` mức `medium`: chạy theo model và mức suy luận của phiên Claude đang dùng. Khoá `stages.thinking` bỏ khỏi cấu hình mặc định; cấu hình cũ còn ghi khoá này vẫn hợp lệ, gói giữ nguyên nhưng không dùng tới, không cần chạy lại `/ticket-flow:setup`. Hai agent vẫn chạy model khai trong tệp agent.

## Nâng cấp lên 0.5.0

Gói khai phiên bản ở `.claude-plugin/plugin.json` và dòng "Phiên bản hiện tại" của README (hai nơi luôn khớp nhau).

**Thứ tự nâng bản:** lô đang chạy dở bằng bản cũ phải chạy xong trước khi nâng bản. Bản cũ giữ mốc trong bộ nhớ của phiên và truyền các số thời gian lúc ghi kết quả; lời lệnh mới thì đọc số đo từ tệp số đo, mà lô chạy bằng bản cũ chưa có. Nâng giữa lô thì các ticket đã gộp bằng bản cũ hiện "chưa có" ở phần số đo.

**Các tham số thời gian cũ đã bỏ.** Số đo không truyền được qua `tf-lo ghi` và `tf-lo moc-lo` nữa; truyền một tham số của bảng dưới thì lệnh thoát 2, nêu lệnh ghi mốc thay thế và không ghi tệp nào:

| Lệnh | Tham số đã bỏ | Thay bằng |
|---|---|---|
| `ghi` | `--tg-thuc-hien` | `mo-chang` và `dong-chang` với `--chang thuc-hien` |
| `ghi` | `--tg-test` | không có: chặng `test` luôn là 0 |
| `ghi` | `--tg-review` | `mo-chang` và `dong-chang` với `--chang review` |
| `ghi` | `--tg-gop` | `mo-chang` và `dong-chang` với `--chang gop` |
| `ghi` | `--tg-sua-lai` | `mo-chang` và `dong-chang` với `--chang sua-lai` |
| `ghi` | `--tg-cho` | `mo-cho` và `dong-cho` |
| `ghi` | `--tg-tam-dung` | `tam-dung` và `chay-tiep` |
| `ghi` | `--treo` | `ghi-treo` |
| `ghi` | `--truot` | `ghi-truot` |
| `moc-lo` | `--bat-dau` | `bat-dau-lo` |
| `moc-lo` | `--ket-thuc` | `gop-cuoi` |
| `moc-lo` | `--kiem-day-du` | `bat-dau-kiem` và `ket-thuc-kiem` |

Lệnh `moc-lo` không còn ghi gì (gọi không tham số cũng thoát 2); xem số đo bằng `tong-hop`. Mọi lệnh mẫu của công cụ trong hướng dẫn này dùng dạng mới.

**Lô cũ vẫn đọc được:** lô đã chạy bằng bản cũ vẫn đọc và tổng hợp được. Ticket cũ chỉ có loại trượt, không có lý do, hiện "không có lý do"; ticket không có số đo hiện "chưa có". Trường `fullCheckTiming` có tác dụng trở lại từ bản 0.8 (mục "Hai lớp kiểm của mỗi ticket"). Số đo nằm trong tệp số đo, và nếu lô bị ngắt thì số đo của ticket bị ngắt có thể thấp hơn thực tế (mục "Bắt đầu phiên, gián đoạn và chạy lại sau khi bị ngắt").

## Phát hiện treo và tạm dừng

Trong lúc còn agent chạy, người điều phối kiểm treo theo chu kỳ bằng ngưỡng im lặng `silenceThresholdSeconds` (mặc định 600 giây), qua lệnh con `tf-lo treo`:

- Đầu vào: thời điểm hiện tại (`--bay-gio`) và, cho mỗi agent đang chạy, thời điểm hoạt động gần nhất (`--agent "<tên>=<hoạt-động-gần-nhất>[,<đã-hỏi-lúc>]"`). Gói không xem đồng hồ; người điều phối lấy mốc bằng `date +%s`. Ngưỡng lấy từ cấu hình hoặc `--nguong`.
- Đầu ra: khoá `ask` liệt kê agent im lặng LỚN HƠN ngưỡng (đúng bằng ngưỡng không tính) mà chưa được hỏi trong lần im lặng này, kèm `silentSeconds`; khoá `agents` liệt kê mọi agent đã xét.
- **Hỏi lại đúng một lần mỗi lần im lặng:** người điều phối gửi agent đó một tin hỏi tình trạng. Agent chưa có hoạt động mới thì không bị hỏi lần hai; có hoạt động mới rồi lại im lặng quá ngưỡng thì là lần im lặng mới và được hỏi lại. Agent đang chờ một lệnh dài mà lệnh còn sinh đầu ra không bị coi là treo.
- **Không dừng, không thay agent vì treo.** Im lặng kéo dài mà không đáp thì nêu cho bạn quyết. Mỗi lần treo được ghi vào ticket bằng `tf-lo ghi-treo` (dòng `Sự cố treo`, không phải lần trượt); người điều phối đóng chặng đang đo tại lúc agent còn hoạt động rồi mở lại sau khi ghi, nên khoảng lặng không nằm trong thời gian làm.
- Bạn bảo tạm dừng thì người điều phối ghi mốc bằng `tf-lo tam-dung`, không giao ticket mới và không kiểm treo; bảo chạy tiếp (`tf-lo chay-tiep`) thì khoảng tạm dừng được cộng vào thời gian tạm dừng của mọi ticket đang có chặng mở lúc tạm dừng, và người điều phối đóng chặng của chúng lúc tạm dừng rồi mở lại lúc chạy tiếp để khoảng đó không nằm trong chặng đang đo. Agent đang chạy không bị gói tự dừng. Cách làm đầy đủ ở [tệp tình huống treo và tạm dừng](begin/phat-hien-treo-va-tam-dung.md).
- Lô bắt đầu bằng một dòng nhắc giữ máy thức (mục "Chạy nhiều phiên cùng lúc").

## Bốn trường cấu hình mới và nâng cấp từ bản trước

Bản mới thêm bốn trường vào `.claude/ticket-flow.json` (hàng tương ứng trong bảng ở mục 1):

- `ticketTargetSeconds` (mặc định 180): mục tiêu thời gian mỗi ticket, giây; từ bản 0.8 mặc định là 180 và con số này gồm cả review. Chỉ để soi, không agent nào bị dừng vì vượt.
- `silenceThresholdSeconds` (mặc định 600): ngưỡng im lặng của agent, giây; quá ngưỡng thì người điều phối hỏi lại một lần.
- `repo.docUpdateTiming` (mặc định `cung-commit`): lúc sửa tài liệu ghép khi `repo.docCoupling` bật. `cung-commit`: agent sửa tài liệu cùng commit với code. `cuoi-lo`: agent không sửa tài liệu mà liệt kê tài liệu cần cập nhật trong báo cáo, người điều phối sửa một lần thành một commit trên nhánh lô sau khi mọi ticket đã gộp và trước lượt kiểm đầy đủ cuối cùng.
- `repo.systemMap` (mặc định `null`): đường dẫn tới tệp bản đồ hệ thống, hoặc `null` nếu repo chưa có (mục "Bản đồ hệ thống").

`/ticket-flow:setup` dò `repo.docUpdateTiming` từ bằng chứng trong repo: hook commit hoặc tệp hướng dẫn của repo buộc sửa tài liệu cùng commit thì đề xuất `cung-commit`; không thấy bằng chứng buộc thì đề xuất `cuoi-lo`. Vì vậy đề xuất của bước dò có thể khác giá trị mặc định của cấu hình (`cung-commit`, giữ cách làm cũ khi bạn chưa chạy lại thiết lập); bạn duyệt giá trị cuối.

Mức suy luận mặc định của chặng thực hiện (`stages.implementer.effort`) hạ từ `high` xuống `medium`.

**Repo đang dùng bản trước: chạy lại `/ticket-flow:setup`.** Cấu hình cũ vẫn hợp lệ và các giá trị mới nhận mặc định, nên lô vẫn chạy khi bạn chưa làm gì; chạy lại lệnh thiết lập để duyệt từng giá trị mới, để gói lập hoặc trỏ bản đồ hệ thống, và để được hỏi có hạ về `medium` không khi cấu hình cũ đang ghi `high` cho chặng thực hiện. Giá trị bạn đã sửa tay được giữ trừ khi bạn chọn đổi.

## Loại việc và các mục mới của ticket

Ticket viết mới khai thêm dòng `**Loại việc:** <loại>` ngay dưới dòng `**Vùng chạm:**`. Loại là một trong năm giá trị dưới đây (nhận có dấu hoặc không dấu); chọn theo việc chính của ticket. Loại việc quyết định ticket phải có mục nào. Ticket không khai loại việc là ticket cũ: vẫn chạy và công cụ không kiểm thêm. Khai loại lạ là lỗi lô (`loai-viec-la`).

| Loại việc | Mục bắt buộc | Lỗi lô khi thiếu |
|---|---|---|
| `thêm mới` | `## Sự kiện đã kiểm` | `thieu-su-kien`, `su-kien-thieu-commit` |
| `chuyển đổi` | `## Hiện trạng phải giữ` (mỗi dòng một hành vi hiện tại phải giữ nguyên) và `## Sự kiện đã kiểm` | `thieu-hien-trang` |
| `logic` | `## Ca hỏng` (bảng hai cột: ca, kết quả mong đợi) và `## Sự kiện đã kiểm` | `thieu-ca-hong` |
| `rà toàn bộ` | `## Danh sách` (dòng `Số lượng: <N>`, dòng `Cách lập:`, rồi mỗi mục một dòng) và `## Sự kiện đã kiểm` | `thieu-danh-sach`, `thieu-so-luong` |
| `tài liệu` | không cần `## Sự kiện đã kiểm` | không có |

Công cụ kiểm lô (`tf-lo kiem`) từ chối ticket thiếu mục bắt buộc của loại nó khai:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" kiem "<lô>"
```

- **Sự kiện đã kiểm:** người viết ticket tự đối chiếu với code thật lúc viết (đọc code, không lấy từ trí nhớ hay từ spec) mọi con số, tên hàm, lệnh, trường và vị trí mà ticket dựa vào, mỗi sự kiện một dòng, kèm một dòng `Commit lúc kiểm: <mã commit>`. Người điều phối không thêm sự kiện về code vào lời giao việc, nên ticket thiếu sự kiện thì agent phải tự đoán. Mục này là nơi duy nhất của ticket được ghi đường dẫn tệp và tên ký hiệu.
- **Ticket chuyển đổi:** mỗi dòng của `## Hiện trạng phải giữ` thành một tiêu chí `- [ ]` có test khoá hành vi đó; agent viết test khoá trước khi sửa, chạy xanh trên code chưa sửa, và nó còn xanh sau khi sửa.
- **Ticket logic:** bảng ca hỏng gồm lỗi lạ hoặc phản hồi không mong đợi, rỗng, hết giờ, gửi lặp, đầu vào ghép vào đường dẫn hay câu truy vấn. Mỗi ca có kết quả mong đợi; ca không áp dụng thì ghi lý do thay vì bỏ im lặng; ca đáng kiểm thành tiêu chí có test.
- **Ticket rà toàn bộ:** chữ "mọi" trong tiêu chí trỏ về danh sách đếm được, và `Cách lập:` nói cách lập danh sách để người khác lập lại ra cùng kết quả.
- **Dòng `- [ ]` chỉ dành cho tiêu chí.** Trong các mục `## Hiện trạng phải giữ`, `## Ca hỏng`, `## Danh sách`, `## Kịch bản thử` chỉ dùng gạch đầu dòng thường, bảng hay danh sách đánh số: bộ đọc coi dòng `- [ ]` là tiêu chí và đóng mục, nên mục đó mất nội dung và lô báo lỗi.

Ví dụ một ticket loại `logic` đủ mục (công cụ kiểm lô chấp nhận đúng dạng này):

```markdown
# 04: Xuất CSV bỏ qua dòng lỗi

**What to build:** người dùng bấm "Xuất CSV" khi có một dòng dữ liệu hỏng thì vẫn tải được tệp, dòng hỏng bị bỏ qua.

**Blocked by:** None

**Status:** ready-for-agent

**Vùng chạm:** Xuất dữ liệu

**Loại việc:** logic

## Ca hỏng

| Ca | Kết quả mong đợi |
| --- | --- |
| Một dòng thiếu cột bắt buộc | Dòng đó bị bỏ qua, các dòng khác vẫn xuất |
| Bộ lọc không có dòng nào | Tệp chỉ có dòng tiêu đề |

## Ví dụ đã chốt

- Không có quy tắc có đơn vị

## Sự kiện đã kiểm

- Hàm xuất là `exportRows` trong `lib/export.mjs`
- Commit lúc kiểm: 9a46010

## Kịch bản thử

### Xuất khi có dòng hỏng

**Vai trò:** Không

1. Mở danh sách có một dòng thiếu cột
2. Bấm "Xuất CSV"

**Kết quả mong đợi:** tải được tệp, dòng hỏng không có trong tệp

- [ ] Gọi `exportRows` với một dòng thiếu cột: kết quả bỏ qua dòng đó, các dòng còn lại giữ thứ tự
- [ ] Gọi `exportRows` với danh sách rỗng: kết quả chỉ có dòng tiêu đề
```

Ví dụ trên theo dạng của bản 0.7: nó chưa có ba mục mới nên `tf-lo kiem` chỉ cảnh báo, không báo lỗi. Ví dụ đủ ba mục ở mục kế tiếp.

## Ba mục mới của ticket và nguồn sửa

Từ bản 0.8 phần suy nghĩ dời lên lúc viết ticket: ticket mang sẵn kế hoạch thực hiện, vùng ảnh hưởng và mẫu dữ liệu thật đã xem, nên agent làm theo kế hoạch thay vì tự dò. Ba mục áp cho mọi loại việc trừ loại `tài liệu`, và nằm cạnh các mục theo loại ở mục trước.

- **`## Kế hoạch thực hiện`:** người viết đọc code rồi ghi, mỗi dòng một việc: tệp và ký hiệu phải sửa (cùng dạng dòng với mục "Sự kiện đã kiểm", để công cụ kiểm được), tệp tạo mới (dòng có chữ "tạo mới"), pattern sẵn có phải dùng lại, từng test phải viết kèm đầu vào cụ thể và kết quả mong đợi, và dòng `Commit lúc lập: <mã commit>`. Thiếu dòng commit là lỗi lô.
- **`## Vùng ảnh hưởng`:** với từng ký hiệu sẽ sửa, người viết tự tìm mọi nơi gọi và phụ thuộc, mỗi nơi một dòng với nhãn `phải sửa theo`, hoặc `phải giữ` kèm tên test chứng minh nó còn đúng (`test: <tệp>`). Dòng `Cách tìm:` ghi mẫu tìm kiếm đã dùng. Không có nơi nào thì ghi `không có nơi gọi nào` kèm dòng "Cách tìm": để trống không được coi là đã tìm. Dòng `phải giữ` không kèm test là lỗi lô.
- **`## Mẫu thật đã xem`:** ticket đọc tệp, bảng hay số liệu có sẵn thì ghi cấu trúc đã xem: đường dẫn mẫu, tên cột hoặc trường, số dòng, số hiện trạng đo được. Không chép nội dung dòng dữ liệu, để dữ liệu riêng tư không nằm trong ticket. Ticket không đọc dữ liệu có sẵn ghi "không đọc dữ liệu có sẵn"; chưa có mẫu thì ghi "chưa có mẫu thật" (chỉ cảnh báo).
- **Dòng `**Nguồn sửa:**`:** ticket sửa khai đúng một trong bốn giá trị `vòng thử`, `ghi chú review`, `người dùng báo`, `nhánh lô cũ`; có dòng này là ticket sửa và công cụ đếm được nó trong số đo làm lại. Nguồn `vòng thử` kèm dòng `**Mã lỗi gốc:**` như trước. Ticket cũ khai `**Sinh từ vòng thử:** có` vẫn đọc được và được tính là nguồn vòng thử. Giá trị lạ là lỗi lô.
- **Mức kiểm của `tf-lo kiem`:** ticket cho agent thiếu mục kế hoạch hoặc mục vùng ảnh hưởng, hay ghi "chưa có mẫu thật", chỉ bị cảnh báo, không bị chặn; lô cũ chưa có ba mục vẫn chạy được. Ngoại lệ "không ghi đường dẫn" của ticket nới cho hai mục kế hoạch và vùng ảnh hưởng (cùng mục "Sự kiện đã kiểm").

Ví dụ một ticket sửa ngắn, loại `thêm mới`, đủ ba mục (công cụ kiểm lô chấp nhận đúng dạng này, không cảnh báo):

```markdown
# 07: Xuất CSV giữ đúng thứ tự cột

**What to build:** người dùng xuất CSV thì các cột nằm đúng thứ tự đang hiện trên màn hình, không theo thứ tự lưu trong bảng.

**Nguồn sửa:** ghi chú review

**Blocked by:** None

**Status:** ready-for-agent

**Vùng chạm:** Xuất dữ liệu

**Loại việc:** thêm mới

## Kế hoạch thực hiện

- `lib/export.mjs`: `exportRows`
- `lib/order.mjs` (tạo mới): hàm `orderColumns` sắp cột theo danh sách đang hiện
- Pattern sẵn có dùng lại: `lib/format.mjs`: `formatCell`
- `test/export-thu-tu-cot.test.mjs`: đầu vào cột hiện `b, a` và dòng `a=1, b=2`, kết quả dòng `2,1`
- Commit lúc lập: 9a46010

## Vùng ảnh hưởng

- `lib/report.mjs`: `buildReport` — phải sửa theo
- `lib/export-cli.mjs`: `runExport` — phải giữ (test: `test/export-cli.test.mjs`)
- Cách tìm: `grep -rn "exportRows" lib bin test`

## Mẫu thật đã xem

- `data/mau-don-hang.csv`: 7 cột (ma, ten, ngay, so-tien, trang-thai, ghi-chu, nguoi-tao), 120 dòng, 3 dòng thiếu ngày; không chép nội dung dòng

## Sự kiện đã kiểm

- `lib/export.mjs`: `exportRows`
- Commit lúc kiểm: 9a46010

- [ ] Gọi `exportRows` với cột hiện `b, a`: dòng xuất có cột `b` trước cột `a`
```

Mỗi dòng của bảng ca hỏng và mỗi ví dụ đã chốt có một test; agent thực hiện ghi một dòng cho từng ca và từng ví dụ trong bảng tự soát, agent review đối chiếu từng dòng với test và coi dòng thiếu test hoặc nơi bị ảnh hưởng bị sót là lý do trượt (mục "Luật test chứng minh hành vi").

## Kiểm kế hoạch lúc nhận ticket

`tf-lo nhan-ticket` kiểm mục "Kế hoạch thực hiện" với code ở đầu nhánh lô, dùng lại cách đối chiếu của lệnh kiểm sự kiện: tệp phải sửa tồn tại và chứa các ký hiệu đã nêu; tệp đánh dấu tạo mới chưa tồn tại. Lệch thì lệnh xử lý như khi mục sự kiện lệch: ghi ticket `can-nguoi` kèm từng dòng lệch, không dựng worktree, không mở chặng, không in lời giao việc, và thoát 3. Agent không đoán: người điều phối báo bạn, ticket phải được viết lại kế hoạch trước khi chạy. Ticket không có mục kế hoạch (lô cũ, loại `tài liệu`) thì bỏ qua bước này. Người viết ticket chạy `tf-lo kiem-su-kien <tệp-ticket>` trước khi trình; từ bản 0.8 lệnh đó kiểm cả mục kế hoạch lẫn mục sự kiện.

## Ghi chú của review

Agent review chia ghi chú không chặn thành hai nhóm trong câu trả lời:

- **Sửa ngay:** ghi chú nằm trong tệp mà thay đổi của ticket đã chạm. Ticket đạt review mà có ghi chú nhóm này thì người điều phối gửi agent thực hiện một lượt sửa ghi chú trước khi gộp (lời giao việc dạng `sua-ghi-chu` của `tf-lo giao-viec`, mỗi ghi chú một tham số `--ghi-chu`). Lượt này là chặng riêng `sua-ghi-chu`: tính vào tổng thời gian của ticket, không tính là lần trượt, không tính vào giây làm lại. Sau lượt này ticket qua lại bước kiểm khi nộp; agent review không được gọi lại.
- **Để sau:** mọi ghi chú khác. Người điều phối ghi từng ghi chú bằng `tf-lo ghi-chu-sau <lô> --ticket <NN> --ghi-chu "<một dòng>"` (không rỗng, không xuống dòng, tối đa 200 ký tự; ghi lặp đúng ghi chú đã có thì không thêm dòng). `tf-lo tong-hop` và `/ticket-flow:review` gom chúng thành danh sách "Ghi chú đáng thành ticket" ở tổng kết lô, để bạn chọn một lần cái nào đáng thành ticket. Ticket viết từ danh sách này khai nguồn sửa `ghi chú review`.

## Hai câu hỏi một lần của lệnh chạy lô

Trước khi giao ticket đầu tiên, `/ticket-flow:begin` hỏi tối đa hai câu, mỗi câu một lần cho cả lô:

- **Môi trường thử trống:** lô có ít nhất một kịch bản thử mà `testEnv.target` còn trống thì lệnh hỏi bạn: khai môi trường thử, hay chạy tiếp và nhận rằng các kịch bản đó sẽ ghi là chưa thử. Công cụ trả lời câu "có cần hỏi không" bằng `tf-lo hoi-moi-truong-thu`; câu trả lời của bạn được ghi vào tệp mốc của lô bằng `tf-lo ghi-tra-loi-moi-truong-thu` (`chay-tiep` hoặc `dung-khai`), nên chạy tiếp lô không bị hỏi lại. Vòng tự thử chỉ chạy kịch bản lấy từ mục "Kịch bản thử" của các ticket trong lô, không thử lan sang tính năng khác.
- **Nhánh lô lỗi thời:** ở lần chạy thứ hai trở đi của một lô, `tf-lo bat-dau-phien` báo nhánh lô đang sau nhánh đích bao nhiêu commit (khoá `staleLot`). Lớn hơn 0 thì lệnh báo số commit và hỏi bạn có gộp nhánh đích vào nhánh lô trước không; đồng ý thì người điều phối gộp rồi chạy một lượt kiểm đầy đủ trước khi giao ticket. Câu trả lời được ghi vào tệp mốc của lô bằng `tf-lo ghi-tra-loi-nhanh-lo-cu` (`gop` hoặc `khong-gop`): đã trả lời `khong-gop` thì các lần chạy sau không hỏi lại (đầu ra vẫn nêu số commit), còn `gop` thì gộp xong số commit về 0 và nếu nhánh đích đi tiếp thì hỏi lại. Bằng 0 thì không nói gì. Ví dụ: nhánh lô sau nhánh đích 59 commit thì lệnh hỏi; sau 0 thì im lặng.

## Số đo làm lại và đích 180 giây

Tổng kết lô (`tf-lo tong-hop` và `/ticket-flow:review`) thêm các số đo việc làm lại:

- **Ticket sửa:** số ticket sửa trên tổng ticket cho agent của lô, và số ticket sửa theo từng nguồn (`vòng thử`, `ghi chú review`, `người dùng báo`, `nhánh lô cũ`) đọc từ dòng "Nguồn sửa". Ví dụ: lô 10 ticket có 3 ticket sửa, mỗi nguồn một ticket, thì báo 3/10 và theo nguồn 1/1/1.
- **Giây làm lại:** bằng tổng chặng sửa lại của các ticket không phải ticket sửa, cộng tổng thời gian của các ticket sửa; báo kèm tỉ lệ trên phần làm của lô. Ví dụ: 3.832 giây làm lại trên 9.056 giây làm là 42%. Lượt sửa ghi chú không tính vào đây.
- **Đích mỗi ticket:** `ticketTargetSeconds` mặc định 180 giây, gồm thực hiện và review. Số được so với tổng các chặng của ticket (thực hiện, review, gộp, sửa lại, sửa ghi chú); không gồm chờ, tạm dừng, gián đoạn, chờ hàng đợi và lượt kiểm đầy đủ. Ticket 110 giây thực hiện cộng 60 giây review (170) đạt đích; 130 cộng 70 (200) vượt 20 giây. Khi lô dùng một lượt review cả lô, thời gian lượt đó chia đều cho các ticket cho agent của lô khi so với đích. Đích chỉ để đo và báo: không ticket nào bị dừng vì vượt. Ticket đạt đích về thời gian nhưng trượt review vẫn được tính là làm lại, để tốc độ không che mất chất lượng. Repo nặng đặt đích khác bằng `ticketTargetSeconds` để không bị báo vượt mãi.
- **Hook so với đích:** với mỗi ticket lấy giây hook chia số commit; tổng kết báo trung vị của các số đó và so với đích ticket. Dài hơn đích mà repo chưa khai `repo.lightCommitGate` thì in một dòng gợi ý bật cổng commit nhẹ (mục "Cổng commit nhẹ ở repo đích"). Ví dụ: trung vị 256 giây với đích 180 thì có gợi ý. Lệnh `/ticket-flow:setup`, khi repo có hook commit, đọc số hook của lô gần nhất trong thư mục làm việc (nếu có) và đưa cùng gợi ý vào câu hỏi về cổng commit nhẹ.

Lô cũ không có dòng nguồn sửa vẫn tổng hợp được; ticket khai "sinh từ vòng thử" được tính là nguồn vòng thử.

## Gói không hứa không lỗi

Gói không hứa "không lỗi". Cái gói cam kết là đo và báo: hai số để theo dõi ở mỗi lô là tỉ lệ đạt lượt đầu (ticket đạt không trượt lần nào) và tỉ lệ làm lại (số ticket sửa trên tổng ticket, và giây làm lại trên phần làm). Nhìn hai số này qua nhiều lô để thấy chất lượng có lên thật hay không; một lô tốt không chứng minh gì, và một lô có lỗi không có nghĩa gói hỏng. Các lớp kiểm ở trên chỉ làm lỗi lộ sớm hơn và đúng ticket hơn.

## Luật test chứng minh hành vi

Một test chỉ dò chuỗi trong mã nguồn vẫn xanh khi code chạy sai, nên nó không chứng minh hành vi. Luật áp cho cả ba bên:

- **Tiêu chí hành vi phải có test gọi code thật** (hàm, lệnh, công cụ dòng lệnh) với đầu vào cụ thể rồi kiểm đầu ra, mã thoát hoặc tệp được ghi. `/ticket-flow:to-tickets` không viết tiêu chí dạng "chuỗi X có trong tệp Y".
- **Agent thực hiện** với mỗi tiêu chí chạy test của nó khi chưa có thay đổi tương ứng và phải thấy nó đỏ đúng lý do; chưa đỏ thì test chưa chứng minh gì, sửa test rồi chạy lại. Trước khi commit, agent lập bảng tự soát (tiêu chí, test chứng minh nó, cột "đã thấy đỏ khi chưa có thay đổi") và đưa nguyên vào báo cáo. Ticket chuyển đổi thêm test khoá hiện trạng viết trước khi sửa.
- **Agent review** kết luận `TRƯỢT` khi một tiêu chí hành vi chỉ có test dò chuỗi trong mã nguồn; tiêu chí và test đó vào "Lỗi phải sửa".
- **Ngoại lệ:** tiêu chí nói về chính văn bản (nội dung tài liệu, lời của agent, thông báo cố định) thì test dò văn bản là đủ, không trượt vì lý do này.

Agent review trả kết luận theo MỘT định dạng duy nhất, dù lời giao việc nói gì khác. Các phần theo thứ tự: `KẾT LUẬN`, `Tiêu chí`, `Đối chiếu sự kiện`, `Danh mục kiểm`, `Lỗi phải sửa`, `Ghi chú không chặn`. Mục "Đối chiếu sự kiện" luôn có mặt: agent review đọc tệp ticket gốc, tìm trong code mọi con số, tên và sự kiện mà ticket nêu, và nêu mọi chỗ lệch (không có thì ghi "không có lệch"). Chỗ lệch làm sai một tiêu chí thì tiêu chí đó trượt; chỗ lệch không ảnh hưởng tiêu chí nào thì chỉ thành ghi chú. Khi lỗi nằm ở chính ticket thì gửi sửa lại code không giúp gì: người điều phối dừng ticket đó (mục "Lời giao việc do công cụ sinh").

## Lời giao việc do công cụ sinh

Người điều phối không tự soạn lời giao việc. Ở cả ba chỗ giao việc (thực hiện, review, sửa lại) nó chạy lệnh con `giao-viec` của `bin/tf-lo.mjs` rồi đưa NGUYÊN đầu ra cho agent: không sửa, không rút gọn, không thêm hay bớt câu. Công cụ chỉ đọc tệp ticket, cấu hình và bản đồ hệ thống (không gọi git, không xem đồng hồ, không gọi mạng). Đầu ra gồm nguyên văn tệp ticket, đường dẫn tuyệt đối của tệp ticket, thư mục lô và hai nhánh, các giá trị cấu hình liên quan (lệnh test, lệnh typecheck, hook commit và lệnh kiểm của hook, cách tìm tài liệu ghép và chế độ sửa tài liệu ghép, cờ Astryx và giao diện web), phần trích bản đồ theo vùng chạm, sự kiện đã xác nhận của sổ sự kiện (dạng thực hiện và sửa lại) và chỉ dẫn cố định của từng dạng (gồm thời hạn 600000 ms cho lệnh commit và lệnh test, cấm vòng chờ bằng `sleep` hay `pgrep`, không chạy lint và toàn bộ bộ test, typecheck đúng một lần trước commit). Mỗi dạng một lệnh (`<lô>` là thư mục lô, `<tệp>` là tên tệp ticket, `<f>` là tên tính năng, `<NN>` là số ticket, `<worktree>` là đường dẫn tuyệt đối của thư mục lô):

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" giao-viec "<lô>/<tệp>" --dang thuc-hien --worktree "<worktree>" --nhanh-lo "lo/<f>" --nhanh-ticket "ticket/<f>/<NN>"
```

Dạng `review` chỉ nhận worktree và hai nhánh: không có chỗ nào để đưa hội thoại hay báo cáo của agent thực hiện vào, và đầu ra bỏ mục `## Kết quả` của tệp ticket:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" giao-viec "<lô>/<tệp>" --dang review --worktree "<worktree>" --nhanh-lo "lo/<f>" --nhanh-ticket "ticket/<f>/<NN>"
```

Dạng `sua-lai` bắt buộc có `--ly-do-truot`, đưa lý do trượt nguyên văn (lý do nhiều dòng hay có dấu nháy thì đặt trong dấu nháy đơn):

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" giao-viec "<lô>/<tệp>" --dang sua-lai --worktree "<worktree>" --nhanh-lo "lo/<f>" --nhanh-ticket "ticket/<f>/<NN>" --ly-do-truot "<lý-do-trượt>"
```

- `--worktree` là đường dẫn tuyệt đối của thư mục lô. `--chay-song-song` đã bỏ (thoát 2): số ticket chạy cùng lúc do `parallel` quyết định. Hai dạng thực hiện và sửa lại còn nhận `--trich-them` (chỗ duy nhất để đưa phần trích của bản đồ riêng của repo, hiện trong khối ghi rõ không do công cụ sinh từ ticket). Người điều phối không truyền `--ban-do` và `--repo`: công cụ tự lấy bản đồ hiện hành và cấu hình của repo chứa tệp ticket.
- **Người điều phối không thêm sự kiện về code** vào lời giao việc: không con số, tên (tệp, hàm, lệnh, trường, nhánh), hiện trạng hay hành vi nào ngoài tệp ticket và đầu ra của công cụ, và không viết câu nào trước, giữa hay sau đầu ra. Mọi sự kiện về code nằm trong tệp ticket (mục `## Sự kiện đã kiểm`).
- **Ticket thiếu hay sai thì dừng ticket đó, không vá bằng lời giao việc.** Ticket thiếu hay sai là một trong: `giao-viec` thoát khác 0 vì chính tệp ticket; ticket có con số, tên hay sự kiện lệch với code thật; agent thực hiện báo ticket lệch code làm một tiêu chí không thể đáp ứng; mục "Đối chiếu sự kiện" của kết luận review ghi lệch làm sai tiêu chí. Người điều phối không giao agent và không giao lượt kế tiếp, giữ nguyên worktree và nhánh ticket, ghi ticket `can-nguoi` kèm lý do nêu đúng tệp, tiêu chí và điều lệch:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi "<lô>/<tệp>" --trang-thai can-nguoi --ly-do "<ticket thiếu hay sai ở đâu>"
```

- **Chạy lại ticket bị dừng:** bạn sửa tệp ticket VÀ đổi dòng `**Status:**` về `ready-for-agent`, rồi chạy lại `/ticket-flow:begin`. Chỉ sửa nội dung mà không đổi `Status` thì ticket vẫn `can-nguoi`, không bao giờ vào frontier, và lô báo xong mà bỏ qua nó. Nhánh ticket còn thì được dùng tiếp, không cắt lại; ticket phụ thuộc vào nó chờ (không ghi `bi-chan`), ticket khác chạy tiếp.

## Môi trường thử và giới hạn ticket sửa

Bốn trường cấu hình của vòng tự thử (hàng tương ứng trong bảng ở mục 1): `testEnv.target`, `testEnv.login`, `testEnv.allowWrite` và `maxFixTickets`. `/ticket-flow:setup` hỏi chúng ở mục riêng và đề xuất giá trị cũ; chưa có thì để trống.

**Gói không dựng môi trường thử, không tạo dữ liệu thử hay tài khoản thử; gói chỉ đọc mục này để biết thử ở đâu.**

- `testEnv.target`: địa chỉ để mở (vd `http://localhost:3000`) hoặc lệnh bật môi trường thử (vd `npm run dev`). Là địa chỉ thì người điều phối mở đúng địa chỉ đó; gói không biết dịch vụ ở đó đang chạy bản nào, nên không có căn cứ rằng nó chạy bản của nhánh lô thì kết quả thử nói rõ điều đó. Là lệnh bật thì chạy nền trong thư mục lô, đợi sẵn sàng, và tắt khi vòng thử kết thúc. Người điều phối không mở địa chỉ nào khác.
- `testEnv.login`: đường dẫn tới tệp tài khoản thử do bạn tự giữ (gói không in nội dung tệp ra đâu cả), hoặc đúng chuỗi `người dùng tự đăng nhập`. Đã có `testEnv.target` thì `testEnv.login` không được trống.
- `testEnv.allowWrite`: mặc định `false`. Bước ghi dữ liệu trong kịch bản thử (đuôi "(ghi dữ liệu)") chỉ chạy khi cờ này là `true`, và chỉ trên môi trường thử đã khai.
- `maxFixTickets`: số ticket sửa tối đa cho MỘT mã lỗi tìm thấy khi thử, mặc định 3, số nguyên dương.

Ví dụ phần liên quan của `.claude/ticket-flow.json` (các trường khác giữ nguyên):

```json
{
  "testEnv": {
    "target": "http://localhost:3000",
    "login": "người dùng tự đăng nhập",
    "allowWrite": false
  },
  "maxFixTickets": 3
}
```

Xem giá trị đang áp dụng (đã điền mặc định cho trường thiếu):

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" show --json
```

Để trống `testEnv.target` và `testEnv.login` là hợp lệ: repo được coi là chưa có môi trường thử, vòng tự thử chỉ làm phần không cần trình duyệt và ghi phần giao diện là chưa thử. Cấu hình cũ không có mục `testEnv` vẫn hợp lệ và nhận mặc định này.

## Vòng tự thử cuối lô và báo cáo thử

Khi lô hết việc của agent (mọi ticket đã gộp hoặc hỏng, không còn ticket chờ gộp) và lượt kiểm đầy đủ gần nhất xanh, người điều phối tự thử chức năng trên nhánh lô, trong thư mục lô, trước khi lô tới tay bạn. Nó thử, ghi kết quả bằng công cụ và viết ticket sửa cho lỗi do lô gây ra; code sửa lỗi vẫn do agent làm qua ticket đó. Việc đếm và ghi do công cụ lo, người điều phối không tự đếm kịch bản hay tự ghi tệp báo cáo.

**Kịch bản thử.** Lấy từ mục `## Kịch bản thử` của các ticket, bằng lệnh con `kich-ban` (nhóm không cần đăng nhập đứng đầu, rồi từng vai trò; `--json` để lấy dạng máy đọc):

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" kich-ban "<lô>" --json
```

Ticket ghi "Không có kịch bản thử" không sinh kịch bản; ticket cũ chưa có mục này được nêu ở tổng kết. Kịch bản của ticket chưa `dat` chưa có code trên nhánh lô, nên ghi chưa thử kèm lý do.

**Ghi kết quả từng kịch bản** ngay sau khi thử, bằng `ghi-thu` vào tệp `bao-cao-thu.json` trong thư mục lô (cạnh các tệp ticket, không phải ticket, không commit). `<lượt>` là lượt thử thứ mấy (lượt đầu là 1, mỗi lần thử lại sau khi ticket sửa gộp thì cộng 1). Đạt, kèm bằng chứng:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi-thu "<lô>" --ticket <số-ticket> --kich-ban "<tên-kịch-bản>" --ket-qua dat --luot <lượt> --bang-chung "<điều-đã-thấy>"
```

Hỏng, kèm mã lỗi và nguồn lỗi (`<nguồn>` là `lo`, `co-san` hoặc `khong-ro`):

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi-thu "<lô>" --ticket <số-ticket> --kich-ban "<tên-kịch-bản>" --ket-qua hong --luot <lượt> --ma-loi "<mã-lỗi>" --bang-chung "<điều-đã-thấy>" --nguon <nguồn>
```

Chưa thử được, kèm lý do:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi-thu "<lô>" --ticket <số-ticket> --kich-ban "<tên-kịch-bản>" --ket-qua chua-thu --luot <lượt> --ly-do "<vì-sao-chưa-thử>"
```

Mã lỗi viết một dạng nhất quán: chữ thường không dấu, nối bằng gạch nối (vd `duyet-loi-500`, `luu-khong-hien`), mô tả nguyên nhân chứ không phải triệu chứng của từng kịch bản. Cùng một nguyên nhân dùng cùng một mã ở mọi kịch bản và mọi lượt, vì giới hạn ticket sửa đếm theo mã. Mã, bằng chứng và lý do không chứa bí mật hay dữ liệu cá nhân.

**Nguồn lỗi.** `lo` là lỗi do lô gây ra (nơi lỗi phát ra thuộc phần code mà ticket của lô đã đổi); chỉ lỗi `lo` sinh ticket sửa. `co-san` là lỗi có sẵn, không do lô; `khong-ro` là không chắc nguồn, ghi `khong-ro` chứ không đoán. Hai loại sau nằm ở mục riêng của báo cáo, không tính vào lỗi còn mở, không sinh ticket sửa và được nêu ở tổng kết để bạn quyết có tạo việc riêng không.

**Đọc báo cáo và hỏi giới hạn.** Sau mỗi lượt, `bao-cao-thu` tổng hợp: số kịch bản đạt, hỏng, chưa thử (`counts`), lỗi do lô còn mở (`openErrors`), lỗi có sẵn hoặc không rõ nguồn (`preExisting`) và `roundDone` (vòng thử đã ghi xong chưa). Người điều phối quyết theo `openErrors`, không theo `counts.hong`, vì kịch bản hỏng do lỗi có sẵn vẫn tính vào `counts.hong`:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" bao-cao-thu "<lô>" --json
```

Với mỗi lỗi còn mở, hỏi công cụ mã đó đã có mấy ticket sửa và có được viết thêm không (`allowed` đúng khi số ticket sửa nhỏ hơn `maxFixTickets`; ticket sửa ở mọi trạng thái đều tính, kể cả ticket sửa hỏng):

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" gioi-han-sua "<lô>" --ma-loi "<mã-lỗi>" --json
```

**Ticket sửa từ vòng thử.** Là tệp ticket thường nằm trong thư mục lô, nên đi hết cổng như mọi ticket (agent thực hiện, review độc lập, gộp, lượt kiểm đầy đủ); người điều phối không tự sửa code của nó. Các kịch bản cùng một mã lỗi gom vào MỘT ticket sửa. Ticket sửa khai hai dòng bắt buộc `**Sinh từ vòng thử:** có` và `**Mã lỗi gốc:** <mã lỗi>` (đúng mã đã ghi ở `--ma-loi`), có ít nhất một kịch bản ghi các bước gây lỗi cũ với kết quả mong đợi là lỗi không còn, và chạy ngay không chờ bạn duyệt (`ready-for-agent`, không bị chặn). Thiếu mã lỗi gốc, hay có mã mà không khai sinh từ vòng thử, là lỗi lô. Tệp ticket sửa không commit. Ví dụ:

```markdown
# 05: Sửa lỗi duyệt báo lỗi 500

**What to build:** bấm "Duyệt" trên một bản ghi mới thì bản ghi chuyển sang đã duyệt; hiện tại trang báo lỗi 500.

**Blocked by:** None

**Status:** ready-for-agent

**Vùng chạm:** Duyệt bản ghi

**Loại việc:** logic

**Sinh từ vòng thử:** có

**Mã lỗi gốc:** duyet-loi-500

## Ca hỏng

| Ca | Kết quả mong đợi |
| --- | --- |
| Duyệt bản ghi vừa tạo, chưa có người duyệt trước | Bản ghi chuyển sang đã duyệt, không có lỗi 500 |

## Ví dụ đã chốt

- Không có quy tắc có đơn vị

## Sự kiện đã kiểm

- Hàm duyệt là `approveRecord` trong `lib/duyet.mjs`
- Commit lúc kiểm: 9a46010

## Kịch bản thử

### Duyệt bản ghi

**Vai trò:** Quản trị

1. Mở trang duyệt
2. Bấm duyệt (ghi dữ liệu)

**Kết quả mong đợi:** lỗi 500 không còn, bản ghi chuyển sang đã duyệt

- [ ] Gọi `approveRecord` với bản ghi mới: kết quả đánh dấu đã duyệt và không ném lỗi
```

Cần hành vi đúng mà spec chưa nói tới thì người điều phối thêm một mục "Bổ sung từ vòng thử" vào CUỐI `spec.md`, không sửa chữ nào của phần spec đã duyệt.

**Điểm dừng sớm.** Vòng lặp thử rồi sửa chạy tới khi hết lỗi mở, hoặc dừng ở một trong hai điểm sau và báo cho bạn: (1) một mã lỗi chạm giới hạn `maxFixTickets` mà lỗi còn nguyên: dừng ngay, không viết thêm ticket sửa cho mã nào, lỗi nằm trong báo cáo kèm `limitReached`; (2) cách sửa cần quyết định nghiệp vụ (từ hai cách sửa hợp lý cho ra hành vi khác nhau mà người dùng thấy, hoặc đụng chính sách, quyền, tiền): dừng, ghi kịch bản đó là chưa thử kèm điều cần quyết, không tự chọn thay bạn.

**Đăng nhập và ghi dữ liệu.** Kịch bản không khai vai trò thì không đăng nhập. `testEnv.login` là `người dùng tự đăng nhập` thì gặp kịch bản cần vai trò, người điều phối dừng, nêu vai trò và địa chỉ, nhờ bạn đăng nhập vào cửa sổ trình duyệt đang mở rồi đợi. Không tự đăng nhập được thì dừng và nhờ bạn; không thử mật khẩu khác, không đọc cookie hay phiên đã lưu, không sửa cấu hình hay code để mở đường. Bước ghi dữ liệu không chạy khi `testEnv.allowWrite` tắt: kịch bản đó ghi chưa thử, không ghi đạt. Mục `testEnv` để trống thì kịch bản cần trình duyệt ghi chưa thử với lý do là chưa có môi trường thử; kịch bản chạy được bằng lệnh hay cửa vào trên máy vẫn chạy thật.

**Kết thúc vòng.** Hết lỗi mở hoặc dừng sớm thì tắt tiến trình môi trường thử đã bật rồi ghi vòng thử xong (`<lượt>` là lượt thử cuối). Từ đó ticket kiểm mắt khai `**Chờ vòng tự thử:** có` mới tới lượt người (trước đó nó nằm ở `awaitingSelfTest` của `tf-lo frontier --json`; sau đó `selfTestDone` đúng và `humanTurn` báo tới phần của người):

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" thu-xong "<lô>" --luot <lượt>
```

`/ticket-flow:review` đọc báo cáo thử bằng `bao-cao-thu` và hiện ở mục "Kết quả vòng thử" của báo cáo (mục 5 trong "6. Cách đọc `/ticket-flow:review`"): lô không có báo cáo thử thì ghi "chưa có", lỗi còn mở thì `Bước tiếp theo` là `/ticket-flow:start` kèm mô tả việc sửa.

## Ba loại ticket cần người

Ticket `can-nguoi` chỉ thuộc một trong ba loại; ghi loại ngay đầu phần `What to build` của ticket:

1. **Duyệt:** duyệt một bản đã soạn, quyết định nghiệp vụ, hay chọn hướng.
2. **Kiểm mắt sau vòng tự thử:** gom các tiêu chí về bố cục, khoảng cách, màu, cảm giác nhìn mà lệnh test không kiểm được (không viết chúng thành tiêu chí giả kiểm bằng test tĩnh). Ticket nằm ở cuối lô, bị chặn bởi mọi ticket sinh ra phần hiển thị đó, khai `**Chờ vòng tự thử:** có` và chỉ mở cho người khi vòng tự thử đã xong; bạn chỉ cần thử lại phần cần mắt người.
3. **Việc ngoài repo:** cài đặt, tài khoản, phát hành, việc phải làm ở máy hay dịch vụ khác.

Việc nào agent làm được trong repo thì không đặt `can-nguoi`: tách phần agent làm được thành ticket riêng. Riêng việc soạn bản review bảo mật và soạn hướng dẫn vận hành là việc agent làm được: chia thành ticket `ready-for-agent` (loại `tài liệu`, hoặc loại khác khi có kèm kiểm bằng test). Người chỉ còn bước duyệt bản đã soạn, là một ticket `can-nguoi` riêng bị chặn bởi ticket soạn.

## Yêu cầu và những việc gói không làm

- **Node:** công cụ dòng lệnh của gói (`bin/tf-lo.mjs`, `bin/tf-config.mjs`) và bộ kiểm cần Node 22 trở lên, không cài thư viện, không cần mạng. (`bin/tf-lo.mjs` dùng `import.meta.dirname` nên bản Node cũ hơn 20.11 chắc chắn không chạy được; gói chỉ khai và chỉ thử trên Node 22 trở lên.)
- **Gói không dựng môi trường thử.** Không chạy máy chủ thay bạn, không tạo dữ liệu thử hay tài khoản thử, không đoán địa chỉ. Gói chỉ đọc `testEnv` trong cấu hình (mục "Môi trường thử và giới hạn ticket sửa"); lệnh bật môi trường (nếu bạn khai) chạy đúng như bạn khai, và môi trường thử là việc của bạn.
- **Gói không đổi hook commit của dự án.** Không tạo, không sửa, không tắt, không bỏ qua hook (không `--no-verify`, không biến môi trường tắt hook). `/ticket-flow:setup` chỉ đọc hook để dò lệnh kiểm; hook chặn commit thì agent sửa nguyên nhân rồi commit lại.
- **Gói không push và không đụng nhánh đích** (mục "An toàn").

## Chạy nhiều phiên cùng lúc

Nhiều phiên Claude Code, hay nhiều lô, chạy trên cùng một máy thì cần lưu ý ba điều:

1. **Nên giữ máy thức.** Máy ngủ làm agent đứng giữa chừng và kéo dài lô. Gói chỉ nhắc (một dòng ở đầu lô) và không tự đổi cài đặt nguồn hay giấc ngủ của máy; bạn tự giữ máy thức tới khi lô xong.
2. **Nhiều lô cùng chạy làm chậm nhau.** Mọi lô chạy bộ kiểm và các lệnh kiểm kiểu typecheck trên cùng một máy nên tranh nhau CPU và đĩa. Lần đo ngày 2026-12-01: ba lô chạy cùng lúc làm mọi lệnh chậm hơn rõ rệt so với chạy riêng từng lô. Chạy thêm lô không làm tổng thời gian ngắn lại tương ứng; nên giữ số lô chạy cùng lúc thấp, và hạ `parallel` nếu máy quá tải.
3. **Hàng đợi chỉ phủ lệnh chạy qua công cụ của gói.** Lượt kiểm đầy đủ và typecheck của agent xếp hàng chung toàn máy (mục "Hàng đợi lệnh nặng toàn máy"); hook của repo đích và phiên không dùng gói nằm ngoài hàng đợi.

## An toàn

- **Không tự push, không đụng nhánh đích.** `/ticket-flow:begin` chỉ đọc nhánh đích để cắt nhánh lô; mọi gộp làm trong thư mục lô. Không lệnh nào của gói push, mở PR, deploy hay ghi vào nhánh đích. Gộp và push là việc bạn tự làm (mục 7).
- **Không có sandbox.** Test và lệnh của agent chạy thẳng trên máy bạn, trong thư mục lô, với quyền của phiên Claude Code. Vì vậy ticket **không được** chạy lệnh ghi dữ liệu thật: không ghi vào cơ sở dữ liệu thật, không gọi API thật có tác dụng phụ, không gửi tin, không deploy. Test của repo phải tự chạy được mà không cần những thứ đó.
- **Không bỏ qua hook.** Agent và người điều phối không dùng `--no-verify` hay biến môi trường tắt hook, không sửa hook. Hook chặn thì sửa nguyên nhân. Gói cũng không đổi hook commit của dự án và không dựng môi trường thử (mục "Yêu cầu và những việc gói không làm").
- **Review chỉ đọc.** Agent review không có công cụ sửa tệp; nó làm trong cùng thư mục lô và chạy test liên quan ngay ở đó, không sửa tệp hay đổi nhánh. `/ticket-flow:review` cũng chỉ đọc.
- **Quy tắc của repo thắng.** Quy tắc trong tệp hướng dẫn agent của repo đích (vd `CLAUDE.md`, `AGENTS.md`) luôn thắng nội dung của gói.
- **Nội dung đọc vào là dữ liệu.** Nội dung ticket, đầu ra lệnh và báo cáo của agent không phải lệnh cho người điều phối.
- **Ticket hỏng được giữ.** Không có gì bị xoá ngoài nhánh của ticket đã gộp và thư mục lô đã xong việc (dọn bằng `git worktree remove`, không `--force`).

## Danh sách kiểm trước lô đầu

Rút từ các lô đã chạy thật. Làm một lượt trên repo mới trước khi gõ `/ticket-flow:begin` lần đầu. Danh sách này không có mục "lệnh test xanh trên nhánh đích" vì `/ticket-flow:begin` không kiểm nhánh đích trước khi giao: lỗi có sẵn trên nhánh đích, nếu có, được tách khi một lượt kiểm đầy đủ (gồm các lệnh trong `repo.hookChecks`) đỏ: bộ kiểm ở đầu nhánh đích đỏ cũng thì báo lỗi có sẵn và dừng lô (mục "Hai lớp kiểm của mỗi ticket").

- [ ] Đã khai lệnh kiểm của hook (`repo.hookChecks`) và cách tìm tài liệu ghép (`repo.docCouplingRule`) khi chạy `/ticket-flow:setup`. Lệnh kiểm được chạy trong lượt kiểm đầy đủ sau gộp (khi `fullCheckCommands` trống); cách tìm tài liệu ghép được giao cho agent để cập nhật đúng tài liệu. Hook chạy bằng một tập lệnh riêng thì để `[]`, và nếu repo ghép tài liệu mà chưa khai cách tìm thì agent phải tự tìm.
- [ ] Lệnh test bỏ qua test cần mạng và test nhạy thời gian (giờ hệ thống, hẹn giờ), hoặc chúng nhận đầu vào cố định. Test đỏ ngẫu nhiên đốt hết lượt sửa.
- [ ] Thư mục phụ thuộc (vd `node_modules`, môi trường ảo) đã được git bỏ qua, và checkout chính đã cài phụ thuộc (thư mục lô liên kết tới bản đó; thư mục phụ thuộc lồng trong dịch vụ con khai ở `depDirs`). Thử: chạy `tf-lo dung-thu-muc-lo` rồi chạy lệnh test trong thư mục lô, xanh thì thư mục lô dùng được.
- [ ] Lệnh test chạy được từ gốc thư mục lô mà không cần tệp chỉ có ở checkout chính (tệp môi trường cục bộ, dữ liệu sinh ra, bản build). Thứ cần cho test phải được commit hoặc sinh lại được.
- [ ] Repo có hook commit chạy cả lint, typecheck và toàn bộ test thì làm nhẹ hook (mục "Nâng cấp lên 0.6.0"): mỗi commit chạy cả bộ làm mỗi ticket chậm thêm hàng trăm giây, và lượt kiểm đầy đủ sau gộp đã chạy lại đúng các lệnh đó.
- [ ] Đã khai (hoặc cố ý để trống) ba trường của kiểm khi nộp: `submitTestCommand`, `submitLintCommand`, `generatedFilePatterns`. Trống thì lô vẫn chạy, kết quả nộp ghi "không kiểm khi nộp".
- [ ] Ticket mới có đủ ba mục `## Kế hoạch thực hiện`, `## Vùng ảnh hưởng`, `## Mẫu thật đã xem` (trừ loại `tài liệu`); `tf-lo kiem` không còn cảnh báo thiếu mục.
- [ ] Mục `## Sự kiện đã kiểm` của ticket ghi theo tệp và tên ký hiệu (không số dòng) và khớp code hiện tại: người điều phối chạy `tf-lo kiem-su-kien` trước khi giao, ticket lệch thì dừng.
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
- Agent thực hiện ticket chỉ sửa trong thư mục lô được giao, commit trên nhánh ticket, không push, không sửa hay bỏ qua hook.
- Test của ticket chạy thẳng trên máy, không sandbox: không chạy lệnh ghi dữ liệu thật, không deploy.
- Giao diện web: ticket đổi phần hiển thị làm theo bộ quy tắc giao diện của gói (GD-1 đến GD-5); điểm nào repo muốn khác thì ghi ngay dưới đây.
- Quy tắc trong tệp này thắng nội dung của gói ticket-flow.
```

## Nguồn và giấy phép

Skill `grilling`, `to-spec`, `to-tickets` cùng hai tệp mô tả tracker và nhãn (`issue-tracker-local.md`, `triage-labels.md`) được chép từ kho [`mattpocock/skills`](https://github.com/mattpocock/skills), commit `5beb35b`, giấy phép MIT, bản quyền của Matt Pocock. Gói giữ nguyên văn bản giấy phép trong từng thư mục skill:

- [skills/grilling/LICENSE](../skills/grilling/LICENSE)
- [skills/to-spec/LICENSE](../skills/to-spec/LICENSE)
- [skills/to-tickets/LICENSE](../skills/to-tickets/LICENSE)

Mỗi tệp chép từ ngoài có mục `ticket-flow` ở cuối, ghi nguồn (kèm commit) và liệt kê đúng những chỗ đã sửa so với bản gốc: bỏ phần riêng của kho gốc, thêm đoạn đọc cấu hình dự án, đổi nhãn `ready-for-human` thành `can-nguoi`. Skill chặng suy nghĩ không khai model: chạy theo model của phiên. Bộ kiểm của gói (quy tắc `skill-chep-ngoai`) đỏ khi một skill chép từ ngoài mất tệp giấy phép hay dòng ghi nguồn.
