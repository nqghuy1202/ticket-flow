# ticket-flow

**Ngôn ngữ / Languages:** Tiếng Việt (bên dưới) · [English](#english)

Plugin Claude Code đóng gói quy trình **grill → spec → ticket → giao agent → review**, chạy trọn trong phiên Claude Code, dùng chung cho mọi dự án. Bạn mô tả việc cần làm bằng một dòng; gói hỏi vặn cho rõ (grill), viết spec (việc chỉ chạm một vùng đi đường nhanh, chỉ một ticket), chia ticket theo chức năng, giao các ticket không đụng vùng cho agent chạy song song, mỗi ticket một worktree riêng, có cổng kiểm hai tầng (từng ticket qua kiểm khi nộp, commit và review độc lập; cả lô qua lượt kiểm đầy đủ chạy nền sau gộp, gom nhóm và chỉ ra đúng ticket gây lỗi), gộp vào một nhánh chung của lô, rồi báo kết quả trung thực kèm số đo việc làm lại. Gói nhắm làm đúng ngay lượt đầu nhưng không hứa không lỗi: nó đo và báo. Gói không bao giờ push hay đụng nhánh đích: đưa code đi là quyết định của bạn.

**Phiên bản hiện tại:** 0.10.0 (khai ở `.claude-plugin/plugin.json`; mỗi lần phát hành tăng số này và dòng này cùng lúc, bộ kiểm đỏ nếu hai nơi lệch nhau).

Hướng dẫn chi tiết (thiết lập, định dạng ticket, loại việc và các mục mới của ticket, luật test chứng minh hành vi, lời giao việc do công cụ sinh, `/ticket-flow:begin` làm gì, vòng tự thử cuối lô và báo cáo thử, môi trường thử và giới hạn ticket sửa, ba loại ticket cần người, tệp số đo của lô và các lệnh ghi mốc, bắt đầu phiên và gián đoạn và chạy lại sau khi bị ngắt, lý do trượt, đường nhanh và đường đầy đủ của chặng suy nghĩ, chia ticket theo chức năng, ba mục mới của ticket và nguồn sửa, kiểm kế hoạch lúc nhận ticket, hai lớp kiểm của mỗi ticket, ghi chú của review, hai câu hỏi một lần của lệnh chạy lô, số đo làm lại và đích 180 giây, gói không hứa không lỗi, hai cách review, hàng đợi lệnh nặng toàn máy, lời lệnh chạy lô tách thành lời chính và bốn tệp tình huống, chạy song song mỗi ticket một worktree, sổ sự kiện và kiểm sự kiện, phát hiện kẹt, số đo của lượt agent, năm trường cấu hình mới, cổng commit nhẹ ở repo đích, giữ mục tiêu và context sạch (bản 0.9.0), kiểm nặng một lần mỗi lô (bản 0.10.0), chuyển từ 0.9.0, chuyển từ 0.8.0, chuyển từ 0.7.0, chuyển từ 0.6.0 lên 0.7.0, nâng cấp lên 0.6.0, nâng cấp lên 0.5.0, đọc báo cáo, tự gộp, bộ quy tắc giao diện, số đo, cổng kiểm hai tầng, vùng chạm, bản đồ hệ thống, phát hiện treo, chạy nhiều phiên cùng lúc, an toàn, những việc gói không làm, danh sách kiểm trước lô đầu): [docs/huong-dan.md](docs/huong-dan.md).

## Cài

Gói nằm trong một repo GitHub có sẵn bản kê chợ plugin, nên cài bằng cơ chế plugin của Claude Code:

```text
/plugin marketplace add <chủ>/<repo>
/plugin install ticket-flow@ticket-flow
```

- `<chủ>/<repo>` là repo GitHub chứa gói (chủ sở hữu và tên repo).
- Repo riêng tư: Claude Code tải chợ plugin bằng git, dùng thông tin đăng nhập git sẵn có trên máy, và chạy git **không có lời nhắc tương tác** (không hỏi mật khẩu, không hỏi passphrase). Vì vậy thông tin đăng nhập phải dùng được mà không cần gõ gì:
  - HTTPS: chạy `gh auth login` rồi `gh auth setup-git` để git dùng thông tin đăng nhập của GitHub CLI.
  - SSH: khoá SSH đã thêm vào GitHub, không đòi passphrase (hoặc đã nạp vào `ssh-agent`), và `github.com` đã có trong `known_hosts`.
- Cập nhật gói một chỗ cho mọi dự án:
  - Người phát hành: mỗi lần phát hành phải **tăng `version`** trong `.claude-plugin/plugin.json` (vd `0.1.0` → `0.1.1`). Claude Code chỉ đưa bản mới cho người dùng khi `version` đổi; đẩy commit mới mà giữ nguyên `version` thì người dùng vẫn ở bản cũ.
  - Người dùng: `/plugin marketplace update ticket-flow`, rồi `/reload-plugins` hoặc mở phiên mới.

Lệnh của gói luôn gọi kèm tiền tố tên gói: `/ticket-flow:<lệnh>`.

## Quy trình sáu bước

| # | Lệnh | Làm gì |
|---|---|---|
| 1 | `/ticket-flow:setup` | Một lần cho mỗi dự án: tự dò repo, hỏi lệnh test, nhánh đích, ngôn ngữ; ghi `.claude/ticket-flow.json` sau khi bạn duyệt. |
| 2 | `/ticket-flow:start` | Tóm tắt yêu cầu thành ba dòng, kiểm điều kiện, grill theo vòng (dùng skill `/ticket-flow:grilling`). |
| 3 | `/ticket-flow:to-spec` | Tổng hợp hội thoại thành spec, không phỏng vấn lại; bạn duyệt. |
| 4 | `/ticket-flow:to-tickets` | Chia ticket lát cắt dọc, mỗi ticket khai ticket nào chặn nó; bạn duyệt trước khi ghi tệp. |
| 5 | `/ticket-flow:begin` | Nhận các ticket không đụng vùng vào worktree riêng và giao agent chạy song song theo `parallel`, nộp và gộp vào nhánh lô, review cả lô (lô nhỏ) hoặc từng ticket (lô lớn), kiểm đầy đủ chạy nền sau gộp qua hàng đợi lệnh nặng, ghi kết quả và số đo thời gian vào tệp ticket, dọn worktree khi xong. |
| 6 | `/ticket-flow:review` | Chỉ đọc: báo từng ticket, bảng thời gian, phần tổng hợp và số đo cả lô so với đích thời gian lô (`batchTargetSeconds`), xem thay đổi thật trên nhánh lô, nói rõ cái gì chưa kiểm được. |

Ví dụ một dòng cho mỗi lệnh:

```text
/ticket-flow:setup
/ticket-flow:start Thêm nút xuất CSV cho danh sách đơn hàng | dùng thư viện đã có, không thêm phụ thuộc | người dùng tải được tệp CSV đúng bộ lọc đang chọn
/ticket-flow:to-spec
/ticket-flow:to-tickets
/ticket-flow:begin .scratch/xuat-csv/issues
/ticket-flow:review .scratch/xuat-csv/issues
```

`to-spec`, `to-tickets` và `grilling` là skill của gói, gọi được trực tiếp như lệnh (`/ticket-flow:grilling <kế hoạch>` khi chỉ muốn hỏi vặn một ý tưởng). Mỗi lượt của chặng suy nghĩ kết bằng một dòng `Bước tiếp theo: …` nêu đúng lệnh cần gõ tiếp.

## Quy tắc giao diện và số đo

- **Bộ quy tắc giao diện** ([docs/quy-tac-giao-dien.md](docs/quy-tac-giao-dien.md), GD-1 đến GD-5): bộ quy tắc mặc định cho web trên màn hình máy tính (từ 1280 trở lên), áp cho ticket đổi phần hiển thị khi cấu hình `repo.webUi` bật. Tệp hướng dẫn agent của repo đích thắng khi mâu thuẫn. Cách ghi đè và vai trò của hai agent ở [hướng dẫn](docs/huong-dan.md).
- **Cấu hình mới** trong `.claude/ticket-flow.json`: `repo.webUi` (mặc định `false`), `repo.astryx` (`false`), `repo.docCouplingRule` (trống), `repo.hookChecks` (`[]`), `maxCriteria` (3). `/ticket-flow:setup` tự dò hoặc hỏi; bảng đầy đủ ở [hướng dẫn](docs/huong-dan.md).
- **Số đo:** mỗi ticket đã xong ghi thời gian từng chặng, loại và lý do của từng lần trượt (hook, test, review, xung đột, thiếu commit, kiểm đợt gộp). Lệnh con `tong-hop` của `bin/tf-lo.mjs` và `/ticket-flow:review` tổng hợp theo lô và so thời gian cả lô với đích 600 giây (chưa phải cam kết). Các lệnh con `kiem`, `frontier`, `tong-hop` nhận `--tieu-chi-toi-da N` để đặt mức gợi ý số tiêu chí của ticket (vượt chỉ cảnh báo). Cách đọc ở mục "Số đo và mục tiêu 600 giây" của [hướng dẫn](docs/huong-dan.md).

## Một làn (bản chạy thử)

`/ticket-flow:lan <mô tả việc>` chạy một chức năng trong một làn, nằm cạnh `/ticket-flow:begin` (ba lệnh còn lại không đổi).

- **Khi nào dùng:** việc từ 1 đến 5 mốc, nhỏ hoặc vừa, muốn duyệt một lần rồi nhận kết quả. Việc lớn có phần độc lập thì vẫn dùng `/ticket-flow:begin`; việc trên 5 mốc nên tách đôi.
- **Cách chạy:** bạn duyệt một trang duy nhất (mục tiêu, ví dụ số, danh sách mốc). Sau đó một agent làm lần lượt các mốc trong một worktree, mỗi mốc một commit kèm test liên quan; một reviewer chỉ đọc xem mốc trước trong lúc agent viết mốc sau; cuối cùng chạy một lượt kiểm đầy đủ và nhận kết luận review.
- **Đích thời gian:** 8 phút cho việc nhỏ (1 mốc), 20 phút cho việc vừa (2 đến 5 mốc), tính từ lúc duyệt, không tính thời gian chờ bạn trả lời. Chạm đích mà chưa xong thì bạn được báo phần đã xong và phần còn lại, agent làm tiếp.
- **Đây là bản chạy thử:** chưa có vòng tự thử cuối lô, nên bạn tự mở xem kết quả. Chưa thành cách mặc định; chỉ đổi khi bản thử thắng. Chi tiết ở mục "Một làn (bản chạy thử)" của [hướng dẫn](docs/huong-dan.md).

## Chạy lô nhanh hơn

Điều đổi ở bản này (giải thích đầy đủ ở [hướng dẫn](docs/huong-dan.md)):

- **Cổng kiểm hai tầng:** cổng của từng ticket là commit mới, sạch, kiểm khi nộp và review đạt; test của cả lô chạy ở lượt kiểm đầy đủ trên nhánh lô theo `fullCheckTiming`. Đánh đổi: lỗi liên ticket lộ ra ở lượt kiểm đầy đủ chứ không ở cổng của ticket. Agent thực hiện chỉ chạy test liên quan và commit một lần.
- **Vùng chạm:** ticket khai `**Vùng chạm:**` để nhận phần trích bản đồ của vùng đó và để xếp lịch: ticket không đụng vùng chạy song song, ticket trùng vùng chạy lần lượt.
- **Bản đồ hệ thống:** tệp mô tả repo theo vùng (`repo.systemMap`), giữ mới bằng cách chỉ dò lại vùng đã đổi.
- **Danh mục kiểm của agent review:** bảy mục bảo mật và hiệu năng, có vi phạm thì trượt.
- **Số đo mới:** tổng thời gian lô, phần làm, chờ, tạm dừng, vượt mục tiêu (chỉ để soi, không agent nào bị dừng vì vượt), phát hiện treo.
- **Bốn trường cấu hình mới:** `ticketTargetSeconds` (180), `silenceThresholdSeconds` (600), `repo.docUpdateTiming` (`cung-commit`), `repo.systemMap` (`null`); mặc định của `ticketTargetSeconds` được hạ xuống 180 ở bản 0.8. Mức suy luận mặc định của chặng thực hiện là `medium`. Repo đang dùng bản trước chạy lại `/ticket-flow:setup` để nhận chúng.
- **Chạy nhiều phiên cùng lúc:** nên giữ máy thức; nhiều lô cùng chạy làm chậm nhau; lượt kiểm đầy đủ và typecheck của agent xếp hàng chung toàn máy qua `tf-lo xep-hang`.

## Giữ mục tiêu và context sạch (bản 0.9.0)

Bản 0.9.0 giải hai vấn đề: lô hay đi lệch khỏi việc ban đầu, và phiên điều phối hay đầy context (giải thích đầy đủ ở [hướng dẫn](docs/huong-dan.md)):

- **Thẻ mục tiêu và khoá:** cuối grill, gói ghi thẻ `muc-tieu.md` cạnh thư mục ticket (vấn đề cần giải quyết, các dòng mục tiêu M1, M2, …, kết quả mong muốn, ngoài phạm vi). Bạn duyệt thẻ bằng `tf-lo duyet-muc-tieu`; từ lúc duyệt thẻ bị khoá, sửa thẻ thì `tf-lo kiem` báo lỗi cho tới khi duyệt lại.
- **Dòng phục vụ:** mỗi ticket (kể cả ticket sửa) khai `**Phục vụ:** M1, …`; ticket thiếu dòng này hay trỏ tới mã không có trong thẻ là lỗi lô.
- **Việc ngoài mục tiêu:** việc phát sinh mà không phục vụ mục tiêu nào được ghi vào danh sách riêng (`tf-lo ghi-ngoai-muc-tieu`), không tự thành ticket; `/ticket-flow:review` in danh sách đó như ứng viên cho lô sau.
- **Lời giao và báo cáo ra tệp:** lời giao việc ghi vào tệp trong thư mục lô, người điều phối chỉ nhận đường dẫn và vài dòng tóm tắt; agent ghi báo cáo đầy đủ ra tệp và trả tối đa 10 dòng, báo cáo gửi lặp được bỏ qua.
- **Log lượt kiểm:** đầu ra của lượt kiểm đầy đủ ghi vào tệp log; lượt xanh in một dòng, lượt đỏ in tối đa 20 dòng cuối kèm đường dẫn log.
- **Mốc nghỉ sạch:** sau mỗi `cleanBreakEvery` ticket đạt, lệnh chạy lô nhắc (hoặc dừng ở điểm an toàn) để bạn xoá context rồi gọi lại lệnh mà lô chạy tiếp đúng chỗ.
- **Số đo ký tự:** công cụ cộng số ký tự nó đã in cho phiên chính theo từng phiên; `/ticket-flow:review` in mỗi phiên một dòng, số này không gồm báo cáo của agent và lời lệnh, chỉ để so giữa các lô.
- **Báo cáo cuối lô đối chiếu mục tiêu:** mục "Đối chiếu mục tiêu" cho mỗi dòng mục tiêu và mỗi dòng kết quả mong muốn một kết luận (đạt kèm ticket chứng minh, chưa đạt, không kiểm được); lô không có thẻ ghi "lô không có thẻ mục tiêu".

## Kiểm nặng một lần mỗi lô (bản 0.10.0)

Hook commit nặng (lint, typecheck, cả bộ test ở mỗi commit) là nguồn chậm lớn của lô: mỗi ticket commit vài lần, nên một lô có thể chạy cả bộ test hàng chục lần. Bản 0.10.0 cho lệnh kiểm nặng chạy một lần mỗi lô mà độ chính xác không giảm (giải thích đầy đủ ở [hướng dẫn](docs/huong-dan.md), mục "Kiểm nặng một lần mỗi lô (bản 0.10.0)"):

- **Cổng commit nhẹ do lệnh thiết lập soạn:** `/ticket-flow:setup` chạy `tf-config cong-nhe` ở chế độ xem, in bản sửa hook (tệp, từng dòng trước và sau, lệnh nặng bị bọc): nhánh `ticket/*` bỏ qua lint, typecheck và test, phần kiểm nhẹ của hook giữ nguyên, nhánh lô và nhánh đích chạy đủ như cũ. Chỉ khi bạn duyệt, `cong-nhe --ghi` mới ghi vào tệp hook (bạn tự commit) và đặt `repo.lightCommitGate` là `true`; `cong-nhe --go` trả hook về như cũ. Hook là cấu hình của công cụ khác (lefthook, pre-commit framework) hay không bọc được từng dòng thì công cụ từ chối ghi và bạn sửa tay theo cùng ý.
- **Lệnh bù cuối lô:** khi cổng nhẹ bật, lượt kiểm đầy đủ cuối lô phải gồm mọi lệnh hook đã bỏ trên nhánh ticket (`repo.hookChecks`); thiếu lệnh nào trong `fullCheckCommands` thì `tf-lo kiem` báo lỗi nêu đúng lệnh thiếu và lô không chạy.
- **Bộ test tích luỹ ở cổng nộp:** kiểm khi nộp chạy `submitTestCommand` với tệp test của ticket đang nộp (kế hoạch và dòng "phải giữ") cộng tệp test của mọi ticket đã gộp trước đó trong lô, bỏ trùng; đỏ thì agent của ticket đang nộp sửa.
- **Agent không chạy lệnh nặng:** lời giao nêu sẵn lệnh test của ticket; agent thực hiện chỉ chạy các tệp test của ticket, typecheck tối đa một lần; agent review không chạy lint, typecheck hay cả bộ test.
- **Cảnh báo đầu lô:** cổng nhẹ chưa bật mà hook nặng thì lệnh chạy lô in một dòng "Cảnh báo hook nặng", kèm giây hook và phần trăm của lô gần nhất nếu có, và lời giao dặn agent gom mọi thay đổi rồi commit một lần mỗi lượt.
- **Số đo lệnh nặng:** tổng kết lô (`tf-lo tong-hop`, khoá `heavy`) nêu số commit qua hook nặng, số lần agent tự chạy test và typecheck, số lượt kiểm đầy đủ, tổng giây hook và phần của nó trong thời gian thực hiện; hook từ 20% trở lên mà cổng nhẹ chưa bật thì công cụ gợi ý bật.

Gói không sửa hook khi chưa được duyệt, và lệnh chạy lô không bao giờ sửa hay bỏ qua hook. Không có trường cấu hình mới: repo đã có cấu hình chạy như cũ (mục "Chuyển từ 0.9.0" của [hướng dẫn](docs/huong-dan.md)).

## Chuyển từ 0.8.0

Lô đang dở không có thẻ vẫn chạy tiếp: `tf-lo kiem` chỉ bị cảnh báo (một cảnh báo cho cả lô), không chặn. Ba trường cấu hình mới đều có mặc định, nên cấu hình cũ thiếu chúng vẫn hợp lệ: `maxTickets` (số ticket tối đa của một lô, mặc định 8), `cleanBreakEvery` (số ticket đạt giữa hai mốc nghỉ sạch, mặc định 5) và `cleanBreakMode` (`nhac` hoặc `dung`, mặc định `nhac`). Muốn thêm thẻ cho lô đang dở: viết `muc-tieu.md` cạnh thư mục ticket với bốn mục (mục "Làm gì" có các dòng M1, M2, …), chạy `tf-lo duyet-muc-tieu <tệp thẻ>`, rồi thêm dòng `**Phục vụ:** M1` vào từng ticket; từ lúc có thẻ, ticket thiếu dòng đó là lỗi lô. Chi tiết ở mục "Chuyển từ 0.8.0" của [hướng dẫn](docs/huong-dan.md).

## Đúng ngay lượt đầu (bản 0.8.0)

Bản 0.8.0 nhắm mỗi ticket làm một lần là xong, và lỗi lộ ngay ở ticket gây ra nó. Gói không hứa không lỗi: cái gói cam kết là hai số đo ở mỗi lô, tỉ lệ đạt lượt đầu và tỉ lệ làm lại, để bạn thấy chất lượng có lên thật hay không (giải thích đầy đủ ở [hướng dẫn](docs/huong-dan.md)):

- **Ba mục mới của ticket và dòng nguồn sửa:** `## Kế hoạch thực hiện` (sửa tệp nào, ký hiệu nào, viết test nào), `## Vùng ảnh hưởng` (nơi gọi và phụ thuộc: phải sửa theo hay phải giữ kèm test) và `## Mẫu thật đã xem` (cấu trúc của dữ liệu thật, không chép nội dung dòng); ticket sửa khai `**Nguồn sửa:**` (`vòng thử`, `ghi chú review`, `người dùng báo`, `nhánh lô cũ`). Ticket thiếu ba mục chỉ bị cảnh báo.
- **Kiểm kế hoạch lúc nhận ticket:** `tf-lo nhan-ticket` kiểm kế hoạch còn khớp code; lệch thì ticket dừng ở `can-nguoi`, agent không đoán.
- **Hai lớp kiểm của mỗi ticket:** kiểm khi nộp (test kê trong kế hoạch và vùng ảnh hưởng, lint trên tệp đã sửa) trước review, và kiểm đầy đủ chạy nền sau gộp, có gom nhóm và tìm thủ phạm để chỉ ticket gây lỗi bị gửi lại; lô chỉ xanh khi trạng thái cuối của nhánh lô đã qua một lượt kiểm đầy đủ xanh.
- **Luồng ghi chú của review:** ghi chú nằm trong tệp ticket đã chạm được sửa ngay (chặng `sua-ghi-chu`, không tính là trượt); ghi chú còn lại gom thành danh sách "Ghi chú đáng thành ticket" ở tổng kết lô.
- **Hai câu hỏi một lần của lệnh chạy lô:** môi trường thử còn trống mà lô có kịch bản thử; nhánh lô đang sau nhánh đích. Cả hai câu trả lời được ghi vào tệp mốc của lô (câu về nhánh lô cũ bằng `tf-lo ghi-tra-loi-nhanh-lo-cu`), nên chạy lại lô không hỏi lại.
- **Số đo làm lại:** số ticket sửa trên tổng ticket cho agent (chia theo nguồn), giây làm lại và tỉ lệ, giây hook so với đích; đích mỗi ticket là 180 giây gồm cả review, chỉ để đo và báo.
- **Việc bắt buộc của agent review:** ba việc đối chiếu kế hoạch là một bước riêng, không bỏ được; ở lượt review cả lô, mỗi ghi chú mang nhãn `[ticket NN]` để biết ghi chú thuộc ticket nào.
- **Số đo chặng và thời gian lô đúng:** mở chặng review tự đóng, tại cùng mốc giờ, chặng thực hiện, sửa lại hay sửa ghi chú còn mở của chính ticket đó, nên không giây nào bị đếm hai lần. Lô đã xanh rồi được mở lại (thêm ticket sửa) thì khoảng nghỉ giữa mốc xanh và lần mở chặng kế tiếp được trừ khỏi tổng thời gian lô và nêu riêng (`greenGapSeconds`, `greenGapCount`).
- **Nhận ticket kiểm cấu hình trước:** `tf-lo nhan-ticket` kiểm toàn bộ cấu hình của repo trước mọi thao tác ghi; cấu hình sai thì thoát mã gọi sai kèm tên trường, không để lại worktree, nhánh hay chặng dở.
- **Số in dễ đọc:** đầu ra chữ của `tf-lo tong-hop` in số từ 1.000 trở lên có dấu chấm ngăn hàng nghìn (3832 thành `3.832`); đầu ra JSON và dòng số đo trong tệp ticket giữ số thô.
- **Chuyển từ 0.7.0:** lô đang dở chạy tiếp; xem mục "Chuyển từ 0.7.0" của hướng dẫn.

Các trường cấu hình mới hoặc đổi trong `.claude/ticket-flow.json`:

| Trường | Nghĩa | Mặc định |
|---|---|---|
| `submitTestCommand` | Lệnh chạy test theo danh sách tệp để kiểm khi nộp | trống |
| `submitLintCommand` | Lệnh lint theo danh sách tệp để kiểm khi nộp | trống |
| `generatedFilePatterns` | Mẫu tên tệp do hook hay công cụ sinh ra, được trả về như cũ khi nộp | `[]` |
| `ticketTargetSeconds` | Mục tiêu thời gian mỗi ticket, giây, gồm cả review (đổi từ 600 xuống 180) | 180 |
| `fullCheckTiming` | Thời điểm kiểm đầy đủ: `moi-dot` (sau mỗi lần gộp) hoặc `cuoi-lo` (một lần khi mọi ticket đã gộp); có tác dụng trở lại | `moi-dot` |
| `maxTickets` | Số ticket tối đa của một lô (số nguyên dương) | 8 |
| `cleanBreakEvery` | Khoảng ticket đạt giữa hai mốc nghỉ sạch (số nguyên dương) | 5 |
| `cleanBreakMode` | Chế độ mốc nghỉ: `nhac` (chỉ nhắc rồi chạy tiếp) hoặc `dung` (dừng hẳn ở điểm an toàn) | `nhac` |

Bảng đầy đủ mọi trường ở [hướng dẫn](docs/huong-dan.md).

## Lô cỡ hai chức năng trong 10 phút (bản 0.7.0)

Bản 0.7.0 đặt đích cho cả lô (`batchTargetSeconds`): khoảng 600 giây từ lúc gọi lệnh chạy lô tới lúc nhánh lô qua review và lượt kiểm đầy đủ xanh (lô thật gần nhất của bản trước mất 7365 giây cho hai chức năng). Đích chỉ để soi, không agent nào bị dừng vì vượt. Điều đổi (giải thích đầy đủ ở [hướng dẫn](docs/huong-dan.md)):

- **Đường nhanh và đường đầy đủ:** việc chỉ chạm một vùng được viết thẳng thành một ticket sau grill, duyệt một lần rồi chạy, không có spec; việc lớn vẫn có spec. Grill chốt mỗi quy tắc có đơn vị, mốc hay biên bằng một ví dụ số do bạn xác nhận.
- **Chia ticket theo chức năng:** mỗi chức năng một ticket xuyên các tầng; chỉ tách khi hai phần khai vùng chạm rời nhau.
- **Chạy song song, mỗi ticket một worktree:** ticket không đụng vùng chạy cùng lúc theo `parallel`; `tf-lo nhan-ticket` và `tf-lo nop-ticket` gộp các bước rời của người điều phối thành mỗi ticket hai lệnh.
- **Hai cách review:** lô có số ticket cho agent không quá `batchReviewThreshold` (3) được review cả lô một lượt, cùng lúc với lượt kiểm đầy đủ; lô lớn hơn review từng ticket, chạy nền.
- **Không kiểm nhánh đích trước khi giao ticket:** bản 0.7.0 bỏ lượt kiểm đó; lượt kiểm đầy đủ từ bản 0.8 chạy sau gộp (mục "Đúng ngay lượt đầu (bản 0.8.0)").
- **Hàng đợi lệnh nặng toàn máy:** `tf-lo xep-hang` cho mọi phiên trên máy dùng chung số chỗ `heavySlots` khi chạy lệnh nặng; thời gian chờ hàng đợi của lô vào phần tổng hợp.
- **Năm trường cấu hình mới:** `batchTargetSeconds` (600), `batchReviewThreshold` (3), `parallel` (1), `heavySlots` (1), `repo.lightCommitGate` (`false`).
- **Cổng commit nhẹ ở repo đích:** hook chạy nhẹ trên nhánh `ticket/*`; lời giao việc dặn agent tự chạy test liên quan và typecheck một lần.
- **Chuyển từ 0.6.0:** chạy lại `/ticket-flow:setup`, đặt cổng commit nhẹ, rồi chạy một lô thật; xem mục "Chuyển từ 0.6.0 lên 0.7.0" của hướng dẫn.

## Từ bản 0.6.0 (còn giá trị)

- **Hook nhẹ, kiểm nặng ở lượt kiểm đầy đủ:** gói vẫn cấm bỏ qua hook; repo đích bỏ phần chạy lệnh của cổng kiểm trong hook, còn lint, typecheck và toàn bộ test chạy ở lượt kiểm đầy đủ. Agent thực hiện chạy typecheck đúng một lần trước commit, gọi lệnh dài với thời hạn 600000 ms và không viết vòng chờ.
- **Sổ sự kiện và kiểm sự kiện:** điều agent phải tự dò vào sổ; sự kiện hai ticket xác nhận thì đi vào lời giao việc; `tf-lo kiem-su-kien` bắt ticket lệch code trước khi giao.
- **Phát hiện kẹt:** cùng một dấu lỗi gặp lần thứ ba thì nhắc, còn lặp thì đánh dấu cho người; không bao giờ tự dừng agent.
- **Bốn số đo mới mỗi ticket:** số lần commit, thời gian hook, số lượt gọi công cụ, số token; mục tiêu mỗi ticket do `ticketTargetSeconds` khai (bản 0.8 đổi mặc định sang 180 giây; cấu hình cũ giữ giá trị đã ghi).
- **Ba trường cấu hình mới:** `depDirs` (`["node_modules"]`), `typecheckCommand` (trống), `fullCheckCommands` (`[]`); mặc định mới `maxCriteria` 3.
- **Nâng cấp:** repo đích có năm việc phải làm (làm nhẹ hook, khai lại lệnh kiểm của hook, lệnh typecheck, lệnh của lượt kiểm đầy đủ, thư mục phụ thuộc lồng) rồi nghiệm thu bằng một lô thật; xem mục "Nâng cấp lên 0.6.0" của hướng dẫn.

## Chính xác và tự thử

Điều gói thêm để kết quả lô chính xác hơn và tự thử trước khi tới tay bạn (giải thích đầy đủ ở [hướng dẫn](docs/huong-dan.md)):

- **Loại việc và các mục mới của ticket:** ticket khai `**Loại việc:**` (`thêm mới`, `chuyển đổi`, `logic`, `rà toàn bộ`, `tài liệu`) và có mục theo loại (`## Hiện trạng phải giữ`, `## Ca hỏng`, `## Danh sách`), kèm `## Sự kiện đã kiểm` (đối chiếu với code lúc viết, có commit) và `## Kịch bản thử`; công cụ kiểm lô từ chối ticket thiếu mục.
- **Luật test chứng minh hành vi:** tiêu chí hành vi phải có test gọi code thật; agent thực hiện phải thấy test đỏ trước khi sửa; agent review trượt tiêu chí hành vi chỉ có test dò chuỗi trong mã nguồn, và trả kết luận theo một định dạng duy nhất có mục "Đối chiếu sự kiện".
- **Lời giao việc do công cụ sinh:** lệnh con `giao-viec` của `bin/tf-lo.mjs` sinh lời giao việc từ tệp ticket và cấu hình; người điều phối đưa nguyên đầu ra, không thêm sự kiện về code. Ticket thiếu hay sai thì dừng ở `can-nguoi`; bạn sửa rồi đổi `Status` về `ready-for-agent` mới chạy lại.
- **Môi trường thử và giới hạn ticket sửa:** `testEnv.target`, `testEnv.login`, `testEnv.allowWrite` (mặc định trống, trống, `false`) và `maxFixTickets` (3) trong `.claude/ticket-flow.json`. Gói không dựng môi trường thử.
- **Vòng tự thử cuối lô và báo cáo thử:** hết việc của agent, người điều phối tự thử các kịch bản trên nhánh lô, ghi `bao-cao-thu.json`, viết ticket sửa cho lỗi do lô gây ra (tối đa `maxFixTickets` cho mỗi mã lỗi), rồi `/ticket-flow:review` báo kết quả vòng thử.
- **Ba loại ticket cần người:** duyệt, kiểm mắt sau vòng tự thử, việc ngoài repo; việc soạn review bảo mật và hướng dẫn vận hành chia cho agent.
- **Gói không làm:** dựng môi trường thử, đổi hook commit của dự án.

## Rút ngắn thời gian lô

Điều gói thêm để số đo của lô không mất khi bị ngắt, biết vì sao ticket trượt, lời lệnh chạy lô gọn hơn và chọn được lúc kiểm đầy đủ (giải thích đầy đủ ở [hướng dẫn](docs/huong-dan.md)):

- **Tệp số đo của lô:** người điều phối không xem đồng hồ; mỗi mốc (chặng, chờ, tạm dừng, sự cố treo, mốc lô, lượt kiểm đầy đủ) do một lệnh của `bin/tf-lo.mjs` ghi, công cụ tự lấy giờ và ghi xuống `so-do-lo.json` trong thư mục lô. `tf-lo ghi` tự tính số giây từng chặng từ tệp đó.
- **Bắt đầu phiên và gián đoạn:** `bat-dau-phien` ở đầu mỗi lần chạy lô đóng mốc còn mở của phiên trước và ghi khoảng bị ngắt là gián đoạn, tách khỏi mọi chặng. Phần việc agent làm sau mốc cuối cùng trên đĩa bị tính vào gián đoạn, nên số đo của ticket bị ngắt có thể thấp hơn thực tế.
- **Lý do trượt:** mỗi lần trượt có loại và một dòng lý do (`ghi-truot`), hiện trong mục kết quả của ticket, trong phần tổng hợp của lô và trong `/ticket-flow:review`; công cụ từ chối ghi kết quả cuối khi số lần trượt không khớp số lần sửa.
- **Lượt kiểm đầy đủ:** chạy nền sau gộp theo trường `fullCheckTiming` (`moi-dot` hoặc `cuoi-lo`; trường này có tác dụng trở lại từ bản 0.8 và `/ticket-flow:setup` hỏi nó).
- **Lời lệnh chạy lô gọn:** lời chính của `/ticket-flow:begin` giữ đường đi thường gặp; bốn tình huống ít gặp (vòng tự thử, tài liệu ghép cuối lô, phát hiện treo và tạm dừng, chạy lại sau khi bị ngắt) nằm ở bốn tệp trong `docs/begin/`, không thành lệnh mới.
- **Nâng cấp:** các tham số thời gian cũ của `tf-lo ghi` và `tf-lo moc-lo` đã bỏ; lô đang chạy dở bằng bản cũ phải chạy xong trước khi nâng bản. Chi tiết ở mục "Nâng cấp lên 0.5.0" của hướng dẫn.

## Model theo chặng

Giá trị mặc định (khoá `stages` trong `.claude/ticket-flow.json`):

| Chặng | Khoá cấu hình | Model | Mức suy luận | Khai ở đâu |
|---|---|---|---|---|
| Agent thực hiện ticket | `stages.implementer` | `claude-sonnet-5-5` | `medium` | Tệp agent `agents/implementer.md` |
| Agent review ticket | `stages.reviewer` | `claude-sonnet-5-5` | `high` | Tệp agent `agents/reviewer.md` |

Lưu ý:

- Chặng suy nghĩ (lệnh `start`, `review`, skill `grilling`, `to-spec`, `to-tickets`) không khai model hay mức suy luận: chạy theo model và mức suy luận của phiên Claude đang dùng. Muốn đổi thì đổi model của phiên (`/model`).
- Hai agent cố định model trong tệp agent của gói, không phụ thuộc model của phiên. Người điều phối (`/ticket-flow:begin`) chạy theo model của phiên.
- Đổi model hay mức suy luận: sửa `stages` trong `.claude/ticket-flow.json` của repo (hoặc chạy lại `/ticket-flow:setup`). Mức hợp lệ: `low`, `medium`, `high`, `xhigh`, `max`. Với hai agent, `/ticket-flow:begin` truyền model của cấu hình khi công cụ giao việc cho phép; không truyền được thì nói rõ là agent chạy model khai trong tệp agent.

## Chạy bộ kiểm của gói

Cần Node 22 trở lên. Không cài thư viện, không cần mạng. Từ gốc repo:

```sh
node --test
```

(`npm test` chạy đúng lệnh này.)

Bộ kiểm soát toàn bộ gói theo quy tắc chung (mỗi quy tắc một tệp trong [`lib/check/rules/`](lib/check/rules/)), nên thêm lệnh, skill hay agent mới là được soát ngay:

- `ban-ke-plugin`: bản kê plugin (`.claude-plugin/plugin.json`) và chợ plugin hợp lệ, thư mục thành phần nằm ở gốc gói;
- `json-hop-le`: mọi tệp `.json` là JSON hợp lệ;
- `phan-dau-tep`: lệnh (`commands/*.md`) có `description`; skill (`skills/<tên>/SKILL.md`) và agent (`agents/*.md`) có `name`, `description`; `model` không trống, `effort` là mức hợp lệ;
- `noi-dung-cam`: không tệp nào chứa đường dẫn tuyệt đối của một máy, tên dự án gốc hay dấu vết phần mềm quản lý ticket cũ;
- `lien-ket-noi-bo`: liên kết nội bộ trong tài liệu trỏ tới tệp có thật;
- `khong-mang-khong-thu-vien`: mã chỉ dùng mô-đun có sẵn của Node, không dùng mạng, lệnh test là `node --test`;
- `skill-chep-ngoai`: skill chép từ ngoài còn tệp `LICENSE` và dòng ghi nguồn kèm commit.
- `quy-tac-giao-dien`: tài liệu [bộ quy tắc giao diện](docs/quy-tac-giao-dien.md) đủ mã GD-1 đến GD-5, câu phạm vi máy tính và câu repo đích thắng khi mâu thuẫn.

Ngoài các quy tắc chung, mỗi phần có test riêng trong `test/` (lệnh, agent, CLI, cấu hình, tài liệu). Thư mục làm việc `.scratch/` (spec, ticket) và `node_modules/` nằm ngoài phạm vi soát.

### Thêm kiểm

- Quy tắc chung cho cả gói: thêm một tệp vào [`lib/check/rules/`](lib/check/rules/) export `id`, `description`, `check(ctx)` (trả mảng `{ file, line?, message }`). Bộ kiểm tự nạp, không phải sửa tệp nào khác; nhớ thêm tên quy tắc vào danh sách trên.
- Kiểm riêng của một tính năng: viết tệp test mới trong `test/`, dùng lại `checkFixture`, `makeFixture` ở [`lib/check/fixture.mjs`](lib/check/fixture.mjs) và `parseFrontmatter`, `createContext`, `PACKAGE_ROOT` ở [`lib/check/index.mjs`](lib/check/index.mjs).

## Nguồn và giấy phép

Skill `grilling`, `to-spec`, `to-tickets` và hai tệp mô tả tracker, nhãn đi kèm được chép từ [`mattpocock/skills`](https://github.com/mattpocock/skills) (commit `5beb35b`, giấy phép MIT), có sửa để đọc cấu hình của gói. Mỗi skill giữ tệp giấy phép ([grilling](skills/grilling/LICENSE), [to-spec](skills/to-spec/LICENSE), [to-tickets](skills/to-tickets/LICENSE)) và mục `ticket-flow` ở cuối tệp ghi nguồn cùng danh sách thay đổi. Chi tiết ở mục "Nguồn và giấy phép" của [hướng dẫn](docs/huong-dan.md).

---

<a id="english"></a>

# ticket-flow (English)

A Claude Code plugin that packages the **grill → spec → ticket → agent → review** workflow. It runs entirely inside a Claude Code session and is shared across all your projects. You describe the work in one line; the plugin interrogates the idea until it is clear (grill), writes a spec (work that touches a single area takes the fast path: one ticket, no spec), splits the work into tickets by feature, hands tickets that do not share an area to agents running in parallel, one worktree per ticket, behind a two-tier gate (each ticket: a clean new commit, a submit check and an independent review; the whole batch: a full check that runs in the background after merges, groups waiting tickets and pins down the ticket that broke it), merges everything into one shared batch branch, and reports the result honestly with rework metrics. It aims for right-the-first-time but does not promise zero defects: it measures and reports. The plugin never pushes and never touches the target branch: shipping code is your decision.

**Current version:** 0.10.0 (declared in `.claude-plugin/plugin.json`; every release bumps that number and the version line of this file together, and the package check fails when they differ).

The detailed guide is written in Vietnamese: [docs/huong-dan.md](docs/huong-dan.md). It covers setup, the ticket format, work kinds, the behaviour-proving test rule, tool-generated assignments, what `/ticket-flow:begin` does, the end-of-batch self-test round, batch metrics, the two review modes, the machine-wide heavy command queue, heavy checks once per batch (0.10.0), parallel runs, upgrading (including coming from 0.9.0), safety, and the checklist before a first batch.

## Install

The plugin lives in a GitHub repository that already contains a plugin marketplace manifest, so it installs through the Claude Code plugin mechanism:

```text
/plugin marketplace add <owner>/<repo>
/plugin install ticket-flow@ticket-flow
```

- `<owner>/<repo>` is the GitHub repository that holds the plugin.
- Private repository: Claude Code fetches the marketplace with git, using the git credentials already on the machine, and runs git **without interactive prompts** (no password prompt, no passphrase prompt). The credentials must therefore work without typing anything:
  - HTTPS: run `gh auth login`, then `gh auth setup-git`, so git uses the GitHub CLI credentials.
  - SSH: the SSH key is added to GitHub, needs no passphrase (or is loaded in `ssh-agent`), and `github.com` is in `known_hosts`.
- Updating the plugin in one place for every project:
  - Publisher: every release must **bump `version`** in `.claude-plugin/plugin.json`. Claude Code only delivers a new build when `version` changes; pushing new commits with the same `version` leaves users on the old build.
  - User: `/plugin marketplace update ticket-flow`, then `/reload-plugins` or open a new session.

Plugin commands are always called with the plugin prefix: `/ticket-flow:<command>`.

## The six-step workflow

| # | Command | What it does |
|---|---|---|
| 1 | `/ticket-flow:setup` | Once per project: detects the repository, asks for the test command, target branch and languages; writes `.claude/ticket-flow.json` after you approve. |
| 2 | `/ticket-flow:start` | Summarises the request in three lines, checks the prerequisites, and grills in rounds (using the `/ticket-flow:grilling` skill). |
| 3 | `/ticket-flow:to-spec` | Turns the conversation into a spec without interviewing again; you approve it. |
| 4 | `/ticket-flow:to-tickets` | Splits the work into vertical-slice tickets, each declaring which tickets block it; you approve before files are written. |
| 5 | `/ticket-flow:begin` | Receives tickets that do not share an area into their own worktrees and runs agents in parallel up to `parallel`, submits and merges them into the batch branch, reviews the whole batch (small batch) or each ticket (large batch), runs the full check in the background after merges through the heavy command queue, records results and timing in the ticket files, and cleans up the worktrees. |
| 6 | `/ticket-flow:review` | Read-only: reports each ticket, the timing table, the batch summary and the batch time against the batch target (`batchTargetSeconds`), inspects the real changes on the batch branch, and states what could not be verified. |

Each turn of the thinking stage ends with one `Bước tiếp theo: …` ("Next step") line naming the exact command to type next. `to-spec`, `to-tickets` and `grilling` are skills of the plugin and can be called directly like commands.

## Goals kept and context kept clean (0.9.0)

Version 0.9.0 addresses two problems: batches drift away from the original request, and the orchestrating session fills up with context. The detailed guide is in Vietnamese: [docs/huong-dan.md](docs/huong-dan.md).

- **Goal card and lock:** at the end of the grill the plugin writes a goal card `muc-tieu.md` next to the ticket folder (problem, numbered goal lines M1, M2, ..., desired results, out of scope). You approve it with `tf-lo duyet-muc-tieu`; once approved the card is locked, and editing it makes `tf-lo kiem` fail until you approve again.
- **Serves line:** every ticket (fix tickets too) declares `**Phục vụ:** M1, ...`; a ticket without it, or pointing at a code that is not in the card, is a batch error.
- **Out-of-goal items:** work that turns up but serves no goal is recorded in a separate list (`tf-lo ghi-ngoai-muc-tieu`) and never becomes a ticket on its own; `/ticket-flow:review` prints the list as candidates for a later batch.
- **Assignment and report files:** the assignment is written to a file in the batch folder and the orchestrator only receives the path and a few summary lines; the agent writes its full report to a file and replies with at most 10 lines, and a repeated report is ignored.
- **Check log:** the output of the full check goes to a log file; a green run prints one line, a red run prints at most the last 20 lines plus the log path.
- **Clean break:** after every `cleanBreakEvery` passed tickets the batch command reminds you (or stops at a safe point) so you can clear the context and call the command again; the batch resumes where it was.
- **Character count:** the tool adds up the characters it printed for the main session, per session; `/ticket-flow:review` prints one line per session, and the number excludes agent reports and command text, so it is only for comparing batches.
- **Goal comparison in the final report:** a "Đối chiếu mục tiêu" section gives each goal line and each desired-result line one verdict (achieved with the proving tickets, not achieved, cannot be checked); a batch without a card says "lô không có thẻ mục tiêu".

## One lane (trial version)

`/ticket-flow:lan <description>` runs one feature in a single lane, next to `/ticket-flow:begin` (the other commands are unchanged).

- **When to use it:** work of 1 to 5 milestones, small or medium, where you want to approve once and then get the result. Large work with independent parts still uses `/ticket-flow:begin`; work above 5 milestones should be split in two.
- **How it runs:** you approve a single page (goal, numeric examples, list of milestones). One agent then does the milestones in order in one worktree, one commit per milestone with its relevant tests; a read-only reviewer reads the previous milestone while the agent writes the next; at the end there is one full check and one review verdict.
- **Time target:** 8 minutes for small work (1 milestone), 20 minutes for medium work (2 to 5 milestones), counted from approval and excluding the time you spend answering. If the target is reached before the work is done, you are told what is done and what remains, and the agent keeps going.
- **This is a trial version:** there is no end-of-batch self-test round yet, so you open the result yourself. It is not the default; that changes only if the trial wins. Details in the section "Một làn (bản chạy thử)" of the [guide](docs/huong-dan.md).

## Heavy checks once per batch (0.10.0)

A heavy commit hook (lint, typecheck and the whole test suite on every commit) is a large source of slowness: each ticket commits several times, so one batch can run the whole suite dozens of times. Version 0.10.0 runs the heavy checks once per batch without losing accuracy (the detailed guide, in Vietnamese, is [docs/huong-dan.md](docs/huong-dan.md), section "Kiểm nặng một lần mỗi lô (bản 0.10.0)"):

- **Light commit gate drafted by setup:** `/ticket-flow:setup` runs `tf-config cong-nhe` in view mode and prints the hook change (file, each line before and after, the heavy commands it wraps): `ticket/*` branches skip lint, typecheck and tests, the light parts of the hook stay, and batch and target branches run in full as before. Only after you approve does `cong-nhe --ghi` write the hook file (you commit it) and set `repo.lightCommitGate` to `true`; `cong-nhe --go` restores the hook. When the hook belongs to another hook manager (lefthook, pre-commit framework) or cannot be wrapped line by line, the tool refuses to write and you edit it by hand along the same lines.
- **Make-up commands at the end of the batch:** with the light gate on, the final full check must include every hook command skipped on ticket branches (`repo.hookChecks`); if `fullCheckCommands` misses one, `tf-lo kiem` reports the exact missing command and the batch does not run.
- **Cumulative test set at the submit gate:** the submit check runs `submitTestCommand` on the test files of the ticket being submitted (its plan and "must keep" lines) plus those of every ticket merged earlier in the batch, deduplicated; when it is red, the agent of the ticket being submitted fixes it.
- **Agents do not run heavy commands:** the assignment states the ticket's test command; the implementer runs only the ticket's test files, typechecks at most once; the reviewer runs no lint, typecheck or full test suite.
- **Start-of-batch warning:** when the light gate is off and the hook is heavy, the batch command prints one "Cảnh báo hook nặng" line, with the last batch's hook seconds and share when known, and the assignment tells the agent to gather all changes and commit once per turn.
- **Heavy-command metrics:** the batch summary (`tf-lo tong-hop`, key `heavy`) reports commits through the heavy hook, test and typecheck runs by agents, full checks, total hook seconds and their share of implementation time; at 20% or more with the light gate off, the tool suggests turning it on.

The plugin never edits a hook that you have not approved, and the batch command never edits or skips a hook. There is no new config field: existing configs behave as before (section "Chuyển từ 0.9.0" of the guide).

## Coming from 0.8.0

A batch in progress without a card keeps running: `tf-lo kiem` gives only a warning (one for the whole batch) and does not block. The three new configuration fields all have a default, so an older configuration without them stays valid: `maxTickets` (most tickets in one batch, default 8), `cleanBreakEvery` (passed tickets between two clean breaks, default 5) and `cleanBreakMode` (`nhac` or `dung`, default `nhac`). To add a card to a batch in progress: write `muc-tieu.md` next to the ticket folder with its four sections (the "Làm gì" section holds the lines M1, M2, ...), run `tf-lo duyet-muc-tieu <card file>`, then add a `**Phục vụ:** M1` line to each ticket; from then on a ticket without that line is a batch error. Details are in the "Chuyển từ 0.8.0" section of the guide.

## Right the first time (0.8.0)

Version 0.8.0 aims for one pass per ticket, with defects surfacing at the ticket that causes them. The plugin does not promise zero defects: what it commits to is two numbers per batch, the first-pass rate and the rework rate, so you can see whether quality really improves. The detailed guide is in Vietnamese: [docs/huong-dan.md](docs/huong-dan.md).

- **Three new ticket sections and a fix-source line:** `## Kế hoạch thực hiện` (plan: files, symbols, tests to write), `## Vùng ảnh hưởng` (impact: callers and dependents, each marked "must change too" or "must keep" with the test that proves it) and `## Mẫu thật đã xem` (real sample: the structure of the real data read, never the row contents). A fix ticket declares `**Nguồn sửa:**` (test round, review note, user report, old batch branch). Tickets without the three sections only get a warning.
- **Plan check on intake:** `tf-lo nhan-ticket` checks that the plan still matches the code; a mismatch stops the ticket as `can-nguoi` and the agent never guesses.
- **Two check layers per ticket:** a submit check (the test files listed in the plan and impact, and lint on the changed files) before review, and a full check that runs in the background after merges, groups waiting tickets and finds the culprit so only that ticket is sent back; the batch turns green only when the final batch-branch state has passed a green full check.
- **Review-note flow:** notes inside files the ticket already touched are fixed in that ticket (the `sua-ghi-chu` phase, not counted as a failure); the remaining notes are collected into a "Ghi chú đáng thành ticket" (notes worth a ticket) list in the batch summary.
- **Two one-time questions in the batch command:** an empty test environment while the batch has test scenarios; a batch branch that is behind the target branch. Both answers are stored in the batch marks file (the stale-branch answer through `tf-lo ghi-tra-loi-nhanh-lo-cu`), so re-running the batch does not ask again.
- **Rework metrics:** fix tickets over agent tickets (by source), rework seconds and their share, hook seconds against the target; the per-ticket target is 180 seconds including review, only to measure and report.
- **Mandatory work for the reviewing agent:** the three plan checks are a step of their own and cannot be skipped; in a whole-batch review every note carries a `[ticket NN]` label so it is clear which ticket it belongs to.
- **Correct phase and batch timing:** opening the review phase closes, at the same timestamp, any implement, fix or review-note phase still open for that ticket, so no second is counted twice. When a batch that was already green is reopened (for example to add fix tickets), the idle gap between the green mark and the next phase opening is subtracted from the batch time and reported separately (`greenGapSeconds`, `greenGapCount`).
- **Configuration checked before a ticket is received:** `tf-lo nhan-ticket` validates the whole repository configuration before it writes anything; a bad configuration exits with the usage-error code and names the field, leaving no worktree, branch or open phase behind.
- **Readable numbers:** the text output of `tf-lo tong-hop` prints numbers from 1,000 up with a dot as the thousands separator (3832 becomes `3.832`); the JSON output and the metric lines in ticket files keep raw numbers.
- **Coming from 0.7.0:** batches in progress keep running; see the "Chuyển từ 0.7.0" section of the guide.

New or changed fields in `.claude/ticket-flow.json`:

| Field | Meaning | Default |
|---|---|---|
| `submitTestCommand` | Command that runs tests for a list of files, used by the submit check | empty |
| `submitLintCommand` | Command that lints a list of files, used by the submit check | empty |
| `generatedFilePatterns` | File name patterns produced by hooks or tools, restored when submitting | `[]` |
| `ticketTargetSeconds` | Per-ticket time target in seconds, including review (changed from 600 to 180) | 180 |
| `fullCheckTiming` | When the full check runs: `moi-dot` (after every merge) or `cuoi-lo` (once, when every ticket is merged); effective again | `moi-dot` |
| `maxTickets` | Maximum number of tickets in one batch (positive integer) | 8 |
| `cleanBreakEvery` | Number of passed tickets between two clean breaks (positive integer) | 5 |
| `cleanBreakMode` | Clean break mode: `nhac` (only remind, keep going) or `dung` (stop at a safe point) | `nhac` |

## A two-feature batch in 10 minutes (0.7.0)

Version 0.7.0 sets a target for the whole batch: about 600 seconds from calling the batch command until the batch branch has passed review and a green full check. The target is only a yardstick; no agent is ever stopped for exceeding it.

- **Fast path and full path:** work that touches one area becomes a single ticket right after the grill, approved once, with no spec; larger work still gets a spec. The grill settles every rule that has a unit, a threshold or a boundary with a numeric example you confirm.
- **Tickets split by feature:** one ticket per feature, cutting through all layers; a feature is split only when its parts declare disjoint areas.
- **Parallel runs, one worktree per ticket:** tickets that do not share an area run at the same time, up to `parallel`; `tf-lo nhan-ticket` (receive) and `tf-lo nop-ticket` (submit) fold the coordinator's separate steps into two commands per ticket.
- **Two review modes:** a batch with at most `batchReviewThreshold` (3) agent tickets gets one whole-batch review, run alongside the full check; a larger batch is reviewed ticket by ticket in the background.
- **No target-branch check before tickets are handed out:** version 0.7.0 dropped it; since 0.8.0 the full check runs after merges (see "Right the first time (0.8.0)" above).
- **Machine-wide heavy command queue:** `tf-lo xep-hang` makes every session on the machine share `heavySlots` slots for heavy commands; the time a batch spends waiting in the queue appears in the batch summary.
- **Five new configuration fields:** `batchTargetSeconds` (600), `batchReviewThreshold` (3), `parallel` (1), `heavySlots` (1), `repo.lightCommitGate` (`false`). `parallel` is the number of tickets run at once; `heavySlots` is the number of heavy commands run at once, and the two are independent.
- **Light commit gate in the target repository:** the commit hook runs a light gate on `ticket/*` branches; the assignment tells the agent to run the related tests and the typecheck once.
- **Coming from 0.6.0:** run `/ticket-flow:setup` again, set up the light commit gate, then run a real batch.

## Accuracy and self-testing

- **Work kinds and ticket sections:** a ticket declares its work kind (new feature, migration, logic, full sweep, documentation) and carries the sections that kind requires, plus verified facts (checked against the code when the ticket was written, with the commit) and test scenarios; the batch checker rejects tickets with missing sections.
- **Tests must prove behaviour:** a behaviour criterion needs a test that calls real code; the implementing agent must see the test fail before fixing; the reviewing agent fails a behaviour criterion backed only by a test that greps the source, and answers in one fixed format.
- **Tool-generated assignments:** the `giao-viec` subcommand of `bin/tf-lo.mjs` builds the assignment from the ticket file and the configuration; the coordinator passes it on verbatim and adds no facts about the code.
- **End-of-batch self-test round:** when the agents are done, the coordinator runs the test scenarios on the batch branch, records a test report, writes fix tickets for defects the batch caused (at most `maxFixTickets` per error code), and `/ticket-flow:review` reports the outcome.
- **Fact ledger and stuck detection:** what an agent had to find out by itself goes into a ledger, and a fact confirmed by two tickets enters later assignments; an error seen a third time triggers a nudge, then a flag for a human. An agent is never stopped automatically.
- **Metrics:** every finished ticket records the time of each stage, the kind and reason of every failed attempt, tool calls, tokens, commits and hook time; the `tong-hop` subcommand and `/ticket-flow:review` aggregate them per batch.
- **What the plugin does not do:** build a test environment, or change the commit hooks of your project.

## Models per stage

Defaults (the `stages` key in `.claude/ticket-flow.json`):

- Ticket implementing agent (`stages.implementer`): model `claude-sonnet-5-5`, effort `medium`, declared in the agent file `agents/implementer.md`.
- Ticket reviewing agent (`stages.reviewer`): model `claude-sonnet-5-5`, effort `high`, declared in the agent file `agents/reviewer.md`.

The thinking stage and the coordinator run on the model of the current session. To change a model or an effort level, edit `stages` in `.claude/ticket-flow.json` (or run `/ticket-flow:setup` again). Valid effort levels: `low`, `medium`, `high`, `xhigh`, `max`.

## Running the package checks

Node 22 or later is required. No libraries to install, no network needed. From the repository root:

```sh
node --test
```

(`npm test` runs exactly this command.) The checks cover the whole package through shared rules, one file per rule in [`lib/check/rules/`](lib/check/rules/), plus per-feature tests in `test/`.

## Sources and licence

The `grilling`, `to-spec` and `to-tickets` skills and their two bundled tracker and label files are copied from [`mattpocock/skills`](https://github.com/mattpocock/skills) (commit `5beb35b`, MIT licence) and modified to read the plugin configuration. Each skill keeps its licence file ([grilling](skills/grilling/LICENSE), [to-spec](skills/to-spec/LICENSE), [to-tickets](skills/to-tickets/LICENSE)).
