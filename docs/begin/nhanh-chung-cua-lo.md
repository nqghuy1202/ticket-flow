# Bước 2: nhánh chung của lô (chi tiết)

Tệp này là phần tách của lệnh chạy lô (`commands/begin.md`) và là phần của chính lệnh đó: mọi chỗ nói "bước N", "mục N" hay mục "…" là của lệnh chạy lô, và người điều phối làm đúng theo tệp này như theo lời chính.

## Bước 2: nhánh chung của lô

1. Có nhánh `lo/<f>` chưa: `git rev-parse --verify --quiet "refs/heads/lo/<f>"`. Chưa có thì tạo từ nhánh đích mà không checkout: `git branch "lo/<f>" "<đích>"`. Đã có (chạy lại sau khi ngắt) thì dùng tiếp, không tạo lại, không cắt lại.
2. Thư mục lô là worktree của nhánh lô: có trong `git worktree list` thì dùng tiếp; chưa có thì `git worktree add "<thư-mục-cha>/<tên-repo>-worktrees/<f>/lo" "lo/<f>"`. Mọi việc của lô (agent làm, review, gộp, kiểm) làm trong thư mục này, KHÔNG làm trên checkout chính của người dùng.
3. Dựng phụ thuộc cho thư mục lô bằng công cụ, không chép thủ công và không cài lại:

   ```sh
   node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" dung-thu-muc-lo "<worktree-lô>" --checkout-chinh "<gốc>"
   ```

   Thoát 0 là xong (chạy lại không đổi gì). Thoát khác 0 thì nêu từng dòng lỗi của đầu ra cho người dùng và dừng lô, không tự sửa chỗ lỗi.
4. Đưa nhánh lô lên đầu nhánh đích, KHÔNG chạy lượt kiểm nhánh đích (lỗi có sẵn của nhánh đích, nếu có, chỉ được tách khi công cụ trả "không tìm ra thủ phạm trong nhóm", bước 5 mục 4). Chỉ làm khi nhánh lô vừa được cắt, tức chưa có ticket nào gộp vào: lệnh `git -C "<worktree-lô>" log --oneline "<đích>..lo/<f>"` không in dòng nào (ticket gộp tua nhanh không để lại commit gộp, nên không dò bằng `--merges`). Khi đó, trong thư mục lô (không checkout nhánh đích), vì nhánh lô cũ từ lần chạy trước có thể còn đứng ở commit cũ của nhánh đích: `git -C "<worktree-lô>" merge --ff-only "<đích>"`. Chỉ tiến thẳng, chỉ đổi nhánh lô và chỉ làm trong worktree lô; không tạo commit gộp, không ép buộc, không reset, không đổi nhánh đích. Lệnh thoát khác 0 (nhánh lô chưa có ticket gộp nhưng không tiến thẳng được lên nhánh đích) thì dừng lô và nói rõ: nêu nhánh lô, nhánh đích và phần lỗi của đầu ra, không giao ticket nào, không ghi gì vào tệp ticket, không tự xoá, cắt lại hay reset nhánh lô, và bảo người dùng tự xử lý nhánh lô rồi chạy lại. Dòng cuối: `Bước tiếp theo: /ticket-flow:begin <thư mục lô>`.
   - Lệnh kiểm ở đầu mục này in ra dòng (nhánh lô đã có commit của ticket, thường do chạy lại sau khi ngắt): bỏ qua việc đưa nhánh lô lên đầu nhánh đích và nói rõ đã bỏ qua vì sao; giữ nguyên nhánh lô, không đưa lên đầu nhánh đích. Lô đã có ticket `dat` thì bước 3 mục 3 còn đòi một lượt kiểm đầy đủ xanh của chính phiên này trước khi coi lô xong.
   - Xong mục này thì sang bước 3 ngay, không chạy lệnh kiểm nào.
5. Bản đồ hệ thống (`repo.systemMap`). Làm ở mọi lần chạy, ngay sau mục 4. Kết quả là `<bản-đồ>` mà công cụ sinh lời giao việc tự đọc (mục "Lời giao việc do công cụ sinh"), hoặc "không có bản đồ".
   - Không có bản đồ: `repo.systemMap` là null, hoặc tệp nó trỏ tới không tồn tại. Nói đúng MỘT dòng: "Repo không có bản đồ hệ thống: lời giao việc không có phần trích bản đồ." (kèm tên tệp khi tệp không tồn tại), rồi chạy tiếp; không dừng, không hỏi.
   - Bản đồ hiện hành `<bản-đồ>`: `<workDir>/<f>/ban-do-cap-nhat.md` nếu đã có (bản cập nhật ở lần chạy trước, mới hơn), không thì `<gốc>/<repo.systemMap>`. Chỉ đọc các tệp này; không sửa tệp bản đồ của repo.
   - Phân loại bằng `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ban-do "<bản-đồ>" --json`:
     - Thoát 0: bản đồ do gói lập (đúng định dạng của gói; lấy `commit` và danh sách `areas` từ đầu ra). Làm bước cập nhật ngay dưới.
     - Thoát 1 (không đúng định dạng của gói): bản đồ riêng của repo, đọc như tài liệu. Nói một dòng rằng bản đồ này không do gói lập nên không có bước cập nhật theo commit. Người điều phối tự đọc tệp và tự trích phần liên quan tới vùng ticket khai, rồi đưa phần trích đó vào lời giao việc CHỈ qua tham số `--trich-them` của lệnh `giao-viec` (mục "Lời giao việc do công cụ sinh"); không dùng `ban-do-trich` cho loại này.
   - Cập nhật bản đồ do gói lập, CHỈ khi mục 4 đã đưa nhánh lô lên đầu nhánh đích ở lần này (nhánh lô vừa cắt, chưa ticket nào gộp, nên sau bước tiến thẳng `HEAD` của worktree lô là đầu nhánh đích). Lô đã có ticket gộp thì không dò lại: nói một dòng và dùng `<bản-đồ>` hiện hành. Làm lần lượt, không sửa gì ngoài tệp bản đồ cập nhật và không commit:
     1. Tệp đổi từ commit ghi trong bản đồ tới đầu nhánh đích: `git -C "<worktree-lô>" diff --name-only "<commit>" HEAD` (`<commit>` là mã ở dòng `**Commit:**`; không checkout nhánh đích). Lệnh lỗi (vd mã commit không có trong repo): nói nguyên nhân một dòng, giữ bản đồ như đang có và nói nó có thể cũ, chạy tiếp, không đoán. Danh sách trống: bản đồ đã khớp đầu nhánh đích, không cập nhật gì.
     2. Hỏi công cụ vùng nào cần dò lại: `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ban-do-vung-cu "<bản-đồ>" --tep "<tệp>,<tệp>…" --json` (JSON có `none`, `areas` kèm tệp khớp và `unmapped`; công cụ không nhận tên tệp có dấu phẩy, tệp như vậy thì liệt kê riêng và tự xác định vùng chứa nó).
     3. Dò lại ĐÚNG các vùng ở `areas`, không vùng nào khác: đọc code của vùng đó (các tệp khớp, tệp chính và đường dẫn của vùng) rồi sửa mục vùng tương ứng (mô tả, đường dẫn, tệp chính, quy ước, lệnh test) cho đúng với code hiện tại. `none` là true thì không có vùng nào để dò. Tệp ở `unmapped` không thuộc vùng nào: không tự thêm vùng, nêu cho người dùng ở tổng kết để họ quyết.
     4. Ghi kết quả: chép `<bản-đồ>` sang `<workDir>/<f>/ban-do-cap-nhat.md` (đã là tệp này thì sửa tại chỗ), áp các sửa của mục 3 và đặt dòng `**Commit:**` bằng đầu nhánh đích: `git -C "<worktree-lô>" rev-parse --short=12 HEAD`. Chạy lại `ban-do` trên tệp này, phải thoát 0; không thì sửa tới khi đạt. Từ đây `<bản-đồ>` là `<workDir>/<f>/ban-do-cap-nhat.md`, và lời giao việc luôn dùng nội dung mới nhất này (công cụ sinh lời giao việc đọc `ban-do-cap-nhat.md` cạnh thư mục lô trước, không có thì `repo.systemMap`).
     5. Chỗ để tệp và việc commit: giới hạn cứng không cho sửa tệp ngoài tệp ticket trong thư mục làm việc chính, và thay đổi chưa commit trong worktree lô sẽ cản gộp và các lần kiểm; nên bản cập nhật nằm cạnh tệp ticket, gói không commit nó. Nhắc người dùng ở tổng kết (bước 8) sao nó đè lên tệp bản đồ của repo và commit khi họ muốn.
6. Hai câu hỏi một lần cho chủ dự án, TRƯỚC khi giao ticket đầu tiên (bước 3 mục 5). Mỗi câu hỏi tối đa một lần cho cả lô; có câu trả lời rồi thì không hỏi lại ở lần chạy tiếp.
   1. Môi trường thử trống: hỏi công cụ có cần hỏi không (chỉ đọc), `ask` là cờ, `reason` là lý do:

      ```sh
      node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" hoi-moi-truong-thu "<lô>" --repo "<gốc>" --json
      ```

      `ask` là `false` (lô không có kịch bản thử, đã khai môi trường thử, hay đã có câu trả lời `chay-tiep`) thì không hỏi, không nói gì. `ask` là `true` thì hỏi chủ dự án MỘT lần: khai môi trường thử (`testEnv.target`, `testEnv.login` bằng `/ticket-flow:setup`) hay chạy tiếp và nhận rằng các kịch bản thử sẽ ghi "chưa thử". Ghi câu trả lời bằng công cụ (`<câu-trả-lời>` là `chay-tiep` hay `dung-khai`); trả lời `dung-khai` thì dừng lô, bảo chủ dự án khai môi trường thử rồi chạy lại, dòng cuối `Bước tiếp theo: /ticket-flow:setup`:

      ```sh
      node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi-tra-loi-moi-truong-thu "<lô>" --tra-loi <câu-trả-lời>
      ```
   2. Nhánh lô đang sau nhánh đích (chỉ khi chạy tiếp một lô): đọc `staleLot` của đầu ra `bat-dau-phien` (bước 1 mục 7). `ask` là `false` (số commit `behind` bằng 0, hay không tính được) thì không nói gì và không hỏi. `ask` là `true` thì báo số commit `behind` và hỏi MỘT lần có gộp nhánh đích vào nhánh lô trước không. Đồng ý thì trong thư mục lô (không checkout nhánh đích, nhánh đích chỉ được đọc): `git -C "<worktree-lô>" merge --no-edit "<đích>"`. Xung đột thì `git -C "<worktree-lô>" merge --abort`, dừng lô và báo người dùng. Gộp xong thì chạy MỘT lượt kiểm đầy đủ trước khi giao ticket (lệnh của lượt kiểm đầy đủ, bước 5 mục 3, có `bat-dau-kiem` và `ket-thuc-kiem` với `--diem-kiem` là đầu nhánh lô); đỏ thì báo người dùng đúng phần lỗi và dừng lô, không giao ticket nào. Không đồng ý thì chạy tiếp như cũ. Ngay sau khi hỏi, ghi câu trả lời bằng công cụ (`<câu-trả-lời>` là `gop` hay `khong-gop`); đã ghi `khong-gop` thì các lần chạy sau `ask` là `false` dù nhánh lô còn sau nhánh đích (đầu ra vẫn nêu `behind` và `answer`), nên không hỏi lại:

      ```sh
      node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ghi-tra-loi-nhanh-lo-cu "<lô>" --tra-loi <câu-trả-lời>
      ```

