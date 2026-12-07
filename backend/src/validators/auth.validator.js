const { AppError } = require('../utils/app-error');
function normalizeEmail(value) { return typeof value === 'string' ? value.trim().toLowerCase() : ''; }
function validateLogin(input) {
  const email = normalizeEmail(input?.email);
  if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof input?.password !== 'string' || input.password.length > 1024 || !input.password) throw new AppError(400, 'Invalid credentials');
  return { email, password: input.password };
}
module.exports = { normalizeEmail, validateLogin };
