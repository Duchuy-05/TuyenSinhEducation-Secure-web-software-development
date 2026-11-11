const path = require('node:path');
const dotenv = require('dotenv');

const REQUIRED_ENV_KEYS = [
  'ACCESS_TOKEN_SECRET', 'REFRESH_TOKEN_SECRET', 'PAYOS_CLIENT_ID', 'PAYOS_API_KEY',
  'PAYOS_CHECKSUM_KEY', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET', 'MYSQL_URL', 'MONGODB_URI',
];
let defaultLoaded = false;
function loadEnv({ envFilePath = path.resolve(__dirname, '../../.env'), override = false } = {}) {
  const isDefault = envFilePath === path.resolve(__dirname, '../../.env') && !override;
  if (isDefault && defaultLoaded) return;
  const result = dotenv.config({ path: envFilePath, override, quiet: true });
  if (isDefault) defaultLoaded = true;
  if (result.error && result.error.code !== 'ENOENT') throw result.error;
  return result;
}
function getMissingEnvKeys(keys, env = process.env) {
  return keys.filter(key => typeof env[key] !== 'string' || !env[key].trim());
}
function getRequiredEnvValue(key) {
  if (getMissingEnvKeys([key]).length) throw new Error(`Server chưa cấu hình ${key}`);
  return process.env[key].trim();
}
function validateEnv(env = process.env) {
  const missing = getMissingEnvKeys(REQUIRED_ENV_KEYS, env);
  if (missing.length) throw new Error(`Server chưa cấu hình biến môi trường bắt buộc: ${missing.join(', ')}`);
  return env;
}
function validateRequiredEnv(keys = REQUIRED_ENV_KEYS) {
  const missing = getMissingEnvKeys(keys);
  if (missing.length) throw new Error(`Server chưa cấu hình biến môi trường bắt buộc: ${missing.join(', ')}`);
}
module.exports = { REQUIRED_ENV_KEYS, loadEnv, validateEnv, getMissingEnvKeys, getRequiredEnvValue, validateRequiredEnv };
