# Bản đồ hệ thống
**Commit:** 8c7abf6

## Bản kê gói
**Mô tả:** Khai báo plugin và chợ plugin cho Claude Code, cùng tệp khai dự án.
**Đường dẫn:** .claude-plugin/, package.json
**Tệp chính:** .claude-plugin/plugin.json, .claude-plugin/marketplace.json
**Quy ước:** mỗi lần phát hành tăng `version` trong plugin.json cùng lúc với dòng phiên bản trong README.md
**Lệnh test:** node --test test/goi.test.mjs

## Lệnh
**Mô tả:** Lời của bốn lệnh gạch chéo: setup, start, begin, review.
**Đường dẫn:** commands/
**Tệp chính:** commands/setup.md, commands/start.md, commands/begin.md, commands/review.md
**Quy ước:** lời lệnh viết tiếng Việt; lệnh công cụ trong lời lệnh gõ đủ đường dẫn và được test khoá
**Lệnh test:** node --test test/lenh-*.test.mjs

## Agent
**Mô tả:** Định nghĩa hai agent con: thực hiện ticket và review độc lập.
**Đường dẫn:** agents/
**Tệp chính:** agents/implementer.md, agents/reviewer.md
**Quy ước:** agent review chỉ đọc; agent thực hiện chỉ làm trong thư mục lô được giao, trên nhánh ticket đã chuyển sẵn
**Lệnh test:** node --test test/agent-*.test.mjs

## Skill
**Mô tả:** Skill của chặng suy nghĩ: grilling, to-spec, to-tickets.
**Đường dẫn:** skills/
**Tệp chính:** skills/grilling/SKILL.md, skills/to-spec/SKILL.md, skills/to-tickets/SKILL.md
**Quy ước:** skill chép từ ngoài giữ tệp LICENSE đi kèm
**Lệnh test:** node --test test/skill-*.test.mjs

## Công cụ dòng lệnh
**Mô tả:** Hai điểm vào CLI: đọc và ghi cấu hình, điều khiển lô ticket.
**Đường dẫn:** bin/
**Tệp chính:** bin/tf-config.mjs, bin/tf-lo.mjs
**Quy ước:** chỉ dùng Node có sẵn, không thư viện ngoài, không gọi mạng; logic nằm ở lib/, bin/ chỉ phân tích tham số
**Lệnh test:** node --test test/tf-config-cli.test.mjs test/tf-lo.test.mjs test/tf-lo-frontier-ghi.test.mjs

## Cấu hình
**Mô tả:** Dò repo, đọc, kiểm và ghi tệp .claude/ticket-flow.json.
**Đường dẫn:** lib/config/
**Tệp chính:** lib/config/index.mjs, lib/config/detect.mjs, lib/config/disk.mjs
**Quy ước:** giá trị cũ thắng giá trị dò được; dò không chắc thì để trống, không đoán
**Lệnh test:** node --test test/cau-hinh*.test.mjs test/do-repo*.test.mjs

## Lô ticket
**Mô tả:** Đọc ticket, tính ticket sẵn sàng, giao việc, ghi kết quả, số đo, bản đồ, phát hiện treo.
**Đường dẫn:** lib/tickets/
**Tệp chính:** lib/tickets/index.mjs, lib/tickets/ticket.mjs, lib/tickets/frontier.mjs, lib/tickets/batch.mjs, lib/tickets/timeline.mjs, lib/tickets/map.mjs
**Quy ước:** chỉ dùng Node có sẵn, không thư viện ngoài
**Lệnh test:** node --test test/lo-ticket.test.mjs test/frontier.test.mjs test/so-do*.test.mjs test/ghi-ket-qua*.test.mjs test/vung-cham.test.mjs

## Bộ kiểm
**Mô tả:** Bộ quy tắc tự kiểm gói: bản kê, JSON, liên kết nội bộ, nội dung cấm, quy tắc giao diện.
**Đường dẫn:** lib/check/
**Tệp chính:** lib/check/index.mjs, lib/check/fixture.mjs, lib/check/tep-tach.mjs
**Quy ước:** mỗi quy tắc một tệp trong lib/check/rules/
**Lệnh test:** node --test test/bo-kiem.test.mjs test/quy-tac-giao-dien.test.mjs test/skill-chep-ngoai.test.mjs

## Tài liệu
**Mô tả:** README, hướng dẫn sử dụng, bộ quy tắc giao diện và các tệp tình huống của lệnh begin.
**Đường dẫn:** README.md, docs/
**Tệp chính:** README.md, docs/huong-dan.md, docs/quy-tac-giao-dien.md
**Quy ước:** viết tiếng Việt; liên kết nội bộ phải trỏ tới tệp có thật
**Lệnh test:** node --test test/tai-lieu*.test.mjs

## Test
**Mô tả:** Bộ test của cả gói, chạy bằng trình test có sẵn của Node.
**Đường dẫn:** test/
**Quy ước:** tên tệp tiếng Việt không dấu, đuôi .test.mjs
**Lệnh test:** npm test
