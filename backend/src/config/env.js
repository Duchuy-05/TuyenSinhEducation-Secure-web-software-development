const path = require('node:path');
const dotenv = require('dotenv');

const DEFAULT_ENV_PATH = path.resolve(__dirname, '../../.env');

const REQUIRED_ENV_KEYS = [
  'ACCESS_TOKEN_SECRET',
  'REFRESH_TOKEN_SECRET',
  'PAYOS_CLIENT_ID',
  'PAYOS_API_KEY',
  'PAYOS_CHECKSUM_KEY',
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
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

// Các secret JWT không được dùng giá trị mẫu có sẵn trong .env.example và docker-compose.
// Nếu dùng, kẻ tấn công có thể tự ký token admin bằng chính giá trị công khai đó.
const SECRET_KEYS = ['ACCESS_TOKEN_SECRET', 'REFRESH_TOKEN_SECRET'];
const PLACEHOLDER_SECRETS = new Set([
  'your_access_token_secret',
  'your_refresh_token_secret',
  'replace_with_long_random_access_secret',
  'replace_with_long_random_refresh_secret',
]);

// Chỉ báo tên biến thiếu hoặc đang dùng giá trị mẫu, không bao giờ in giá trị
function validateEnv(env = process.env, keys = REQUIRED_ENV_KEYS) {
  const missing = getMissingEnvKeys(keys, env);
  if (missing.length > 0) {
    throw new Error(`Server chưa cấu hình biến môi trường bắt buộc: ${missing.join(', ')}`);
  }
  const placeholders = keys.filter(
    (key) => SECRET_KEYS.includes(key) && PLACEHOLDER_SECRETS.has(env[key].trim()),
  );
  if (placeholders.length > 0) {
    throw new Error(`Biến môi trường đang dùng giá trị mẫu, cần thay bằng secret thật: ${placeholders.join(', ')}`);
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
