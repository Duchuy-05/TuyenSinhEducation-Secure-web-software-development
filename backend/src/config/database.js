const { loadEnv } = require('./env');

// TẠM THỜI: chỉ phục vụ TypeORM/MySQL (models/DataSource.js).
// Xóa file này khi không còn caller SQL (plan, Task 2 và bước gỡ TypeORM).
function loadDatabaseUrl() {
  loadEnv(); // gọi nhiều lần vẫn an toàn, thiếu file .env cũng không lỗi
  const url = process.env.MYSQL_URL;
  if (!url || !url.trim()) throw new Error('MYSQL_URL is required but not configured');
  return url.trim();
}

module.exports = { loadDatabaseUrl };
