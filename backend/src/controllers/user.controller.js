const { UserService } = require('../services/user.service');
const { AppError } = require('../utils/app-error');
const { successHandler } = require('../utils/response-handler');
const { getActor } = require('../utils/actor');
const { serializeUser, serializeProfile } = require('../serializers/user.serializer');
const { serializeRelations } = require('../serializers/identity-relations');

// Chuyển user thành dạng an toàn để trả về client (ẩn mật khẩu, OTP, googleId...).
const toUserResponse = (user) => serializeUser(user, serializeRelations);

// Danh sách toàn bộ người dùng (quản trị).
async function getAll(req, res) {
  const users = await UserService.getAllUser(getActor(req));
  return res.status(200).json(
    successHandler(200, 'Lấy danh sách người dùng thành công', users.map(toUserResponse)),
  );
}

// Chi tiết một người dùng theo id.
async function getOne(req, res) {
  const user = await UserService.getUserById(req.validated.id, getActor(req));
  if (!user) throw new AppError(404, 'Không tìm thấy người dùng');
  return res.status(200).json(
    successHandler(200, 'Lấy thông tin người dùng thành công', toUserResponse(user)),
  );
}

// Xóa người dùng. Service tự kiểm tra tồn tại (404) và quyền (403).
async function remove(req, res) {
  await UserService.deleteUser(req.validated.id, getActor(req));
  return res.status(200).json(
    successHandler(200, 'Xóa người dùng thành công'),
  );
}

// Cập nhật hồ sơ của chính người dùng (tên, số điện thoại, ảnh đại diện).
async function updateProfile(req, res) {
  const actor = getActor(req);
  const updatedUser = await UserService.updateProfile(
    actor.id,
    req.validated.body,
    actor,
  );
  return res.status(200).json(
    successHandler(200, 'Cập nhật hồ sơ thành công', serializeProfile(updatedUser)),
  );
}

// Đổi mật khẩu. Service trả lỗi 400 nếu mật khẩu hiện tại không đúng.
async function changePassword(req, res) {
  const actor = getActor(req);
  const { currentPassword, newPassword } = req.validated.body;
  const result = await UserService.changePassword(
    actor.id,
    currentPassword,
    newPassword,
    actor,
  );
  return res.status(200).json(successHandler(200, result.message));
}

module.exports = { getAll, getOne, remove, updateProfile, changePassword };
