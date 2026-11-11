const path = require('node:path');
const dotenv = require('dotenv');

const DEFAULT_ENV_PATH = path.resolve(__dirname, '../../.env');

// MYSQL_URL chỉ cần trong giai đoạn chuyển đổi, xóa khỏi danh sách khi hết code TypeORM/MySQL.
const REQUIRED_ENV_KEYS = [
  'ACCESS_TOKEN_SECRET',
  'REFRESH_TOKEN_SECRET',
  'PAYOS_CLIENT_ID',
  'PAYOS_API_KEY',
  'PAYOS_CHECKSUM_KEY',
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
  'MYSQL_URL',
  'MONGODB_URI',
];

let isDefaultEnvLoaded = false;

/**
 * Nạp file .env, mặc định chỉ nạp một lần và không ghi đè biến đã có (override: false).
 * Thiếu file .env là bình thường (ví dụ chạy trong Docker), lỗi khác thì ném ra.
 */
function loadEnv({ envFilePath = DEFAULT_ENV_PATH, override = false } = {}) {
  const isDefaultLoad = envFilePath === DEFAULT_ENV_PATH && !override;
  if (isDefaultLoad && isDefaultEnvLoaded) return;

  const result = dotenv.config({ path: envFilePath, override, quiet: true });
  if (isDefaultLoad) isDefaultEnvLoaded = true;
  if (result.error && result.error.code !== 'ENOENT') throw result.error;
  return result;
}

// Biến thiếu hoặc chỉ gồm khoảng trắng đều tính là thiếu
function getMissingEnvKeys(keys, env = process.env) {
  return keys.filter((key) => typeof env[key] !== 'string' || !env[key].trim());
}

function getRequiredEnvValue(key) {
  if (getMissingEnvKeys([key]).length > 0) throw new Error(`Server chưa cấu hình ${key}`);
  return process.env[key].trim();
}

// Chỉ báo tên biến thiếu, không bao giờ in giá trị
function validateEnv(env = process.env, keys = REQUIRED_ENV_KEYS) {
  const missing = getMissingEnvKeys(keys, env);
  if (missing.length > 0) {
    throw new Error(`Server chưa cấu hình biến môi trường bắt buộc: ${missing.join(', ')}`);
  }
  return env;
}

// Giữ cho caller cũ (app.js). Xóa khi app.js không còn gọi, vì server.js đã gọi validateEnv trước.
function validateRequiredEnv(keys = REQUIRED_ENV_KEYS) {
  validateEnv(process.env, keys);
}

module.exports = {
  REQUIRED_ENV_KEYS,
  loadEnv,
  validateEnv,
  getMissingEnvKeys,
  getRequiredEnvValue,
  validateRequiredEnv,
};
