'use strict';
const bcrypt = require('bcrypt');
const User = require('../models/user.model');
const { AppError } = require('../utils/app-error');
const { serializeProfile } = require('../serializers/user.serializer');
const { validateProfile } = require('../validators/user.validator');
function requireAdmin(actor) { if (!actor || actor.role !== 'admin') throw new AppError(403, 'Forbidden'); }
function requireOwner(id, actor) { if (!actor || Number(actor.id) !== id) throw new AppError(403, 'Forbidden'); }
class UserService {
  static async getAllUser(actor) { requireAdmin(actor); return User.find({}).sort({ id: 1 }); }
  static async getUserById(id, actor) { requireAdmin(actor); return User.findOne({ id }); }
  static async deleteUser(id, actor) {
    requireAdmin(actor);
    // Các đăng ký và thanh toán vẫn ở SQL; chưa thể đảm bảo toàn vẹn khi xóa tại MongoDB.
    throw new AppError(409, 'Chưa thể xóa người dùng trong khi dữ liệu liên quan đang được chuyển đổi');
  }
  static async updateProfile(userId, data, actor) {
    requireOwner(userId, actor);
    data = validateProfile(data);
    const user = await User.findOne({ id: userId });
    if (!user) throw new AppError(404, 'User not found');
    for (const key of ['fullName', 'avatarUrl', 'phone']) if (data[key] != null) user[key] = data[key];
    await user.save();
    return serializeProfile(user);
  }
  static async changePassword(userId, currentPassword, newPassword, actor) {
    requireOwner(userId, actor);
    const user = await User.findOne({ id: userId }).select('+passwordHash');
    if (!user) throw new AppError(404, 'User not found');
    if (!user.passwordHash || typeof currentPassword !== 'string' || !await bcrypt.compare(currentPassword, user.passwordHash)) throw new AppError(400, 'Incorrect current password');
    if (typeof newPassword !== 'string' || newPassword.length < 6) throw new AppError(400, 'Password must have at least six characters');
    user.passwordHash = await bcrypt.hash(newPassword, 10); await user.save();
    return { message: 'Password changed' };
  }
}
module.exports = { UserService };
