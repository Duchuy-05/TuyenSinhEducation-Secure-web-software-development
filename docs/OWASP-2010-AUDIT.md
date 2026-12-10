# Rà soát OWASP Top 10:2010 — Duc Huy Education

Ngày cập nhật: 2026-12-10. Baseline: nhánh `security-Web`, commit `90b6cd6`. Báo cáo kiểm tra tĩnh frontend/backend theo luồng router → controller → service → model, kèm chạy lại các test bảo mật backend (40/40 pass: `identity-security`, `identity-otp-security`, `security-fixes`, `post-sanitize`, `upload-content`, `inputValidation`). Chưa chạy pentest, kiểm tra TLS production hoặc `npm audit`. Không coi việc không tìm thấy bằng chứng là chứng minh không có lỗ hổng.

> **Công nghệ thực tế:** backend là **Express 5 + Mongoose/MongoDB** viết bằng JavaScript (CommonJS), **không còn TypeORM/TypeScript/MySQL**. Các đường dẫn `.ts`, `DataSource.ts` (`synchronize: true`) và `User.ts` entity trong bản cũ của tài liệu này đã bị loại bỏ sau commit "migrate TypeScript runtime to JavaScript" và "backend-express-mongodb". Các đường dẫn bên dưới tính từ thư mục gốc dự án; `src/` nghĩa là `backend/src/`.

## Tiến độ hiện tại: 65% theo checklist triển khai

Mỗi nhóm có 4 tiêu chí đồng trọng số: `[x]` có bằng chứng code, `[ ]` thiếu/chưa đầy đủ/chưa xác minh. Tổng 26/40 = 65%. Tiêu chí đã tích vẫn cần regression test khi code đổi; không nhóm nào được chứng nhận hoàn tất. Khi có bằng chứng mới cần cập nhật checklist và tính lại, không ước lượng tùy ý.

| Nhóm 2010 | Tiêu chí có bằng chứng | Tiến độ |
|---|---:|---:|
| Injection | 3/4 | 75% |
| Cross-Site Scripting | 3/4 | 75% |
| Broken Authentication and Session Management | 3/4 | 75% |
| Insecure Direct Object References | 3/4 | 75% |
| Cross-Site Request Forgery | 3/4 | 75% |
| Security Misconfiguration | 2/4 | 50% |
| Insecure Cryptographic Storage | 3/4 | 75% |
| Failure to Restrict URL Access | 3/4 | 75% |
| Insufficient Transport Layer Protection | 1/4 | 25% |
| Unvalidated Redirects and Forwards | 2/4 | 50% |

## Injection (NoSQL/Mongoose)

Backend dùng MongoDB nên rủi ro chính là NoSQL operator injection (`$where`, `$ne`...) và prototype pollution, không còn SQL injection qua TypeORM.

- [x] Truy vấn Mongoose dùng filter dạng object với ID đã ép thành số nguyên dương, không nối chuỗi. Middleware toàn cục `inputGuard` từ chối key `$...`, `__proto__`, `prototype`, `constructor` và object lồng quá 20 cấp trong body/query/params (`src/middlewares/inputGuard.middleware.js:6`, `src/security/inputValidation.js:35`), gắn tại `src/app.js:81`.
- [ ] Đã kiểm tra ID số nguyên dương (`src/security/inputValidation.js:16`, `src/validators/id.validator.js`, `router.param` trong `src/routers/*.js`), pagination tối đa 100 (`inputValidation.js:28`), body giới hạn 100 KB (`src/app.js:79`). Chưa xác minh hết enum, độ dài chuỗi và schema nghiệp vụ ở mọi validator (`src/validators/*.js`, `src/middlewares/content-validation.middleware.js`); `avatarUrl` chỉ kiểm tra độ dài ≤ 2048, chưa kiểm tra scheme (`src/validators/user.validator.js:15`).
- [x] Chống mass-assignment bằng allowlist: lịch học chỉ nhận `sessionTitle`, `sessionNumber`, `startTime`, `endTime`, `location` (`src/services/schedule.service.js:11-14`); `id`, `classId`, `status` do server gán. Bulk giới hạn 1–100 phần tử (`schedule.service.js:78`, `src/services/class-enrollment.service.js:145`); `userIds` 1–100 (`inputGuard.middleware.js:23`). Hồ sơ người dùng chỉ cập nhật `fullName`, `avatarUrl`, `phone` (`src/services/user.service.js:277`), không đổi được `role`.
- [x] Có test: `src/security/inputValidation.test.js` (ID kiểu SQL, object thay scalar, prototype pollution, `$where`, pagination quá lớn, mass-assignment), `tests/identity-security.test.js:185` (validator loại field đặc quyền).

## XSS

- [x] Bài viết được sanitize bằng `sanitize-html` allowlist tag/attribute/scheme (`src/utils/sanitize-post-html.js`) khi tạo/cập nhật (`src/services/post.service.js:239,245`) và khi đọc dữ liệu cũ (`post.service.js:231`). Test: `tests/post-sanitize.test.js`.
- [x] Frontend sanitize thêm bằng DOMPurify trước `dangerouslySetInnerHTML` (`frontend/src/pages/Post/PostDetail.tsx:107`).
- [x] Nội dung text thông thường render bằng JSX nên React tự escape; nhãn lỗi API dùng thông báo cố định (`src/middlewares/error.middleware.js`).
- [ ] Chưa test stored/reflected/DOM XSS ở frontend, chưa kiểm soát URL media trong course blocks (`serializeCourse` trả nguyên `courseData`/`blocks`, `src/serializers/learning.serializer.js:13`). CSP chỉ cấu hình ở API (`src/app.js:59-76`); HTML do frontend host (Vite/hosting) phục vụ cần CSP riêng và chưa được xác minh.

## Authentication và session

- [x] JWT có hạn: access 15 phút, refresh 7 ngày (`src/services/auth.service.js:21-22`); cookie `httpOnly`, `secure` ở production (`src/controllers/auth.controller.js:8-16`).
- [x] Đăng nhập kiểm tra bcrypt và trạng thái xác minh (`auth.service.js:57-59`); thông báo lỗi chung "Invalid email or password"; `verifyToken` kiểm tra chữ ký và phân biệt hết hạn (`src/middlewares/auth.middleware.js:4-21`).
- [x] Rate limit đăng ký/đăng nhập/OTP/Google 10 lần, refresh 30 lần mỗi 15 phút theo IP (`src/routers/auth.router.js:8-20`, `src/middlewares/rate-limit.middleware.js`); `TRUST_PROXY` mặc định `false` để không giả mạo `X-Forwarded-For` (`src/app.js:27-41`). OTP sinh bằng CSPRNG `randomInt` (`auth.service.js:32`), hạn 5 phút, tối đa 5 lần thử, dùng một lần (`auth.service.js:36,46-50`). Hạn chế: bộ đếm lưu trong RAM, chỉ theo IP, không dùng chung giữa nhiều instance và không khóa theo tài khoản.
- [ ] Chưa thu hồi phiên: logout chỉ xóa cookie (`auth.controller.js:77-81`), refresh token cũ vẫn dùng được đến khi hết hạn; refresh không xoay token và không kiểm tra `isVerified` (`auth.service.js:62-70`); đổi mật khẩu không vô hiệu phiên (`src/services/user.service.js:281-289`). Chính sách mật khẩu chưa thống nhất: đăng ký yêu cầu chữ hoa + ký tự đặc biệt + ≥ 6 ký tự (`auth.service.js:29`), đổi mật khẩu chỉ yêu cầu ≥ 6 (`user.service.js:286`). `jwt.verify` chưa chỉ định `algorithms`. Đăng nhập Google gọi `userinfo` bằng access token, không kiểm tra audience/`GOOGLE_CLIENT_ID` (`auth.service.js:75`), nên cần xem lại theo luồng OAuth (ID token + `aud`).

## IDOR

- [x] Bản nháp khóa học scope theo giảng viên (`filter = { courseGroupId, teacherId }`, `src/services/course.service.js:74-78,85-87,155-156`); sửa khóa học kiểm tra chủ sở hữu (`course.service.js:22-27`).
- [x] Quyền lớp tập trung ở `requireClassAccess` (admin hoặc giảng viên đúng lớp, `src/services/class-enrollment.service.js:4-11`), dùng cho enrollment (`:14,:30,:37,:50`), lịch học (`schedule.service.js:17,25,36,82`) và thông báo (`src/services/announcement.service.js:65,75,84`). Đơn hàng chỉ chủ đơn hoặc admin xem được (`src/services/payment.service.js:94`); hồ sơ/đổi mật khẩu chỉ chủ tài khoản (`user.service.js:263`).
- [x] Đã đóng lỗ hổng đọc trái quyền của bản cũ: đọc lịch theo `classId`/`id` yêu cầu đăng nhập + học viên phải ghi danh `active` hoặc staff có quyền lớp (`schedule.service.js:54-75`, route `src/routers/learning.router.js:77-78`); đọc thông báo tương tự (`announcement.service.js:16-24,42-61`, `src/routers/announcement.router.js:10-12`). Tạo thông báo kiểm tra quyền lớp và lấy `teacherId` từ lớp, không từ client (`announcement.service.js:63-69`).
- [ ] Chưa có test chéo hai học viên/hai giảng viên/admin cho từng endpoint đọc-ghi theo `classId`/`id` (chỉ có `tests/enrollment-service.test.js`, `tests/learning-service.test.js` cho một phần). Giảng viên được xác định qua `Teacher.userId`, cần test trường hợp tài khoản teacher chưa có hồ sơ Teacher.

## CSRF

- [x] So khớp origin chính xác bằng `new URL(...).origin`, không dùng `startsWith`; header `Origin` phải bằng đúng `url.origin` (`src/middlewares/checkOrigin.middleware.js:2-12`). Localhost chỉ được thêm khi `NODE_ENV !== 'production'`.
- [x] Mọi request đổi trạng thái (không phải GET/HEAD/OPTIONS) mang cookie `access_token`/`refreshToken` đều bị kiểm tra origin (`checkOrigin.middleware.js:17-20`, gắn toàn cục tại `src/app.js:55`); thiếu cả `Origin` lẫn `Referer` thì từ chối. Đổi mật khẩu và tạo link thanh toán có thêm `checkOrigin` riêng (`src/routers/user.router.js:13`, `src/routers/payment.router.js:15`).
- [ ] Chưa có token CSRF. Cookie production dùng `SameSite=None` (`auth.controller.js:11`) nên toàn bộ bảo vệ dựa vào kiểm tra origin; `GET /api/auth/refresh` đổi trạng thái (cấp cookie mới) nhưng là GET nên bị miễn kiểm tra (`auth.router.js:14`). Login/logout không có cookie thì không bị kiểm tra (login CSRF). CORS không thay thế CSRF.
- [x] Có test origin giả/thiếu header: `tests/identity-security.test.js:126`. Webhook PayOS (`src/routers/payment.router.js:14`) không mang cookie nên không bị chặn bởi origin và được bảo vệ bằng xác minh chữ ký của SDK (`src/services/payment-webhook.service.js:61-64`); không áp dụng CSRF cho webhook.

## Cấu hình

- [x] Helmet với CSP, CORS allowlist có `credentials` (`src/app.js:44-76`); global error handler không lộ chi tiết lỗi 5xx, 404 cuối chuỗi (`src/middlewares/error.middleware.js`, `src/app.js:98-104`); kiểm tra biến môi trường bắt buộc và từ chối secret mẫu (`src/config/env.js:3-14,54-66`, test `tests/security-fixes.test.js:59`). Log kết nối Mongo che mật khẩu (`src/config/db.js:12`). Không còn `synchronize: true`/TypeORM.
- [x] Upload ảnh giới hạn 2 MB, 1 file, đọc magic bytes JPG/PNG/WebP + khớp đuôi file + MIME, giới hạn kích thước điểm ảnh, re-encode bằng `sharp` và giới hạn 4 upload đồng thời trước khi gửi Cloudinary (`src/middlewares/upload.middleware.js:7-83`). Test: `tests/upload-content.test.js`.
- [ ] Allowlist CORS luôn chứa `localhost:5173`/`127.0.0.1:5173` kể cả production (`src/app.js:44-48`), trong khi `checkOrigin` đã tách theo `NODE_ENV`; cần đồng bộ. Chưa kiểm tra độ mạnh secret: `.env.docker.example` đặt cả hai secret JWT là `f8a9b2c3d4e5f6g7h` (ngắn, giống nhau) và không nằm trong danh sách secret mẫu bị chặn (`env.js:44-49`); `ACCESS_TOKEN_SECRET` còn dùng làm khóa HMAC cho OTP (`auth.service.js:13`).
- [ ] Triển khai: `Dockerfile` chạy bằng root và `npm ci` đầy đủ devDependencies (`backend/Dockerfile`); `docker-compose.yml` mở cổng backend `3000` ra host và dùng `NODE_ENV: development`; `src/app.js:83-84` có `express.static("public")` và `view engine ejs` nhưng `ejs` không nằm trong `package.json`. Chưa chạy `npm audit`. Mongo đã bật xác thực keyfile, user riêng `web_security`, cổng DB chỉ bind `127.0.0.1` (`docker-compose.yml`), nhưng chưa bật TLS.

## Lưu trữ mật mã

- [x] Mật khẩu hash bcrypt cost 10 (`src/services/auth.service.js:33`, `src/services/user.service.js:287`).
- [x] OTP không lưu dạng rõ: HMAC-SHA256 bằng khóa ứng dụng rồi bcrypt (`auth.service.js:12-14,33`); xóa sau khi xác minh (`auth.service.js:50`). Test: `tests/identity-otp-security.test.js`.
- [x] Không trả secrets: `passwordHash`, `otp`, `otpHash`, `otpExpiresAt`, `otpAttempts` đặt `select: false` (`src/models/user.model.js:8,13-16`); serializer theo allowlist và cấm field `password*`/`otp*`/`*token*` (`src/serializers/index.js:1-14`, `src/serializers/user.serializer.js`); đơn hàng chỉ select các cột user an toàn (`payment.service.js:97`). Test: `tests/identity-security.test.js:15,24`. Lưu ý `UserService.getAllUser` trả document đầy đủ (gồm `googleId`), an toàn nhờ controller bắt buộc qua `serializeUser` (`src/controllers/user.controller.js:9`).
- [ ] Chưa xác minh quản lý/luân chuyển khóa (một secret dùng cho cả JWT và HMAC OTP), mã hóa backup/ổ đĩa, TLS tới Mongo và phân quyền DB ngoài user `web_security`. Chưa có bằng chứng vận hành.

## Hạn chế URL

- [x] API admin (users, teachers, registrations, posts, courses, syllabi) dùng `verifyToken` + `isAdmin` ở backend (`src/routers/*.js`); API quản lý lớp dùng `requireRoles('admin', 'teacher')` (`src/routers/learning.router.js:17`) cộng kiểm tra sở hữu ở service.
- [x] Frontend có route theo vai trò (`frontend/src/App.tsx`, `frontend/src/components/ProtectedRoute.tsx`).
- [x] Tài nguyên riêng tư (lịch, thông báo, đơn hàng, enrollment của tôi) đã yêu cầu xác thực backend và kiểm tra thành viên lớp (xem mục IDOR). Các API công khai có chủ đích: danh sách/chi tiết khóa học, lớp, giáo trình, giảng viên, bài viết đã xuất bản. `POST /api/registrations` công khai và chưa có rate limit (`src/routers/registration.router.js:11`) nên dễ bị spam.
- [ ] `ProtectedRoute` và các layout tin `role` trong `localStorage` (`frontend/src/components/ProtectedRoute.tsx:10-28`) — chỉ là điều hướng UI; backend vẫn từ chối vì kiểm tra JWT, nhưng chưa có test gọi API trực tiếp với guest/student/teacher/admin và chưa kiểm chứng việc sửa `localStorage` không cấp quyền server.

## Bảo vệ đường truyền

- [x] Cookie production có `Secure` (`src/controllers/auth.controller.js:7-12`).
- [ ] Chưa xác minh HTTPS và redirect HTTP trên frontend/API thực tế, kể cả reverse proxy.
- [ ] Helmet gửi HSTS cho phản hồi API nhưng chưa xác minh HSTS, certificate/TLS và mixed content trên host phục vụ HTML frontend.
- [ ] Chưa ép HTTPS cho URL production: `FRONTEND_URL` fallback `http://localhost:5173` (`src/controllers/payment.controller.js:26`), `docker-compose.yml` đặt `FRONTEND_URL` dạng HTTP, `.env.example` đặt `http://localhost:5173`; kết nối Mongo chưa bật TLS (`docker-compose.yml`, `src/config/db.js`).

## Redirect và forward

- [x] Redirect đăng nhập/vai trò dùng path cố định (`frontend/src/components/ProtectedRoute.tsx:23-26`, `frontend/src/services/apiClient.ts`).
- [x] PayOS `returnUrl`/`cancelUrl` do server dựng từ `FRONTEND_URL` và `courseId` đã validate, không lấy từ request (`src/services/payment.service.js:47-48`).
- [ ] Chưa validate scheme/host của `checkoutUrl` do PayOS trả về trước khi lưu: chỉ kiểm tra là chuỗi không rỗng (`payment.service.js:50-54`), frontend dùng thẳng làm `href` (`frontend/src/pages/CourseDetailPage.tsx:570`). Đây là điểm cần hardening (nên ép `https:` và host PayOS), chưa chứng minh kẻ tấn công điều khiển được phản hồi PayOS.
- [ ] Chưa có test cho `javascript:`, protocol-relative, hostname gần giống và URL cấu hình sai.

## Thứ tự khắc phục và nghiệm thu

1. Auth: thu hồi/xoay refresh token (lưu hash token hoặc `tokenVersion` trong `User`), thống nhất chính sách mật khẩu, đổi sang xác minh Google ID token với `aud`, chỉ định `algorithms` cho `jwt.verify`.
2. Cấu hình: bỏ localhost khỏi CORS khi production, kiểm tra độ dài tối thiểu và khác nhau của hai secret JWT, tách khóa HMAC OTP khỏi `ACCESS_TOKEN_SECRET`, chạy Docker bằng user không phải root và bỏ `ejs`/static thừa.
3. CSRF/rate limit: thêm token CSRF hoặc `SameSite` chặt hơn, chuyển refresh sang POST, rate limit `POST /api/registrations` và dùng kho đếm dùng chung nếu chạy nhiều instance.
4. Validation/redirect: validate URL (`avatarUrl`, `checkoutUrl`, media trong course blocks), hoàn thiện schema enum/độ dài ở mọi validator.
5. Test chéo vai trò cho IDOR/URL access, test redirect/URL; kiểm chứng HTTPS/HSTS/CSP tại host thật; chạy `npm audit` cho backend và frontend.

Mỗi hạng mục chỉ đánh dấu hoàn thành sau khi có thay đổi code/config phù hợp và bằng chứng kiểm thử. Báo cáo này là ảnh chụp trạng thái code tại baseline, không thay đổi code hay database.
