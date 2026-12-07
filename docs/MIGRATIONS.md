# Cơ sở dữ liệu và migration (MongoDB + Mongoose)

Hệ thống dùng **MongoDB** qua **Mongoose**. Không còn MySQL/TypeORM. Schema của mỗi collection được định nghĩa trong `backend/src/models/*.model.js` và là nguồn sự thật duy nhất.

MongoDB không có file migration kiểu SQL. Thay vào đó:

| Việc cần làm | Cách thực hiện |
|---|---|
| Tạo collection và index | `npm run db:setup` (Mongoose cũng tự tạo index khi backend khởi động) |
| Khởi tạo collection, index, bộ đếm ID | `npm run db:setup` (`backend/scripts/setup-database.js`) |
| Đổi cấu trúc dữ liệu cũ | Viết script `updateMany` riêng (xem mục 6) |

---

## 1. Cấu hình kết nối

- Biến môi trường: `MONGODB_URI` (bắt buộc, phải có tên database).
- Local: `mongodb://127.0.0.1:27017/tuyensinh_education`.
- Docker Compose: service `mongo` (replica set `rs0`), user ứng dụng `web_security`, database `tuyensinh_education`. Mật khẩu lấy từ `.env` (`MONGO_APP_PASSWORD`, `MONGO_ROOT_*`).
- Log kết nối đã che mật khẩu (`maskUri` trong `backend/src/config/db.js`).

---

## 2. Danh sách collection (12)

Mọi collection nghiệp vụ có trường số nguyên `id` (duy nhất, tự tăng bằng bộ đếm) bên cạnh `_id` của Mongo. Collection có `timestamps` tự có `createdAt`, `updatedAt`. Tất cả `__v` do Mongoose thêm, trừ `counters`.

### users — `user.model.js` (timestamps)
| Trường | Kiểu | Ghi chú |
|---|---|---|
| `id` | Number | bắt buộc, unique, ≥ 1 |
| `fullName` | String | bắt buộc |
| `email` | String | bắt buộc, lowercase, trim, **unique** |
| `phone` | String | |
| `passwordHash` | String | ẩn mặc định (`select: false`) |
| `avatarUrl` | String | |
| `googleId` | String | unique một phần (chỉ khi là chuỗi) |
| `role` | `student` / `teacher` / `admin` | mặc định `student` |
| `isVerified` | Boolean | mặc định `false` |
| `otp`, `otpHash`, `otpExpiresAt`, `otpAttempts` | String/String/Date/Number | ẩn mặc định; `otpAttempts` mặc định 0 |

### teachers — `teacher.model.js` (timestamps)
`id` (unique), `userId`, `fullName` (bắt buộc), `email` (lowercase), `phone`, `title`, `experience`, `company`, `specialization`, `bio`, `avatarUrl`.
Index: `email` unique một phần (khi là chuỗi), `userId` unique một phần (khi là số).

### courses — `course.model.js` (timestamps)
`id` (unique), `courseGroupId`, `teacherId`, `userId`, `category`, `title` (bắt buộc), `shortDesc`, `target`, `imageUrl`, `duration`, `sessionCount`, `frequency`, `lessonDuration`, `classSize`, `format` (`online`/`offline`/`hybrid`, mặc định `online`), `price` (≥ 0, mặc định 0), `discountPrice`, `status` (`draft`/`published`/`archived`, mặc định `draft`), `courseData` (Mixed), `blocks` (Mixed).

### course_syllabuses — `course-syllabus.model.js`
`id` (unique), `courseId` (bắt buộc), `orderIndex` (mặc định 0), `title` (bắt buộc), `description`.

### classes — `class.model.js`
`id` (unique), `courseId`, `teacherId`, `className`, `startDate` (đều bắt buộc), `endDate`, `maxStudents` (≥ 1, mặc định 30), `status` (`upcoming`/`ongoing`/`completed`, mặc định `upcoming`).

### class_enrollments — `class-enrollment.model.js`
`id` (unique), `classId`, `userId`, `enrolledAt` (bắt buộc), `status` (`active`/`completed`/`dropped`, mặc định `active`).
Index: `{classId, userId}` unique (một người chỉ ghi danh một lần vào một lớp).

### schedules — `schedule.model.js`
`id` (unique), `classId`, `sessionTitle`, `sessionNumber`, `startTime`, `endTime` (đều bắt buộc), `location`, `status` (`upcoming`/`ongoing`/`completed`, mặc định `upcoming`).

### announcements — `announcement.model.js` (timestamps)
`id` (unique), `classId`, `teacherId`, `title`, `content` (bắt buộc), `type` (`general`/`urgent`/`homework`, mặc định `general`), `isPinned` (mặc định `false`).
Index: `{classId: 1, isPinned: -1, createdAt: -1, id: -1}`.

### posts — `post.model.js` (timestamps)
`id` (unique), `title`, `slug` (**unique**), `content` (bắt buộc), `thumbnailUrl`, `shortDesc`, `authorName`, `status` (`draft`/`published`, mặc định `draft`).

### registrations — `registration.model.js`
`id` (unique), `courseId`, `contactName`, `contactEmail` (bắt buộc), `userId`, `paymentId`, `contactPhone` (mặc định rỗng), `note`, `status` (`pending`/`contacted`/`confirmed`/`cancelled`, mặc định `pending`), `handledBy`, `registeredAt` (mặc định hiện tại), `contactedAt`.
Index: `paymentId` unique một phần (khi là số).

### payments — `payment.model.js` (timestamps)
`id` (unique), `orderCode` (**unique**), `userId`, `courseId`, `amount` (≥ 1, số nguyên), `status` (`pending`/`paid`/`cancelled`/`failed`, mặc định `pending`), `paymentMethod` (`payos_auto`/`admin_manual`/null), `payosTransactionId`, `checkoutUrl`, `qrCodeUrl`, `paymentLinkExpiresAt`, `paymentNote`, `activeKey`, `linkState` (`creating`/`ready`/`unknown`, mặc định `creating`), `legacyImported` (mặc định `false`).
Index: `{userId, createdAt: -1}`; `activeKey` unique một phần (khi là chuỗi, chặn tạo hai thanh toán đang hoạt động trùng nhau).

### counters — `counter.model.js` (không có `__v`)
`_id` (String, tên bộ đếm), `sequence` (Number ≥ 0). Mỗi collection có trường `id` cần một bộ đếm cùng tên collection (ví dụ `_id: "users"`). `getNextId` (`backend/src/services/id.service.js`) **không tự tạo** bộ đếm: nếu thiếu sẽ báo lỗi `Counter not initialized`. Bộ đếm được tạo bởi `npm run db:setup` (mục 4). Riêng thanh toán còn có `payment_order_codes` cho `orderCode`.

---

## 3. Quan hệ giữa các collection

Mongo không có khóa ngoại. Quan hệ lưu bằng trường `id` số (không phải `_id`) và **do tầng service kiểm tra**:

- `courses.teacherId` → `teachers.id`; `teachers.userId` → `users.id`
- `course_syllabuses.courseId`, `classes.courseId`, `payments.courseId`, `registrations.courseId` → `courses.id`
- `classes.teacherId` → `teachers.id`; `schedules.classId`, `announcements.classId`, `class_enrollments.classId` → `classes.id`
- `class_enrollments.userId`, `payments.userId`, `registrations.userId` → `users.id`
- `registrations.paymentId` → `payments.id`

Vì không có ràng buộc ở tầng DB, khi xóa bản ghi cha phải xử lý bản ghi con trong code.

---

## 4. Khởi tạo / đồng bộ database (`npm run db:setup`)

Lệnh duy nhất để chuẩn bị database. Chạy trong `backend/`, bắt buộc truyền một trong hai cờ:

```bash
npm run db:setup -- --dry-run   # chỉ đọc: in 12 collection và giá trị bộ đếm sẽ đặt, không ghi gì
npm run db:setup -- --execute   # thực hiện
```

Script (`backend/scripts/setup-database.js`) đọc `MONGODB_URI` từ môi trường (URI phải có tên database) và làm 3 việc:
1. Tạo đủ 12 collection nếu chưa có (`createCollection`).
2. Tạo các index khai báo trong model (`createIndexes`). **Không xóa** index đang có.
3. Đặt bộ đếm cho 11 collection có trường `id` và cho `payment_order_codes`, bằng `id` (hoặc `orderCode`) lớn nhất hiện có, hoặc 0 nếu rỗng. Bộ đếm chỉ tăng, không bao giờ bị hạ.

Chạy lại nhiều lần an toàn, không xóa hay sửa dữ liệu. Nếu gặp `id` hoặc `orderCode` không hợp lệ, script dừng và không ghi bộ đếm nào.

Quy trình cho database mới:
1. Chạy MongoDB (local hoặc `docker compose up -d mongo`).
2. Đặt `MONGODB_URI` trong `backend/.env`.
3. `npm run db:setup -- --dry-run`, xem kết quả, rồi `npm run db:setup -- --execute`.
4. `npm start`.

Script tự nạp `backend/.env`; biến đã đặt sẵn trong shell được ưu tiên.

Không cần chạy lại sau mỗi lần sửa model nhỏ, nhưng **phải chạy** khi thêm collection hoặc index mới. `scripts/init-commerce-counters.js` là bản cũ, chỉ lo 3 bộ đếm thương mại; dùng `db:setup` thay thế.

---

## 5. Kiểm tra database đã đủ

Dùng `mongosh` hoặc MongoDB Compass:

```js
use tuyensinh_education
db.getCollectionNames().sort()
// phải có đủ 12: announcements, class_enrollments, classes, counters,
// course_syllabuses, courses, payments, posts, registrations, schedules, teachers, users

db.users.getIndexes()          // email_1 (unique), googleId_1 (unique, partial), id_1 (unique)
db.payments.getIndexes()       // id_1, orderCode_1, userId_1_createdAt_-1, activeKey_1 (partial)
db.registrations.getIndexes()  // id_1, paymentId_1 (partial)
db.class_enrollments.getIndexes() // id_1, classId_1_userId_1 (unique)
db.posts.getIndexes()          // id_1, slug_1 (unique)
db.teachers.getIndexes()       // id_1, email_1 (partial), userId_1 (partial)
```

Lưu ý: collection chỉ xuất hiện sau khi có dữ liệu hoặc sau khi model được nạp và tạo index. Trên Compass, 12 collection có mặt nghĩa là đủ.

---

## 6. Thêm hoặc đổi trường (thay cho "migration")

1. **Thêm trường mới (không bắt buộc)**: sửa file model, không cần làm gì với dữ liệu cũ (tài liệu cũ không có trường đó, Mongoose áp dụng `default` khi đọc).
2. **Thêm trường bắt buộc hoặc đổi tên/kiểu**: viết script riêng trong `backend/scripts/`, ví dụ:

   ```js
   // đổi tên trường
   db.courses.updateMany({}, { $rename: { oldName: 'newName' } })
   // gán giá trị mặc định cho dữ liệu cũ
   db.courses.updateMany({ format: { $exists: false } }, { $set: { format: 'online' } })
   ```

   Sao lưu trước, chạy thử bằng `countDocuments` với cùng điều kiện, rồi mới chạy ghi.
3. **Thêm/đổi index**: sửa `schema.index(...)` trong model. Mongoose tạo index mới khi khởi động nhưng **không xóa hoặc sửa index cũ**. Muốn đổi một index đang có, xóa nó thủ công (`db.<collection>.dropIndex('<tên>')`) rồi khởi động lại. Với index unique, kiểm tra dữ liệu không bị trùng trước, nếu không việc tạo index sẽ lỗi.
4. Cập nhật lại mục 2 của tài liệu này.

---

## 7. Sao lưu và khôi phục

```bash
# sao lưu
mongodump --uri "$MONGODB_URI" --out backup-$(date +%F)

# khôi phục
mongorestore --uri "$MONGODB_URI" --drop backup-YYYY-MM-DD/tuyensinh_education
```

`--drop` xóa collection hiện có trước khi nạp lại. Chỉ dùng khi chắc chắn đúng database đích.
Luôn sao lưu trước khi chạy bất kỳ script `updateMany`, `deleteMany` hoặc đổi index nào trên database có dữ liệu thật.
