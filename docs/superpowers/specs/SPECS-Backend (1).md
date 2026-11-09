# SPECS Backend — Express và MongoDB Community Server

Tác giả Nguyễn Tiến Đức Huy + Đàm Tiến Trình · Báo cáo môn học — Ngôn ngữ kịch bản

## 1. Mục tiêu và phạm vi

Mục tiêu là backend JavaScript CommonJS dễ đọc, chạy trực tiếp bằng Node.js, Express 5 và MongoDB Community Server qua Mongoose.

Phạm vi gồm mã nguồn backend, cấu hình chạy liên quan, kiểm thử và chuyển dữ liệu khi có dữ liệu cần giữ. Frontend chỉ được sửa khi một thay đổi hợp đồng API đã được xác định và ghi rõ trong plan. Docker/compose hiện có cần cập nhật đường chạy và DB tương ứng; xây mới hạ tầng và CI/CD nằm ngoài phạm vi.

Đã đọc các entry point, cấu hình và module auth, payment, enrollment cùng một số entity. Khi lập plan phải đối chiếu HEAD và các module còn lại. Tài liệu mô tả đích cần đạt, không xác nhận repo đã triển khai xong.

## 2. Quyết định kỹ thuật

| Thành phần | Quyết định |
| --- | --- |
| Runtime | Node 22, đồng bộ Dockerfile đang có; engines >=22 <23 |
| Ngôn ngữ | JavaScript `.js`, CommonJS require/module.exports |
| HTTP | Express 5.x |
| Database | MongoDB Community Server và Mongoose, replica set một node cho dev/test có thanh toán |
| Công cụ | dotenv, nodemon, ESLint, Prettier, node:test |
| Tích hợp | Giữ PayOS, Google, email, Cloudinary và các thư viện đang dùng khi còn chức năng tương ứng |
| API | Giữ đường dẫn, method, JSON, cookie, role và ID số đang được frontend sử dụng |

Repo đã có scripts chạy Node trực tiếp. Dọn helper compiled và thay TypeORM/MySQL là hai phần công việc riêng. Mã nguồn BE cuối cùng không cần tsc, ts-node, tsx, tsconfig hay dist. Phạm vi này loại trừ frontend và node_modules. Typings gián tiếp của thư viện được phép tồn tại.

## 3. Cấu trúc thư mục chuẩn

```
backend/
├── src/
│   ├── server.js                 # Kết nối DB rồi app.listen
│   ├── app.js                    # Cấu hình Express, export app
│   ├── config/
│   │   ├── env.js                # Nạp .env, kiểm tra biến bắt buộc
│   │   └── db.js                 # Kết nối MongoDB (mongoose)
│   ├── models/
│   │   └── user.model.js         # Mongoose schema + model
│   ├── routers/
│   │   ├── index.js              # Gom tất cả router, mount vào /api
│   │   └── user.router.js        # Khai báo đường dẫn
│   ├── controllers/
│   │   └── user.controller.js    # Nhận req, gọi service, trả res
│   ├── services/
│   │   └── user.service.js       # Logic nghiệp vụ + truy cập DB
│   ├── middlewares/
│   │   ├── input-guard.middleware.js
│   │   ├── auth.middleware.js
│   │   └── error.middleware.js
│   ├── validators/               # bắt buộc kiểm tra dữ liệu đầu vào
│   ├── serializers/              # Chọn field và định dạng JSON trả về
│   ├── constants/                # Chỉ tạo khi có hằng số dùng chung
│   └── utils/
│       ├── app-error.js
│       └── response-handler.js
├── tests/                        # Contract và integration tests
├── public/                       # Chỉ giữ khi có file cần phục vụ
├── scripts/                      # Migration/seed khi có nhu cầu thực tế
├── .env                          # Cấu hình thật
├── .env.example                  # Mẫu cấu hình
├── .gitignore
├── eslint.config.js
├── .prettierrc
├── package.json
└── README.md
```



| Tầng | Được làm | Không được làm |
| --- | --- | --- |
| Router | Khai báo đường dẫn, gắn middleware | Viết logic, gọi DB |
| Controller | Đọc `req.body/params/query`, gọi service, trả `res` | Gọi Model trực tiếp, viết logic nghiệp vụ |
| Service | Logic nghiệp vụ, gọi Model, `throw new AppError` | Dùng `req`, `res` |
| Model | Định nghĩa schema, index, hàm tiện ích của model | Logic nghiệp vụ lớn |
| Middleware | Xác thực, validation, bắt lỗi; được đọc user/session để xác thực | Điều phối nghiệp vụ thanh toán, đăng ký |


## 4. Quy tắc đặt tên

| Đối tượng | Quy tắc | Ví dụ |
| --- | --- | --- |
| Thư mục | chữ thường, số nhiều theo tầng | `models`, `services`, `routers` |
| File | `ten-chuc-nang.tang.js`, kebab-case, chữ thường | `class-enrollment.service.js` |
| Model (class) | PascalCase, số ít | `User`, `ClassEnrollment` |
| Collection trong MongoDB | Chỉ định rõ tên collection, snake_case số nhiều | `users`, `class_enrollments` |
| Biến, hàm | camelCase, hàm bắt đầu bằng động từ | `findUserById`, `createCourse` |
| Biến boolean | tiền tố `is`, `has`, `can` | `isActive`, `hasPaid` |
| Hằng số | UPPER\_SNAKE\_CASE | `MAX_FILE_SIZE`, `DEFAULT_PAGE_LIMIT` |
| Biến môi trường | UPPER\_SNAKE\_CASE | `MONGODB_URI`, `ACCESS_TOKEN_SECRET` |
| Field trong schema | camelCase | `createdAt`, `fullName` |
| Hàm controller | `getAll`, `getOne`, `create`, `update`, `remove` | `userController.getOne` |
| Hàm service | `findAll`, `findById`, `create`, `update`, `remove` | `userService.findById` |
| Đường dẫn API | API tài nguyên mới dùng danh từ số nhiều, kebab-case; auth/webhook giữ tên theo chức năng | `/api/class-enrollments` |
| Tham số đường dẫn | `:id` | `/api/users/:id` |
| Nhánh Git | `feature/ten-chuc-nang`, `fix/ten-loi` | `feature/course-crud` |
| Commit | `feat:`, `fix:`, `refactor:`, `docs:`, `chore:` | `feat: thêm API khóa học` |

## 5. Quy tắc viết mã

- Dùng const mặc định, let khi gán lại, ===/!==, async/await và early return để tránh lồng điều kiện sâu.
- Require thư viện trước module nội bộ. Kiểm tra export thực tế của dependency trước khi đổi cú pháp import.
- Một export dùng module.exports = value; nhiều export dùng module.exports = { ... }. Khi sửa phải cập nhật caller cùng đợt.
- Bỏ __importDefault và __esModule khi đã xử lý đầy đủ import/export. 'use strict' là JavaScript hợp lệ; hậu tố _1 riêng lẻ không đủ để kết luận lỗi.
- Hàm thực hiện một trách nhiệm, tên diễn đạt nghiệp vụ. Tách file theo trách nhiệm và mức độ lặp, không áp giới hạn dòng cứng.
- Comment tiếng Việt giải thích quyết định cần thiết. JSDoc dùng khi giúp làm rõ đầu vào/đầu ra; ID API hiện tại là Number.
- Prettier dùng 2 dấu cách, dấu chấm phẩy, nháy đơn, printWidth 100. Log qua cơ chế thống nhất, có thể dùng console.info/warn/error cho vận hành và lỗi.
- Service nhận dữ liệu và actor { id, role }, không nhận req/res. Controller async để lỗi truyền về Express 5, chỉ catch khi cần chuyển lỗi hoặc phục hồi.
- Chỉ thêm helper, tầng hoặc dependency khi có nhu cầu cụ thể. Auth/upload/email không cần tạo đủ model/controller/service nếu không dùng.

## 6. Hợp đồng API

Giữ các endpoint hiện hữu và giá trị role student/admin/teacher. API tài nguyên mới dùng GET/POST/PATCH/DELETE phù hợp, endpoint cũ dùng PUT tiếp tục hỗ trợ PUT. Webhook trả đúng hợp đồng của provider.

Helper ứng dụng giữ chữ ký successHandler(status, message, data) và errorHandler(status, message).

```json
{ "status": 200, "message": "OK", "data": {} }
```

```json
{ "status": 404, "message": "Không tìm thấy dữ liệu" }
```

HTTP status khớp status trong body. API mới phân trang bằng page/limit, mặc định 1/10, limit tối đa 100, trả data gồm items/page/limit/total. Validate số nguyên dương, sort ổn định có khóa phụ, chọn field filter/sort từ allowlist. API cũ phải kiểm tra caller trước khi thay response hoặc giới hạn kết quả.

## 7. ID và thiết kế dữ liệu

Quyết định tương thích là MongoDB vẫn dùng `_id` ObjectId nội bộ, đồng thời có `id` Number unique cho API cũ. Các `userId`, `courseId`, `classId`, `teacherId` vẫn là Number. Document mới lấy id bằng counter riêng cho từng collection qua `$inc` nguyên tử; tạo trước counter khi setup DB, đặt giá trị tối thiểu bằng max ID đã import. Chấp nhận khoảng trống ID. Không dùng `countDocuments()+1`.

Không dùng kiểm tra ObjectId cho route ID số hiện có. Validator chấp nhận chuỗi chỉ gồm chữ số, chuyển Number và kiểm tra Number.isSafeInteger, lớn hơn 0. ObjectId chỉ áp dụng endpoint được thiết kế riêng và công bố hợp đồng mới.

Serializer trả `id` số, không đưa `_id`, `__v`, passwordHash, OTP hay token vào API. Quan hệ số phải truy vấn bằng id hoặc virtual populate với localField/foreignField rõ ràng; không populate nhầm `_id`. Giữ cấu trúc quan hệ mà FE đang sử dụng.

- Giữ User.fullName, passwordHash, googleId, isVerified và các trường nghiệp vụ từ entity gốc.
- Chuẩn hóa email trước ghi và tạo unique index. Với googleId tùy chọn, dùng partial unique index chỉ áp dụng chuỗi hợp lệ; không biến các giá trị thiếu thành chuỗi rỗng.
- ClassEnrollment có unique compound index `(classId, userId)`. Xử lý trùng ở DB cả khi hai request chạy đồng thời.
- Payment có unique orderCode, index userId/createdAt phù hợp truy vấn. Tên model trong code hiện tại là Order, cần thống nhất tên nội bộ và giữ JSON của API.
- Không áp unique `(userId, courseId)` cho mọi Registration trước khi kiểm tra dữ liệu khách vãng lai và lịch sử đăng ký. Đăng ký sinh từ thanh toán cần khóa nguồn thanh toán unique riêng để chống tạo trùng.
- MongoDB không tự áp foreign key/cascade của SQL. Service phải xác minh tham chiếu tồn tại, quy định chặn xóa hoặc lưu lịch sử cho dữ liệu đã thanh toán.
- Unique là index, không phải validator. Làm sạch trùng rồi tạo index; bắt mã 11000. Chỉ index trường phục vụ truy vấn xác định.
- `.lean()` dùng khi không cần document methods/getters/virtuals; serializer chịu trách nhiệm hình dạng API. Update dùng allowlist và runValidators; quy tắc liên trường cần service kiểm tra.
- Ngày lưu Date UTC, trả ISO 8601. Giữ registeredAt/enrolledAt hiện có; timestamps không tự thay thế chúng. Tiền VND là số nguyên an toàn, không làm tròn tùy tiện giá trị không hợp lệ.
Với schema có trường id số, tắt virtual id mặc định của Mongoose để tránh nhầm với chuỗi _id. Schema dùng timestamps khi cần thời gian tạo/cập nhật. Chỉ trim chuỗi phù hợp; giữ nguyên mật khẩu.


## 8. MongoDB Community và thanh toán

Chọn Community Server chạy replica set một node cho dev và test có thanh toán. Standalone chỉ phù hợp thử CRUD độc lập. Transaction cập nhật Payment và Registration dùng cùng session. Replica set một node hỗ trợ transaction nhưng không cung cấp dự phòng nhiều máy.

Ví dụ local khi đã cài mongod và mongosh, tạo thư mục dữ liệu riêng rồi chạy ở terminal riêng

```sh
mongod --dbpath ./mongo-data --replSet rs0 --bind_ip 127.0.0.1
mongosh --eval 'rs.initiate()'
```

Chỉ chạy rs.initiate một lần cho instance mới. Nếu dịch vụ MongoDB đang chiếm cổng 27017, cấu hình replica set cho instance đó hoặc chọn cổng riêng và cập nhật URI. Không chạy hai instance cùng dbpath.

```env
MONGODB_URI=mongodb://127.0.0.1:27017/tuyensinh_education?replicaSet=rs0
PORT=3000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
ACCESS_TOKEN_SECRET=
REFRESH_TOKEN_SECRET=
PAYOS_CLIENT_ID=
PAYOS_API_KEY=
PAYOS_CHECKSUM_KEY=
```

Đây là cấu hình mẫu, secrets trống phải được điền trước chạy. Giữ tên biến SMTP/Google/Cloudinary theo code hiện hữu sau kiểm kê, không tự đổi sang tên mới. PayOS bắt buộc nếu module thanh toán bật. Dịch vụ ngoài chỉ khởi tạo sau validation cấu hình.

Quy trình webhook phải xác minh chữ ký bằng SDK, đối chiếu orderCode và số tiền với đơn lưu server, rồi cập nhật trạng thái và quyền đăng ký trong transaction. Event lặp hoặc đồng thời chỉ có một hiệu ứng. Không ghi đè paid thành failed từ event đến muộn. Nếu đã paid vẫn cần bảo đảm registration đã tồn tại trước khi ACK. Lỗi tạm thời phải có khả năng retry và đối soát, không báo thành công giả. Không lấy returnUrl của trình duyệt làm bằng chứng trả tiền.

Gọi PayOS tạo link nằm ngoài transaction DB vì transaction có thể retry. Lưu trạng thái tạo đơn, khóa idempotency và kết quả để xử lý tình huống provider thành công nhưng ghi DB lỗi. orderCode phải unique và nằm trong miền số nguyên an toàn mà SDK chấp nhận.

## 9. Validation, quyền truy cập và lỗi

Validation là bắt buộc cho body/query/params, mỗi endpoint khai báo quy tắc đầu vào phù hợp. Kiểm tra kiểu, trim phù hợp, độ dài, enum, miền giá trị, field được phép. Không trim mật khẩu. InputGuard chỉ là lớp bổ sung, không thay schema validation. Không gán lại req.query trong Express 5; đặt dữ liệu sạch vào req.validated.

Service nhận dữ liệu đã chọn rõ field và actor `{ id, role }`. Không cho client tự gán role, isVerified, trạng thái paid, chủ sở hữu. Middleware xác thực được đọc user/session, còn kiểm tra chủ sở hữu lớp/khóa học đặt ở service và dùng lại cho đọc, cập nhật, xóa, bulk.

Error middleware dùng `instanceof AppError` hoặc dấu hiệu lỗi tin cậy do ứng dụng tạo, không tin mọi object có status. Ánh xạ JSON sai thành 400, body quá lớn thành 413, Mongoose validation thành 400, duplicate thành 409, giới hạn request thành 429. Lỗi lạ thành 500 với message chung. Nếu res.headersSent thì next(err). Log có requestId và loại lỗi, không ghi token, cookie, mật khẩu, OTP hoặc URI DB có credentials.

Cookie giữ hợp đồng access/refresh hiện có; dùng HttpOnly, Secure trong HTTPS, SameSite phù hợp môi trường. API thay đổi dữ liệu cần cơ chế CSRF theo kiến trúc cookie, không dựa riêng vào CORS. Webhook dùng xác minh provider riêng. Giữ hành vi refresh/logout hiện tại và ghi riêng trong plan nếu cần thay đổi quản lý phiên; không tự thêm hệ thống phiên mới trong bước đổi DB. Dữ liệu trả về luôn qua allowlist serializer, kể cả sau create/save, vì select:false không tự bảo vệ mọi response.

OTP tạo bằng crypto, lưu bản băm có khóa hoặc cơ chế bảo vệ tương đương, có hạn dùng và số lần thử. Rate limit login/OTP/refresh. Upload giới hạn dung lượng/số file, kiểm tra nội dung thực tế cùng extension/MIME, tránh tin MIME do client khai báo. HTML bài viết/syllabus dùng sanitize-html theo allowlist. Header CSP bảo vệ trang HTML ở nơi phục vụ FE, không suy ra rằng CSP tại API đã bảo vệ toàn bộ FE.

## 10. Lệnh và config mục tiêu

Chạy từ backend. Giữ Node 22 theo Dockerfile hiện tại để hạn chế thay runtime đồng thời với DB; nâng LTS trong thay đổi riêng. Pin phiên bản dependency được kiểm thử qua package-lock, commit lockfile.

```json
{
  "type": "commonjs",
  "main": "src/server.js",
  "engines": { "node": ">=22 <23" },
  "scripts": {
    "start": "node src/server.js",
    "dev": "nodemon src/server.js",
    "test": "node --test --test-concurrency=1",
    "lint": "eslint src scripts tests",
    "format": "prettier --write src scripts tests",
    "format:check": "prettier --check src scripts tests"
  }
}
```

Đoạn trên là phần cấu hình cần ghép vào package hiện có. npm test cần được kiểm tra discovery trên Node 22 và bảo đảm tất cả test hiện hữu được chạy. Chỉ thêm script seed/migrate khi đã có file triển khai, dùng DB test riêng và không tự xóa dữ liệu.

```sh
npm ci
npm run dev
npm run lint
npm run format:check
npm test
npm start
```

ESLint dùng flat config CommonJS, globals Node và ecmaVersion phù hợp; bật no-var/prefer-const/eqeqeq/no-unused-vars, giữ đủ bốn tham số error middleware và cấu hình ESLint tương ứng; cho phép log vận hành đã quy định. Prettier theo mục 5. `.gitignore` thêm `.env.*`, ngoại lệ `!.env.example`, coverage và file upload tạm. Không cấm dependency gián tiếp có typings; chỉ bỏ dev dependency TypeScript trực tiếp của BE khi không còn dùng.

## 11. Quy trình Plan và Implement

### 11.1 Đầu ra của Plan

Plan phải nêu danh sách file/module cần sửa, phụ thuộc giữa các bước, thay đổi dữ liệu, hợp đồng API cần giữ và cách kiểm chứng từng bước. Phân biệt hiện trạng đã đọc từ repo với giả định. Kiểm kê mọi entity, route, service, env và test trước khi kết luận phạm vi chuyển đổi hoàn chỉnh.

Các thông tin phải chốt từ repo hoặc môi trường trước phần việc phụ thuộc

- Phiên bản Mongoose/MongoDB tương thích với Node 22 và dependency được chọn, ghi vào lockfile và README.
- Dữ liệu MySQL hiện có cần giữ hay chỉ là dữ liệu mẫu. Nếu chưa biết, plan giữ phương án bảo toàn dữ liệu; có thể tiếp tục refactor mã và viết kiểm thử trước.
- Danh sách biến email/Google/Cloudinary và luồng thanh toán thực tế. Kiểm tra tài liệu PayOS cho mã ACK, retry và giới hạn orderCode trước khi triển khai webhook.
- Các API danh sách hiện trả mảng hoặc có phân trang. Không áp envelope phân trang mới cho caller cũ mà chưa có bước cập nhật đồng bộ.

### 11.2 Các bước triển khai

1. Đọc chỉ dẫn repo, kiểm tra HEAD, tạo nhánh làm việc và chạy test nền. Ghi nhận method/path/status/body/cookie/role/ID của API. Báo rõ test không chạy được vì thiếu DB hoặc credentials.
2. Dọn JS compiled từng module và sửa caller tương ứng; chạy lại test liên quan. Đối chiếu CourseServiceGV với các caller trước khi gộp hoặc đổi tên.
3. Tách app.js/server.js. Nạp env một lần theo __dirname, override false; validate trước khởi tạo tích hợp. Await DB rồi listen. Startup lỗi thoát khác 0; shutdown đóng HTTP và DB có timeout. Sửa mount user router trùng và cấu hình EJS nếu xác minh không có caller.
4. Tạo schema/serializer, chuyển service và validator từng module theo phụ thuộc. Giữ kiểm tra quyền sở hữu. Test tương thích API sau mỗi nhóm module.
5. Nếu có dữ liệu cần giữ, sao lưu, viết import dry-run và upsert theo id cũ để chạy lại an toàn. Giữ hash mật khẩu, quan hệ, ngày và trạng thái đơn. Kiểm tra bản ghi trùng/mồ côi, số lượng và tổng tiền; khởi tạo counter trước dùng DB mới. Nếu chỉ có dữ liệu mẫu được phép tạo lại, dùng seed phù hợp và bỏ công việc migration production.
6. Hoàn thiện transaction thanh toán và xử lý retry. Test lỗi giữa cập nhật đơn và registration, event lặp và concurrent enrollment trên replica set.
7. Khi caller/test đã chuyển, gỡ TypeORM/mysql2/reflect-metadata nếu hết sử dụng, thay test SQL bằng test Mongo cùng mục tiêu, cập nhật lockfile và entry point Docker/compose/test preload. SQL backup được lưu tách khỏi đường chạy ứng dụng.
8. Chạy kiểm thử cuối và smoke test npm start. Nếu chuyển hệ thống có người dùng thật, lập thời điểm dừng ghi, đối soát và rollback có xử lý dữ liệu phát sinh. Chỉ thực hiện thao tác lên DB thật theo phạm vi đã được người dùng cho phép.

Implement theo từng bước trong plan, ghi nhận kết quả kiểm chứng và điều chỉnh plan khi phát hiện phụ thuộc mới. Không đánh dấu hoàn thành thay đổi chỉ dựa trên việc viết xong file.

## 12. Nghiệm thu

- Fresh checkout cài được npm ci và chạy npm start từ backend, không cần tsc/ts-node/tsx/build/dist.
- Không còn import DB SQL trong đường chạy BE; Mongo mất kết nối lúc startup không được mở cổng nhận request.
- Login, Google, refresh, logout, OTP và quyền student/teacher/admin vẫn đúng contract.
- API học tập, tuyển sinh, lịch, bài viết, upload giữ đường dẫn/response/ID đã kiểm kê.
- Test bắt trùng enrollment đồng thời, webhook lặp/đảo thứ tự, rollback khi ghi registration lỗi và phục hồi sau provider timeout.
- API không lộ passwordHash/OTP/token trong list/detail/create/populate; kiểm tra input chứa object toán tử và field tăng quyền.
- Pagination page/limit là số nguyên dương, limit tối đa 100, thứ tự sort ổn định có khóa phụ; query sort/filter dùng allowlist. Áp dụng cho API mới hoặc API đã thống nhất chuyển đổi; endpoint cũ giữ contract và có giới hạn tài nguyên phù hợp được ghi trong plan.
- Contract tests giữ nguyên ý nghĩa. Test phụ thuộc TypeORM được thay bằng kiểm thử Mongo tương ứng, không xóa chỉ để suite xanh.
- Hoàn tất lint, format:check, test và smoke test với DB test riêng. Ghi rõ những kiểm thử chưa chạy và lý do.

## 13. Mẫu CommonJS thống nhất

Ví dụ helper giữ đúng hợp đồng hiện tại, lưu tại src/utils/response-handler.js

```javascript
function successHandler(status, message, data = null) {
  return { status, message, data };
}

function errorHandler(status, message) {
  return { status, message };
}

module.exports = { successHandler, errorHandler };
```

Ví dụ controller Express 5 sau khi router đã gắn auth và validator

```javascript
const courseService = require('../services/course.service');
const { successHandler } = require('../utils/response-handler');

async function getOne(req, res) {
  const course = await courseService.findById(req.validated.id, req.user);
  return res.status(200).json(successHandler(200, 'OK', course));
}

module.exports = { getOne };
```

Service chịu trách nhiệm kiểm tra quyền và trả DTO đã chọn field. Ví dụ trên là mẫu trách nhiệm và chữ ký, cần ghép với route/validator của module thực tế.

## 14. Nguồn đối chiếu

- Repo tại commit đã rà soát https://github.com/Duchuy-05/TuyenSinhEducation-Secure-web-software-development/tree/ae4e5e309ae574a115584fdb34d7b0e5e8c56445
- Express 5, xử lý Promise và req.query https://expressjs.com/en/guide/migrating-5/
- MongoDB, điều kiện transaction https://www.mongodb.com/docs/manual/core/transactions-production-consideration/
- Node.js, vòng đời runtime https://github.com/nodejs/Release
- OWASP Node.js https://cheatsheetseries.owasp.org/cheatsheets/Nodejs_Security_Cheat_Sheet.html
- OWASP upload https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html
