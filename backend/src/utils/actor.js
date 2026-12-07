const { AppError } = require('./app-error');

// Lấy thông tin người thao tác từ req.user (đã được verifyToken gắn vào).
// Dùng cho route BẮT BUỘC đăng nhập: nếu thiếu id hoặc role thì ném 401.
function getActor(req) {
  const id = Number(req.user?.id);
  if (!Number.isSafeInteger(id) || id < 1 || !req.user?.role) {
    throw new AppError(401, 'Vui lòng đăng nhập');
  }
  return { id, role: req.user.role };
}

// Lấy thông tin người thao tác cho route CÔNG KHAI (có thể chưa đăng nhập).
// Trả về null nếu không có req.user, service sẽ tự quyết định quyền truy cập.
function optionalActor(req) {
  if (!req.user) return null;
  return { id: Number(req.user.id), role: req.user.role };
}

module.exports = { getActor, optionalActor };
