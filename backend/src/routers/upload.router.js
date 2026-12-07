const { Router } = require('express');
const { uploadAvatar, uploadCourseImage } = require('../middlewares/upload.middleware');
const { verifyToken } = require('../middlewares/auth.middleware');
const { handleUploadError } = require('../middlewares/handleUploadError.middleware');
const uploadController = require('../controllers/upload.controller');

const router = Router();

// Upload ảnh đại diện: xác thực -> nhận file 'image' -> xử lý lỗi upload -> controller
router.post(
  '/upload/avatar',
  verifyToken,
  uploadAvatar.single('image'),
  handleUploadError,
  uploadController.uploadAvatar,
);

// Upload ảnh bìa khóa học: cùng luồng như avatar nhưng dùng cấu hình lưu trữ riêng
router.post(
  '/upload/course-image',
  verifyToken,
  uploadCourseImage.single('image'),
  handleUploadError,
  uploadController.uploadCourseImage,
);

module.exports = router;
