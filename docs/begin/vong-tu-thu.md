# Vòng tự thử cuối lô

Tệp này là phần tách của lệnh chạy lô (`commands/begin.md`) và là phần của chính lệnh đó: mọi chỗ nói "bước N", "mục N" hay mục "…" là của lệnh chạy lô, và người điều phối làm đúng theo tệp này như theo lời chính.

Mục này nằm giữa bước 7 và bước 8: khi lô hết việc của agent, người điều phối tự thử chức năng trên nhánh lô trước khi lô tới tay người dùng. Người điều phối thử, ghi kết quả bằng công cụ và viết ticket sửa cho lỗi do lô gây ra; code sửa lỗi vẫn do agent làm qua ticket đó. Công cụ đọc lô lo phần đếm và ghi; người điều phối không tự đếm kịch bản, không tự ghi tệp báo cáo thử. Vòng này CHỈ chạy kịch bản lấy từ ticket của lô (mục `## Kịch bản thử` của các ticket trong lô, qua `kich-ban`), không thử tính năng khác, không tự nghĩ thêm kịch bản và không thử trang hay chức năng ngoài các kịch bản đó.

## Điều kiện bắt đầu

- Bắt đầu khi bước 3 mục 3 cho phép: có cờ `done` (sau khi đã ghi hết `bi-chan`), không còn agent nào chạy, không còn ticket chờ gộp, và lượt kiểm đầy đủ gần nhất xanh (hoặc lô không có lệnh nào để kiểm). Lượt gần nhất phải phủ mọi ticket đã gộp (lệnh hỏi việc kiểm kế tiếp trả "không có gì để kiểm" vì mọi ticket đã nằm trong lượt xanh); chưa có lượt đó (hay review cả lô hay review từng ticket chưa đạt) thì chưa vào vòng. Nhánh lô đang đỏ thì chưa vào vòng này.
- Mọi việc thử chạy trên nhánh lô, trong worktree lô (đang đứng ở `lo/<f>`, cây sạch); không thử trên checkout chính, không thử trên nhánh đích.
- Lượt thử đánh số `<lượt>`: lượt đầu là 1; mỗi lần thử lại sau khi ticket sửa gộp thì cộng 1. Chạy lại sau khi bị ngắt giữa vòng: lấy `attempt` lớn nhất trong `scenarios` của `bao-cao-thu --json` cộng 1 (chưa có dòng nào thì 1) và thử lại cả kịch bản đã đạt ở lượt cũ, vì nhánh lô có thể đã đổi. Báo cáo thử đã ghi vòng thử xong (`roundDone` đúng) ở phiên trước và phiên này chưa gộp ticket nào: không thử lại, sang bước 8.
- Lượt 1 chạy MỌI kịch bản của lô. Lượt sau chỉ chạy kịch bản đang hỏng, mọi kịch bản của ticket sửa vừa gộp và kịch bản của các ticket liên quan: ticket sở hữu kịch bản hỏng, và ticket khai trùng một vùng chạm với ticket sửa.

## Lấy kịch bản và mở môi trường thử

Danh sách kịch bản lấy từ công cụ đọc lô, không tự đọc tệp ticket để dựng:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" kich-ban "<lô>" --json
```

- Mã thoát 1: lô có lỗi. Nêu lỗi, dừng vòng, bảo người dùng sửa ticket; không thử gì. Mã thoát 0: `groups[]` gom theo vai trò, nhóm không cần đăng nhập (`loginRequired` false) đứng đầu; mỗi kịch bản có `ticket`, `name`, `steps[]` (mỗi bước có `text` và `writes`), `expected` và `writes`. `noScenarios[]` là ticket khai không có kịch bản thử (không thử gì, không có chỗ ghi). `withoutSection[]` là ticket cũ chưa có mục kịch bản thử: không thử, nêu ở tổng kết.
- Kịch bản của ticket chưa `dat` (hỏng, bị chặn, cần người) chưa có code trên nhánh lô: ghi `chua-thu` với lý do nêu trạng thái ticket, không thử.
- Môi trường thử đọc từ mục `testEnv` của cấu hình đã đọc ở bước 1: `testEnv.target` (địa chỉ để mở, hoặc lệnh bật), `testEnv.login` (cách đăng nhập), `testEnv.allowWrite` (có cho ghi dữ liệu khi thử không). Gói không dựng môi trường thử.
  - `testEnv.target` là địa chỉ: mở địa chỉ đó. Gói không biết dịch vụ ở địa chỉ đó đang chạy bản nào; không có căn cứ rằng nó chạy bản của nhánh lô thì nói rõ điều đó trong bằng chứng và tổng kết, không khẳng định kết quả là của nhánh lô.
  - `testEnv.target` là lệnh bật: chạy lệnh đó nền trong worktree lô (`cd "<worktree-lô>" && <testEnv.target>`), đợi tới khi sẵn sàng (đọc đầu ra của lệnh); không bật được thì các kịch bản cần nó ghi `chua-thu` kèm lý do là đầu ra lỗi, không sửa code hay cấu hình cho lệnh chạy được. Khi vòng kết thúc, kể cả dừng sớm hay lỗi giữa chừng, tắt tiến trình đã bật.
  - Chỉ thử trên môi trường thử khai trong cấu hình; không mở địa chỉ khác, không ghi dữ liệu thật, không gọi dịch vụ ngoài.

## Mục môi trường thử để trống

`testEnv.target` trống thì repo chưa có môi trường thử: người điều phối chỉ làm phần không cần trình duyệt và ghi phần giao diện là chưa thử.

- Không mở trình duyệt, không đoán địa chỉ, không dựng máy chủ thay cho cấu hình.
- Kịch bản có bước cần mở trang trên trình duyệt hay đăng nhập vào giao diện: ghi `chua-thu` với lý do nói rõ mục môi trường thử trống nên phần giao diện chưa thử. Không ghi `dat` cho kịch bản đó.
- Kịch bản chạy được bằng lệnh hoặc cửa vào trên máy (mục "Việc thử ngoài kịch bản") vẫn chạy thật. Việc xem bảng điều khiển trình duyệt và yêu cầu mạng không làm.
- Nêu ở tổng kết (bước 8) rằng phần giao diện chưa thử.

## Quy tắc đăng nhập

Người điều phối theo quy tắc an toàn của phiên về mật khẩu và đăng nhập; lệnh này không nới quy tắc đó.

- Kịch bản không khai vai trò (`loginRequired` false) không đăng nhập. Mỗi vai trò đăng nhập một lần, rồi chạy hết kịch bản của vai trò đó.
- `testEnv.login` là `người dùng tự đăng nhập`: người điều phối không tự đăng nhập. Gặp kịch bản cần vai trò thì DỪNG, nêu vai trò và địa chỉ, nhờ người dùng đăng nhập vào cửa sổ trình duyệt đang mở, đợi người dùng báo đã xong rồi chạy tiếp.
- `testEnv.login` là đường dẫn tệp tài khoản thử: chỉ dùng để đăng nhập tài khoản thử vào đúng địa chỉ `testEnv.target`, và chỉ khi quy tắc an toàn của phiên cho phép việc đó. Nội dung tệp không in ra, không chép vào báo cáo thử, ticket, lời giao việc, commit, bằng chứng hay lời nhắn.
- Không tự đăng nhập được (quy tắc của phiên không cho, trang từ chối, đòi mã xác minh hay CAPTCHA): DỪNG và nhờ người dùng đăng nhập; KHÔNG tìm cách khác. Không thử mật khẩu khác hay đoán mật khẩu, không đọc cookie hay phiên đã lưu của người dùng, không dùng tài khoản khác, không bỏ qua bước đăng nhập, không sửa cấu hình hay code để mở đường.
- Người dùng không đăng nhập (từ chối hoặc không đáp): kịch bản của vai trò đó ghi `chua-thu` với lý do cần đăng nhập vai trò đó mà người dùng chưa đăng nhập; kịch bản không cần đăng nhập vẫn chạy.

## Quy tắc ghi dữ liệu

- Bước có `writes` đúng (đuôi "(ghi dữ liệu)" trong ticket) chỉ chạy khi `testEnv.allowWrite` là true, và chỉ trên môi trường thử khai trong cấu hình.
- `testEnv.allowWrite` tắt: KHÔNG chạy bước ghi đó, không chạy bản gần giống, không đi đường vòng. Kịch bản có bước ghi (`writes` đúng) ghi `chua-thu` với lý do nói rõ bước ghi dữ liệu và `testEnv.allowWrite` tắt; không ghi `dat` dù các bước còn lại ổn.

## Chạy từng kịch bản và ghi kết quả

Theo thứ tự nhóm của `kich-ban`. Mỗi kịch bản: làm từng bước đúng thứ tự, so với `expected`, rồi ghi NGAY kết quả bằng công cụ (không dồn tới cuối). `<số-ticket>` và `<tên-kịch-bản>` lấy nguyên từ `kich-ban`. Bằng chứng và lý do viết ngắn, nêu điều đã thấy (chữ trên trang, mã trạng thái, mã thoát, đầu ra của lệnh); không chép bí mật (tài khoản thử, token, cookie) hay dữ liệu cá nhân vào đó.

Đạt, kèm bằng chứng:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi-thu "<lô>" --ticket <số-ticket> --kich-ban "<tên-kịch-bản>" --ket-qua dat --luot <lượt> --bang-chung "<điều-đã-thấy>"
```

Hỏng, kèm mã lỗi và nguồn lỗi (`<nguồn>` là `lo`, `co-san` hoặc `khong-ro`; mục "Phân loại nguồn lỗi"):

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi-thu "<lô>" --ticket <số-ticket> --kich-ban "<tên-kịch-bản>" --ket-qua hong --luot <lượt> --ma-loi "<mã-lỗi>" --bang-chung "<điều-đã-thấy>" --nguon <nguồn>
```

Chưa thử được, kèm lý do:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi-thu "<lô>" --ticket <số-ticket> --kich-ban "<tên-kịch-bản>" --ket-qua chua-thu --luot <lượt> --ly-do "<vì-sao-chưa-thử>"
```

Mã lỗi là một chuỗi ngắn, ổn định, mô tả nguyên nhân (không phải triệu chứng của từng kịch bản): cùng một nguyên nhân dùng cùng một mã ở mọi kịch bản và mọi lượt, vì giới hạn ticket sửa đếm theo mã. Mã không chứa bí mật hay dữ liệu cá nhân.

## Việc thử ngoài kịch bản

Ngoài kịch bản, người điều phối làm thêm các việc sau (trừ khi mục môi trường thử trống, mục trên):

- Bảng điều khiển trình duyệt và mạng: ở MỖI trang đã mở (kể cả trang chỉ đi ngang qua), xem lỗi trên bảng điều khiển trình duyệt và các yêu cầu mạng hỏng (trạng thái lỗi hoặc yêu cầu thất bại) bằng công cụ đọc bảng điều khiển và mạng của trình duyệt. Lỗi thấy ở trang nào thì ghi vào kịch bản đang chạy lúc đó bằng `ghi-thu --ket-qua hong` cùng lượt (dòng ghi sau thắng nên đó là kết quả mới nhất của kịch bản, dù các bước của nó đạt); lô không có kịch bản nào để gắn thì nêu ở tổng kết.
- Ticket sửa lỗi: làm lại đúng các bước gây lỗi cũ mà ticket ghi (kịch bản của ticket đó), xem lỗi cũ còn hay không, ghi vào kịch bản đó. Ticket sửa lỗi không ghi bước gây lỗi nào thì nêu ở tổng kết, không tự suy bước từ trí nhớ.
- Việc không có giao diện (lệnh, cửa vào dịch vụ, tác vụ nền): chạy thật lệnh hoặc gọi thật cửa vào đó trên máy này theo các bước của kịch bản, đọc mã thoát, đầu ra hay phản hồi; không giả lập, không dùng dữ liệu thật, không gọi dịch vụ ngoài.

## Phân loại nguồn lỗi

Trước khi ghi `--nguon`, xác định lỗi do ai:

- `lo`: lỗi do lô gây ra. Hành vi sai nằm ở phần code lô đã đổi: đối chiếu nơi lỗi phát ra (tệp trong dấu vết lỗi, cửa vào bị gọi) với tệp mà các ticket đã gộp đổi (`git -C "<worktree-lô>" diff --name-only "<trước-điểm-gộp>" "<điểm-gộp>"`, hai điểm đọc như bước 5 mục 4 và `docs/begin/chay-lai-sau-khi-bi-ngat.md`) và đọc code; hoặc lỗi chỉ xuất hiện sau thay đổi của ticket của lô. Chỉ lỗi `lo` sinh ticket sửa.
- `co-san`: lỗi có sẵn, không do lô: nơi lỗi phát ra không thuộc tệp nào ticket của lô đã đổi, kể cả lỗi bảng điều khiển hay mạng đã có trước lô. Người điều phối không chạy bản của nhánh đích để đối chiếu (giới hạn cứng: không đụng nhánh đích), nên chỉ kết luận `co-san` khi đọc code và thay đổi của lô đủ chắc.
- `khong-ro`: không chắc nguồn. Ghi `khong-ro`, không đoán; để người dùng quyết.
- Lỗi `co-san` và `khong-ro` KHÔNG sinh ticket sửa và không tính vào lỗi còn mở: chúng nằm ở mục riêng của báo cáo thử và được nêu ở tổng kết, để lô không phình ra ngoài phạm vi.

## Sau mỗi lượt: đọc báo cáo, hỏi giới hạn, viết ticket sửa

Sau khi ghi hết kịch bản của lượt, đọc tổng hợp từ công cụ:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" bao-cao-thu "<lô>" --json
```

Quyết theo `openErrors` (lỗi do lô còn mở), KHÔNG theo `counts.hong`: kịch bản hỏng vì lỗi có sẵn vẫn tính vào `counts.hong` nhưng không phải lỗi của lô.

- `openErrors` rỗng: hết lỗi, kết thúc vòng (mục "Kết thúc vòng").
- Mỗi mục `openErrors` còn lại, theo thứ tự:
  1. Có `limitReached` đúng thì dừng sớm (điểm dừng 2). Còn lại hỏi công cụ mã đó đã có mấy ticket sửa và có được viết thêm không:

     ```sh
     node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" gioi-han-sua "<lô>" --ma-loi "<mã-lỗi>" --json
     ```

     `allowed` sai (số ticket sửa đã chạm `limit`, mặc định `maxFixTickets` là 3) thì dừng sớm (điểm dừng 2); ticket sửa ở mọi trạng thái đều tính, kể cả ticket sửa hỏng.
  2. Cách sửa cần quyết định nghiệp vụ (có từ hai cách sửa hợp lý cho ra hành vi khác nhau mà người dùng thấy, hoặc đụng chính sách, quyền, tiền) thì dừng sớm (điểm dừng 3); không tự chọn thay người dùng.
  3. Còn lại thì viết ticket sửa (mục dưới). Các kịch bản cùng một mã lỗi gom vào MỘT ticket sửa.

## Ticket sửa từ vòng thử

Ticket sửa là tệp ticket thường nằm trong `<lô>`, nên đi hết các bước 3 đến 6 như mọi ticket. Mọi sự kiện về code của ticket sửa nằm TRONG tệp ticket (mục `Sự kiện đã kiểm`, người điều phối tự đối chiếu với code); lời giao việc cho agent vẫn do `giao-viec` sinh, người điều phối vẫn không thêm câu nào vào đó (mục "Lời giao việc do công cụ sinh").

- Số kế tiếp: số lớn nhất trong lô cộng 1, lấy từ `tickets[].number` của:

  ```sh
  node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" kiem "<lô>" --json
  ```

  Tệp đặt tên `<NN>-sua-<tên-ngắn>.md` (`<NN>` hai chữ số) trong `<lô>`.
- Hai dòng khai của ticket sửa, bắt buộc: `**Sinh từ vòng thử:** có` và `**Mã lỗi gốc:** <mã lỗi>` (đúng mã đã ghi ở `--ma-loi`; giới hạn ticket sửa đếm theo mã này).
- Dòng phục vụ, bắt buộc khi lô có thẻ mục tiêu: `**Phục vụ:** <mã mục tiêu>` lấy nguyên từ dòng `Phục vụ` của ticket gây lỗi; ticket sửa nào không có dòng này thì công cụ kiểm lô từ chối, và ticket sửa không phục vụ dòng mục tiêu nào thì không được mở (xem luật việc ngoài mục tiêu ở mục "Lỗi có sẵn và lỗi không rõ nguồn").
- Mẫu (đúng dạng công cụ kiểm lô chấp nhận; ticket sửa lỗi thường khai loại việc là `logic`, ca hỏng là chính các bước gây lỗi):

  ```md
  # <NN>: Sửa lỗi <tên-lỗi>

  **What to build:** <hành vi sai người thử thấy, và hành vi đúng mong đợi>

  **Blocked by:** None

  **Status:** ready-for-agent

  **Vùng chạm:** <vùng của ticket gây lỗi>

  **Loại việc:** logic

  **Phục vụ:** <mã mục tiêu của ticket gây lỗi>

  **Sinh từ vòng thử:** có

  **Mã lỗi gốc:** <mã-lỗi>

  ## Ca hỏng

  | Ca | Kết quả mong đợi |
  | --- | --- |
  | <ca gây lỗi> | <điều phải xảy ra> |

  ## Ví dụ đã chốt

  - <ví dụ đầu vào và kết quả của quy tắc có đơn vị, hoặc "không có quy tắc có đơn vị">

  ## Sự kiện đã kiểm

  - <con số, tên hay vị trí đã đối chiếu với code trên nhánh lô>
  - Commit lúc kiểm: <mã-commit>

  ## Kịch bản thử

  ### <tên kịch bản gây lỗi>

  **Vai trò:** <vai trò, hoặc Không>

  1. <các bước gây lỗi cũ, từ lúc mở tới lúc lỗi hiện ra>

  **Kết quả mong đợi:** lỗi không còn

  - [ ] <tiêu chí hành vi, kiểm được bằng test gọi code thật>
  ```

  `Vùng chạm` lấy từ dòng cùng tên của ticket gây lỗi; `Commit lúc kiểm` là `git -C "<worktree-lô>" rev-parse --short HEAD`; `Sự kiện đã kiểm` do người điều phối tự đọc code trên nhánh lô, không chép từ trí nhớ. Các bước gây lỗi lấy từ chính kịch bản đã hỏng, để vòng thử sau kiểm đúng lỗi đó đã hết. Ticket sửa không ghi đường dẫn tệp ngoài mục `Sự kiện đã kiểm`. Tệp ticket sửa không commit.
- Chạy ngay, không chờ người duyệt: trạng thái `ready-for-agent`, `Blocked by` là `None`, nên lần hỏi frontier kế tiếp (bước 3) giao nó. Chạy `kiem "<lô>"` (bước 1 mục 5): lô có lỗi thì sửa ticket cho tới khi thoát 0, không giao ticket lỗi.
- Qua đủ cổng như ticket thường: nhận ticket vào worktree riêng, agent thực hiện, nộp ticket, review (cách review do `cach-review` trả lời, bước 5 mục 2), lượt kiểm đầy đủ sau gộp (bước 3 đến 6), kể cả sửa lại khi trượt. Người điều phối không tự sửa code của nó.
- Thử lại: khi ticket sửa đã gộp và lượt kiểm đầy đủ xanh (bước 3 mục 3 lại cho phép), quay lại mục này với `<lượt>` cộng 1 và thử lại kịch bản hỏng cùng kịch bản của ticket liên quan (mục "Điều kiện bắt đầu"). Ticket sửa hỏng thì lỗi vẫn mở, vòng vẫn đếm nó vào giới hạn.
- Bổ sung spec: ticket sửa cần hành vi đúng mà spec của lô chưa nói tới (đã cân nhắc, không phải quyết định nghiệp vụ) thì thêm vào CUỐI `<workDir>/<f>/spec.md` một mục, không sửa chữ nào của phần spec đã duyệt:

  ```md
  ## Bổ sung từ vòng thử (<ngày>)

  Thêm từ vòng tự thử, không thuộc phần spec đã duyệt. Ticket sửa liên quan: <số ticket sửa>.

  - <hành vi đúng mà spec chưa nói>
  ```

  `<ngày>` lấy bằng `date +%F`. Spec không có hành vi nào bị thiếu thì không thêm mục.

## Điểm dừng sớm

Vòng lặp thử rồi sửa chạy tới khi hết lỗi mở. Ba điểm dừng:

1. Hết lỗi mở: `openErrors` rỗng, tức không còn kịch bản hỏng vì lỗi do lô gây ra.
2. Một mã lỗi chạm giới hạn ticket sửa: công cụ nói `limitReached` đúng hoặc `allowed` sai (mặc định 3 ticket sửa mà lỗi còn nguyên). Dừng vòng ngay, không viết thêm ticket sửa cho mã nào.
3. Cách sửa cần quyết định nghiệp vụ (mục trên): dừng vòng, không tự chọn.

Hai điểm dừng sớm (2 và 3) phải được ghi lại cho người dùng:

- Điểm dừng 2: lỗi còn nguyên đã nằm trong báo cáo thử (`openErrors` kèm `limitReached`); không ghi thêm gì làm mất nó.
- Điểm dừng 3: báo cáo thử không có trường riêng cho lý do dừng, nên ghi bằng `ghi-thu --ket-qua chua-thu --ly-do "cần quyết định nghiệp vụ: <điều cần quyết>"` cho kịch bản hỏng của lỗi đó (cùng lượt), rồi nêu ở tổng kết.
- Cả hai trường hợp đều nêu ở phần tổng kết lô (bước 8): lý do dừng, mã lỗi, các ticket sửa đã thử và việc người dùng cần quyết.

## Lỗi có sẵn và lỗi không rõ nguồn

Chỉ ghi vào mục riêng của báo cáo thử (`ghi-thu --ket-qua hong --nguon co-san` hoặc `--nguon khong-ro`), không viết ticket sửa, không chạy lại vì chúng, không làm vòng dài thêm. Nêu từng lỗi ở tổng kết để người dùng quyết có tạo việc riêng hay không. Không chắc nguồn thì ghi `khong-ro`, không đoán `lo` để có cớ viết ticket.

Việc ngoài mục tiêu: lỗi không thuộc lô (`co-san`, `khong-ro`) và mọi việc đáng làm mà không phục vụ dòng mục tiêu nào KHÔNG được mở thành ticket; người điều phối ghi bằng lệnh con ghi việc ngoài mục tiêu, mỗi việc một lần gọi, để tổng kết nêu cho người dùng quyết:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi-ngoai-muc-tieu "<lô>" --nguon vong-thu --ticket <NN> --mo-ta "<một dòng, tối đa 200 ký tự>"
```

## Kết thúc vòng

Kết thúc khi hết lỗi mở hoặc khi dừng sớm:

1. Tắt tiến trình môi trường thử đã bật.
2. Ghi vòng thử xong (`<lượt>` là lượt thử cuối của vòng); từ đó ticket kiểm mắt khai `**Chờ vòng tự thử:** có` mới tới lượt người:

   ```sh
   node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" thu-xong "<lô>" --luot <lượt>
   ```

3. Đọc `bao-cao-thu "<lô>" --json` lần cuối cho tổng kết, rồi sang bước 8. Thời gian của vòng tự thử không ghi vào số đo của ticket nào; ticket sửa đo như mọi ticket.
