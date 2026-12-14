---
description: Thiết lập ticket-flow cho repo hiện tại — tự dò repo, hỏi phần cần quyết định, trình bản cấu hình để duyệt rồi mới ghi .claude/ticket-flow.json
---

# Thiết lập ticket-flow cho repo này

Mục tiêu: repo hiện tại có tệp `.claude/ticket-flow.json` đúng với dự án, người dùng đã duyệt. Mọi lệnh và skill khác của gói đọc tệp này.

Luật chung cho cả lệnh:

- Chỉ ghi tối đa hai tệp, cả hai chỉ sau khi người dùng duyệt bản đề xuất: `.claude/ticket-flow.json` và, khi repo chưa có bản đồ hệ thống mà người dùng đồng ý để gói lập, tệp bản đồ (mặc định `docs/ban-do-he-thong.md`). Không sửa tệp nào khác, không commit (kể cả tệp bản đồ: người dùng tự commit), không push.
- Tự dò những gì đọc được từ repo; chỉ hỏi người dùng phần là quyết định. Mỗi câu hỏi kèm đề xuất sẵn để người dùng chỉ cần đồng ý.
- Quy tắc trong tệp hướng dẫn của repo (vd CLAUDE.md) thắng nội dung lệnh này.
- Mọi lệnh dưới đây chạy ở gốc repo. Công cụ: `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs"` (gọi tắt là `tf-config` trong phần mô tả; khi chạy luôn gõ đủ).

## Bước 1: đọc cấu hình cũ

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" show
```

- Mã thoát 1: repo chưa có cấu hình, đây là lần thiết lập đầu.
- Mã thoát 0: đã có cấu hình. Đây là lần chạy lại: mọi giá trị cũ (kể cả trường người dùng đã sửa tay, khoá lạ) là mặc định và được giữ nguyên, trừ khi người dùng chọn đổi.
- Mã thoát 2: tệp hỏng hoặc có giá trị sai. Đọc lỗi (mỗi lỗi nêu tên trường), báo người dùng, đề xuất giá trị sửa rồi dùng `--set` ở các bước sau.

## Bước 2: tự dò repo

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" propose
```

Kết quả là JSON gồm:

- `config`: bản cấu hình đề xuất (giá trị cũ thắng; giá trị dò được điền chỗ còn thiếu; còn lại là mặc định của gói);
- `evidence`: dò từ đâu (nhánh mặc định, lệnh test khai trong repo, hook commit, trường `covers:` của tài liệu, tệp khai giao diện web và Astryx, tệp hook chứa lệnh kiểm, bằng chứng về thời điểm sửa tài liệu ghép và về bản đồ hệ thống);
- `uncertain`: các trường dò không chắc, mỗi mục `{ field, reason, suggestion? }`. Trường này chưa nằm trong `config` (giữ mặc định của gói) cho tới khi người dùng chốt ở bước 3;
- `conflicts`: trường mà giá trị dò được khác giá trị cũ;
- `downgrades`: mức suy luận của chặng thực hiện trong cấu hình cũ cao hơn mặc định mới, mỗi mục `{ field, current, default }` (bước 3 hỏi có hạ không);
- `errors`: trường còn sai hoặc còn thiếu (vd nhánh đích trống);
- `notes`: lưu ý (vd repo không có lệnh test, repo chưa có bản đồ hệ thống).

Những thứ gói tự dò, không hỏi lại nếu đã rõ: nhánh mặc định (`targetBranch`), lệnh test khai trong repo (`testCommand`), hook commit (`repo.commitHook`), cơ chế ghép code với tài liệu (`repo.docCoupling`), tệp thuật ngữ (`repo.glossary`), thư mục ADR (`repo.adrDir`), repo có giao diện web không (`repo.webUi`, từ danh sách tệp và phụ thuộc trong `package.json`), repo có Astryx không (`repo.astryx`, từ phụ thuộc và tệp cấu hình), các lệnh kiểm mà hook commit chạy (`repo.hookChecks`, từ nội dung hook), thời điểm sửa tài liệu ghép (`repo.docUpdateTiming`: `cung-commit` khi hook commit có kiểm tài liệu ghép hoặc CLAUDE.md/AGENTS.md buộc sửa tài liệu cùng commit, không thấy gì thì `cuoi-lo`), bản đồ hệ thống có sẵn (`repo.systemMap`: tệp kiểu `ARCHITECTURE.md`, `docs/architecture*`, `docs/app-map*`, `docs/map*`, `docs/he-thong*`, hoặc thư mục tài liệu có `covers:`), lệnh typecheck (`typecheckCommand`, từ script `typecheck` hoặc tên tương đương trong `package.json`, chạy bằng trình chạy của tệp khoá), thư mục phụ thuộc (`depDirs`: `node_modules` ở gốc cộng thư mục phụ thuộc có sẵn ngay dưới một mức thư mục dịch vụ con ở checkout chính) và danh sách lệnh của lượt kiểm đầy đủ (`fullCheckCommands`: lint, typecheck, test dò được). Dò không chắc thì để trống và đưa vào `uncertain`, không đoán.

Hai trường gói không dò mà chỉ gợi ý: cách tìm tài liệu ghép với một tệp code (`repo.docCouplingRule`, văn bản, có thể trống) do người dùng xác nhận; số tiêu chí tối đa của một ticket (`maxCriteria`, mặc định 3).

## Bước 3: hỏi phần là quyết định

Gom thành một lượt hỏi ngắn, mỗi câu có đề xuất sẵn. Chỉ hỏi:

1. Nhánh đích, khi không dò được hoặc repo có nhiều nhánh dài hạn.
2. Lệnh test, khi không dò được hoặc dò được nhiều ứng viên. Người dùng có thể để trống.
3. Ngôn ngữ hội thoại, tài liệu và commit (`language.conversation`, `language.docs`, `language.commit`). Đề xuất giá trị cũ, chưa có thì mặc định.
4. Với mỗi mục trong `conflicts`: giữ giá trị cũ hay lấy giá trị dò được. Mặc định là giữ giá trị cũ.
5. Với mỗi mục trong `uncertain` (dò không chắc, không đoán): nêu `reason`, hỏi giá trị đúng kèm đề xuất sẵn.
   - `repo.webUi` và `repo.astryx`: hỏi có hay không (true hoặc false).
   - `repo.hookChecks`: hook có nhưng không đọc ra lệnh kiểm, hỏi danh sách lệnh hook chạy, vd `--set 'repo.hookChecks=["npm run lint","npm test"]'`; hook chạy toàn bộ bằng một tập lệnh riêng thì người dùng có thể để `[]`.
6. Luôn hỏi và xác nhận cách tìm tài liệu ghép với một tệp code (`repo.docCouplingRule`), kể cả khi không có mục nào trong `uncertain`: một câu văn bản mô tả repo ghép tài liệu thế nào (vd "bảng ghép trong `docs/map.md`, tìm dòng có đường dẫn tệp"). Nếu `uncertain` có gợi ý (`suggestion`) thì dùng làm đề xuất; không có thì đề xuất để trống. Cách tìm này do người dùng xác nhận, không tự điền.
7. Số tiêu chí tối đa của một ticket (`maxCriteria`, mặc định 3): hỏi giữ hay đổi; phải là số nguyên dương.
8. Thời điểm sửa tài liệu ghép (`repo.docUpdateTiming`, chỉ có nghĩa khi `repo.docCoupling` bật; giá trị `cung-commit` hoặc `cuoi-lo`): nêu bằng chứng dò được (`evidence`) rồi đề xuất theo đó. Hook commit hoặc tệp hướng dẫn của repo buộc sửa tài liệu trong cùng commit thì đề xuất `cung-commit`; không buộc thì đề xuất `cuoi-lo` (gom về một bước cuối lô, người dùng duyệt). Mục này nằm trong `uncertain` thì hỏi như các mục không chắc khác.
9. Bản đồ hệ thống (`repo.systemMap`): hai nhánh, xem mục "Bản đồ hệ thống" ngay dưới danh sách này.
10. Mức suy luận của chặng thực hiện: khi `downgrades` có mục, nêu chênh lệch ("cấu hình cũ đang ghi `stages.implementer.effort` là `<current>`, cao hơn mặc định mới `<default>`") và HỎI có hạ về mặc định không. Đồng ý thì thêm `--set stages.implementer.effort=<default>` (mặc định mới là `medium`); từ chối thì giữ nguyên giá trị cũ, không tự đổi.
11. Hai trường số mới: mục tiêu thời gian mỗi ticket (`ticketTargetSeconds`, mặc định 180 giây, gồm cả thực hiện và review) và ngưỡng im lặng của agent (`silenceThresholdSeconds`, mặc định 600 giây). Nêu giá trị đang áp dụng, đề xuất giữ; phải là số nguyên dương. Hai trường này luôn được trình trong bản cấu hình ở bước 4 để người dùng duyệt.
    Cùng nhóm tốc độ này, hỏi thêm các trường của lô sau đây (mỗi trường nêu giá trị đang áp dụng và đề xuất giữ; trường đổi thì thêm đúng `--set` ghi kèm; giữ nguyên thì không cần `--set`). Thời điểm lượt kiểm đầy đủ (`fullCheckTiming`) hỏi riêng ở mục 15.
    - Đích thời gian của cả lô (`batchTargetSeconds`, mặc định 600 giây, số nguyên dương): thước đo chính của lô; lệnh xem kết quả so thời gian lô với số này. Đổi thì `--set batchTargetSeconds=900`.
    - Ngưỡng review cả lô (`batchReviewThreshold`, mặc định 3, số nguyên dương): lô có số ticket cho agent không quá ngưỡng thì review cả lô một lượt, lớn hơn thì review từng ticket. Đổi thì `--set batchReviewThreshold=5`.
    - Số ticket tối đa của một lô (`maxTickets`, mặc định 8, số nguyên dương): lô vượt số này thì phải tách. Đổi thì `--set maxTickets=10`.
    - Khoảng ticket đạt giữa hai mốc nghỉ sạch (`cleanBreakEvery`, mặc định 5, số nguyên dương): cứ chừng ấy ticket đạt thì tới một mốc nghỉ sạch. Đổi thì `--set cleanBreakEvery=4`.
    - Chế độ mốc nghỉ (`cleanBreakMode`, mặc định `nhac`; `nhac` hoặc `dung`): `nhac` chỉ nhắc rồi chạy tiếp, `dung` dừng hẳn ở điểm an toàn. Đổi thì `--set cleanBreakMode=dung`.
    - Số chỗ song song (`parallel`, mặc định 1, số nguyên dương): số ticket chạy cùng lúc. Kèm gợi ý theo số nhân của máy: chạy `node -e "console.log(require('node:os').availableParallelism())"` lấy số nhân, nêu số đó và đề xuất khoảng một phần ba số nhân, tối thiểu 1 (trình chạy test của mỗi ticket cũng dùng nhiều nhân). Đổi thì `--set parallel=3`.
    - Số lệnh nặng chạy cùng lúc (`heavySlots`, mặc định 1, số nguyên dương): số chỗ của hàng đợi lệnh nặng toàn máy (lệnh con `xep-hang` của `tf-lo`; mọi session trên máy dùng chung hàng đợi). Trường này tách khỏi `parallel`: chạy nhiều ticket cùng lúc vẫn nên giữ 1 để các bộ kiểm không chạy chồng nhau. Đổi thì `--set heavySlots=2`.
    - Cờ cổng commit nhẹ trên nhánh ticket (`repo.lightCommitGate`, mặc định `false`): `true` khi hook commit của repo đích chạy nhẹ trên nhánh ticket (không chạy test và typecheck), để lời giao việc dặn agent tự chạy test liên quan và typecheck đúng một lần trước commit. Đổi thì `--set repo.lightCommitGate=true`. Khi hỏi về cổng commit nhẹ (và người dùng muốn bật), làm đúng thứ tự này:
      - Chạy chế độ xem `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" cong-nhe` (không ghi gì) và trình NGUYÊN VĂN đầu ra cho chủ dự án: tệp hook, từng dòng sẽ đổi (trước và sau) và lệnh nặng tương ứng. Nói rõ tệp hook là tệp của repo: công cụ chỉ ghi vào tệp, chủ dự án tự commit thay đổi đó.
      - Chỉ sau khi chủ dự án trả lời đồng ý bản sửa mới chạy `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" cong-nhe --ghi`. Không đồng ý thì không sửa hook và không đặt cờ. Muốn trả hook về như cũ thì chạy `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" cong-nhe --go`.
      - `--ghi` thoát 0 thì mới đặt `--set repo.lightCommitGate=true`.
      - Công cụ từ chối (thoát 3, không ghi gì, nêu lý do theo từng lệnh) hoặc `--ghi` thoát 2 (hook hỏng cú pháp, đã ghi lại như cũ) thì in hướng dẫn sửa tay dưới đây và chỉ đặt cờ khi chủ dự án xác nhận đã tự sửa hook.
      - Hướng dẫn sửa tay:
      - Trong hook commit của repo đích, đọc tên nhánh hiện tại bằng `git rev-parse --abbrev-ref HEAD`.
      - Nhánh tên dạng `ticket/<tính-năng>/<NN>` (khớp mẫu `ticket/*`) thì hook chỉ chạy phần nhẹ (định dạng, lint tệp đã sửa) và bỏ qua test và typecheck; nhánh khác (nhánh lô, nhánh đích) giữ cổng đầy đủ như cũ.
      - Gói chỉ sửa hook khi chủ dự án duyệt bản sửa ở lệnh thiết lập; lệnh chạy lô không bao giờ sửa hay bỏ qua hook.
    - Gợi ý cổng nhẹ từ số đo lô gần nhất (chỉ khi `repo.commitHook` bật): tìm lô gần nhất trong thư mục làm việc (thư mục `<workDir>/<tính-năng>` có tệp ticket sửa sau cùng) rồi chạy `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" tong-hop <thư mục lô gần nhất>`. Lệnh in dòng "Gợi ý: bật cổng commit nhẹ (repo.lightCommitGate)" thì đưa gợi ý đó vào câu hỏi về cổng commit nhẹ, kèm đúng hai con số lệnh in ở dòng "Hook của lô": tổng giây hook và phần trăm của nó trong thời gian thực hiện của lô (gợi ý hiện khi từ 20% trở lên); vd "hook ngốn 1.151 giây, 20,6% thời gian thực hiện của lô gần nhất; bật cổng nhẹ?". Chép hai số từ đầu ra, không tự tính. Không có lô nào, hoặc lệnh không in gợi ý (chưa có số đo, hook dưới 20% thời gian thực hiện, hoặc cờ đã `true`), thì hỏi như thường, không nêu số.

    Cả năm trường luôn được trình trong bản cấu hình ở bước 4 để người dùng duyệt.
12. Một câu gộp cho phần còn lại: giữ nguyên số lần sửa tối đa (`maxFixAttempts`), thư mục làm việc (`workDir`), model và mức suy luận của hai agent (`stages.implementer`, `stages.reviewer`; chặng suy nghĩ chạy theo model của phiên, không có khoá cấu hình)? Chỉ đi vào từng mục khi người dùng muốn đổi. Mức suy luận hợp lệ: low, medium, high, xhigh, max. Bốn trường mới của lô này (`repo.docUpdateTiming`, `repo.systemMap`, `ticketTargetSeconds`, `silenceThresholdSeconds`) và năm trường của lô theo thời gian đã hỏi riêng ở mục 8, 9 và 11, không hỏi lại ở câu gộp. Mục "môi trường thử" (`testEnv`) và giới hạn ticket sửa (`maxFixTickets`) hỏi riêng ở mục 13.
13. Môi trường thử và giới hạn ticket sửa cho một lỗi. Nói rõ trước: **gói không dựng môi trường thử, không tạo dữ liệu thử hay tài khoản thử; gói chỉ đọc mục này để biết thử ở đâu.** Cả mục được phép để trống (`testEnv.target` và `testEnv.login` đều `""`), nghĩa là repo chưa có môi trường thử: khi đó gói vẫn dùng bình thường, vòng tự thử cuối lô chỉ làm phần không cần trình duyệt và ghi rõ phần giao diện chưa thử. Đề xuất sẵn giá trị cũ, chưa có thì để trống. Hỏi lần lượt, giải thích từng trường:
    - `testEnv.target`: địa chỉ để mở (vd `http://localhost:3000`) hoặc lệnh bật môi trường thử (vd `npm run dev`). Để trống nếu chưa có.
    - `testEnv.login`: cách đăng nhập vào môi trường thử. Hoặc là đường dẫn tới một tệp tài khoản thử (tệp do người dùng tự giữ; gói không in nội dung tệp này ra đầu ra của bất kỳ lệnh nào), hoặc đúng giá trị `người dùng tự đăng nhập` (người điều phối dừng lại nhờ người dùng đăng nhập). Đã có `testEnv.target` thì `testEnv.login` không được trống.
    - `testEnv.allowWrite`: `true` hoặc `false`, có cho ghi dữ liệu khi thử không. Mặc định `false`: bước ghi dữ liệu trong kịch bản thử chỉ chạy khi cờ này là `true`.
    - `maxFixTickets`: số ticket sửa tối đa cho một lỗi tìm thấy khi thử, mặc định 3; phải là số nguyên dương.

    Để trống thì không cần `--set`. Cả bốn trường luôn được trình trong bản cấu hình ở bước 4 để người dùng duyệt.
14. Ba trường của lượt kiểm, giá trị dò được nằm sẵn trong `config` và `evidence` của bản đề xuất; nêu từng giá trị dò được cùng nguồn rồi hỏi giữ hay đổi (giá trị cũ trong cấu hình thắng giá trị dò được; dò không chắc thì để trống):
    - `typecheckCommand`: lệnh typecheck của repo (chuỗi), để `""` nếu repo không có. Đổi thì `--set 'typecheckCommand=npm run check'`.
    - `fullCheckCommands`: danh sách lệnh của lượt kiểm đầy đủ (lint, typecheck, test), để `[]` thì lượt kiểm dùng lệnh test cộng lệnh kiểm của hook. Đổi thì `--set 'fullCheckCommands=["npm run lint","npm test"]'`. Khi `repo.lightCommitGate` bật (hay sắp bật) mà `fullCheckCommands` không trống và thiếu lệnh nào của `repo.hookChecks` (so sau khi bỏ khoảng trắng đầu cuối), đề xuất bổ sung đúng các lệnh thiếu vào bản cấu hình trình duyệt, vì lệnh kiểm lô (`kiem`) báo lỗi `thieu-lenh-bu` và lô không chạy khi còn thiếu; `[]` thì không thiếu gì.
    - `depDirs`: thư mục phụ thuộc cần có trong worktree, luôn gồm thư mục ở gốc (đường dẫn tương đối, nằm trong repo). Đổi thì `--set 'depDirs=["node_modules","api/node_modules"]'`.

    Cả ba luôn được trình trong bản cấu hình ở bước 4 để người dùng duyệt.
15. Thời điểm lượt kiểm đầy đủ (`fullCheckTiming`, mặc định `moi-dot`): nêu giá trị đang áp dụng và đề xuất giữ. `moi-dot` là chạy lượt kiểm đầy đủ sau mỗi lần một ticket gộp (lỗi hiện sớm, thủ phạm hẹp); `cuoi-lo` là chạy đúng một lần khi mọi ticket đã gộp (ít lượt hơn, nhanh hơn nhưng lỗi hiện muộn). Trường có tác dụng: lệnh chạy lô đọc nó để quyết lúc kiểm. Đổi thì `--set fullCheckTiming=cuoi-lo`.
16. Ba trường của kiểm khi nộp ticket; dò được từ script và tệp khai của repo thì đề xuất, không chắc thì để trống (không đoán), và nêu nguồn dò:
    - `submitTestCommand`: lệnh chạy test theo danh sách tệp (lệnh nhận danh sách tệp nối vào sau), vd `--set 'submitTestCommand=node --test'`; để `""` nếu không có. Nói rõ khi hỏi: để trống thì cổng nộp của ticket không chạy được test nào, kể cả bộ test tích luỹ (tệp test của mọi ticket đã gộp trước trong lô), nên ticket sau làm hỏng ticket trước sẽ không bị chặn lúc nộp.
    - `submitLintCommand`: lệnh lint theo danh sách tệp (nhận danh sách tệp nối vào sau), vd `--set 'submitLintCommand=npx eslint'`; để `""` nếu không có.
    - `generatedFilePatterns`: danh sách mẫu tên tệp do hook hay công cụ sinh ra (không thuộc ticket), vd `--set 'generatedFilePatterns=["*.tsbuildinfo","dist/"]'`; để `[]` nếu không có.

    Cả ba luôn được trình trong bản cấu hình ở bước 4 để người dùng duyệt.

Mỗi quyết định khác với `config` đề xuất thành một tham số `--set khoá=giá-trị`, vd `--set targetBranch=develop`, `--set 'testCommand=npm run test:unit'`, `--set testCommand=""`, `--set repo.webUi=true`, `--set maxCriteria=4`, `--set repo.docUpdateTiming=cuoi-lo`, `--set repo.systemMap=docs/architecture.md`, `--set ticketTargetSeconds=900`, `--set batchTargetSeconds=900`, `--set batchReviewThreshold=5`, `--set parallel=3`, `--set repo.lightCommitGate=true`, `--set testEnv.target=http://localhost:3000`, `--set 'testEnv.login=người dùng tự đăng nhập'`, `--set testEnv.allowWrite=false`, `--set maxFixTickets=3`. Người dùng sửa tay mọi giá trị được qua cùng cách này, hoặc sửa thẳng `.claude/ticket-flow.json`.

### Bản đồ hệ thống

Bản đồ hệ thống cho agent biết repo chia thành những vùng nào (đường dẫn, tệp chính, quy ước, lệnh test). Có hai nhánh:

- **Repo đã có bản đồ hoặc bộ tài liệu mô tả hệ thống** (`evidence["repo.systemMap"]` nêu đã thấy gì, hoặc cấu hình cũ đã khai `repo.systemMap`): đề xuất trỏ `repo.systemMap` tới đó, vd `--set repo.systemMap=docs/architecture.md`. Không dựng bản đồ mới, không ghi tệp nào cho phần này. Người dùng có thể chọn đường dẫn khác hoặc để `null`.
- **Repo chưa có** (không thấy gì, `repo.systemMap` là `null`, `notes` nêu repo chưa có bản đồ): đề xuất để gói lập bản đồ. Nếu người dùng đồng ý, dò repo (cây thư mục, `README`, tệp hướng dẫn, `package.json` hoặc tệp khai dự án, thư mục test), soạn nội dung bản đồ theo định dạng của gói rồi TRÌNH nội dung đó (hiển thị toàn bộ) cho người dùng duyệt ở bước 4, TRƯỚC khi ghi bất kỳ tệp bản đồ nào. Tên tệp mặc định `docs/ban-do-he-thong.md` (người dùng đổi được). Người dùng không muốn thì giữ `repo.systemMap` là `null`.

Định dạng bản đồ của gói (Markdown):

```markdown
# Bản đồ hệ thống
**Commit:** <mã commit hiện tại, lấy bằng `git rev-parse --short HEAD`>

## <Tên vùng>
**Mô tả:** một câu về vùng
**Đường dẫn:** thư-mục/, tệp/*.mjs
**Tệp chính:** tệp-1, tệp-2
**Quy ước:** quy ước riêng của vùng
**Lệnh test:** lệnh chạy test của vùng
```

Mỗi vùng một mục `## <Tên vùng>`; `**Đường dẫn:**` bắt buộc, các nhãn khác tuỳ chọn. Chia vùng theo ranh giới thật của repo (thư mục hoặc module), các vùng không trùng nhau, tên vùng rõ nghĩa.

## Bước 4: trình bản đề xuất để người dùng duyệt

Chạy lại với đúng các quyết định vừa chốt:

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" propose --set khoá=giá-trị ...
```

Trình cho người dùng:

- toàn bộ `config` trong một khối JSON, đúng như sẽ ghi vào tệp;
- dòng ngắn nói giá trị nào dò được và dò từ đâu (`evidence`), giá trị nào giữ từ cấu hình cũ;
- ghi riêng, dễ thấy, hai trường số mới `ticketTargetSeconds` và `silenceThresholdSeconds` (giá trị, đơn vị giây, ý nghĩa một dòng mỗi trường), cùng `repo.docUpdateTiming` (kèm bằng chứng) và `repo.systemMap`, để người dùng duyệt từng giá trị;
- ghi riêng, dễ thấy, năm trường của lô theo thời gian: `batchTargetSeconds` (giây), `batchReviewThreshold` (số ticket), `parallel` (số ticket chạy cùng lúc), `heavySlots` (số lệnh nặng chạy cùng lúc của cả máy), `repo.lightCommitGate` (kèm hướng dẫn cổng nhẹ khi là `true`);
- ghi riêng, dễ thấy, `fullCheckTiming` (sau mỗi lần gộp hay một lần cuối lô) và ba trường của kiểm khi nộp: `submitTestCommand`, `submitLintCommand`, `generatedFilePatterns`;
- ghi riêng, dễ thấy, mục `testEnv` (ba trường) và `maxFixTickets`; mục `testEnv` để trống thì nói rõ: gói không dựng môi trường thử, repo được coi là chưa có môi trường thử;
- nếu repo chưa có bản đồ và người dùng đồng ý để gói lập: toàn bộ nội dung bản đồ đã soạn trong một khối Markdown, kèm tên tệp sẽ ghi (mặc định `docs/ban-do-he-thong.md`) và câu nói rõ tệp này chỉ được ghi sau khi duyệt và gói không commit nó;
- nếu `downgrades` có mục mà người dùng chưa trả lời: hỏi lại ở bước 3 trước, chưa trình bản duyệt;
- nếu `testCommand` trống: nói rõ repo không có lệnh test nên cổng kiểm của mỗi ticket chỉ còn bước review, không có bước chạy test tự động;
- nếu `uncertain` còn trường chưa được người dùng chốt: hỏi lại ở bước 3 trước, chưa trình bản duyệt;
- nếu còn `errors`: nêu từng trường và đề xuất sửa, quay lại bước 3. Không trình bản còn lỗi như bản để duyệt.

Hỏi một câu: "Ghi bản cấu hình này vào `.claude/ticket-flow.json`?" (kèm "và ghi bản đồ vào `<tên tệp>`" khi có bản đồ do gói lập) rồi dừng, chờ người dùng duyệt. Người dùng muốn sửa (giá trị cấu hình hay nội dung bản đồ) thì cập nhật rồi trình lại.

## Bước 5: ghi sau khi người dùng duyệt

Chỉ khi người dùng đã đồng ý, làm theo thứ tự:

1. Có bản đồ do gói lập: ghi đúng nội dung đã duyệt vào tệp bản đồ (tạo thư mục cha nếu thiếu; tệp đã tồn tại thì dừng, hỏi lại, không ghi đè). Rồi kiểm tệp bằng công cụ đọc bản đồ của gói, phải thoát 0:

   ```sh
   node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lo.mjs" ban-do <tên tệp bản đồ đã duyệt>
   ```

   Thay `<tên tệp bản đồ đã duyệt>` bằng đúng tên tệp người dùng đã duyệt (tên mặc định là `docs/ban-do-he-thong.md`).

   Thoát khác 0 thì đọc lỗi, sửa tệp cho đúng định dạng rồi kiểm lại; chưa qua thì chưa ghi cấu hình trỏ tới tệp này (đặt `repo.systemMap` là `null`) và báo người dùng.
2. Chạy lệnh ghi cấu hình với đúng các tham số `--set` của bản vừa duyệt (có `--set repo.systemMap=<tên tệp bản đồ>` khi vừa lập bản đồ):

```sh
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" write --set khoá=giá-trị ...
node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" show
```

`write` từ chối ghi khi bản đề xuất còn lỗi (mã thoát 2). Sau khi ghi:

- báo đường dẫn từng tệp đã ghi (cấu hình, và bản đồ nếu có) và in cấu hình hiệu lực;
- nhắc: các tệp chưa được commit (gói không commit tệp bản đồ lẫn tệp cấu hình); muốn cả nhóm dùng chung thì người dùng tự commit;
- gợi ý bước tiếp theo: `/ticket-flow:start <làm gì> | <thế nào> | <kết quả mong muốn>`.
