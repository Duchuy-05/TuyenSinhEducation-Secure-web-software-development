# Backend: trạng thái chuyển đổi

Backend chạy JavaScript CommonJS trên Node 22 và Express 5. Việc chuyển từ
MySQL/TypeORM sang MongoDB/Mongoose **chưa hoàn tất**: các API hiện tại vẫn có
đường chạy SQL, trong khi một số module MongoDB đang được kiểm thử độc lập.
Không dùng trạng thái này để cutover dữ liệu thật.

## Chạy môi trường phát triển

Sao chép `.env.example` thành `.env` và điền các cấu hình cần thiết. Không
commit secrets. Trong giai đoạn chuyển tiếp, startup cần cả `MYSQL_URL` và
`MONGODB_URI`, cùng các cấu hình bắt buộc được liệt kê trong `src/config/env.js`.
MongoDB cần replica set cho các transaction.

```sh
npm ci
npm run dev
npm test
```

Từ thư mục gốc repository, `docker compose up --build` chạy MongoDB 7 replica
set một node, MySQL, backend Node 22 và frontend. Backend kết nối MongoDB qua
`mongodb://mongo:27017/tuyensinh_education?replicaSet=rs0`; MongoDB được công bố
trên loopback cổng 27018 cho môi trường local. Compose vẫn cần các credentials
tích hợp hợp lệ trong môi trường trước khi backend có thể khởi động.

## Thử chuyển dữ liệu MySQL

Trước khi thử, tạo bản sao lưu MySQL có thể khôi phục và chỉ dùng bản sao làm
nguồn. Công cụ yêu cầu hai biến môi trường riêng `MIGRATION_MYSQL_URL` và
`MIGRATION_MONGODB_URI`; không in giá trị của chúng vào log hoặc commit chúng.
Đặt URI MongoDB trỏ đến database thử nghiệm riêng có tên kết thúc `_migration`.

```sh
node scripts/migrate-mysql-to-mongo.js --dry-run
node scripts/migrate-mysql-to-mongo.js --execute
```

Không truyền tham số cũng là dry-run. Chỉ dùng `--execute` sau khi kiểm tra báo
cáo dry-run; lệnh này chỉ chấp nhận MongoDB localhost và database kết thúc
`_migration`. Nó đọc snapshot MySQL, ghi lại document có cùng ID trên target,
và kiểm tra số lượng, checksum, quan hệ và tổng tiền. Lỗi trong lúc ghi có thể
để lại dữ liệu đã ghi một phần trên target; không trỏ target tới dữ liệu cần giữ.

Mã OTP plaintext cũ không được import và các OTP tạo trước khi đổi cách bảo vệ
không còn xác minh được; người dùng cần yêu cầu mã mới. Việc kiểm tra unique
index, đối soát dữ liệu thật và kế hoạch rollback/cutover vẫn cần thực hiện
trước khi thay database đang phục vụ ứng dụng.
