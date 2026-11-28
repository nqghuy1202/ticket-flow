# Spec: ticket-flow, quy trình từ ý tưởng tới ticket do agent thực hiện

**Status:** ready-for-agent

## Problem Statement

Quy trình làm việc đang dùng ở một dự án (mô tả ngắn, grill, spec, duyệt, chia ticket, duyệt, giao AI làm, xem kết quả) cho kết quả tốt nhưng không mang sang dự án khác được. Các lệnh ghi cứng đường dẫn của một máy, các skill mang nội dung riêng của một dự án, và bước giao việc phụ thuộc vào một phần mềm quản lý ticket chạy riêng mà người dùng không muốn duy trì nữa. Mỗi dự án mới phải chép tay và sửa lại từ đầu.

Ngoài ra người dùng muốn kiểm soát chi phí và chất lượng theo từng chặng: chặng suy nghĩ (grill, spec, ticket) cần model mạnh nhất, chặng thực hiện ticket cần model nhanh và rẻ hơn nhưng suy luận kỹ. Hiện không có gì bảo đảm điều đó.

## Solution

Một plugin Claude Code tên `ticket-flow`, cài một lần và dùng cho mọi dự án. Toàn bộ quy trình chạy trong phiên Claude Code, không cần phần mềm nào khác.

Người dùng gõ lần lượt:

1. Lệnh thiết lập (một lần cho mỗi dự án): khai lệnh test, nhánh đích, ngôn ngữ; gói tự dò các đặc điểm của repo đích.
2. `/start <làm gì> | <thế nào> | <kết quả mong muốn>`: tóm tắt, kiểm điều kiện, grill.
3. `/to-spec`: viết spec, người dùng duyệt.
4. `/to-tickets`: chia ticket lát cắt dọc, người dùng duyệt.
5. `/begin`: giao từng ticket cho subagent, mỗi ticket một worktree, có cổng kiểm, gộp vào một nhánh chung của lô.
6. `/review`: đọc kết quả, báo trung thực.

Chặng 2 đến 4 dùng Fable 5.2 mức suy luận medium. Chặng 5 (agent thực hiện ticket) dùng Sonnet 5.5 mức suy luận high.

## User Stories

Cài đặt và thiết lập
1. Là người dùng, tôi muốn cài gói bằng cơ chế plugin của Claude Code, để không phải chép tệp tay vào từng dự án.
2. Là người dùng, tôi muốn cập nhật gói một chỗ và mọi dự án cùng nhận, để không có bản lệch nhau.
3. Là người dùng, tôi muốn một lệnh thiết lập hỏi tôi lệnh test, nhánh đích và ngôn ngữ của dự án, để quy trình chạy đúng với từng dự án.
4. Là người dùng, tôi muốn lệnh thiết lập tự dò repo (có hook commit không, có cơ chế ghép code với tài liệu không, có tệp thuật ngữ và thư mục ADR không), để tôi không phải khai những thứ đọc được từ repo.
5. Là người dùng, tôi muốn cấu hình được ghi vào repo đích ở dạng đọc được và sửa tay được, để cả nhóm dùng chung và xem lại được.
6. Là người dùng, tôi muốn chạy lại lệnh thiết lập mà không mất cấu hình cũ, để cập nhật khi dự án đổi.
7. Là người dùng ở dự án chưa có lệnh test, tôi muốn được báo rõ rằng cổng kiểm chỉ còn review, để tôi quyết định có chạy tiếp không.
8. Là người dùng, tôi muốn gói không chứa đường dẫn hay tên riêng của bất kỳ máy hay dự án nào, để dùng được ở máy khác.

Chặng suy nghĩ: /start, /to-spec, /to-tickets
9. Là người dùng, tôi muốn `/start` tóm tắt yêu cầu thành ba dòng (làm gì, thế nào, kết quả mong muốn) và ghi "chưa rõ" ở chỗ tôi chưa nói, để không có gì bị bịa.
10. Là người dùng, tôi muốn `/start` nhận ra tôi đang ở bước nào (chưa grill, đã có spec, đã có ticket, đã chạy), để vào lại giữa chừng không phải làm lại.
11. Là người dùng, tôi muốn `/start` nhắc tôi chạy lệnh thiết lập nếu dự án chưa có cấu hình, để không tới bước giao mới phát hiện thiếu.
12. Là người dùng, tôi muốn được grill theo vòng, mỗi câu có đề xuất sẵn để tôi chỉ cần đồng ý, để chốt nhanh mà không bỏ sót nhánh nào.
13. Là người dùng, tôi muốn câu nào đọc code trả lời được thì AI tự đọc, để tôi chỉ phải trả lời câu thuộc về quyết định.
14. Là người dùng, tôi muốn mỗi lượt chỉ làm một bước rồi dừng, kết thúc bằng một dòng nêu đúng lệnh tiếp theo, để tôi luôn biết gõ gì.
15. Là người dùng, tôi muốn `/to-spec` tổng hợp hội thoại thành spec mà không phỏng vấn lại, để không lặp bước grill.
16. Là người dùng, tôi muốn spec và ticket nằm trong thư mục làm việc của repo đích theo từng tính năng, để xem lại và sửa trước khi duyệt.
17. Là người dùng, tôi muốn spec và ticket không ghi đường dẫn tệp hay đoạn code, để chúng không chóng lỗi thời.
18. Là người dùng, tôi muốn `/to-tickets` chia ticket thành lát cắt dọc tự kiểm được, mỗi ticket khai ticket nào chặn nó, để chạy song song an toàn.
19. Là người dùng, tôi muốn ticket chỉ được đánh dấu sẵn sàng cho agent khi có ít nhất một tiêu chí kiểm được bằng lệnh test của repo, để cổng kiểm có căn cứ.
20. Là người dùng, tôi muốn ticket cần quyết định của tôi không bị đánh dấu sẵn sàng cho agent, để agent không tự quyết việc nghiệp vụ.
21. Là người dùng, tôi muốn được xem danh sách ticket đề xuất và chỉnh độ mịn, thứ tự chặn trước khi ghi tệp, để duyệt ticket là bước thật.
22. Là người dùng ở repo có cơ chế ghép code với tài liệu, tôi muốn mỗi ticket tự có câu nhắc agent cập nhật tài liệu liên quan, để commit không bị hook chặn.
23. Là người dùng, tôi muốn tiêu chí của ticket không dựa vào mạng hay thời gian thực, để kết quả kiểm không đỏ ngẫu nhiên.
24. Là người dùng, tôi muốn hội thoại, tài liệu và commit theo ngôn ngữ đã khai trong cấu hình, để hợp quy ước từng dự án.

Chọn model theo chặng
25. Là người dùng, tôi muốn chặng suy nghĩ (`/start`, `/to-spec`, `/to-tickets`) chạy bằng Fable 5.2 mức medium, để chất lượng phân tích cao nhất.
26. Là người dùng, tôi muốn agent thực hiện ticket chạy bằng Sonnet 5.5 mức high, để nhanh và rẻ hơn mà vẫn suy luận kỹ.
27. Là người dùng, tôi muốn được báo ngay đầu lượt nếu phiên đang dùng model hay mức suy luận khác với quy định của chặng, để tôi đổi trước khi tốn lượt.
28. Là người dùng, tôi muốn đổi model và mức suy luận của từng chặng trong cấu hình dự án, để điều chỉnh khi có model mới.
29. Là người dùng, tôi muốn kết quả của mỗi ticket ghi lại model đã dùng, để đối chiếu chất lượng và chi phí.

Chặng thực hiện: /begin
30. Là người dùng, tôi muốn `/begin` liệt kê lô ticket (số, tiêu đề, bị chặn bởi, số tiêu chí) và dừng nếu ticket nào thiếu tiêu chí, để không chạy lô hỏng.
31. Là người dùng, tôi muốn mỗi ticket chạy trong worktree và nhánh riêng, để việc dở của tôi không bị đụng.
32. Là người dùng, tôi muốn ticket chỉ chạy khi mọi ticket chặn nó đã đạt, để thứ tự phụ thuộc được tôn trọng.
33. Là người dùng, tôi muốn mặc định tối đa 3 agent chạy cùng lúc và đổi được con số này khi gõ lệnh, để cân giữa tốc độ và tải máy.
34. Là người dùng, tôi muốn mỗi ticket qua cổng kiểm gồm lệnh test của repo rồi một lượt review độc lập đối chiếu thay đổi với từng tiêu chí, để "xong" nghĩa là đã kiểm.
35. Là người dùng, tôi muốn agent review không thấy hội thoại của agent viết code, để review không bị dẫn dắt.
36. Là người dùng, tôi muốn ticket trượt cổng kiểm được sửa tối đa 2 lần rồi dừng ở trạng thái hỏng, để không đốt lượt vô hạn.
37. Là người dùng, tôi muốn ticket đạt được gộp vào một nhánh chung của lô, để ticket sau thấy code của ticket trước.
38. Là người dùng, tôi muốn khi gộp bị xung đột thì agent của ticket đó tự cập nhật, sửa và kiểm lại (tính vào 2 lần sửa), để tôi không phải gỡ tay các xung đột đơn giản.
39. Là người dùng, tôi muốn một ticket hỏng không làm dừng các ticket không phụ thuộc vào nó, để lô vẫn tiến.
40. Là người dùng, tôi muốn ticket bị chặn bởi một ticket hỏng được đánh dấu là chưa chạy được kèm lý do, để tôi biết phải sửa gì trước.
41. Là người dùng, tôi muốn trạng thái, kết quả test và nhận xét review của mỗi ticket được ghi vào chính tệp ticket, để phiên khác đọc lại được.
42. Là người dùng, tôi muốn chạy lại `/begin` thì chỉ làm tiếp các ticket chưa đạt, để tiếp tục sau khi phiên bị ngắt.
43. Là người dùng, tôi muốn `/begin` không bao giờ đụng nhánh đích và không bao giờ push, để việc đưa code đi là quyết định của tôi.
44. Là người dùng, tôi muốn `/begin` từ chối chạy khi thư mục làm việc không phải repo git hoặc nhánh đích không tồn tại, để lỗi lộ ra sớm.
45. Là người dùng, tôi muốn worktree của ticket đã gộp được dọn, còn của ticket hỏng được giữ, để xem lại được chỗ hỏng mà không đầy đĩa.

Xem kết quả: /review
46. Là người dùng, tôi muốn `/review` chỉ đọc, không sửa, không commit, không chạy lại, để xem kết quả là an toàn.
47. Là người dùng, tôi muốn `/review` báo từng ticket: trạng thái, test xanh hay đỏ, nhận xét review, lý do nếu hỏng, để nắm cả lô trong một lần đọc.
48. Là người dùng, tôi muốn `/review` xem thay đổi thật trên nhánh chung của lô và nói có đúng phạm vi ticket không, test có kiểm hành vi thật không, để không tin báo cáo suông.
49. Là người dùng, tôi muốn `/review` nói rõ cái gì đã kiểm và cái gì không kiểm được, để tôi biết phần nào phải tự xem.
50. Là người dùng, tôi muốn `/review` kết thúc bằng lệnh tiếp theo (tự gộp nhánh lô rồi push, hoặc `/start` kèm mô tả việc sửa), để vòng lặp khép lại.

Tài liệu và giấy phép
51. Là người dùng mới, tôi muốn một trang hướng dẫn tiếng Việt đi từ cài đặt tới lô ticket đầu tiên, để tự dùng được không cần hỏi.
52. Là người dùng, tôi muốn một danh sách kiểm trước khi chạy lô đầu trên repo mới, rút từ kinh nghiệm chạy thật, để tránh các lỗi đã biết.
53. Là người dùng, tôi muốn gói giữ giấy phép và ghi nguồn của các skill chép từ bên ngoài, để dùng và chia sẻ đúng luật.

## Implementation Decisions

- **Hình thức:** một plugin Claude Code. Repo riêng tư trên GitHub của người dùng, tên `ticket-flow`. Không phụ thuộc phần mềm quản lý ticket nào.
- **Thành phần:** lệnh thiết lập, `/start`, `/begin`, `/review`; ba skill `grilling`, `to-spec`, `to-tickets` cùng hai tệp mô tả tracker và nhãn; hai loại agent phụ (agent thực hiện ticket, agent review); một module logic thuần về ticket; bộ kiểm của gói; tài liệu hướng dẫn.
- **Skill chép từ ngoài:** `grilling`, `to-spec`, `to-tickets` và hai tệp tracker lấy từ `mattpocock/skills` (MIT, commit `5beb35b`), giữ LICENSE và ghi nguồn. Bỏ phần riêng của dự án gốc; thay bằng một đoạn bảo skill đọc cấu hình dự án.
- **Cấu hình dự án:** một tệp trong repo đích, ghi lệnh test, nhánh đích, ngôn ngữ (hội thoại, tài liệu, commit), thư mục làm việc của ticket, số agent song song mặc định (3), số lần sửa tối đa (2), model và mức suy luận từng chặng, và các tuỳ chọn dò được (ghép code với tài liệu, hook, thuật ngữ, ADR). Mọi lệnh và skill đọc tệp này; thiếu thì nhắc chạy lệnh thiết lập.
- **Model theo chặng:** chặng suy nghĩ mặc định Fable 5.2 mức medium; agent thực hiện ticket mặc định Sonnet 5.5 mức high. Model của agent phụ khai ngay trong định nghĩa agent của gói. Với phiên chính, lệnh khai model ở phần đầu tệp nếu nền tảng hỗ trợ, và luôn có bước tự kiểm đầu lượt báo cho người dùng khi phiên lệch quy định.
- **Agent review:** Sonnet 5.5 mức high, cùng agent thực hiện (người dùng chốt), đổi được trong cấu hình.
- **Tracker:** markdown cục bộ trong thư mục làm việc của repo đích, mỗi tính năng một thư mục chứa spec và một tệp cho mỗi ticket, đánh số theo thứ tự phụ thuộc. Định dạng ticket giữ nguyên của `to-tickets` (tiêu đề có số, mô tả, bị chặn bởi, trạng thái, danh sách tiêu chí), thêm một mục kết quả cuối tệp do `/begin` ghi.
- **Trạng thái ticket:** sẵn sàng cho agent, đang chạy, đạt, hỏng, bị chặn bởi ticket hỏng, cần người quyết. Chỉ `/begin` đổi trạng thái sau "sẵn sàng".
- **Module logic ticket (seam kiểm chính):** logic thuần, không đụng git hay mạng. Nhận nội dung các tệp ticket, trả về: danh sách ticket đã đọc; lỗi của lô (thiếu tiêu chí, tham chiếu chặn không tồn tại, vòng phụ thuộc); frontier (ticket chạy được ngay theo trạng thái hiện tại và giới hạn song song); và nội dung tệp sau khi ghi trạng thái cùng mục kết quả. Lệnh `/begin` và `/review` gọi module này qua một lệnh dòng lệnh mỏng thay vì tự suy diễn.
- **Điều phối `/begin`:** phiên chính là người điều phối. Tạo nhánh chung của lô từ nhánh đích; lặp: lấy frontier, giao mỗi ticket cho một agent thực hiện trong worktree riêng cắt từ nhánh chung; agent xong thì chạy lệnh test, rồi gọi agent review với thay đổi và tiêu chí; đạt thì gộp vào nhánh chung, ghi kết quả, dọn worktree; trượt thì trả lại agent thực hiện kèm lý do, tối đa 2 lần. Xung đột khi gộp xử lý như một lần trượt. Không đụng nhánh đích, không push.
- **Tuỳ chọn theo repo:** khi cấu hình bật ghép code với tài liệu, `to-tickets` chèn câu nhắc vào mỗi ticket và agent thực hiện được dặn tìm tài liệu liên quan cho từng tệp code đã sửa. Khi repo có hook commit, agent thực hiện được dặn không sửa hook và không bỏ qua hook.
- **Ngôn ngữ:** lệnh, skill và tài liệu của gói viết tiếng Việt; ngôn ngữ làm việc với dự án đích theo cấu hình.
- **An toàn:** không lệnh nào tự commit vào nhánh đích, push, deploy hay sửa dữ liệu thật. Quy tắc trong tệp hướng dẫn của repo đích luôn thắng nội dung của gói.

## Testing Decisions

- Test tốt chỉ kiểm hành vi nhìn từ ngoài: cho đầu vào là nội dung tệp, kiểm đầu ra; không kiểm cách viết bên trong.
- **Seam 1, module logic ticket:** đọc ticket mẫu (kể cả nhãn tiếng Việt), báo lỗi lô, tính frontier với các tình huống (chuỗi thẳng, hình thoi, ticket hỏng chặn ticket sau, giới hạn song song 1 và 3, chạy lại sau khi ngắt), ghi trạng thái và mục kết quả mà không làm hỏng phần còn lại của tệp.
- **Seam 2, kiểm cấu trúc gói:** bản kê plugin hợp lệ; mỗi lệnh, skill và agent có đủ phần đầu tệp bắt buộc; agent thực hiện và agent review khai đúng model và mức suy luận mặc định; lệnh chặng suy nghĩ khai đúng model; không còn đường dẫn tuyệt đối của máy nào hay tên dự án gốc; skill chép từ ngoài còn LICENSE và dòng ghi nguồn; mọi liên kết nội bộ trong tài liệu trỏ tới tệp có thật.
- Bộ kiểm dùng trình chạy test có sẵn của Node, không thêm thư viện, không cần mạng, không dựa vào thời gian thực.
- Phần điều phối bằng lời nhắc (grill, viết spec, giao agent) không kiểm tự động được; kiểm bằng một lần chạy thử tay trên một repo mẫu và ghi lại trong tài liệu.
- Tiền lệ: bộ test logic thuần chạy bằng trình test của Node ở dự án gốc; bài học vận hành từ các lô ticket đã chạy thật.

## Out of Scope

- Phần mềm quản lý ticket có giao diện, hàng đợi, sandbox cấp hệ điều hành.
- Tracker ngoài (GitHub Issues, Linear).
- Chuyển dự án gốc sang dùng gói, gỡ các lệnh và skill cũ ở đó.
- Tự push, tự mở PR, tự gộp vào nhánh đích.
- Hỗ trợ công cụ AI khác ngoài Claude Code.
- Công khai repo và đưa lên chợ plugin.
- Các skill khác của bộ gốc ngoài ba skill nêu trên.

## Further Notes

- **Đã tra tài liệu Claude Code (28/11/2026):** phần đầu tệp của lệnh và skill nhận model và mức suy luận nhưng chỉ có hiệu lực trong lượt chạy lệnh; các lượt trả lời sau quay về model của phiên. Định nghĩa agent nhận model, mức suy luận và chế độ worktree; chế độ worktree tự động cắt từ nhánh mặc định nên người điều phối tự tạo worktree từ nhánh chung của lô. Mức suy luận của phiên đọc được qua biến môi trường; model của phiên không có cách đọc được ghi trong tài liệu, nên phần đó chỉ nhắc người dùng. Lệnh của plugin được gọi kèm tiền tố tên gói.
- Không còn sandbox nên test của ticket chạy thẳng trên máy trong worktree; tài liệu phải nói rõ điều này và khuyên không để ticket chạy lệnh ghi dữ liệu thật.
- Chạy song song làm máy nặng và dễ xung đột ở tệp dùng chung; tài liệu khuyên giảm xuống 1 khi nhiều ticket cùng sửa một tệp.
- Kinh nghiệm chạy thật ở dự án gốc được viết lại thành danh sách kiểm chung, không nhắc tên dự án.
