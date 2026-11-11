const { validateFields } = require('./user.validator');
const { AppError } = require('../utils/app-error');
function validateTeacher(input) {
  const data = validateFields(input, { fullName: 255, email: 255, phone: 50, title: 255, experience: 255, company: 255, specialization: 255, bio: 10000, avatarUrl: 2048 });
  if (data.fullName !== undefined && !data.fullName) throw new AppError(400, 'Invalid fullName');
  if (data.email != null) {
    data.email = data.email.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) throw new AppError(400, 'Invalid email');
  }
  return data;
}
module.exports = { validateTeacher };
