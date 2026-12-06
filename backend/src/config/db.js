const mongoose = require('mongoose');

// Mongo không phản hồi thì báo lỗi sau 10 giây thay vì chờ 30 giây mặc định,
// để startup thất bại nhanh và server không mở cổng khi chưa có DB.
const DEFAULT_OPTIONS = { serverSelectionTimeoutMS: 10000 };

// Che phần user:mật khẩu trong URI trước khi ghi log.
// Ví dụ: mongodb://user:pass@host:27017/db -> mongodb://***:***@host:27017/db
function maskUri(uri) {
  return String(uri).replace(/\/\/[^@/]*@/, '//***:***@');
}

// Tóm tắt lỗi kết nối để log đủ thông tin chẩn đoán mà không lộ URI hay mật khẩu.
// codeName (ví dụ AuthenticationFailed) cho biết lỗi xác thực;
// reason.type (ví dụ ReplicaSetNoPrimary) cho biết lỗi không chọn được server.
function describeConnectionError(error) {
  return {
    name: error?.name,
    code: error?.code,
    codeName: error?.codeName,
    message: error?.message,
    reason: error?.reason?.type,
  };
}

async function connectDatabase(uri = process.env.MONGODB_URI, options = {}) {
  if (typeof uri !== 'string' || !uri.trim()) throw new Error('MONGODB_URI is required');
  const target = uri.trim();
  // Log instance đang kết nối tới (đã che mật khẩu) để biết backend trỏ vào Mongo nào.
  console.log(`[mongo] connecting to ${maskUri(target)}`);
  return mongoose.connect(target, { ...DEFAULT_OPTIONS, ...options });
}

async function disconnectDatabase() {
  await mongoose.disconnect();
}

module.exports = { connectDatabase, disconnectDatabase, maskUri, describeConnectionError };
