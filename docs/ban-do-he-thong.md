# Bản đồ hệ thống
**Commit:** 9ce96576bf3c

## Bản kê gói
**Mô tả:** Khai báo plugin và chợ plugin cho Claude Code, cùng tệp khai dự án.
**Đường dẫn:** .claude-plugin/, package.json
**Tệp chính:** .claude-plugin/plugin.json, .claude-plugin/marketplace.json
**Quy ước:** mỗi lần phát hành tăng `version` trong plugin.json cùng lúc với dòng phiên bản trong README.md
**Lệnh test:** node --test test/goi.test.mjs

## Lệnh
**Mô tả:** Lời của bốn lệnh gạch chéo: setup (hỏi thêm ba trường kiểm khi nộp và thời điểm kiểm đầy đủ), start (đường nhanh và đường đầy đủ, ràng buộc kế hoạch, vùng ảnh hưởng, mẫu thật và nguồn sửa), begin (nhận ticket theo số chỗ và kiểm kế hoạch, nộp qua kiểm khi nộp, review cả lô hoặc từng ticket, sửa ghi chú, kiểm đầy đủ sau gộp có gom nhóm và tìm thủ phạm, hai câu hỏi một lần), review (in số đo làm lại và ghi chú đáng thành ticket).
**Đường dẫn:** commands/
**Tệp chính:** commands/setup.md, commands/start.md, commands/begin.md, commands/review.md
**Quy ước:** lời lệnh viết tiếng Việt; lệnh công cụ trong lời lệnh gõ đủ đường dẫn và được test khoá
**Lệnh test:** node --test test/lenh-*.test.mjs

## Agent
**Mô tả:** Định nghĩa hai agent con: thực hiện ticket (làm theo kế hoạch, báo lệch kế hoạch) và review độc lập (một ticket hoặc cả lô; tự tìm lại nơi gọi, đối chiếu ca hỏng và ví dụ với test, chia ghi chú sửa ngay và để sau).
**Đường dẫn:** agents/
**Tệp chính:** agents/implementer.md, agents/reviewer.md
**Quy ước:** agent review chỉ đọc; agent thực hiện chỉ làm trong worktree riêng của ticket được giao, trên nhánh ticket đã dựng sẵn
**Lệnh test:** node --test test/agent-*.test.mjs

## Skill
**Mô tả:** Skill của chặng suy nghĩ: grilling, to-spec, to-tickets (dạy viết ba mục mới của ticket và dòng nguồn sửa, tự tìm nơi gọi và mở mẫu thật trước khi viết).
**Đường dẫn:** skills/
**Tệp chính:** skills/grilling/SKILL.md, skills/to-spec/SKILL.md, skills/to-tickets/SKILL.md
**Quy ước:** skill chép từ ngoài giữ tệp LICENSE đi kèm
**Lệnh test:** node --test test/skill-*.test.mjs

## Công cụ dòng lệnh
**Mô tả:** Hai điểm vào CLI: đọc và ghi cấu hình, điều khiển lô ticket (kể cả nhận ticket có kiểm kế hoạch, nộp ticket có kiểm khi nộp và trả tệp máy sinh về như cũ, ghi chú để sau, câu hỏi môi trường thử, việc kiểm đầy đủ kế tiếp, dựng phụ thuộc cho worktree và hàng đợi lệnh nặng toàn máy).
**Đường dẫn:** bin/, lib/deps/, lib/queue/
**Tệp chính:** bin/tf-config.mjs, bin/tf-lo.mjs, lib/deps/ticket-worktree.mjs, lib/deps/ticket-submit.mjs, lib/deps/submit-check.mjs, lib/queue/hang-doi.mjs
**Quy ước:** chỉ dùng Node có sẵn, không thư viện ngoài, không gọi mạng; logic nằm ở lib/, bin/ chỉ phân tích tham số; lệnh git truyền tham số dạng danh sách, không ghép chuỗi qua shell
**Lệnh test:** node --test test/tf-config-cli.test.mjs test/tf-lo.test.mjs test/tf-lo-frontier-ghi.test.mjs test/tf-lo-dung-thu-muc.test.mjs test/tf-lo-nhan-ticket.test.mjs test/tf-lo-nop-ticket.test.mjs test/tf-lo-nop-kiem-khi-nop.test.mjs test/tf-lo-xep-hang.test.mjs

## Cấu hình
**Mô tả:** Dò repo, đọc, kiểm và ghi tệp .claude/ticket-flow.json (kể cả batchTargetSeconds, batchReviewThreshold, parallel, repo.lightCommitGate; ba trường mới submitTestCommand, submitLintCommand, generatedFilePatterns mặc định trống; ticketTargetSeconds mặc định 180; fullCheckTiming có tác dụng trở lại).
**Đường dẫn:** lib/config/
**Tệp chính:** lib/config/index.mjs, lib/config/detect.mjs, lib/config/disk.mjs
**Quy ước:** giá trị cũ thắng giá trị dò được; dò không chắc thì để trống, không đoán
**Lệnh test:** node --test test/cau-hinh*.test.mjs test/do-repo*.test.mjs

## Lô ticket
**Mô tả:** Đọc ticket (ba mục mới: kế hoạch, vùng ảnh hưởng, mẫu thật, và dòng nguồn sửa), tính ticket sẵn sàng theo số chỗ và vùng chạm, giao việc (kể cả review cả lô và sửa ghi chú), kiểm kế hoạch lúc nhận, quyết định việc kiểm đầy đủ kế tiếp (gom nhóm, tìm thủ phạm), ghi kết quả, số đo làm lại và mốc lô xanh, bản đồ, phát hiện treo.
**Đường dẫn:** lib/tickets/
**Tệp chính:** lib/tickets/index.mjs, lib/tickets/ticket.mjs, lib/tickets/plan.mjs, lib/tickets/kiem-sau-gop.mjs, lib/tickets/frontier.mjs, lib/tickets/batch.mjs, lib/tickets/metrics.mjs, lib/tickets/timeline.mjs, lib/tickets/map.mjs
**Quy ước:** chỉ dùng Node có sẵn, không thư viện ngoài
**Lệnh test:** node --test test/lo-ticket.test.mjs test/frontier.test.mjs test/so-do*.test.mjs test/ghi-ket-qua*.test.mjs test/vung-cham.test.mjs test/ke-hoach-ticket.test.mjs test/kiem-day-du-sau-gop.test.mjs test/ghi-chu-cua-review.test.mjs test/nguon-sua-va-so-do-lam-lai.test.mjs

## Bộ kiểm
**Mô tả:** Bộ quy tắc tự kiểm gói: bản kê, JSON, liên kết nội bộ, nội dung cấm, quy tắc giao diện.
**Đường dẫn:** lib/check/
**Tệp chính:** lib/check/index.mjs, lib/check/fixture.mjs, lib/check/tep-tach.mjs
**Quy ước:** mỗi quy tắc một tệp trong lib/check/rules/
**Lệnh test:** node --test test/bo-kiem.test.mjs test/quy-tac-giao-dien.test.mjs test/skill-chep-ngoai.test.mjs

## Tài liệu
**Mô tả:** README, hướng dẫn sử dụng (luồng 0.8.0, chuyển từ 0.7.0), bản đồ hệ thống của gói, bộ quy tắc giao diện và các tệp tình huống của lệnh begin.
**Đường dẫn:** README.md, docs/
**Tệp chính:** README.md, docs/huong-dan.md, docs/quy-tac-giao-dien.md
**Quy ước:** viết tiếng Việt; liên kết nội bộ phải trỏ tới tệp có thật
**Lệnh test:** node --test test/tai-lieu*.test.mjs

## Test
**Mô tả:** Bộ test của cả gói, chạy bằng trình test có sẵn của Node.
**Đường dẫn:** test/
**Quy ước:** tên tệp tiếng Việt không dấu, đuôi .test.mjs
**Lệnh test:** npm test
