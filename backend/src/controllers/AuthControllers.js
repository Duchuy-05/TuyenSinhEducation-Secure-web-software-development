const { AuthService } = require('../services/AuthService');
const { AppError } = require('../utils/app-error');
const { serializeLoginUser } = require('../serializers/user.serializer');

const isProduction = process.env.NODE_ENV === 'production';
const cookieOptions = { httpOnly: true, secure: isProduction, sameSite: isProduction ? 'none' : 'lax' };
const accessCookieOptions = { ...cookieOptions, maxAge: 15 * 60 * 1000 };
const refreshCookieOptions = { ...cookieOptions, maxAge: 7 * 24 * 60 * 60 * 1000 };

function sendAuthError(res, error) {
  const safe = error instanceof AppError && Number.isInteger(error.status) && error.status >= 400 && error.status < 500;
  return res.status(safe ? error.status : 500).json({ message: safe ? error.message : 'Lỗi Server!' });
}

function requireBody(req) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    throw new AppError(400, 'Dữ liệu yêu cầu không hợp lệ');
  }
  return req.body;
}

class AuthController {
  static async register(req, res) {
    try {
      const { name, email, password } = requireBody(req);
      await AuthService.registerUser(name, email, password);
      return res.status(201).json({ message: 'Đăng ký tài khoản thành công!' });
    } catch (error) {
      return sendAuthError(res, error);
    }
  }

  static async verifyOtp(req, res) {
    try {
      const { email, otp } = requireBody(req);
      const result = await AuthService.verifyOtp(email, otp);
      return res.status(200).json(result);
    } catch (error) {
      return sendAuthError(res, error);
    }
  }

  static async login(req, res) {
    try {
      const { email, password } = requireBody(req);
      const { user, accessToken, refreshToken } = await AuthService.loginUser(email, password);
      res.cookie('access_token', accessToken, accessCookieOptions);
      res.cookie('refreshToken', refreshToken, refreshCookieOptions);
      return res.status(200).json({ message: 'Đăng nhập thành công!', user: serializeLoginUser(user) });
    } catch (error) {
      return sendAuthError(res, error);
    }
  }

  static async refreshToken(req, res) {
    try {
      const refreshToken = req.cookies.refreshToken;
      if (!refreshToken) return res.status(401).json({ message: 'Chưa xác thực. Vui lòng đăng nhập lại!' });
      const accessToken = await AuthService.verifyAndRefreshToken(refreshToken);
      res.cookie('access_token', accessToken, accessCookieOptions);
      return res.status(200).json({ message: 'Cấp lại Token thành công!' });
    } catch (error) {
      return sendAuthError(res, error);
    }
  }

  static async googleLogin(req, res) {
    try {
      const { credential } = requireBody(req);
      if (!credential) return res.status(400).json({ message: 'Thiếu Google credential!' });
      const { user, accessToken, refreshToken } = await AuthService.loginWithGoogle(credential);
      res.cookie('access_token', accessToken, accessCookieOptions);
      res.cookie('refreshToken', refreshToken, refreshCookieOptions);
      return res.status(200).json({ message: 'Đăng nhập với Google thành công!', user: serializeLoginUser(user) });
    } catch (error) {
      return sendAuthError(res, error);
    }
  }

  static async logout(req, res) {
    res.clearCookie('access_token', cookieOptions);
    res.clearCookie('refreshToken', cookieOptions);
    return res.status(200).json({ message: 'Đăng xuất thành công!' });
  }
}

module.exports = { AuthController };
