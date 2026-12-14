// Ràng buộc viết spec và ticket theo cấu hình của repo. Hàm thuần: nhận cấu hình đã giải quyết (`resolveConfig().config`),
// trả danh sách ràng buộc đánh số liên tục. Lệnh bắt đầu và hai skill to-spec, to-tickets gọi lệnh-con `rang-buoc-viet-ticket`
// của `tf-lo` thay cho danh sách chép tay, nên ràng buộc không mất khi hội thoại bị nén.

/**
 * @param {object} config cấu hình đã giải quyết (có đủ trường mặc định)
 * @returns {{ n: number, text: string }[]}
 */
export function writingConstraints(config) {
  const repo = config.repo ?? {};
  const testCommand = typeof config.testCommand === 'string' ? config.testCommand.trim() : '';
  const testRef = testCommand === '' ? 'lệnh test của repo (`testCommand`, hiện trống)' : `lệnh test của repo (\`testCommand\`: \`${testCommand}\`)`;
  const workDir = config.workDir;
  const list = [];
  const add = (text) => list.push(text);

  add('Ticket là lát cắt dọc tự kiểm được, chia theo chức năng: mỗi chức năng một ticket đi xuyên các tầng cần thiết, chỉ tách khi hai phần khai vùng chạm rời nhau; làm xong thì tự kiểm được, khai rõ ticket nào chặn nó. Không đặt mức thời gian cho từng ticket.');
  add(`Chỉ đặt \`ready-for-agent\` khi ticket có ít nhất một tiêu chí \`- [ ]\` kiểm được bằng ${testRef}. Không có lệnh test hoặc không có tiêu chí như vậy thì đặt \`can-nguoi\` và ghi lý do.`);
  add('Ticket còn cần người quyết (nghiệp vụ, chọn hướng, duyệt nội dung) thì đặt `can-nguoi`, ghi rõ cần quyết điều gì; không bao giờ đặt `ready-for-agent`.');
  add('Tiêu chí không dựa vào mạng, dịch vụ ngoài hay thời gian thực; cần thời điểm hay dữ liệu ngoài thì test nhận chúng làm đầu vào cố định.');
  add('Spec và ticket không ghi đường dẫn tệp hay đoạn code, để không chóng lỗi thời. Ngoại lệ duy nhất: ba mục của ticket được ghi đường dẫn tệp và tên ký hiệu để agent mở đúng chỗ: "Sự kiện đã kiểm", "Kế hoạch thực hiện" và "Vùng ảnh hưởng"; mọi phần khác của ticket vẫn không ghi.');
  if (repo.docCoupling) {
    add('Vì `repo.docCoupling` bật: mỗi ticket có một câu nhắc agent, với mỗi tệp code sửa, tìm tài liệu ghép với tệp đó và cập nhật trong cùng commit' +
      (repo.docUpdateTiming === 'cung-commit'
        ? '; tài liệu sửa cùng commit (`repo.docUpdateTiming` là `cung-commit`) nên ticket có thêm mục "Tài liệu ghép phải sửa" liệt kê các tệp tài liệu do người viết ticket dò theo cách repo khai.'
        : '; tài liệu sửa ở cuối lô (`repo.docUpdateTiming` là `cuoi-lo`) nên ticket không có câu nhắc sửa tài liệu và không có mục "Tài liệu ghép phải sửa".'));
  }
  if (repo.commitHook) {
    add('Vì `repo.commitHook` bật: mỗi ticket nhắc agent không sửa hook commit và không bỏ qua hook (không dùng `--no-verify` hay biến môi trường tắt hook).');
  }
  add(`Spec ghi ở \`${workDir}/<tính-năng>/spec.md\`, ticket ở \`${workDir}/<tính-năng>/issues/<NN>-<slug>.md\`; thẻ mục tiêu \`muc-tieu.md\` cùng thư mục với spec.`);
  add('Mỗi ticket khai loại việc (`thêm mới`, `chuyển đổi`, `logic`, `rà toàn bộ`, `tài liệu`) và có mục theo loại: chuyển đổi có "Hiện trạng phải giữ" (mỗi dòng thành tiêu chí có test), logic có bảng "Ca hỏng" (lỗi lạ hoặc phản hồi không mong đợi, rỗng, hết giờ, gửi lặp, đầu vào ghép vào đường dẫn hay câu truy vấn), rà toàn bộ có "Danh sách" đếm được kèm cách lập. Mọi ticket (trừ loại tài liệu) có mục "Sự kiện đã kiểm": người viết ticket tự đối chiếu với code lúc viết, kèm commit lúc kiểm.');
  add('Ticket có hành vi nhìn thấy được có mục "Kịch bản thử"; ticket sửa lỗi ghi các bước gây lỗi cũ trong đó.');
  add('Tiêu chí hành vi không viết dạng "chuỗi X có trong tệp": phải kiểm bằng cách chạy code thật. Tiêu chí bố cục không test được gom vào ticket kiểm mắt của lô, ticket đó chờ vòng tự thử. Tệp tài liệu dùng chung mà ticket chắc chắn sửa được khai thành vùng chạm.');
  add('Việc soạn bản review bảo mật và soạn hướng dẫn vận hành chia thành ticket cho agent; ticket cần người chỉ gồm ba loại: duyệt, kiểm mắt sau vòng tự thử, việc ngoài repo.');
  add('Ticket loại logic có mục "Ví dụ đã chốt": các ví dụ số người dùng đã xác nhận ở grill, mỗi quy tắc có đơn vị, mốc hay biên một ví dụ; không có quy tắc như vậy thì ghi "không có quy tắc có đơn vị".');
  add(`Số tiêu chí của ticket là mức gợi ý (\`maxCriteria\`), không phải giới hạn cứng (hiện ${config.maxCriteria}): vượt chỉ bị công cụ kiểm lô cảnh báo, không bị chặn.`);
  add('Khi biết lệnh test của vùng chạm (từ bản đồ hệ thống hoặc đã dò), ticket ghi dòng "Lệnh test của vùng".');
  add('Đường nhanh: một ticket duy nhất, tự đủ (mang bối cảnh và quyết định), không có spec; ticket vẫn tuân các ràng buộc trên và chờ người dùng duyệt. Đường nhanh vẫn có thẻ mục tiêu đã duyệt.');
  add('Kế hoạch thực hiện: mọi ticket trừ loại `tài liệu` có mục "Kế hoạch thực hiện". Người viết ticket đọc code rồi ghi tệp và ký hiệu phải sửa, tệp tạo mới, pattern sẵn có phải dùng lại, từng test phải viết kèm đầu vào và kết quả, và dòng "Commit lúc lập: <mã commit>". Trước khi trình ticket, chạy lệnh kiểm sự kiện của `tf-lo` (nay kiểm cả kế hoạch) tới khi thoát 0.');
  add('Vùng ảnh hưởng: với từng ký hiệu ticket sẽ sửa, người viết tự tìm mọi nơi gọi và mọi phụ thuộc, ghi từng nơi với nhãn "phải sửa theo" hoặc "phải giữ" (nơi "phải giữ" kèm test), và ghi cách tìm đã dùng; không có nơi nào thì ghi rõ kèm cách tìm.');
  add('Mẫu thật đã xem: ticket đọc tệp, bảng hay số liệu có sẵn thì người viết mở mẫu thật hoặc đo hiện trạng rồi ghi cấu trúc đã thấy, không chép nội dung dòng dữ liệu; không có mẫu thì ghi "chưa có mẫu thật".');
  add('Nguồn sửa: ticket sửa khai dòng "Nguồn sửa" là một trong bốn nguồn (vòng thử, ghi chú review, người dùng báo, nhánh lô cũ); nguồn vòng thử kèm mã lỗi gốc.');
  add('Dòng phục vụ: mỗi ticket, kể cả ticket sửa, có dòng `**Phục vụ:** M1, M2…` nêu các dòng mục tiêu của thẻ mục tiêu mà nó phục vụ. Ticket không gắn được dòng mục tiêu nào thì loại khỏi lô và nêu cho người dùng, không viết tệp ticket cho nó.');
  add(`Ngưỡng số ticket: một lô có tối đa ${config.maxTickets} ticket (\`maxTickets\`). Chia ra nhiều hơn thì dừng, hỏi người dùng tách lô hay xác nhận giữ, trước khi viết tệp ticket; chia ra đúng ${config.maxTickets} hoặc ít hơn thì đi tiếp.`);

  return list.map((text, i) => ({ n: i + 1, text }));
}

/** Văn bản in của danh sách ràng buộc (mỗi ràng buộc một dòng, đánh số). */
export function formatConstraints(list) {
  return list.map((c) => `${c.n}. ${c.text}`).join('\n');
}
