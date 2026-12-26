const jwt = require('jsonwebtoken');
const { errorHandler } = require('../utils/response-handler');

function verifyToken(req, res, next) {
  const token = req.cookies?.access_token;
  if (!token) {
    return res.status(401).json(errorHandler(401, 'Không tìm thấy Token. Vui lòng đăng nhập!'));
  }
  if (!process.env.ACCESS_TOKEN_SECRET) {
    return res.status(500).json(errorHandler(500, 'Server chưa cấu hình ACCESS_TOKEN_SECRET.'));
  }
  try {
    req.user = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
    // Tài khoản tạo từ hệ thống cũ có role "user", tương đương học viên.
    if (req.user.role === 'user') req.user.role = 'student';
    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json(errorHandler(401, 'TOKEN_EXPIRED'));
    }
    return res.status(403).json(errorHandler(403, 'Token không hợp lệ hoặc đã hết hạn!'));
  }
}

function isAdmin(req, res, next) {
  if (req.user?.role === 'admin') return next();
  return res.status(403).json(errorHandler(403, 'Không có quyền truy cập. Yêu cầu quyền Admin.'));
}

function requireRoles(...roles) {
  return (req, res, next) => {
    if (req.user && roles.includes(req.user.role)) return next();
    return res.status(403).json(errorHandler(403, 'Không có quyền truy cập.'));
  };
}

module.exports = { verifyToken, isAdmin, requireRoles };
