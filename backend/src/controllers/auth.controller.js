const { AuthService } = require('../services/auth.service');
const { AppError } = require('../utils/app-error');
const { serializeLoginUser } = require('../serializers/user.serializer');

// Cookie dùng chung: httpOnly để JS phía client không đọc được token.
// Production dùng sameSite=none + secure (cần HTTPS), môi trường dev dùng lax.
const isProduction = process.env.NODE_ENV === 'production';
const cookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? 'none' : 'lax',
};

// Access token sống 15 phút, refresh token sống 7 ngày.
const ACCESS_COOKIE_OPTIONS = { ...cookieOptions, maxAge: 15 * 60 * 1000 };
const REFRESH_COOKIE_OPTIONS = { ...cookieOptions, maxAge: 7 * 24 * 60 * 60 * 1000 };

// Đảm bảo body là object JSON hợp lệ trước khi đọc các trường.
function requireBody(req) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    throw new AppError(400, 'Dữ liệu yêu cầu không hợp lệ');
  }
  return req.body;
}

// Đăng ký tài khoản mới (chưa đăng nhập, cần xác thực OTP sau đó).
async function register(req, res) {
  const { name, email, password } = requireBody(req);
  await AuthService.registerUser(name, email, password);
  return res.status(201).json({ message: 'Đăng ký tài khoản thành công!' });
}

// Xác thực OTP gửi qua email.
async function verifyOtp(req, res) {
  const { email, otp } = requireBody(req);
  const result = await AuthService.verifyOtp(email, otp);
  return res.status(200).json(result);
}

// Đăng nhập bằng email/mật khẩu, ghi token vào cookie.
async function login(req, res) {
  const { email, password } = requireBody(req);
  const { user, accessToken, refreshToken } = await AuthService.loginUser(email, password);
  res.cookie('access_token', accessToken, ACCESS_COOKIE_OPTIONS);
  res.cookie('refreshToken', refreshToken, REFRESH_COOKIE_OPTIONS);
  return res.status(200).json({
    message: 'Đăng nhập thành công!',
    user: serializeLoginUser(user),
  });
}

// Cấp lại access token từ refresh token trong cookie.
async function refreshToken(req, res) {
  const token = req.cookies?.refreshToken;
  if (!token) throw new AppError(401, 'Chưa xác thực. Vui lòng đăng nhập lại!');

  const accessToken = await AuthService.verifyAndRefreshToken(token);
  res.cookie('access_token', accessToken, ACCESS_COOKIE_OPTIONS);
  return res.status(200).json({ message: 'Cấp lại Token thành công!' });
}

// Đăng nhập bằng Google (client gửi credential nhận từ Google).
async function googleLogin(req, res) {
  const { credential } = requireBody(req);
  if (!credential) throw new AppError(400, 'Thiếu Google credential!');

  const { user, accessToken, refreshToken } = await AuthService.loginWithGoogle(credential);
  res.cookie('access_token', accessToken, ACCESS_COOKIE_OPTIONS);
  res.cookie('refreshToken', refreshToken, REFRESH_COOKIE_OPTIONS);
  return res.status(200).json({
    message: 'Đăng nhập với Google thành công!',
    user: serializeLoginUser(user),
  });
}

// Đăng xuất: xóa cả hai cookie token.
async function logout(req, res) {
  res.clearCookie('access_token', cookieOptions);
  res.clearCookie('refreshToken', cookieOptions);
  return res.status(200).json({ message: 'Đăng xuất thành công!' });
}

module.exports = { register, verifyOtp, login, refreshToken, googleLogin, logout };
