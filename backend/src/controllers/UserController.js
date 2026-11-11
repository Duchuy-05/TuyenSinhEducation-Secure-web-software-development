"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserController = void 0;
const UserService_1 = require("../services/UserService");
const responseHandler_1 = require("../utils/responseHandler");
const { AppError } = require('../utils/app-error');
const { serializeUser, serializeProfile } = require('../serializers/user.serializer');
const { serializeRelations } = require('../serializers/identity-relations');
class UserController {
    static async getAllUsers(request, response) {
        try {
            const users = await UserService_1.UserService.getAllUser(request.user);
            return response.json((0, responseHandler_1.successHandler)(200, 'Lấy danh sách người dùng thành công', users.map(user => serializeUser(user, serializeRelations))));
        }
        catch (error) {
            return response.status(500).json((0, responseHandler_1.errorHandler)(500, 'Lỗi khi lấy danh sách người dùng'));
        }
    }
    static async getUserById(request, response) {
        const userId = Number(request.params.id);
        try {
            const user = await UserService_1.UserService.getUserById(userId, request.user);
            if (!user) {
                return response.status(404).json((0, responseHandler_1.errorHandler)(404, 'Người dùng không tồn tại'));
            }
            return response.json((0, responseHandler_1.successHandler)(200, 'Lấy thông tin người dùng thành công', serializeUser(user, serializeRelations)));
        }
        catch (error) {
            return response.status(500).json((0, responseHandler_1.errorHandler)(500, 'Lỗi khi lấy thông tin người dùng'));
        }
    }
    static async deleteUser(request, response) {
        const userId = Number(request.params.id);
        try {
            const user = await UserService_1.UserService.getUserById(userId, request.user);
            if (!user) {
                return response.status(404).json((0, responseHandler_1.errorHandler)(404, 'Người dùng không tồn tại'));
            }
            await UserService_1.UserService.deleteUser(userId, request.user);
            return response.json((0, responseHandler_1.successHandler)(200, 'Xóa người dùng thành công'));
        }
        catch (error) {
            return response.status(500).json((0, responseHandler_1.errorHandler)(500, 'Lỗi khi xóa người dùng'));
        }
    }
    // Cập nhật thông tin người dùng (tên, số điện thoại, avatarUrl)
    static async updateProfile(request, response) {
        try {
            const currentUser = request.user;
            if (!currentUser) {
                return response.status(401).json((0, responseHandler_1.errorHandler)(401, 'Vui lòng đăng nhập'));
            }
            const { fullName, avatarUrl, phone } = request.body;
            const updatedUser = await UserService_1.UserService.updateProfile(Number(currentUser.id), { fullName, avatarUrl, phone }, currentUser);
            return response.json((0, responseHandler_1.successHandler)(200, 'Cập nhật hồ sơ thành công', serializeProfile(updatedUser)));
        }
        catch (error) {
            if (error instanceof AppError && Number.isInteger(error.status) && error.status >= 400 && error.status < 500) return response.status(error.status).json((0, responseHandler_1.errorHandler)(error.status, error.message));
            return response.status(500).json((0, responseHandler_1.errorHandler)(500, 'Lỗi khi cập nhật hồ sơ'));
        }
    }
    // Đổi mật khẩu người dùng
    static async changePassword(request, response) {
        try {
            const currentUser = request.user;
            if (!currentUser) {
                return response.status(401).json((0, responseHandler_1.errorHandler)(401, 'Vui lòng đăng nhập'));
            }
            const { currentPassword, newPassword } = request.body;
            if (!currentPassword || !newPassword) {
                return response.status(400).json((0, responseHandler_1.errorHandler)(400, 'Vui lòng nhập đầy đủ mật khẩu'));
            }
            const result = await UserService_1.UserService.changePassword(Number(currentUser.id), currentPassword, newPassword, currentUser);
            return response.json((0, responseHandler_1.successHandler)(200, result.message));
        }
        catch (error) {
            // Lỗi sai mật khẩu hiện tại nên trả 400, không phải 500
            if (error instanceof AppError && Number.isInteger(error.status) && error.status >= 400 && error.status < 500) return response.status(error.status).json((0, responseHandler_1.errorHandler)(error.status, error.message));
            return response.status(500).json((0, responseHandler_1.errorHandler)(500, 'Lỗi khi đổi mật khẩu'));
        }
    }
}
exports.UserController = UserController;
