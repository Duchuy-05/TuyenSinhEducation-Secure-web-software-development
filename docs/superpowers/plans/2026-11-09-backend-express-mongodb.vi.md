# Kế hoạch triển khai Backend Express và MongoDB

> **Dành cho agent thực thi:** BẮT BUỘC dùng tiểu kỹ năng `superpowers:subagent-driven-development` (khuyến nghị) hoặc `superpowers:executing-plans` để triển khai từng task. Theo dõi các bước bằng checkbox `- [ ]`.

**Mục tiêu:** Chuyển toàn bộ backend sang JavaScript CommonJS dễ đọc trên Node 22, Express 5 và MongoDB Community qua Mongoose, đồng thời giữ hợp đồng API hiện tại và bảo vệ dữ liệu MySQL cần lưu giữ.

**Kiến trúc:** Giữ gần như nguyên vẹn middleware Express, thứ tự mount route, 404 và hợp đồng API hiện tại bằng cách chuyển `src/index.js` thành `src/app.js`, chỉ chỉnh phần cần tương thích. Tách khởi động sang `server.js`, validate env trước khi nạp module tích hợp, chờ MongoDB kết nối rồi mới listen; thay repository TypeORM bằng model Mongoose và serializer tường minh theo thứ tự phụ thuộc. Giữ mã SQL và dependency đến khi test Mongo cùng caller đã bao phủ phần thay thế; import dữ liệu và cutover production phải có sao lưu, dry-run, đối soát và ủy quyền rõ ràng.

**Công nghệ:** Node.js 22, CommonJS `.js`, Express 5, MongoDB Community replica set, Mongoose, `node:test`, ESLint flat config, Prettier, npm.

**Spec:** `docs/superpowers/specs/SPECS-Backend (1).md`; thiết kế: `docs/superpowers/specs/2026-11-09-backend-express-mongodb-design.md`.

## Ràng buộc chung

- Runtime: Node 22; `engines.node` là `>=22 <23`.
- Ngôn ngữ backend: JavaScript `.js`, CommonJS `require`/`module.exports`; backend không phụ thuộc `tsc`, `ts-node`, `tsx`, `tsconfig` hoặc `dist`.
- HTTP: Express 5.x; phải chờ MongoDB kết nối xong mới `app.listen`; startup lỗi thì thoát khác 0 và không nhận request.
- Cơ sở dữ liệu: MongoDB Community qua Mongoose; dùng replica set một node cho dev/test có transaction.
- Giữ endpoint, HTTP method, JSON, cookie, role `student`/`admin`/`teacher` và ID API kiểu số, trừ khi một thay đổi caller được xác định, duyệt và lập plan riêng.
- Giữ Mongo `_id` là ObjectId nội bộ và trả `id` số tương thích; cấp ID bằng `$inc` atomic riêng mỗi collection, tuyệt đối không dùng `countDocuments()+1`.
- Khai báo rõ collection dạng số nhiều snake_case; serializer theo allowlist, không trả `_id`, `__v`, passwordHash, OTP hoặc token.
- Giữ tích hợp PayOS, Google, email, Cloudinary khi còn được sử dụng; giữ tên biến môi trường hiện tại sau khi kiểm kê.
- Giữ nguyên byte mật khẩu; chuẩn hóa email trước khi ghi; validate body/query/params và không gán lại `req.query` trong Express 5.
- Service nhận input đã chọn và actor `{ id, role }`, không nhận `req`/`res`; controller xử lý HTTP.
- Dùng thụt lề 2 dấu cách, dấu chấm phẩy, nháy đơn, Prettier `printWidth: 100`; tên file kebab-case và cập nhật caller cùng lần sửa.
- Không đọc/in giá trị `.env`. Không import dữ liệu, chạy migration phá hủy hoặc cutover DB thật khi chưa được cho phép rõ ràng.

## Các trường hợp cần rà soát kỹ

- Bản ghi MySQL có field tùy chọn bị thiếu, ID số cũ, ngày hợp lệ đặc biệt hoặc hash mật khẩu hiện hữu phải import mà không đổi định danh, mật khẩu, quan hệ hay giá trị tiền. Test dry-run importer bằng fixture có null, khoảng trống ID và biên số tiền (Task 8).
- Ghi danh đồng thời hoặc webhook gửi lặp chỉ tạo một hiệu ứng ghi danh/thanh toán. Test tranh chấp unique index và event lặp/đồng thời trên replica set một node (Tasks 5 và 6).
- Webhook failed cũ không thể chuyển đơn paid về failed; retry sau lỗi ghi registration phải phục hồi registration trước ACK. Test event đảo thứ tự và lỗi transaction được chèn chủ động (Task 6).
- Mongo operator độc hại hoặc field được bảo vệ (`role`, owner ID, `isVerified`, trạng thái paid) không thể sửa dữ liệu; route ID số sai định dạng bị từ chối trước DB. Test validation nghiêm và parser ID (Tasks 3–7).
- Thiếu env, Mongo lỗi startup, JSON sai, body quá lớn, duplicate key và exception lạ phải có đúng hành vi startup/HTTP, không lộ bí mật và không mở cổng sớm. Test startup và error mapping (Tasks 2–3).

---

## Bản đồ repo và phạm vi chuyển đổi

Các file backend hiện có được nhóm dưới đây; task sẽ đổi tên file sang kebab-case khi viết lại module và cập nhật toàn bộ import/caller cùng task đó.

- Runtime/cấu hình: `backend/src/index.js` (cần giữ pipeline Express middleware/route/error), `backend/src/config/{env.js,database.js,cloudinary.js}`, `backend/package.json`, `backend/package-lock.json`, `backend/Dockerfile`, `docker-compose.yml` ở root, `backend/.env.example`, `.gitignore` ở root/backend.
- Persistence SQL: `backend/src/models/DataSource.js`, `backend/src/models/entities/*.js` (User, Teacher, Course, Class, ClassEnrollment, Registration, Payment/Order, Schedule, CourseSyllabus, Post, Announcement), TypeORM migration, `backend/src/sample_data.sql`, `backend/scripts/check-migration-baseline.js`.
- Module nghiệp vụ: `backend/src/services/*.js`, `backend/src/controllers/*.js`, `backend/src/routers/*.js`, `backend/src/middlewares/*.js`, `backend/src/security/*`, `backend/src/utils/*`.
- Test hiện có: `backend/tests/*.test.js`, `backend/tests/startup-contract-preload.cjs`, `backend/src/config/env.validation.test.js`, `backend/src/security/inputValidation.test.js`.
- Caller frontend cần kiểm kê (chỉ đọc, trừ task nêu rõ sửa hợp đồng API): `frontend/src/services/*.api.ts`, `frontend/src/services/apiClient.ts`, các page/component tìm thấy khi lần theo service import.

## Các task

### Task 1: Ghi nhận hợp đồng API nền và ràng buộc môi trường

**Files:**
- Sửa: `backend/tests/api-contract.test.js` nếu assertion hiện có chưa ghi method/path/status/body/cookie/role/ID.
- Tạo: `docs/superpowers/plans/backend-api-contract-inventory.md` để liệt kê từng route và caller.
- Đọc: toàn bộ router/controller/service/entity backend; API service frontend và caller; `backend/.env.example`, compose, Dockerfile và `.gitignore`.

**Interfaces:**
- Đầu ra: bảng route có `method`, `path`, auth/role, input, status/body, cookie, ID số, frontend caller và file nguồn. Đây là hợp đồng nền cho các task chuyển module.

- [ ] **Bước 1: Bổ sung assertion cho route chưa được ghi nhận**

  Kiểm tra method/path/thứ tự và ranh giới auth của từng route được mount; ghi response đại diện và cách xử lý route ID số từ controller/caller frontend. Không sửa runtime.

- [ ] **Bước 2: Chạy contract test và ghi baseline**

  Chạy trong `backend`: `npm test -- --test-name-pattern='contract|routers|route'`.
  Kỳ vọng: contract test hiện tại pass; nếu có lỗi sẵn thì ghi nguyên output, không quy cho migration.

- [ ] **Bước 3: Hoàn tất kiểm kê**

  Đọc từng router/controller/service/entity và API service frontend. Ghi mọi giả định route/dữ liệu vào `docs/superpowers/plans/backend-api-contract-inventory.md`; đặc biệt xác định caller của `CourseServiceGV` và hợp đồng Payment/Order thật.

- [ ] **Bước 4: Đối chiếu độ bao phủ kiểm kê**

  So từng khai báo `router.METHOD` và từng URL trong frontend service với inventory. Kỳ vọng: không còn route/caller nào chưa được giải thích.

### Task 2: Thiết lập Node 22, kiểm tra env và ranh giới startup an toàn

**Files:**
- Sửa: `backend/src/config/env.js` (chuẩn hóa/thay thế nội dung hiện tại).
- Đổi tên: `backend/src/index.js` thành `backend/src/app.js`, giữ middleware Express, thứ tự route, 404 và export `app`; chỉ sửa chỗ cần tương thích.
- Tạo: `backend/src/server.js`, `backend/src/config/db.js`.
- Đổi tên/sửa: `backend/src/config/cloudinary.js` thành `backend/src/config/cloudinary.config.js` và toàn bộ consumer, gồm upload middleware.
- Sửa: `backend/package.json`, `backend/package-lock.json`, `backend/.env.example`, `backend/Dockerfile`, `docker-compose.yml`, startup tests.
- Xóa đường dẫn cũ khi đổi tên: `backend/src/index.js`; xóa `backend/src/config/database.js` sau khi caller đã chuyển.

**Interfaces:**
- Cung cấp: `loadEnv({ envFilePath, override = false })`, `validateEnv(env)`, `connectDatabase(uri)`, `createApp()`, `startServer({ app, port, connectDatabase, disconnectDatabase })`.
- `app.js` export Express app đã cấu hình, không mở listener và giữ thứ tự middleware/router hiện tại. `server.js` nạp/validate env trước khi require `app.js` (router có thể khởi tạo tích hợp), chờ DB rồi listen, khi shutdown đóng HTTP và DB.

- [ ] **Bước 1: Viết test config/startup thất bại trước**

  Xác nhận `.env` được nạp một lần theo đường dẫn backend với `override: false`; thiếu key bắt buộc thì lỗi trước khi khởi tạo Cloudinary/PayOS/email; import `app.js` không listen; DB reject làm startup thoát khác 0 và không mở socket; shutdown đóng HTTP/DB trong timeout; app sau khi chuyển giữ thứ tự middleware, route, 404, CORS/CSP như Task 1.

- [ ] **Bước 2: Chạy test mục tiêu và xác nhận đang fail**

  Chạy: `npm test -- --test-name-pattern='environment|startup|listen|shutdown'`.
  Kỳ vọng: assertion DB-before-listen, env-before-integration và import app không listener fail với startup hiện tại; assertion giữ middleware/route pass sau khi chuyển file.

- [ ] **Bước 3: Viết env/config và tách app khỏi server**

  Dùng `path.resolve(__dirname, '../../.env')` hoặc đường dẫn tương đương đã xác minh; dotenv `override: false`. Đổi `index.js` thành `app.js`, giữ middleware Express, thứ tự route, 404, CORS/CSP và static/view; chỉ chuyển env/startup/process listener sang `server.js`. Trong `server.js`, nạp/validate env trước khi require `app.js`, kết nối DB trước `listen`, và quản lý handler shutdown.

- [ ] **Bước 4: Đổi tên Cloudinary config và cập nhật caller**

  Cấu hình `cloudinary.config.js` từ biến Cloudinary đã validate; bỏ dotenv nạp trùng. Dùng một CommonJS export và cập nhật import trong `upload.middleware.js`. Test export SDK `v2` và cấu hình storage mà không in credential.

- [ ] **Bước 5: Cập nhật script, Docker, compose và env mẫu**

  Đặt `main` thành `src/server.js`, dùng script chạy trực tiếp Node 22, thêm `engines`; thay service/config MySQL trong compose bằng MongoDB Community replica set `rs0`; healthcheck phải chờ replica set sẵn sàng; dùng `MONGODB_URI=mongodb://mongo:27017/tuyensinh_education?replicaSet=rs0` cho compose. Giữ volume Mongo có tên riêng; không xóa volume MySQL hiện có.

- [ ] **Bước 6: Chạy startup/config test và xem diff**

  Chạy: `npm test -- --test-name-pattern='environment|startup|listen|shutdown|package|Docker'`.
  Kỳ vọng: PASS; Mongo mất kết nối thì không mở cổng 3000. Xác nhận route contract Task 1 vẫn pass.

### Task 3: Tạo nền tảng Mongoose dùng chung cho ID, lỗi, validation và serialization

**Files:**
- Tạo: `backend/src/models/counter.model.js`, `backend/src/services/id.service.js`, `backend/src/utils/app-error.js`, `backend/src/utils/response-handler.js`, `backend/src/middlewares/error.middleware.js`, `backend/src/validators/id.validator.js`, serializer từng module trong `backend/src/serializers/` khi module đó cần.
- Đổi tên/sửa: `backend/src/utils/responseHandler.js`, `backend/src/middlewares/validateParam.middleware.js`, module validation/security và test tương ứng.
- Tạo test trong `backend/tests/` cho counter, ID, error mapping và serializer.

**Interfaces:**
- Cung cấp: `getNextId(collectionName, { session } = {}) -> Promise<number>` dựa trên counter `$inc` atomic; `parseNumericId(value) -> number`; `AppError(status, message, code)`; `successHandler(status, message, data = null)`, `errorHandler(status, message)`; `sendError(err, req, res, next)`.
- Serializer chỉ trả các key API được cho phép và giữ `id` số cũ.

- [ ] **Bước 1: Viết test fail cho ID/counter/response/error/serialization**

  Test chuỗi số nguyên dương an toàn; 0, âm, thập phân, khoảng trắng, ký tự khác số, overflow; page/limit mặc định 1/10, limit tối đa 100, sort ổn định có khóa phụ và allowlist filter/sort; counter tăng đồng thời không trùng và dùng được với session; chữ ký helper và JSON cũ; serializer không trả `_id`, `__v`, passwordHash, OTP/token; error mapping JSON lỗi 400, body quá lớn 413, validation 400, duplicate key 11000 thành 409, rate limit 429, lỗi lạ thành 500 chung, `headersSent` thì gọi `next`.

- [ ] **Bước 2: Chạy test mục tiêu, xác nhận đang fail**

  Chạy: `npm test -- --test-name-pattern='numeric id|counter|serializer|error middleware|response handler'`.
  Kỳ vọng: test mới fail do interface Mongoose chưa tồn tại.

- [ ] **Bước 3: Viết counter model và ID validator**

  Dùng collection `counters` tường minh, key counter unique; cấp số bằng `findOneAndUpdate({ _id: collectionName }, { $inc: { sequence: 1 } }, { upsert: true, new: true, session })`. Không suy ID từ số lượng document.

- [ ] **Bước 4: Viết AppError, response helper và error middleware**

  Chỉ tin `AppError`/lỗi ứng dụng đã biết; che bí mật; thêm/dùng requestId trong log; giữ dạng `{ status, message, data? }` và HTTP status trùng status trong body.

- [ ] **Bước 5: Làm pass test ID và serializer**

  Chạy lại lệnh ở Bước 2. Kỳ vọng: PASS; route ID sai bị từ chối trước khi gọi model.

### Task 4: Chuyển User, Teacher, xác thực và định danh upload

**Files:**
- Tạo: `backend/src/models/user.model.js`, `teacher.model.js`; `backend/src/serializers/user.serializer.js`, `teacher.serializer.js`; `backend/src/validators/auth.validator.js`, `user.validator.js`, `teacher.validator.js`.
- Đổi tên/sửa: `backend/src/services/AuthService.js`, `UserService.js`, `TeacherService.js`; `backend/src/controllers/AuthControllers.js`, `UserController.js`, `TeacherController.js`; `backend/src/routers/auth.router.js`, `user.router.js`, `teacher.router.js`; auth middleware, email service, Google integration nếu cần.
- Thay entity SQL `backend/src/models/entities/User.js` và `Teacher.js` sau khi không còn caller SQL hoạt động.
- Tests: auth route contract, user/teacher/auth service, serializer và validation.

**Interfaces:**
- Model có `id: Number` unique/bắt buộc, `_id` ObjectId nội bộ, collection `users`/`teachers` tường minh, timestamps chỉ khi hành vi hiện tại cần; giữ mọi field cũ.
- Service nhận DTO đã chọn và actor `{ id, role }`; không nhận Express `req`/`res`.

- [ ] **Bước 1: Thêm test model/auth contract và bảo mật ở trạng thái fail**

  Test giữ nguyên password hash; chuẩn hóa email và unique index; `googleId` tùy chọn có partial unique index, field thiếu không biến thành rỗng; OTP hash/expiry/giới hạn thử; rate limit login/OTP/refresh; client không thể gán role/owner; CSRF với thay đổi state dùng cookie auth; tên/options cookie và hành vi refresh/logout khớp inventory; serializer không trả secret sau create/query.

- [ ] **Bước 2: Chạy auth test, xác nhận đang fail**

  Chạy: `npm test -- --test-name-pattern='auth|user|teacher|OTP|Google|cookie'`.
  Kỳ vọng: assertion model/bảo mật mới fail trước khi chuyển đổi.

- [ ] **Bước 3: Viết schema User/Teacher và serializer**

  Ánh xạ rõ field từ entity hiện tại; thêm unique email và partial unique `googleId`; tắt virtual `id` mặc định của Mongoose; chỉ thêm method nếu là helper thuộc model.

- [ ] **Bước 4: Chuyển auth/user/teacher service và controller**

  Thay repository bằng Mongoose query; giữ bcrypt hash, hành vi Google, email và OTP; áp dụng input allowlist và phân quyền theo actor. Giữ route method/path và response trong Task 1.

- [ ] **Bước 5: Chạy auth và route test**

  Chạy: `npm test -- --test-name-pattern='auth|user|teacher|OTP|Google|cookie|route'`.
  Kỳ vọng: PASS với Mongo test cô lập; mọi assertion secret field pass.

### Task 5: Chuyển catalog học tập và model/service ghi danh lớp

**Files:**
- Tạo: Mongoose model/serializer cho `course`, `class`, `class-enrollment`, `course-syllabus`, `schedule`; validator từng resource.
- Đổi tên/sửa: `CourseService.js`, `CourseServiceGV.js`, `ClassService.js`, `ClassEnrollmentService.js`, `CourseSyllabusService.js`, `ScheduleService.js`; controller/router tương ứng; `CourseController.js`, `ClassController.js`, `ClassEnrollmentController.js`, `CourseSyllabusController.js`, `ScheduleController.js`.
- Thay entity SQL Course, Class, ClassEnrollment, CourseSyllabus, Schedule sau khi caller chuyển.
- Tests: learning route contract, schema metadata thay EntitySchema, catalog/service authorization và enrollment.

**Interfaces:**
- Model giữ tham chiếu số cũ (`teacherId`, `courseId`, `classId`, `userId`) và collection số nhiều snake_case; `ClassEnrollment` có unique compound index `(classId, userId)`.
- Mỗi service export object có `findAll`, `findById`, `create`, `update`, `remove` khi route cần; giữ tên method chuyên biệt đang được caller sử dụng.

- [ ] **Bước 1: Thêm test schema/DTO/API/phân quyền ở trạng thái fail**

  Test mọi field/enum hiện tại và tham chiếu số; caller route của `CourseServiceGV`; kiểm tra quyền sở hữu lớp/khóa học dùng lại cho read/update/delete/bulk; ghi danh trùng đồng thời thành conflict; Mongo index thật sự chặn trùng; route ID sai bị reject trước query.

- [ ] **Bước 2: Chạy learning test, xác nhận test mới fail**

  Chạy: `npm test -- --test-name-pattern='learning|course|class|enrollment|schedule|syllabus|entity'`.
  Kỳ vọng: assertion Mongoose mới fail; route test baseline được phân biệt với lỗi có sẵn.

- [ ] **Bước 3: Viết schema, index và serializer**

  Giữ field entity và quan hệ API; dùng numeric local/foreign field hoặc virtual populate chỉ rõ; không populate ID số như ObjectId. Chỉ dùng `.lean()` khi không cần document method/getter/virtual.

- [ ] **Bước 4: Chuyển service catalog, class, syllabus, schedule**

  Thay TypeORM operator bằng Mongoose query an toàn; allowlist field sort/filter; sort ổn định có `id` số làm khóa phụ; giữ phân quyền và hành vi ngày giờ. Validation ở validator, nghiệp vụ ở service.

- [ ] **Bước 5: Chuyển tạo/xóa enrollment và test cạnh tranh unique**

  Tạo enrollment với unique compound index, bắt duplicate key 11000 thành conflict; không dựa vào check-then-insert để tránh race.

- [ ] **Bước 6: Chạy learning, route, schema test**

  Chạy: `npm test -- --test-name-pattern='learning|course|class|enrollment|schedule|syllabus|entity|route'`.
  Kỳ vọng: PASS với Mongo test DB; assertion inventory route không đổi.

### Task 6: Chuyển Registration, Payment và transaction PayOS

**Files:**
- Tạo: `backend/src/models/registration.model.js`, `payment.model.js`; serializer/validator registration, payment, webhook.
- Đổi tên/sửa: `RegistrationService.js`, `PaymentService.js`, `RegistrationController.js`, `PaymentController.js`, `registration.router.js`, `payment.router.js`; cấu hình/helper PayOS.
- Thay entity SQL Registration và Payment/Order khi mọi caller đã chuyển.
- Tests: commerce route contract, payment service/webhook idempotency và transaction integration.

**Interfaces:**
- Giữ JSON API Payment hiện tại và tên `Order` nội bộ cho đến khi inventory xác định có thể thống nhất an toàn; ghi mapping sang model `Payment` nếu chuẩn hóa.
- `processVerifiedWebhook(event)` xác minh chữ ký provider trước, sau đó cập nhật trạng thái và tạo registration trong cùng Mongo session transaction; chỉ nhận event đã xác thực.

- [ ] **Bước 1: Viết test transaction payment và webhook ở trạng thái fail**

  Test chữ ký hợp lệ, `orderCode` và amount khớp đơn đã lưu, orderCode unique, webhook lặp/đồng thời idempotent, event failed cũ không hạ paid, event paid sửa registration thiếu trước ACK, rollback khi ghi registration lỗi, provider timeout/retry, không coi browser return URL là bằng chứng thanh toán. Dùng Mongo replica set một node.

- [ ] **Bước 2: Chạy commerce test, xác nhận đang fail**

  Chạy: `npm test -- --test-name-pattern='payment|registration|webhook|commerce'`.
  Kỳ vọng: test transaction fail cho tới khi có Mongoose session.

- [ ] **Bước 3: Viết schema/index payment và registration**

  Thêm `id` số unique, `orderCode` unique, index truy vấn payment `{ userId, createdAt }`, và payment-source key unique cho registration sinh từ thanh toán. Không tạo unique `(userId, courseId)` toàn cục nếu chưa chứng minh tương thích khách vãng lai/lịch sử.

- [ ] **Bước 4: Chuyển registration/payment service và controller**

  Gọi PayOS tạo link ngoài transaction; lưu trạng thái/idempotency trước và đối soát trường hợp provider thành công nhưng DB lỗi. Xác minh webhook bằng SDK trước khi đối chiếu orderCode/amount đã lưu và vào transaction. Dùng cùng Mongo session khi cập nhật Payment và Registration.

- [ ] **Bước 5: Chạy commerce test trên replica set**

  Chạy: `npm test -- --test-name-pattern='payment|registration|webhook|commerce'`.
  Kỳ vọng: PASS cả trường hợp đồng thời và lỗi chèn chủ động; test phải báo fail rõ nếu Mongo cấu hình là standalone.

### Task 7: Chuyển bài viết, thông báo, upload và module còn lại

**Files:**
- Tạo: `post.model.js`, `announcement.model.js`, serializer và validator tương ứng.
- Đổi tên/sửa: Post và Announcement service/controller/router, `UploadController.js`, upload middleware, policy `sanitize-html`, response helper.
- Thay entity SQL Post/Announcement khi caller chuyển.
- Tests: content route/service, upload validation/Cloudinary storage, hợp đồng sanitizer chống XSS.

**Interfaces:**
- Giữ upload route và JSON Cloudinary URL hiện tại; Multer storage dùng export đã đổi tên `cloudinary.config.js`.
- Service nhận giá trị đã validate và actor, không nhận request/response.

- [ ] **Bước 1: Viết test bài viết/thông báo/upload ở trạng thái fail**

  Test HTML allowlist; loại script/event handler/javascript URL; giới hạn số file/dung lượng; kiểm tra nội dung thật/extension/MIME (không tin riêng MIME client khai báo); upload error được map an toàn; role hợp lệ và serializer allowlist. Nếu Express phục vụ HTML từ `public`, kiểm tra CSP bảo vệ response HTML; không coi CSP của API là bảo vệ frontend.

- [ ] **Bước 2: Chạy test mục tiêu và xác nhận fail**

  Chạy: `npm test -- --test-name-pattern='post|announcement|upload|sanitize|Cloudinary'`.
  Kỳ vọng: assertion validation/integration mới fail trước khi code.

- [ ] **Bước 3: Viết schema/service/serializer nội dung**

  Giữ field và response route hiện tại; khai báo collection rõ; allowlist filter/sort; giữ sanitize-html allowlist.

- [ ] **Bước 4: Viết kiểm tra upload và cập nhật import config mới**

  Giới hạn dung lượng/số file trước khi gửi Cloudinary; kiểm tra nội dung thực tế cùng extension và MIME khai báo; trả DTO upload hiện tại.

- [ ] **Bước 5: Chạy test mục tiêu và route**

  Chạy: `npm test -- --test-name-pattern='post|announcement|upload|sanitize|Cloudinary|route'`.
  Kỳ vọng: PASS, gồm assertion không lộ secret/config trong lỗi.

### Task 8: Thay công cụ dữ liệu SQL bằng import/seed Mongo có bảo vệ

**Files:**
- Chỉ tạo nếu Task 1 xác nhận cần giữ dữ liệu MySQL: `backend/scripts/migrate-mysql-to-mongo.js`, importer trong `backend/scripts/migration/`, fixture test và hướng dẫn sao lưu/import trong `backend/README.md`.
- Sửa: quyết định xử lý `backend/src/sample_data.sql`; xóa `backend/src/models/migrations/*`, `backend/scripts/check-migration-baseline.js` và test SQL-only sau khi test Mongo tương ứng pass.
- Thêm test trong `backend/tests/` cho dry-run và import chạy lặp.

**Interfaces:**
- CLI import mặc định `--dry-run`, yêu cầu tham số/env nguồn/đích rõ ràng, không drop collection, upsert theo ID số cũ, báo count/lỗi/quan hệ/tổng tiền từng collection, khởi tạo counter theo max ID đã import, thoát khác 0 khi lệch.

- [ ] **Bước 1: Xác định dữ liệu nào cần giữ qua kiểm kê chỉ đọc**

  Xác định có dataset MySQL thật cần bảo toàn không mà không in credential. Tới khi rõ, triển khai theo phương án bảo toàn. Không kết nối hoặc ghi lên production DB trong task này.

- [ ] **Bước 2: Viết fixture test importer ở trạng thái fail**

  Test null/field tùy chọn, khoảng trống ID số, giữ password hash, ngày/trạng thái/quan hệ, tổng VND; báo orphan/duplicate; dry-run không ghi; chạy lại idempotent; counter bắt đầu từ max ID; mismatch thoát khác 0.

- [ ] **Bước 3: Chạy importer test và xác nhận fail**

  Chạy: `npm test -- --test-name-pattern='mysql import|migration dry run|legacy data'`.
  Kỳ vọng: interface importer chưa có nên test fail.

- [ ] **Bước 4: Viết dry-run và upsert idempotent nếu cần giữ dữ liệu**

  Đọc nguồn theo batch giới hạn; chuyển từng entity tường minh; upsert theo `id` số; thu thập count/checksum/quan hệ/tổng tiền; khởi tạo counter sau import; dùng DB đích riêng. Không xóa hoặc ghi đè dữ liệu SQL nguồn.

- [ ] **Bước 5: Nếu chỉ có sample data tạo lại được, thêm Mongo seed tường minh**

  Chuyển seed chỉ khi Task 1 xác nhận được phép tạo lại. Không tự seed production lúc app startup.

- [ ] **Bước 6: Chạy test dry-run và chạy lặp**

  Chạy: `npm test -- --test-name-pattern='mysql import|migration dry run|legacy data'`.
  Kỳ vọng: PASS; import lần hai không tạo duplicate hoặc làm lệch tiền/quan hệ.

### Task 9: Gỡ đường chạy SQL và hoàn tất chuẩn hóa JavaScript/CommonJS

**Files:**
- Sửa: module/caller đã chuyển trong `backend/src/`, `backend/scripts/`, tests, `backend/package.json`, `backend/package-lock.json`.
- Xóa sau khi `rg` và test chứng minh không còn dùng: `backend/src/models/DataSource.js`, `backend/src/models/entities/*.js`, TypeORM migrations và baseline checker, fixture SQL-only, `backend/src/config/database.js`. `src/index.js` được đổi tên thành `src/app.js` ở Task 2, không loại bỏ cấu hình Express.
- Đổi tên file PascalCase/underscore còn lại sang kebab-case, gồm router/controller/service/middleware/utils/tests nếu cần; cập nhật mọi `require()`.

**Interfaces:**
- Không còn production backend source import `typeorm`, `mysql2`, `reflect-metadata`; package entry là `src/server.js` và Express app là `src/app.js`; export CommonJS có chủ đích, không có wrapper sinh kiểu `__importDefault`/`__esModule`.

- [ ] **Bước 1: Thêm assertion tĩnh cleanup ở trạng thái fail**

  Kiểm tra runtime backend không tham chiếu TypeORM/MySQL/DataSource; không script nào dùng `tsc`/`ts-node`/`tsx`/`dist`; tên file kebab-case trừ migration timestamp được ghi chú; package không còn SQL/compiler trực tiếp; không còn require path cũ.

- [ ] **Bước 2: Chạy assertion và xác định các tham chiếu còn lại**

  Chạy: `npm test -- --test-name-pattern='package scripts|Docker starts|no TypeORM|CommonJS naming'`; chạy `rg -n 'typeorm|mysql2|reflect-metadata|__importDefault|__esModule|ts-node|\btsc\b|tsx|dist/' backend`.
  Kỳ vọng trước cleanup: kết quả chỉ ra đúng file đang chờ task này hoặc tài liệu lưu trữ dữ liệu.

- [ ] **Bước 3: Đổi tên module còn lại và sửa caller**

  Dùng tên thường kebab-case (`auth.controller.js`, `course.service.js`, `auth.middleware.js`, `response-handler.js`); giữ interface module và thứ tự route. Tách archive/export khỏi runtime app.

- [ ] **Bước 4: Gỡ dependency và script SQL/compiler không còn dùng**

  Chỉ bỏ TypeORM, mysql2, reflect-metadata và compiler TypeScript trực tiếp sau khi runtime/test không còn cần; cập nhật lockfile. Đặt `npm test` thành `node --test --test-concurrency=1`; thêm script lint/format, ESLint flat config và `.prettierrc` theo spec.

- [ ] **Bước 5: Chạy static check và xác nhận cleanup**

  Chạy: `npm run lint`; `npm run format:check`; `rg -n 'typeorm|mysql2|reflect-metadata|__importDefault|__esModule|ts-node|\btsc\b|tsx|dist/' backend`.
  Kỳ vọng: lint/format pass; `rg` không tìm thấy tham chiếu runtime (tham chiếu archive phải được cô lập và ghi rõ).

### Task 10: Cập nhật tài liệu và cấu hình môi trường mẫu

**Files:**
- Tạo/sửa: `backend/README.md`, `backend/.env.example`, root `README.md` chỉ nơi mô tả stack/lệnh backend, `docker-compose.yml`.
- Rà soát: root `README.md` hiện mô tả TypeORM/MySQL ở cây dự án; giữ nguyên tài liệu frontend.

**Interfaces:**
- Tài liệu phải khớp runtime đã kiểm chứng về Node 22, Mongo replica set, env, npm command, import/sao lưu và tích hợp.

- [ ] **Bước 1: Thêm checklist/assertion hợp đồng tài liệu**

  Kiểm tra env mẫu khớp `validateEnv`, package scripts tồn tại, Mongo URI compose dùng được trong backend container, tài liệu phân biệt rõ dry-run/import local/cutover production có bảo vệ.

- [ ] **Bước 2: Cập nhật hướng dẫn và ví dụ**

  Ghi `npm ci`, `npm run dev`, `npm run lint`, `npm run format:check`, `npm test`, `npm start`; cách khởi tạo replica set một lần cho Mongo local mới; sao lưu/khôi phục và lệnh importer; không ghi secret thật. Bỏ hướng dẫn chạy TypeORM/MySQL cũ; chỉ nhắc SQL backup còn lưu nếu có.

- [ ] **Bước 3: Đối chiếu tài liệu với runtime**

  Chạy assertion config tài liệu từ Bước 1. Kỳ vọng: PASS; không còn hướng dẫn backend cũ trỏ `src/index.js`, env MySQL hoặc TypeORM.

### Task 11: Nghiệm thu toàn bộ và rà soát điều kiện cutover

**Files:**
- Sửa test contract/integration còn lỗi trong `backend/tests/` và vị trí tương ứng `backend/src/**/__tests__`.
- Không ghi production DB trong task này.

**Interfaces:**
- Phạm vi nghiệm thu là toàn bộ API inventory Task 1 cùng yêu cầu Mongo/startup/security/transaction trong spec.

- [ ] **Bước 1: Chạy toàn bộ unit/contract/integration test trên Mongo replica set cô lập**

  Chạy trong `backend`: `npm test`.
  Kỳ vọng: giữ nguyên mọi ý nghĩa contract hiện hữu, mọi Mongo integration test pass; thiếu credential/DB phải được báo riêng, không âm thầm skip.

- [ ] **Bước 2: Chạy lint và format check**

  Chạy: `npm run lint`; `npm run format:check`.
  Kỳ vọng: cả hai exit 0.

- [ ] **Bước 3: Kiểm tra cài mới và smoke test startup**

  Chạy `npm ci`; bật Mongo replica set bằng compose; chạy `npm start`; gọi health/API route; dừng app và kiểm tra HTTP/DB đóng gọn. Sau đó dừng Mongo, xác nhận backend thoát khác 0 và không bind cổng 3000.
  Kỳ vọng: cài sạch và startup khỏe thành công; DB lỗi thì app không nhận request.

- [ ] **Bước 4: Rà soát bảo mật, tương thích API và đối soát dữ liệu**

  Đối chiếu implementation với inventory Task 1; xem serializer của create/list/detail/populate; xác minh không mass-assign field được bảo vệ; nếu có import dữ liệu giữ lại, duyệt kết quả dry-run, đối soát và quy trình backup/rollback.
  Kỳ vọng: mọi route được kiểm kê, không lộ secret, tổng/quan hệ khớp và chưa có thao tác phá hủy trên production.

- [ ] **Bước 5: Báo điều kiện cần trước cutover, không tự cutover production**

  Ghi rõ có cần giữ dữ liệu không, trạng thái backup, kết quả đối soát, tích hợp/credential còn thiếu và rollback cụ thể. Cutover/ghi production cần được cho phép rõ ràng cùng khung downtime/rollback đã thống nhất.

## Thứ tự phụ thuộc

`Task 1 → Task 2 → Task 3 → Task 4 → Task 5 → Task 6 → Task 7 → Task 8 → Task 9 → Task 10 → Task 11`.

Trong Tasks 4–7, test model/serializer/validator phải có trước khi chuyển service/controller. Không xóa entity/dependency SQL trước khi caller và test cuối cùng đã chuyển. Có thể viết importer song song với chuyển code, nhưng không truy cập/cutover DB thật theo plan này nếu chưa được cho phép riêng.
