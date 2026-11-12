const cloudinary = require('../config/cloudinary.config');

// Nếu lưu dữ liệu thất bại sau khi upload, xóa file chưa được gắn với bản ghi.
async function cleanupUploadOnError(error, req, res, next) {
  if (req.file?.filename) {
    try {
      const result = await cloudinary.uploader.destroy(req.file.filename);
      if (result?.result !== 'ok' && result?.result !== 'not found') console.error('Không thể dọn ảnh tải lên');
    } catch {
      // Giữ lỗi gốc; không ghi chi tiết cấu hình hay response từ nhà cung cấp.
      console.error('Không thể dọn ảnh tải lên');
    }
  }
  next(error);
}

module.exports = { cleanupUploadOnError };
