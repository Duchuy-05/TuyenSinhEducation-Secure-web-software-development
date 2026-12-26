const { Router } = require('express');
const { uploadAvatar, uploadCourseImage, uploadCourseVideo } = require('../middlewares/upload.middleware');
const { verifyToken, requireRoles } = require('../middlewares/auth.middleware');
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

// Upload video bài học (tối đa 100MB): chỉ giảng viên và admin.
router.post(
  '/upload/course-video',
  verifyToken,
  requireRoles('admin', 'teacher'),
  uploadCourseVideo.single('video'),
  handleUploadError,
  uploadController.uploadCourseVideo,
);

module.exports = router;
