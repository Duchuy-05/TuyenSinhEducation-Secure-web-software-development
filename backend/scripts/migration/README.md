# Công cụ kiểm tra và chuyển dữ liệu MySQL sang MongoDB

Công cụ này phục vụ chuẩn bị dữ liệu, **chưa phải cutover**. Backend hiện vẫn còn các module đọc MySQL; không đổi cấu hình ứng dụng hoặc xóa MySQL chỉ dựa vào kết quả chạy script. Cần sao lưu MySQL và MongoDB, ngừng các tác vụ ghi liên quan và kiểm tra phương án khôi phục trước khi chuyển thực tế. Không chạy với dữ liệu thật nếu chưa có quyết định cutover riêng.

Script chỉ đọc MySQL trong snapshot read-only. Mặc định nó chạy dry-run, kiểm tra ID, giá trị số, các khóa unique, quan hệ và tính checksum/tổng tiền mà không ghi MongoDB. Chỉ định rõ hai biến môi trường riêng, không dùng tự động `.env` ứng dụng:

```powershell
$env:MIGRATION_MYSQL_URL = 'mysql://user:password@127.0.0.1:3306/source_copy'
$env:MIGRATION_MONGODB_URI = 'mongodb://127.0.0.1:27017/education_migration?replicaSet=rs0&directConnection=true'
node scripts/migrate-mysql-to-mongo.js --dry-run
```

Các URI trên chỉ là mẫu. Dùng bản sao nguồn riêng; đặt mật khẩu qua môi trường và không chia sẻ log có thông tin kết nối. Báo cáo có số lượng, ID lớn nhất, checksum, tổng tiền của `payments` và lỗi phân loại theo bảng/trường; exit code khác 0 khi lỗi hoặc không khớp.

Sau khi dry-run không còn lỗi và đã xác nhận backup, `--execute` mới ghi dữ liệu. Chế độ này chỉ chấp nhận MongoDB trên `localhost`, `127.0.0.1` hoặc `::1`, với tên database kết thúc bằng `_migration`:

```powershell
node scripts/migrate-mysql-to-mongo.js --execute
```

Chỉ dùng database đích dành riêng cho lần chuyển này. Script upsert theo ID và **thay thế document trùng ID** trong database đích, không xóa collection hay bản ghi dư. Nó đọc lại từng lô, so sánh dữ liệu và tổng số document, rồi mới tăng counter đến ít nhất ID lớn nhất. Nếu dữ liệu thừa, nguồn thay đổi hoặc đối soát thất bại, script báo lỗi và không cập nhật counter; các document đã ghi trước lỗi vẫn còn, vì toàn bộ lần import không phải một transaction. Khôi phục database đích từ backup hoặc tạo database đích mới trước khi thử lại. Không chạy ứng dụng hoặc tác vụ ghi khác trên đích trong khi import.

Tên bảng `orders` được chuyển thành collection `payments`; `course_syllabus` thành `course_syllabuses`. Các ID số, khóa tham chiếu, hash mật khẩu, trạng thái, ngày, số tiền và trường nullable được giữ; email tài khoản/giáo viên được chuẩn hóa chữ thường. Cột SQL `courses.full_name` vốn là khóa User được giữ dưới `userId`. OTP SQL cũ là mã một lần lưu dạng văn bản: script không sao chép `otp` hoặc `otpExpiresAt`; những người đang chờ xác minh phải yêu cầu mã mới. Date được đọc theo UTC; phải xác nhận timezone của dữ liệu MySQL nguồn trước khi chạy thực tế.

Các đơn `orders` nhập từ SQL được đánh dấu `legacyImported`. Do lịch sử có thể có nhiều đăng ký cùng người dùng và khóa học, webhook Mongo sẽ không tự suy ra đăng ký nguồn: đơn nhập chưa có registration gắn `paymentId` trả lỗi để được đối soát, không ACK thành công và không tạo bản sao. Chỉ liên kết thủ công sau khi người vận hành xác minh đúng registration đã xác nhận, cùng người dùng/khóa học và PayOS xác nhận đúng đơn, số tiền và trạng thái đã thanh toán; hàm `associateLegacyRegistration` yêu cầu actor admin và tự kiểm tra những điều kiện này. Hàm hiện chưa được công bố qua API vận hành; cần xây dựng và kiểm thử quy trình đối soát được cấp quyền trước cutover.

Tạo link thanh toán mới bị chặn nếu người dùng và khóa học còn bất kỳ đơn legacy hoặc đơn thiếu marker di trú, kể cả khi trạng thái đơn thay đổi đồng thời; hiện chưa có quy trình vận hành để mở khóa trường hợp này. Việc import phải hoàn tất khi ứng dụng dừng ghi, trước khi mở các API Mongo.

Khi thiết lập database Mongo mới hoặc khôi phục dữ liệu, cần khởi tạo counter `payments`, `payment_order_codes`, `registrations` trước khi cấp ID. Lệnh sau mặc định chỉ in các giá trị lớn nhất, thêm `--execute` mới ghi bằng `$max` và không hạ counter hiện tại:

```powershell
node scripts/init-commerce-counters.js --dry-run
node scripts/init-commerce-counters.js --execute
```

Lệnh dùng `MONGODB_URI` được cung cấp tường minh trong môi trường. Phải dừng các tác vụ ghi và chờ chúng hoàn tất trong suốt thời gian quét và khởi tạo; sau đó kiểm tra giá trị trước khi mở backend. Với database đã import, script import cũng khởi tạo `payment_order_codes` theo orderCode lớn nhất; orderCode không phải số nguyên an toàn sẽ chặn import trước bước ghi.

Kiểm thử fixture không cần database. Hai kiểm thử integration chỉ chạy khi cung cấp `MIGRATION_TEST_MONGODB_URI`, và thêm `MIGRATION_TEST_MYSQL_URL` cho kiểm thử MySQL. Chúng chỉ chấp nhận host localhost, tự tạo database có tên riêng rồi xóa chính database thử nghiệm đó. Không trỏ hai biến test vào server chứa dữ liệu cần giữ.

```powershell
node --test tests/mysql-import.test.js
```
