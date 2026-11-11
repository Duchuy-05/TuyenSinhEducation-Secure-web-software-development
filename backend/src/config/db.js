const mongoose = require('mongoose');

// Mongo không phản hồi thì báo lỗi sau 10 giây thay vì chờ 30 giây mặc định,
// để startup thất bại nhanh và server không mở cổng khi chưa có DB.
const DEFAULT_OPTIONS = { serverSelectionTimeoutMS: 10000 };

async function connectDatabase(uri = process.env.MONGODB_URI, options = {}) {
  if (typeof uri !== 'string' || !uri.trim()) throw new Error('MONGODB_URI is required');
  return mongoose.connect(uri.trim(), { ...DEFAULT_OPTIONS, ...options });
}

async function disconnectDatabase() {
  await mongoose.disconnect();
}

module.exports = { connectDatabase, disconnectDatabase };
