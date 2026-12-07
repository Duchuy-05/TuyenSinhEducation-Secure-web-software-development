# Kiểm kê hợp đồng API backend (Task 1)

Tài liệu này ghi lại mọi route đang được mount trong `backend/src/app.js` tại thời điểm bắt đầu Task 1, cùng caller frontend. Đây là chuẩn đối chiếu cho các task chuyển đổi sau.

Phương pháp: đọc `backend/src/routers/*.router.js` (router đang mount), `backend/src/routers/pending|staging/*` và `*.mongo-router.js` (router Mongo chưa mount), `backend/src/controllers`, `backend/src/services`; tìm caller bằng grep đường dẫn trong `frontend/src`.

Ký hiệu cột "Đang chạy": **SQL** = controller/service Pascal dùng TypeORM qua `models/DataSource.js`; **Mongo** = controller/service/model Mongoose. Cột "Frontend" là "có" khi đường dẫn xuất hiện trong `frontend/src`, "—" khi grep không thấy.

## Thứ tự mount trong app.js

`/api/auth` → `classRouter`, `scheduleRouter`, `classEnrollmentRouter`, `announcementRouter`, `postRouter`, `userRouter`, `teacherRouter`, `courseRouter`, `syllabusRouter`, `registrationRouter`, `paymentRouter`, `uploadRouter` (tất cả dưới `/api`).

## Route đang mount

### Auth (`auth.router.js`, `AuthControllers.js` → `AuthService` → `user.model`: Mongo)

| Method | Path | Quyền / middleware | Đang chạy | Frontend |
|---|---|---|---|---|
| POST | /api/auth/register | rate limit 10 | Mongo | — |
| POST | /api/auth/login | rate limit 10 | Mongo | có |
| GET | /api/auth/refresh | rate limit 30 | Mongo | có |
| POST | /api/auth/verify-otp | rate limit 10 | Mongo | — |
| POST | /api/auth/google | rate limit 10 | Mongo | có |
| POST | /api/auth/logout | — | Mongo | có |

### Class (`class.router.js`: SQL)

| Method | Path | Quyền | Frontend |
|---|---|---|---|
| GET | /api/classes | công khai | có |
| GET | /api/classes/:id | công khai | — |
| POST | /api/classes | admin, teacher | có |
| PUT | /api/classes/:id | admin, teacher | — |

### Class enrollment (`classenrollment.router.js`: SQL)

| Method | Path | Quyền | Frontend |
|---|---|---|---|
| GET | /api/class-enrollments/myclasses | đăng nhập | có |
| GET | /api/class-enrollments | admin, teacher | có |
| POST | /api/class-enrollments | admin, teacher | có |
| POST | /api/class-enrollments/bulk | admin, teacher | có |
| PUT | /api/class-enrollments/:id | admin, teacher | có |
| DELETE | /api/class-enrollments/:id | admin, teacher | có |

### Schedule (`schedule.router.js`: SQL)

| Method | Path | Quyền | Frontend |
|---|---|---|---|
| GET | /api/schedules/my-upcoming | đăng nhập | — |
| GET | /api/schedules | đăng nhập | có (`?classId=`) |
| GET | /api/schedules/:id | đăng nhập | — |
| POST | /api/schedules | admin, teacher | — |
| POST | /api/schedules/bulk | admin, teacher | — |
| PUT | /api/schedules/:id | admin, teacher | — |
| DELETE | /api/schedules/:id | admin, teacher | — |

### Announcement (`announcement.router.js`: SQL)

| Method | Path | Quyền | Frontend |
|---|---|---|---|
| GET | /api/announcements/my | đăng nhập | có |
| GET | /api/announcements | công khai | có |
| GET | /api/announcements/:id | công khai | — |
| POST | /api/announcements | admin, teacher | — |
| PUT | /api/announcements/:id | admin, teacher | — |
| DELETE | /api/announcements/:id | admin, teacher | — |

### Post (`post.router.js`: SQL)

| Method | Path | Quyền | Frontend |
|---|---|---|---|
| GET | /api/posts | admin | có |
| GET | /api/posts/published | công khai | có |
| GET | /api/posts/:slugOrId | công khai | có (`/posts/${slug}`) |
| POST | /api/posts | admin (+ upload `thumbnail`) | — |
| PUT | /api/posts/:id | admin (+ upload `thumbnail`) | — |
| DELETE | /api/posts/:id | admin | — |

### User (`user.router.js`: Mongo)

| Method | Path | Quyền | Frontend |
|---|---|---|---|
| GET | /api/users | admin | có |
| GET | /api/users/:id | admin | — |
| DELETE | /api/users/:id | admin | — |
| PUT | /api/users/me | đăng nhập | có |
| PUT | /api/users/me/password | đăng nhập + checkOrigin | có |

### Teacher (`teacher.router.js`: Mongo)

| Method | Path | Quyền | Frontend |
|---|---|---|---|
| GET | /api/teachers | công khai | có |
| GET | /api/teachers/pagination | công khai | có |
| GET | /api/teachers/:id | công khai | — |
| POST | /api/teachers | admin | có |
| PUT | /api/teachers/:id | admin | — |
| DELETE | /api/teachers/:id | admin | — |
| POST | /api/upload | admin (`uploadAvatar`) | — |

Ghi chú: `POST /api/upload` trong `teacher.router.js` trùng chức năng với `POST /api/upload/avatar`. Cần xác minh có caller nào không trước khi quyết định giữ hay bỏ.

### Course (`course.router.js`: SQL, `CourseController.js`)

| Method | Path | Quyền | Frontend |
|---|---|---|---|
| GET | /api/courses/lecturer | đăng nhập | có |
| POST | /api/courses/draft | đăng nhập | có |
| GET | /api/courses/draft/:courseGroupId | đăng nhập | có |
| PUT | /api/courses/draft/:courseGroupId | đăng nhập | có |
| POST | /api/courses/:courseGroupId/publish | đăng nhập | có |
| PATCH | /api/courses/draft/:courseGroupId/unpublish | đăng nhập | có |
| GET | /api/courses | công khai | có |
| GET | /api/courses/pagination | công khai | có |
| GET | /api/courses/:id | công khai | có |
| POST | /api/courses | admin (+ upload `image`) | có |
| PUT | /api/courses/:id | admin (+ upload `image`) | có |
| DELETE | /api/courses/:id | admin | — |

**Caller frontend không có backend (đã có từ trước, không thuộc phạm vi chuyển đổi):**

| Method | Path | Frontend |
|---|---|---|
| PUT | /api/courses/draft/:courseGroupId/chapters/:chapterId | `services/course.api.ts` |
| DELETE | /api/courses/draft/:courseGroupId/chapters/:chapterId | `services/course.api.ts` |
| POST | /api/courses/draft/:courseGroupId/chapters/:chapterId/lessons | `services/course.api.ts` |
| PUT | /api/courses/draft/:courseGroupId/chapters/:chapterId/lessons/:lessonId | `services/course.api.ts` |
| DELETE | /api/courses/draft/:courseGroupId/chapters/:chapterId/lessons/:lessonId | `services/course.api.ts` |
| POST | /api/courses/draft/:courseGroupId/chapters | `services/course.api.ts` |

Sáu route này không có trong router nào của backend (đang mount hay chưa mount). Cần quyết định riêng: triển khai hoặc để frontend báo lỗi rõ ràng.

### Syllabus (`syllabus.router.js`: SQL)

| Method | Path | Quyền | Frontend |
|---|---|---|---|
| GET | /api/syllabi | công khai | — |
| GET | /api/syllabi/:id | công khai | — |
| GET | /api/courses/:courseId/syllabi | công khai | — |
| POST | /api/syllabi | admin | — |
| PUT | /api/syllabi/:id | admin | — |
| POST | /api/courses/:courseId/syllabi/bulk | admin | có |
| PUT | /api/courses/:courseId/syllabus | admin | có |
| DELETE | /api/syllabi/:id | admin | — |

### Registration (`registration.router.js`: SQL, `RegistrationController.js`)

| Method | Path | Quyền | Frontend |
|---|---|---|---|
| GET | /api/registrations | admin | có |
| GET | /api/registrations/:id | admin | — |
| PATCH | /api/registrations/:id/status | admin | có |
| POST | /api/registrations | công khai | có |
| PUT | /api/registrations/:id | admin | — |
| DELETE | /api/registrations/:id | admin | — |

### Payment (`payment.router.js`: SQL, `PaymentController.js`)

| Method | Path | Quyền | Frontend |
|---|---|---|---|
| POST | /api/payments/payos-webhook | PayOS (không token) | — |
| POST | /api/payments/courses/:courseId/create-link | đăng nhập + checkOrigin | có |
| GET | /api/payments/orders/:orderCode | đăng nhập | có |

### Upload (`upload.router.js`: Pascal `UploadController.js`, middleware Cloudinary)

| Method | Path | Quyền | Frontend |
|---|---|---|---|
| POST | /api/upload/avatar | đăng nhập (+ upload `image`) | có |
| POST | /api/upload/course-image | đăng nhập (+ upload `image`) | có |

## Router Mongo đã viết nhưng chưa mount

| File | Route | Ghi chú |
|---|---|---|
| `routers/staging/learning.js` | courses, classes, class-enrollments, schedules, syllabi | Đầy đủ route tương đương SQL trừ điểm dưới đây |
| `routers/pending/announcement.router.js` | announcements (6 route) | Giống route đang mount |
| `routers/pending/post.router.js` | posts (6 route) | Giống route đang mount |
| `routers/registration.mongo-router.js` | registrations (6 route) | Giống route đang mount |
| `routers/payment.mongo-router.js` | payments (3 route) | Giống route đang mount |

Khác biệt đã biết khi chuyển sang `staging/learning.js`:
- `DELETE /api/courses/:id` trả **409** "chưa thể xóa…" (placeholder). Bản SQL đang xóa thật. Mongo `course.service.js` chưa có hàm xóa, nên đây là **hồi quy nếu chuyển ngay**.
- `courseId` ở `/courses/:courseId/syllabi` chấp nhận cả số và `courseGroupId`; bản SQL không làm vậy.

## Kết quả đối chiếu (Task 1, bước 4)

- Mọi route khai báo trong các router đang mount đều có trong bảng trên: **78 route** (auth 6, class 4, enrollment 6, schedule 7, announcement 6, post 6, user 5, teacher 7, course 12, syllabus 8, registration 6, payment 3, upload 2). Frontend gọi thêm 6 route chapter/lesson không tồn tại ở backend.
- Mọi đường dẫn `/api/...` trong `frontend/src` đều khớp route backend, trừ 6 route chapter/lesson đã nêu.
- Chưa xác minh: các caller frontend có dùng payload/response shape nào; xem `services/*.api.ts` khi chuyển từng module.

## Baseline test (Task 1, bước 2)

Chạy `npm test` trong `backend` (Node v25.4.0 trên máy, dự án khai báo Node 22):
- 170 test: **147 pass, 0 fail, 23 skip**.
- Skip vì thiếu môi trường: `MIGRATION_TEST_MONGODB_URI`, `MIGRATION_TEST_MYSQL_URL`, `COMMERCE_MONGODB_URI`, và các integration test cần replica set MongoDB. Hiện không có MongoDB trên máy (Docker Desktop đang tắt, không tải được binary MongoDB).
