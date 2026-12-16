---
description: Chạy một chức năng trong một làn (bản chạy thử) — soạn một trang duyệt, người dùng duyệt một lần, một agent làm lần lượt các mốc trong một worktree, một reviewer đọc gối đầu, rồi kiểm đầy đủ và báo kết quả
argument-hint: "<mô tả việc> | <thư mục tính năng để chạy tiếp>"
---

# Một làn: duyệt một lần, nhận kết quả

Tham số: $ARGUMENTS

Dạng: một mô tả việc (làn mới), hoặc đường dẫn thư mục tính năng đã có trang `mot-lan.md` (chạy tiếp phiên bị ngắt). Đây là bản chạy thử, nằm cạnh `/ticket-flow:begin`; ba lệnh còn lại không đổi.

## Luật chung

- Phiên này điều phối, không viết code. Không tự sửa tệp của repo ngoài trang duyệt `mot-lan.md`.
- Không đụng nhánh đích, không gộp, không push, không deploy. Làn có nhánh và worktree riêng do công cụ dựng.
- Không đọc toàn văn nhật ký kiểm khi kết quả xanh; chỉ đọc phần lỗi khi đỏ.
- Mọi lệnh công cụ gõ đúng dạng `node "${CLAUDE_PLUGIN_ROOT}/bin/tf-lan.mjs" <lệnh-con> <thư-mục-tính-năng> [tuỳ chọn]`, lệnh-con đứng trước thư mục. Thư mục tính năng là `<workDir>/<tên-tính-năng>` ở gốc repo (`workDir` trong cấu hình, mặc định `.scratch`); tên tính năng chỉ gồm chữ, số, `.`, `_`, `-` (không bắt đầu bằng `-` hay `.`).
- Mã thoát: 0 được; 1 từ chối vì điều kiện chưa đạt (đọc lý do, không thử lại mù); 2 gọi sai; 75 hết hạn chờ (gọi lại).
- Hội thoại bằng ngôn ngữ của cấu hình. Quy tắc trong tệp hướng dẫn của repo thắng lời lệnh này, trừ các luật cứng ở trên.
- Hai agent là `ticket-flow:lane-implementer` và `ticket-flow:lane-reviewer` (Sonnet 5.5; thực hiện mức `medium`, reviewer mức `high`), không dùng hai agent của `/ticket-flow:begin`.

## Bước 1: soạn trang duyệt

1. Đọc cấu hình (`node "${CLAUDE_PLUGIN_ROOT}/bin/tf-config.mjs" show --json`; mã thoát 1 thì bảo chạy `/ticket-flow:setup` rồi dừng) và code liên quan tới việc. Không dò cả repo.
2. Viết `mot-lan.md` trong thư mục tính năng, đúng sáu mục cấp hai theo thứ tự: `## Vấn đề`, `## Kết quả mong muốn`, `## Ví dụ đã chốt`, `## Quyết định đã chốt`, `## Ngoài phạm vi`, `## Các mốc`.
3. Mỗi mốc là một đề mục `### M1: <việc phải làm>` kèm hai dòng `**Test chứng minh:** <test hay hành vi chứng minh mốc>` và `**Nhạy cảm:** có|không`. Mốc chạm quyền, dữ liệu thật hoặc migration phải ghi `có`.
4. Quy tắc nào có đơn vị hay mốc (giây, phút, ngưỡng, giới hạn) phải kèm ví dụ số ngay trong trang, vd "20 phút: xong 9:20 là đạt, 9:21 là trượt".
5. Chạy `kiem <thư-mục-tính-năng>`; trang sai thì sửa rồi chạy lại cho tới khi hợp lệ.
6. Chỉ hỏi người dùng điều thật sự là quyết định mà code và mô tả không trả lời được; gộp mọi câu vào một lượt, mỗi câu kèm đề xuất.

## Bước 2: người dùng duyệt

Trình trang (hoặc tóm tắt đủ ý kèm đường dẫn tệp) rồi chờ người dùng đồng ý rõ ràng. Im lặng, câu hỏi thêm hay "để xem" không phải đồng ý. Trang trên 5 mốc thì đề nghị tách thành hai việc (công cụ cũng từ chối); người dùng chọn tách thì soạn lại trang cho phần đầu. Người dùng sửa trang thì chạy `kiem <thư-mục-tính-năng>` lại và trình lại. Chỉ sau khi đồng ý mới chạy `duyet <thư-mục-tính-năng>` (lúc này bắt đầu tính giờ).

## Bước 3: mở làn và giao việc

1. Chạy `nhan <thư-mục-tính-năng> --checkout-chinh <gốc repo>`; đầu ra nêu worktree, nhánh và hai tệp lời giao (`mot-lan.loi-giao-thuc-hien.md`, `mot-lan.loi-giao-review.md`).
2. Gọi `ticket-flow:lane-implementer` chạy nền, bằng một lời ngắn chỉ nêu đường dẫn tuyệt đối của tệp lời giao thực hiện và đường dẫn tuyệt đối của thư mục tính năng. Không chép nội dung trang hay lời giao vào lời gọi.
3. Giữ lại định danh của agent thực hiện để chuyển câu trả lời và lời sửa.

## Bước 4: chờ sự kiện và review gối đầu

1. Chạy `cho <thư-mục-tính-năng> --sau <số thứ tự>` ở nền (số đầu là 0; mỗi lần dùng số mới do lần trước trả về). Không hỏi `xem` lặp lại để thăm dò.
2. Sự kiện xong mốc: giao `ticket-flow:lane-reviewer` đọc phần thay đổi của mốc đó (nêu mã mốc, commit của mốc và commit mốc trước). Lần đầu gọi reviewer chạy nền với đường dẫn tệp lời giao review; các mốc sau dùng tiếp đúng reviewer cũ bằng công cụ nhắn tin (SendMessage), không gọi reviewer mới. Mốc nhạy cảm phải được review ngay, agent thực hiện đang chờ kết luận.
3. Sự kiện agent hỏi: chuyển nguyên câu hỏi cho người dùng, chờ trả lời, chạy `tra-loi <thư-mục-tính-năng> --noi-dung "<trả lời>"` (đóng khoảng chờ, thời gian chờ không tính vào đích), rồi chuyển câu trả lời cho agent thực hiện bằng công cụ nhắn tin.
4. Sự kiện chạm đích mà chưa xong: báo người dùng đúng một lần phần đã xong, phần còn lại và lý do, rồi chạy `cho` tiếp; agent vẫn làm tiếp.
5. Phiên bị ngắt: chạy lại lệnh với thư mục tính năng, chạy `xem <thư-mục-tính-năng> --checkout-chinh <gốc repo>` để biết mốc xong, phần còn lại, phát hiện chưa xử lý và giờ, rồi đi tiếp từ đó (`nhan` chạy lại an toàn, không dựng lần hai).

## Bước 5: kiểm cuối và review cuối

Khi mọi mốc xong, chạy cùng lúc: `kiem-day-du <thư-mục-tính-năng>` (nền, qua hàng đợi lệnh nặng chung của máy) và yêu cầu reviewer chốt kết luận cuối trên toàn bộ thay đổi của nhánh làn. Có lỗi kiểm hoặc review trượt thì gom tất cả vào một lời gửi cho chính agent thực hiện, một lần, kèm phần lỗi (không dán nhật ký xanh). Sau khi sửa và commit, chạy `kiem-day-du` lại và nhờ reviewer đọc riêng phần sửa. Hết số lượt sửa của cấu hình (`maxFixAttempts`) thì dừng và hỏi người dùng.

## Bước 6: xong và báo

Chạy `xong <thư-mục-tính-năng>`. Chỉ khi thoát 0 mới báo hoàn thành; thoát 1 thì nêu hết điều còn thiếu và xử lý, không báo xong. Lời báo gồm: việc đã làm theo từng mốc; cách tự mở xem kết quả (nhánh và worktree của làn); số phút so với đích và số phút chờ người dùng (lấy từ `xem`); điều chưa kiểm được. Nói rõ: bản này chưa có vòng tự thử cuối lô nên kết quả giao diện hay luồng thật do người dùng tự mở xem; việc gộp vào nhánh đích do người dùng quyết định.
