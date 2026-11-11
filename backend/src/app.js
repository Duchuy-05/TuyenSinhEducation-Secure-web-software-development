// ===== 1. Import =====
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const cookieParser = require("cookie-parser");
const { randomUUID } = require("node:crypto");
const { sendError } = require("./middlewares/error.middleware");

const { errorHandler } = require("./utils/responseHandler");
const { requireCookieOrigin } = require('./middlewares/checkOrigin.middleware');
const { inputGuard } = require("./middlewares/inputGuard.middleware");

// Routers (mỗi file router cần: module.exports = router)
const authRouter = require("./routers/auth.router").default;
const userRouter = require("./routers/user.router").default;
const teacherRouter = require("./routers/teacher.router").default;
const courseRouter = require("./routers/course.router").default;
const syllabusRouter = require("./routers/syllabus.router").default;
const registrationRouter = require("./routers/registration.router").default;
const postRouter = require("./routers/post.router").default;
const classRouter = require("./routers/class.router").default;
const scheduleRouter = require("./routers/schedule.router").default;
const classEnrollmentRouter = require("./routers/classenrollment.router").default;
const announcementRouter = require("./routers/announcement.router").default;
const uploadRouter = require("./routers/upload.router").default;
const paymentRouter = require("./routers/payment.router").default;

// ===== 2. Khởi tạo =====

function createApp() {
const app = express();
const isProduction = process.env.NODE_ENV === "production";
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

app.use(express.json({ limit: "100kb", strict: true }));
app.use(express.urlencoded({ extended: false, limit: "100kb", parameterLimit: 100 }));
app.use(inputGuard);

app.use(express.static("public"));
app.set("view engine", "ejs");

// ===== 4. Routes =====
app.use("/api/auth", authRouter);
app.use("/api", classRouter);
app.use("/api", scheduleRouter);
app.use("/api", classEnrollmentRouter);
app.use("/api", announcementRouter);
app.use("/api", postRouter);
app.use("/api", userRouter);
app.use("/api", teacherRouter);
app.use("/api", courseRouter);
app.use("/api", syllabusRouter);
app.use("/api", registrationRouter);
app.use("/api", paymentRouter);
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
module.exports = { app, createApp };
