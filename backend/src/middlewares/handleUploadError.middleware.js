const multer = require('multer');
const { errorHandler } = require('../utils/response-handler');

function handleUploadError(error, req, res, next) {
  if (error instanceof multer.MulterError) {
    const message = error.code === 'LIMIT_FILE_SIZE'
      ? `File vượt quá dung lượng cho phép (tối đa ${error.field === 'video' ? '100MB' : '2MB'})`
      : 'File tải lên không hợp lệ';
    return res.status(400).json(errorHandler(400, message));
  }
  if (error?.code === 'INVALID_IMAGE') {
    return res.status(400).json(errorHandler(400, 'Chỉ chấp nhận ảnh JPG, PNG hoặc WebP hợp lệ'));
  }
  if (error?.code === 'INVALID_VIDEO') {
    return res.status(400).json(errorHandler(400, error.message));
  }
  return next(error);
}

module.exports = { handleUploadError };
