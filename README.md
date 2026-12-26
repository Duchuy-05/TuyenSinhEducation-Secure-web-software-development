# DUC HUY EDUCATION — Website bán khóa học & tuyển sinh

🔗 **Website:** <https://tuyen-sinh-education-secure-web-sof.vercel.app>

Website cho trung tâm đào tạo: giới thiệu và **bán khóa học online**, nhận **đăng ký tuyển sinh**, và quản lý lớp học cho 3 vai trò **Học viên – Giảng viên – Quản trị viên**.

Kiến trúc tách đôi: **Frontend** (React SPA) gọi **Backend** (REST API `/api/...`), dữ liệu lưu ở **MongoDB**.

## 1. Website làm gì

- **Trang chủ tuyển sinh**: giới thiệu trung tâm, danh sách khóa học nổi bật, đội ngũ giảng viên, liên hệ nhanh, bài viết/tin tức.
- **Bán khóa học**: xem danh mục và chi tiết khóa học, đăng ký tư vấn, tạo đơn hàng và thanh toán qua **PayOS** (webhook xác nhận thanh toán).
- **Học viên**: khóa học đã mua, lớp học, liên hệ giảng viên, lịch sử đơn hàng.
- **Giảng viên**: tạo khóa học bằng trình soạn kéo-thả (nháp → xuất bản), mở lớp, quản lý học viên.
- **Quản trị viên**: quản lý khóa học, giảng viên, đăng ký tuyển sinh, bài viết, lớp học.
- **Tài khoản**: đăng ký/đăng nhập, xác minh email bằng OTP, đăng nhập Google, JWT qua cookie.

### Giao diện

**Trang chủ**

![Trang chủ](docs/image_giaodien/hero.png)

**Khóa học nổi bật**

![Khóa học nổi bật](docs/image_giaodien/course.png)

**Quản lý khóa học (giảng viên)**

![Trang quản lý khóa học của giảng viên](docs/image_giaodien/create_courses.png)

## 2. Công nghệ

| | Công nghệ |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router 7, Zustand, React Hook Form |
| Backend | Node.js 22, Express 5, Mongoose (MongoDB), JWT, Helmet, Multer + Cloudinary, Nodemailer |
| Dịch vụ ngoài | PayOS (thanh toán), Cloudinary (ảnh), Google OAuth, SMTP (email) |

## 3. Cấu trúc repo

```
TrangTuyenSinhEdu/
├── backend/              # REST API (Node.js + Express + Mongoose)
│   ├── src/              # mã nguồn chính
│   │   ├── config/       # đọc .env, kết nối MongoDB, cấu hình Cloudinary
│   │   ├── routers/      # khai báo endpoint /api
│   │   ├── controllers/  # nhận request, trả response
│   │   ├── services/     # logic nghiệp vụ
│   │   ├── models/       # schema Mongoose
│   │   ├── middlewares/  # xác thực, kiểm tra đầu vào, upload, xử lý lỗi
│   │   ├── validators/   # quy tắc kiểm tra dữ liệu
│   │   ├── security/     # chặn dữ liệu đầu vào nguy hiểm
│   │   ├── serializers/  # chọn trường trả về client
│   │   └── utils/        # hàm tiện ích
│   ├── scripts/          # script vận hành chạy tay (init-commerce-counters.js, migrate-mysql-to-mongo.js)
│   ├── tests/            # test tích hợp và test hợp đồng API
│   ├── Dockerfile
│   └── package.json
├── frontend/             # React SPA (Vite + TypeScript)
│   ├── src/              # mã nguồn chính
│   │   ├── pages/        # các trang (công khai, admin, instructor, student)
│   │   ├── components/   # thành phần giao diện dùng lại
│   │   ├── layouts/      # khung giao diện theo vai trò
│   │   ├── services/     # gọi API backend
│   │   ├── content/      # nội dung chữ trang chủ
│   │   ├── data/         # dữ liệu mẫu
│   │   ├── utils/        # hàm tiện ích
│   │   ├── styles/       # CSS
│   │   └── assets/       # ảnh, biểu tượng
│   ├── public/           # file tĩnh
│   ├── Dockerfile
│   └── package.json
├── docs/                 # OWASP-2010-AUDIT.md, MIGRATIONS.md, superpowers/ (spec và plan từng tính năng)
├── docker-compose.yml    # chạy MongoDB + backend + frontend bằng Docker
├── .env.docker.example   # mẫu biến môi trường cho Docker
├── skills-lock.json      # khóa phiên bản các skill của Claude Code
├── LICENSE
└── README.md
```

## 4. Biến môi trường

Backend bắt buộc có đủ các biến sau khi khởi động, thiếu một biến là server không chạy:

`ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`, `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `MONGODB_URI`

Tùy chọn: `FRONTEND_URL`, `GOOGLE_CLIENT_ID`, `EMAIL_USER` (email người gửi đã xác minh trong Brevo), `BREVO_API_KEY`.

Frontend dùng `VITE_API_URL` (mặc định `http://localhost:3000`) và `VITE_GOOGLE_CLIENT_ID`.

## 5. Chạy bằng Docker

Yêu cầu: Docker Desktop (hoặc Docker Engine + Compose).

1. Tạo file `.env` ở thư mục gốc repo với **tối thiểu** các biến sau (compose dừng nếu thiếu hai secret đầu):
   ```env
   ACCESS_TOKEN_SECRET=chuoi-ngau-nhien-dai-1
   REFRESH_TOKEN_SECRET=chuoi-ngau-nhien-dai-2
   PAYOS_CLIENT_ID=...
   PAYOS_API_KEY=...
   PAYOS_CHECKSUM_KEY=...
   CLOUDINARY_CLOUD_NAME=...
   CLOUDINARY_API_KEY=...
   CLOUDINARY_API_SECRET=...
   # tùy chọn: GOOGLE_CLIENT_ID, EMAIL_USER, BREVO_API_KEY
   ```
   Compose để trống các biến PayOS/Cloudinary nếu bạn không khai báo, nhưng backend sẽ từ chối khởi động với giá trị trống, nên cần điền (có thể dùng giá trị thử nghiệm).
2. Chạy:
   ```bash
   docker compose up --build
   ```
3. Mở:
   - Frontend: http://localhost:5173
   - Backend API: http://localhost:3000
   - MongoDB từ máy host: `127.0.0.1:27018` (trong mạng Docker: `mongo:27017`)

MongoDB chạy dạng replica set `rs0` (bắt buộc vì backend dùng transaction); compose tự khởi tạo.

Dừng: `docker compose down` (giữ dữ liệu). `docker compose down -v` sẽ **xóa volume và toàn bộ dữ liệu database**.

Đây là cấu hình phát triển (Vite dev server), chưa phải cấu hình production.

## 6. Chạy trực tiếp (không Docker)

Yêu cầu: Node.js 22 và một MongoDB **chạy dạng replica set** (transaction không hoạt động trên MongoDB đơn lẻ).

**Bước 1 — MongoDB replica set** (bỏ qua nếu đã có, ví dụ MongoDB Atlas):
```bash
mongod --replSet rs0 --dbpath <thu-muc-du-lieu>
# lần đầu, ở cửa sổ khác:
mongosh --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})'
```

**Bước 2 — Backend:**
```bash
cd backend
npm i
cp .env.example .env     # rồi điền đủ các biến ở mục 4
# MONGODB_URI ví dụ: mongodb://localhost:27017/tuyensinh_education?replicaSet=rs0
npm run dev              # hoặc: npm start   → http://localhost:3000
```

**Bước 3 — Frontend** (cửa sổ terminal khác):
```bash
cd frontend
npm i
cp .env.example .env     # chỉnh VITE_API_URL, VITE_GOOGLE_CLIENT_ID nếu cần
npm run dev              # → http://localhost:5173
```

Backend chấp nhận origin trong `FRONTEND_URL`; đặt `FRONTEND_URL=http://localhost:5173` khi chạy cục bộ.

## 7. Kiểm thử

```bash
cd backend  && npm test        # node --test
cd frontend && npm run test:run
```

## 8. Tài liệu thêm

- [docs/OWASP-2010-AUDIT.md](docs/OWASP-2010-AUDIT.md) — rà soát bảo mật theo OWASP.
- [docs/superpowers/](docs/superpowers) — spec và kế hoạch triển khai từng tính năng.
- [docs/MIGRATIONS.md](docs/MIGRATIONS.md) — **lưu ý:** tài liệu này mô tả TypeORM/MySQL cũ, backend hiện đã chuyển sang MongoDB.

