# Bộ quy tắc giao diện web cho máy tính

Tài liệu này là bộ quy tắc giao diện mặc định của gói. Agent thực hiện, agent review và người dùng cùng đọc một bản. Mỗi quy tắc có mã ổn định (GD-1 đến GD-5) để khi nói về một lỗi giao diện, mọi bên chỉ đúng một quy tắc.

## Phạm vi

- Bộ quy tắc chỉ dành cho web trên màn hình máy tính, rộng từ 1280 trở lên.
- Tablet và điện thoại chưa có quy tắc nào. Không áp bộ này cho hai loại màn hình đó và không suy ra quy tắc cho chúng.
- Tài liệu viết chung cho mọi repo có giao diện web; không gắn với dự án nào.

## Khi nào áp

Bộ quy tắc áp cho ticket đổi phần hiển thị cho người dùng cuối (màn hình, hàng trường, khung, hộp thoại, danh sách). Agent tự nhận ra từ thay đổi cần làm; không cần nhãn tay. Ticket không đổi phần hiển thị thì bỏ qua tài liệu này.

## Thứ tự ưu tiên

Tệp hướng dẫn của repo đích thắng bộ quy tắc này khi hai bên mâu thuẫn. Agent làm theo repo đích và ghi chỗ khác biệt vào báo cáo. Chỗ không mâu thuẫn thì bộ quy tắc này vẫn áp đủ.

## GD-1: Lưới 12 cột

Mỗi hàng trường dựng trên lưới 12 cột. Hàng không được để khoảng trống.

### Phải

- Tổng bề rộng các trường trong một hàng đúng 12 cột.
- Một hàng có tối đa 6 trường.
- Chọn bề rộng theo tính chất của trường:
  - Trường ngắn (ngày, số, mã, ô chọn): 2 đến 3 cột.
  - Trường tên: 3 đến 4 cột.
  - Trường ghi chú, diễn giải: 4 đến 6 cột.
- Hàng thiếu cột thì nới các trường trong hàng cho đầy 12, ưu tiên nới trường chữ dài. Được nới vượt khoảng thường dùng ở trên; quy tắc "đủ 12 cột" luôn thắng.

### Không được

- Để hàng cộng lại dưới 12 cột, tức còn khoảng trống bên phải.
- Đặt quá 6 trường vào một hàng.
- Bóp trường chữ dài xuống hẹp để nhường chỗ cho trường ngắn.
- Nới trường ngắn (ngày, số, mã) rộng ra trong khi trường chữ dài của cùng hàng vẫn hẹp.

### Ví dụ đúng

Hàng gồm ngày (2 cột), mã (2 cột), tên (4 cột) và ghi chú (4 cột): cộng đúng 12, bốn trường, mỗi trường nằm trong khoảng của nó.

Hàng chỉ có tên và ghi chú: tên 4 cột cộng ghi chú 6 cột là 10, còn thiếu 2, nên nới ghi chú lên 8 cột (vượt khoảng thường dùng) để đủ 12.

### Ví dụ sai

Hàng gồm ngày (3 cột), tên (4 cột) và ghi chú (4 cột) cộng lại 11 cột, còn trống một cột ở cuối hàng.

Hàng bảy trường, trong đó có trường chỉ còn 1 cột nên bị bóp quá hẹp.

## GD-2: Khung cùng hàng bằng chiều cao

Các khung đứng cùng hàng trên màn hình có chiều cao bằng nhau, để màn hình không lởm chởm.

### Phải

- Khung thấp giãn cao theo khung cao nhất trong hàng.
- Nội dung trong khung giãn bám phía trên khung.
- Mọi nội dung của khung vẫn nhìn thấy đủ.

### Không được

- Để hai khung cùng hàng cao thấp lệch nhau.
- Cắt nội dung của khung cao để ép bằng khung thấp.
- Căn nội dung khung thấp xuống giữa hoặc xuống đáy để che chỗ trống.

### Ví dụ đúng

Hai khung cạnh nhau, khung trái có mười dòng, khung phải có ba dòng. Khung phải giãn cao bằng khung trái, ba dòng nằm sát phía trên và phần còn lại bên dưới để trống.

### Ví dụ sai

Hai khung cạnh nhau với khung phải ngắn hơn hẳn, đáy hai khung lệch nhau. Hoặc khung trái bị đặt chiều cao cố định bằng khung phải nên mất bốn dòng cuối.

## GD-3: Hộp thoại một mẫu

Mọi hộp thoại Thêm hoặc Sửa theo đúng một mẫu, để người dùng cuối quen tay.

### Phải

1. Mở theo địa chỉ trang: hộp thoại có địa chỉ riêng, nên gửi liên kết thẳng tới hộp thoại được và nút Back của trình duyệt chạy đúng.
2. Dựng sẵn form để hộp thoại hiện ngay khi bấm, không chờ tải.
3. Tiêu đề và nút đóng đứng yên ở trên, chỉ phần thân cuộn, hàng nút Hủy và Lưu dính ở góc phải dưới nên form dài vẫn thấy nút.
4. Dùng một bề rộng cố định cho mọi hộp thoại, cao tối đa khoảng 85% chiều cao màn hình.
5. Esc, nút đóng và nút Hủy đóng được hộp thoại; bấm vào nền thì không đóng.
6. Khi mở, con trỏ nằm sẵn ở trường đầu tiên để gõ được ngay.

### Không được

- Mở hộp thoại chỉ bằng trạng thái trong trang mà không có địa chỉ riêng.
- Chỉ bắt đầu dựng form sau khi bấm rồi để người dùng chờ.
- Cho cả hộp thoại cuộn, làm tiêu đề hay nút Hủy và Lưu trôi mất khỏi tầm nhìn.
- Mỗi hộp thoại một bề rộng, hoặc để hộp thoại cao tràn quá màn hình.
- Đóng hộp thoại khi bấm nền (người dùng lỡ tay sẽ mất dữ liệu đang nhập).

### Ví dụ đúng

Bấm Sửa trên một dòng: địa chỉ trang đổi theo, hộp thoại hiện ngay, con trỏ nhấp nháy ở trường đầu. Form dài thì chỉ phần thân cuộn, Hủy và Lưu vẫn ở góc phải dưới. Bấm ra nền không xảy ra gì; bấm Esc thì hộp thoại đóng.

### Ví dụ sai

Hộp thoại chờ tải rồi mới hiện, địa chỉ trang không đổi nên gửi liên kết không mở lại được hộp thoại. Bấm nền thì đóng và mất nội dung đang gõ, nút Lưu nằm cuối form phải cuộn mới thấy.

## GD-4: Một nguồn cho mỗi component

Danh sách, trường và hộp thoại mỗi loại được định nghĩa ở một nơi trong repo đích, để sửa một chỗ thì mọi nơi cùng đổi.

### Phải

- Màn hình dùng lại component chung sẵn có của repo.
- Cần một biến thể thì thêm biến thể đó vào component chung, rồi dùng từ đó.
- Nếu chưa có component chung cho loại đó, tạo một bản duy nhất ở nơi dùng chung.

### Không được

- Dựng một bản danh sách, trường hoặc hộp thoại riêng ngay trong màn hình.
- Chép component sang nơi khác rồi sửa riêng.
- Thêm một component mới trùng việc với component đã có.

### Ví dụ đúng

Màn hình mới cần một trường chọn ngày: dùng trường ngày chung. Cần thêm chế độ chỉ đọc thì thêm chế độ đó vào trường ngày chung, các màn hình khác không đổi hành vi.

### Ví dụ sai

Màn hình mới tự dựng trường ngày riêng vì "chỉ cần thêm chút khác". Sau đó sửa định dạng ngày ở trường chung nhưng màn hình này vẫn theo kiểu cũ.

## GD-5: Astryx làm gốc

Astryx là gốc thiết kế của bộ quy tắc: component và token đến từ đó khi repo có.

### Phải

- Repo đích đã có Astryx: bắt buộc dùng component và token của Astryx; không dựng bản riêng và không viết giá trị màu, cỡ chữ, khoảng cách thẳng khi đã có token tương ứng.
- Repo đích chưa có Astryx: dùng bộ component chung sẵn có của repo và vẫn áp GD-1 đến GD-4.
- Máy có công cụ dòng lệnh của Astryx thì dùng để tra component và token; không có thì bỏ qua, không coi là lỗi.

### Không được

- Tự thêm Astryx vào repo chưa có. Thêm Astryx hay chuyển repo sang Astryx là việc cần người quyết, làm thành ticket riêng.
- Bỏ GD-1 đến GD-4 với lý do repo chưa có Astryx.
- Dựng bản riêng của một component mà Astryx đã có, trong repo đã dùng Astryx.

### Ví dụ đúng

Repo đã có Astryx, ticket cần một nút và một bảng: dùng nút và bảng của Astryx, màu và khoảng cách lấy từ token. Repo chưa có Astryx: dùng nút và bảng chung đang có của repo, hàng trường vẫn theo lưới 12 cột của GD-1.

### Ví dụ sai

Repo đã có Astryx mà ticket tự viết một nút riêng với màu gõ thẳng. Hoặc repo chưa có Astryx, agent tự cài Astryx vào repo cho "đồng bộ" khi chưa ai quyết.
