const { successHandler, errorHandler } = require('../utils/response-handler');

// Dùng chung cho upload avatar và ảnh khóa học.
// Middleware multer (upload.middleware) đã lưu ảnh lên Cloudinary và gắn vào req.file.path.
function respondWithImage(req, res) {
  if (!req.file) {
    return res.status(400).json(errorHandler(400, 'Vui lòng chọn ảnh'));
  }
  return res.status(200).json(
    successHandler(200, 'Tải ảnh thành công', { url: req.file.path }),
  );
}

// Upload ảnh đại diện người dùng.
const uploadAvatar = respondWithImage;

// Upload ảnh bìa khóa học.
const uploadCourseImage = respondWithImage;

// Upload video bài học.
function uploadCourseVideo(req, res) {
  if (!req.file) {
    return res.status(400).json(errorHandler(400, 'Vui lòng chọn video'));
  }
  return res.status(200).json(
    successHandler(200, 'Tải video thành công', { url: req.file.path }),
  );
}

module.exports = { uploadAvatar, uploadCourseImage, uploadCourseVideo };
