# Backend Express và MongoDB — Thiết kế

## Ý định

Đưa toàn bộ backend về đích trong `docs/superpowers/specs/SPECS-Backend (1).md`: JavaScript CommonJS dễ đọc, Express 5 chạy trực tiếp trên Node 22, MongoDB Community qua Mongoose, đồng thời giữ hợp đồng API mà frontend đang dùng. Lý do đã nêu trong trao đổi là backend phải là mã JavaScript thuần, không phải mã TypeScript biên dịch.

## Mục tiêu và giới hạn

- Chuyển toàn bộ backend, cấu hình chạy liên quan, Docker/compose, kiểm thử và tài liệu cần thiết theo spec.
- Loại bỏ dấu vết helper TypeScript được biên dịch và thay TypeORM/MySQL bằng model/service Mongoose.
- Giữ endpoint, method, JSON, cookie, role và ID số hiện hành; chỉ sửa frontend khi plan nêu rõ thay đổi API cần thiết.
- Bảo toàn dữ liệu MySQL theo mặc định. Repo có `.env` và `.env.example`; chưa xác minh trạng thái/dữ liệu của DB thật. Không chạy thao tác lên DB thật khi chưa được cho phép.
- Lấy spec làm đích; kiểm kê code backend và caller frontend hiện có để xác nhận hợp đồng cần giữ. Khi không rõ dữ liệu có cần giữ hay không, theo chỉ dẫn spec: lập phương án bảo toàn, không tự cutover DB thật.
- Không thay frontend, `node_modules`, hoặc xây mới hạ tầng/CI/CD ngoài các cập nhật Docker/compose cần cho đường chạy backend.

## Các hướng đã cân nhắc

1. Chuyển theo module và lớp phụ thuộc, kiểm tra hợp đồng sau từng nhóm, giữ SQL cho tới khi không còn caller. Đây là hướng chọn vì giới hạn phạm vi lỗi và phù hợp quy trình chuyển từng bước trong spec.
2. Thay toàn bộ backend trong một lần. Bỏ qua vì khó cô lập lỗi API, dữ liệu và thanh toán trong thay đổi lớn.
3. Chỉ dọn helper compiled và đổi tên Cloudinary. Bỏ qua vì không đạt mục tiêu Mongoose/MongoDB và cấu trúc backend trong spec.

## Thiết kế

- Dùng Node 22, CommonJS, Express 5 và Mongoose; cấu hình package, lockfile, lint/format và scripts theo spec.
- Giữ cấu hình Express hiện có trong `src/index.js` gần như nguyên vẹn và đổi tên thành `src/app.js`: middleware, thứ tự mount router, 404 và app export được bảo toàn, chỉ chỉnh khi cần tương thích Mongoose/error middleware. Tách riêng phần khởi động sang `src/server.js` để nạp/kiểm tra env trước khi load tích hợp, chờ kết nối DB rồi mới listen và shutdown an toàn; kết nối DB nằm ở `config/db.js`.
- Kiểm kê toàn bộ route/response/role/cookie/ID trước khi chuyển. Tạo schema với `_id` ObjectId nội bộ và `id` số tương thích; counter riêng tăng nguyên tử cho mỗi collection. Serializer allowlist giữ JSON hiện tại.
- Chuyển từng model và service, giữ validation/quyền sở hữu, tích hợp Google/email/Cloudinary và luồng PayOS. Thanh toán dùng transaction trên replica set một node, xử lý webhook idempotent và chống sự kiện đảo thứ tự theo spec.
- Nếu cần giữ dữ liệu, cung cấp sao lưu và import dry-run/upsert theo ID cũ; kiểm đếm quan hệ, trạng thái và tổng tiền, rồi mới cho phép cutover. Chỉ xóa phụ thuộc SQL sau khi không còn đường chạy/test cần chúng.
- Đổi tên file theo kebab-case ở các module được chuyển và cập nhật mọi caller cùng đợt; riêng Cloudinary theo quy ước `cloudinary.config.js` hoặc tên tương ứng được chốt trong plan sau khi kiểm kê cách gọi.

## Kiểm chứng và rủi ro

Giữ contract tests; thay kiểm thử TypeORM bằng MongoDB tương ứng. Kiểm tra startup, API, auth, upload, phân quyền, enrollment đồng thời, webhook lặp/đảo thứ tự, rollback transaction và khả năng import chạy lại. Chạy lint, format check, toàn bộ tests và smoke test với DB test riêng. Rủi ro trọng yếu là chưa biết dữ liệu MySQL nào hiện có và credentials/tích hợp thực tế; plan phải xác minh trước khi cutover, không suy đoán từ sự hiện diện của file `.env`.

## Để người triển khai quyết định

Tên/nhóm file chi tiết, thứ tự chuyển module theo dependency thực tế, phiên bản Mongoose/MongoDB tương thích Node 22 được khóa trong lockfile, và cách tạo DB test cục bộ. Mọi thay đổi API cần nêu rõ và bảo toàn caller cũ.
