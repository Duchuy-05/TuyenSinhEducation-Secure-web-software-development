const userService = require('../services/user.service');
const { AppError } = require('../utils/app-error');
const { successHandler } = require('../utils/response-handler');
const { serializeUser, serializeProfile } = require('../serializers/user.serializer');
const { serializeRelations } = require('../serializers/identity-relations');

const toUserResponse = (user) => serializeUser(user, serializeRelations);

// Service chỉ nhận actor { id, role }. Router đã gắn auth middleware, đây là chốt chặn phụ.
function getActor(req) {
    if (!req.user) throw new AppError(401, 'Vui lòng đăng nhập');
    return { id: Number(req.user.id), role: req.user.role };
}

// GET /api/users
async function getAll(req, res) {
    const users = await userService.findAll(getActor(req));
    const data = users.map(toUserResponse);
    return res.status(200).json(successHandler(200, 'Lấy danh sách người dùng thành công', data));
}

// GET /api/users/:id
async function getOne(req, res) {
    const user = await userService.findById(req.validated.id, getActor(req)); // service tự ném 404
    const data = toUserResponse(user);
    return res.status(200).json(successHandler(200, 'Lấy thông tin người dùng thành công', data));
}

// DELETE /api/users/:id
async function remove(req, res) {
    // service tự kiểm tra tồn tại (404) và quyền (403), không cần gọi findById trước
    await userService.remove(req.validated.id, getActor(req));
    return res.status(200).json(successHandler(200, 'Xóa người dùng thành công'));
}

// PUT /api/users/profile: cập nhật tên, số điện thoại, avatarUrl của chính người dùng
async function updateProfile(req, res) {
    const updatedUser = await userService.updateProfile(getActor(req), req.validated.body);
    const data = serializeProfile(updatedUser);
    return res.status(200).json(successHandler(200, 'Cập nhật hồ sơ thành công', data));
}

// PUT /api/users/change-password
async function changePassword(req, res) {
    // service ném AppError(400) khi sai mật khẩu hiện tại
    const result = await userService.changePassword(getActor(req), req.validated.body);
    return res.status(200).json(successHandler(200, result.message));
}

module.exports = { getAll, getOne, remove, updateProfile, changePassword };