const { AppError } = require('../utils/app-error');
function validateFields(input, fields) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AppError(400, 'Invalid input');
  const result = {};
  for (const [key, max] of Object.entries(fields)) {
    const value = input[key];
    if (value === undefined) continue;
    if (value === null) { result[key] = null; continue; }
    if (typeof value !== 'string' || value.length > max) throw new AppError(400, `Invalid ${key}`);
    result[key] = value.trim();
  }
  return result;
}
function validateProfile(input) { return validateFields(input, { fullName: 255, phone: 50, avatarUrl: 2048 }); }
module.exports = { validateFields, validateProfile };
