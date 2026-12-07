const { Router } = require('express');
const authController = require('../controllers/auth.controller');
const { rateLimit } = require('../middlewares/rate-limit.middleware');

const authRouter = Router();

// Đăng ký tài khoản
authRouter.post('/register', rateLimit(10), authController.register);

// Đăng nhập
authRouter.post('/login', rateLimit(10), authController.login);

// Làm mới access token bằng refresh token trong cookie
authRouter.get('/refresh', rateLimit(30), authController.refreshToken);

// Xác thực OTP qua email
authRouter.post('/verify-otp', rateLimit(10), authController.verifyOtp);

// Đăng nhập bằng Google
authRouter.post('/google', rateLimit(10), authController.googleLogin);

// Đăng xuất
authRouter.post('/logout', authController.logout);

module.exports = authRouter;
