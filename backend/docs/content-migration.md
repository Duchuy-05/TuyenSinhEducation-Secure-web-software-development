# Chuyển bài viết và thông báo sang MongoDB

Các model, service và router trong `src/routers/pending/` chưa được mount. API đang chạy vẫn dùng các service SQL hiện tại cho bài viết và thông báo. Chỉ chuyển router sau khi import và đối soát dữ liệu, tạo index, khởi tạo counter `posts` và `announcements`, và các model lớp, khóa học, giáo viên, ghi danh đã chuyển đồng bộ.

Router MongoDB dự kiến giữ method, path và cấu trúc JSON hiện tại. Có hai thay đổi quyền cần xem xét trước cutover:

- `GET /announcements?classId=...` và `GET /announcements/:id` hiện cho phép truy cập ẩn danh. Router mới yêu cầu đăng nhập và service chỉ cho admin, giáo viên phụ trách lớp hoặc học viên có ghi danh đang hoạt động đọc. Frontend trong repo chỉ gọi endpoint đã xác thực `/announcements/my`; client bên ngoài vẫn có thể phụ thuộc endpoint public cũ.
- `GET /posts/:slugOrId` hiện trả cả bài nháp cho khách ẩn danh. Service mới chỉ trả bài đã xuất bản cho khách; admin có phiên hợp lệ có thể đọc bài nháp. Cần rà soát các client bên ngoài trước cutover.

Đầu ra quan hệ lớp và giáo viên của thông báo được giới hạn vào các trường cần thiết, không trả thông tin ghi danh hoặc trường nhạy cảm. Upload kiểm tra giới hạn, đuôi, MIME, chữ ký và giải mã lại ảnh bằng Sharp trước khi gửi Cloudinary; kích thước ảnh và số lượt xử lý đồng thời được giới hạn.
