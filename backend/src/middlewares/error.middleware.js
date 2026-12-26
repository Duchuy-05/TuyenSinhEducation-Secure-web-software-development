const { Error: MongooseError } = require('mongoose');
const { AppError } = require('../utils/app-error');
const { InputValidationError } = require('../security/inputValidation');
const { errorHandler } = require('../utils/response-handler');
function sendError(err, req, res, next) {
  if (res.headersSent) return next(err);
  let status = 500;
  let message = 'Đã có lỗi xảy ra, vui lòng thử lại sau';
  if (err instanceof AppError && Number.isInteger(err.status) && err.status >= 400 && err.status <= 599) {
    status = err.status; message = err.message;
  } else if (err instanceof InputValidationError) {
    status = 400; message = err.message;
  } else if (err?.type === 'entity.parse.failed') {
    status = 400; message = 'Invalid JSON';
  } else if (err?.type === 'entity.too.large') {
    status = 413; message = 'Nội dung gửi lên vượt quá dung lượng cho phép';
  } else if (err instanceof MongooseError.ValidationError) {
    status = 400; message = 'Invalid input';
  } else if (err?.code === 11000) {
    status = 409; message = 'Duplicate value';
  }
  if (status >= 500) console.error('[Request error]', { requestId: typeof req.requestId === 'string' ? req.requestId.replace(/[^\w-]/g, '').slice(0, 100) : undefined, status });
  return res.status(status).json(errorHandler(status, message));
}
module.exports = { sendError };
