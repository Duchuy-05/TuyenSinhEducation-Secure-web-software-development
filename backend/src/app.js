// ===== 1. Import =====
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const cookieParser = require("cookie-parser");
const { randomUUID } = require("node:crypto");
const { sendError } = require("./middlewares/error.middleware");

const { errorHandler } = require("./utils/response-handler");
const { requireCookieOrigin } = require('./middlewares/checkOrigin.middleware');
const { inputGuard } = require("./middlewares/inputGuard.middleware");
const { verifyToken } = require("./middlewares/auth.middleware");

// Routers (mỗi file router cần: module.exports = router)
const authRouter = require("./routers/auth.router");
const userRouter = require("./routers/user.router");
const teacherRouter = require("./routers/teacher.router");
const learningRouter = require("./routers/learning.router");
const registrationRouter = require("./routers/registration.router");
const postRouter = require("./routers/post.router");
const announcementRouter = require("./routers/announcement.router");
const uploadRouter = require("./routers/upload.router");
const paymentRouter = require("./routers/payment.router");
const dashboardRouter = require("./routers/dashboard.router");

// ===== 2. Khởi tạo =====

// Đọc cấu hình trust proxy từ TRUST_PROXY (số proxy tin cậy đứng trước backend, ví dụ 1).
// Mặc định false: không tin X-Forwarded-For, tránh client giả mạo IP để vượt rate limit.
// Giá trị không hợp lệ thì báo lỗi ngay khi khởi động.
function resolveTrustProxy(value) {
  if (value === undefined || value === null || String(value).trim() === "") return false;
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) throw new Error("TRUST_PROXY phải là số nguyên không âm");
  return Number(text);
}

function createApp() {
const app = express();
const isProduction = process.env.NODE_ENV === "production";
// Rate limit dùng req.ip, nên phải khai báo proxy tin cậy để IP thật của client được nhận diện.
app.set("trust proxy", resolveTrustProxy(process.env.TRUST_PROXY));
app.use((req, res, next) => { req.requestId = randomUUID(); next(); });

const allowedOrigins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    process.env.FRONTEND_URL,
].filter(Boolean);

// ===== 3. Middleware =====
// CORS: chỉ cho FE được phép gọi API, credentials: true để trao đổi cookie
app.use(cors({ origin: allowedOrigins, credentials: true }));

app.use(cookieParser());
app.use(requireCookieOrigin);

// Helmet: bảo mật header + Content Security Policy
app.use(
    helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'"], // chỉ chạy script từ domain của mình
                styleSrc: ["'self'", "'unsafe-inline'"], // Tailwind/UI framework cần style inline
                imgSrc: ["'self'", "data:", "https://res.cloudinary.com"], // ảnh từ Cloudinary
                frameAncestors: ["'self'"], // chống Clickjacking
                objectSrc: ["'none'"], // chặn plugin cũ (Flash, Java Applet...)
                connectSrc: ["'self'", process.env.FRONTEND_URL || ""].filter(Boolean),
            },
        },
        // Cho phép ảnh Cloudinary hiển thị khi FE ở domain khác
        crossOriginResourcePolicy: { policy: "cross-origin" },
    })
);

// Log request: "combined" chi tiết hơn "dev", dùng cho production
app.use(morgan(isProduction ? "combined" : "dev"));

// Bản nháp khóa học chứa toàn bộ nội dung bài học nên được phép lớn hơn, nhưng chỉ với người đã đăng nhập.
app.use("/api/courses/draft", verifyToken, express.json({ limit: "1mb", strict: true }));
app.use(express.json({ limit: "100kb", strict: true }));
app.use(express.urlencoded({ extended: false, limit: "100kb", parameterLimit: 100 }));
app.use(inputGuard);

app.use(express.static("public"));
app.set("view engine", "ejs");

// ===== 4. Routes =====
app.use("/api/auth", authRouter);
app.use("/api", learningRouter);
app.use("/api", announcementRouter);
app.use("/api", postRouter);
app.use("/api", userRouter);
app.use("/api", teacherRouter);
app.use("/api", registrationRouter);
app.use("/api", paymentRouter);
app.use("/api", dashboardRouter);
app.use("/api", uploadRouter);

// ===== 5. Xử lý lỗi (luôn đặt sau cùng) =====
// 404: route không tồn tại
app.use((req, res) => {
    res.status(404).json(errorHandler(404, "Không tìm thấy đường dẫn yêu cầu"));
});

// Global error handler: phải đủ 4 tham số (err, req, res, next)
app.use(sendError);

// Bắt lỗi cấp process để server không crash không dấu vết
return app;
}

const app = createApp();
module.exports = { app, createApp, resolveTrustProxy };
