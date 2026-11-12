const { AppError } = require('./app-error');

function getActor(req) {
  const id = Number(req.user?.id);
  if (!Number.isSafeInteger(id) || id < 1 || !req.user?.role) throw new AppError(401, 'Vui lòng đăng nhập');
  return { id, role: req.user.role };
}

module.exports = { getActor };
