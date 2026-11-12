const { successHandler, errorHandler } = require('../utils/response-handler');

function respondWithImage(req, res) {
  if (!req.file) return res.status(400).json(errorHandler(400, 'Vui lòng chọn ảnh'));
  return res.status(200).json(successHandler(200, 'Tải ảnh thành công', { url: req.file.path }));
}

const UploadController = { uploadAvatar: respondWithImage, uploadCourseImage: respondWithImage };
module.exports = { UploadController };
