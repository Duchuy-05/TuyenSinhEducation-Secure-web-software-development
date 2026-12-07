const Registration = require('../models/registration.model');
const Course = require('../models/course.model');
const User = require('../models/user.model');
const { getNextId } = require('./id.service');
const { AppError } = require('../utils/app-error');
const { validateInput } = require('../validators/registration.validator');

const STATUSES = ['pending', 'contacted', 'confirmed', 'cancelled'];

function requireAdmin(actor) {
  if (actor?.role !== 'admin') throw new AppError(403, 'Không có quyền truy cập');
}

async function withRelations(registration) {
  if (!registration) return null;
  const value = registration.toObject ? registration.toObject() : { ...registration };
  const [course, user] = await Promise.all([
    Course.findOne({ id: value.courseId }).lean(),
    value.userId ? User.findOne({ id: value.userId }).select('id fullName email phone avatarUrl role isVerified createdAt updatedAt').lean() : null,
  ]);
  value.course = course;
  value.user = user;
  return value;
}

async function create(input) {
  const data = validateInput(input, true);
  if (!await Course.exists({ id: data.courseId })) throw new AppError(404, 'Không tìm thấy khóa học');
  const id = await getNextId('registrations');
  return Registration.create({ ...data, id, status: 'pending' });
}

async function findAll(actor, { page = 1, limit = 10, status } = {}) {
  requireAdmin(actor);
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100 || (status && !STATUSES.includes(status))) throw new AppError(400, 'Bộ lọc không hợp lệ');
  const filter = status ? { status } : {};
  const [items, total] = await Promise.all([
    Registration.find(filter).sort({ registeredAt: -1, id: -1 }).skip((page - 1) * limit).limit(limit),
    Registration.countDocuments(filter),
  ]);
  return { data: await Promise.all(items.map(withRelations)), total, page, limit, totalPages: Math.ceil(total / limit) };
}

async function findById(id, actor) {
  requireAdmin(actor);
  const result = await Registration.findOne({ id });
  if (!result) throw new AppError(404, 'Không tìm thấy đăng ký');
  return withRelations(result);
}

async function throwProtectedOrMissing(id) {
  if (await Registration.exists({ id })) throw new AppError(409, 'Không thể thay đổi đăng ký đã thanh toán');
  throw new AppError(404, 'Không tìm thấy đăng ký');
}

async function update(id, input, actor) {
  requireAdmin(actor);
  const data = validateInput(input);
  if (data.courseId && !await Course.exists({ id: data.courseId })) throw new AppError(404, 'Không tìm thấy khóa học');
  const result = await Registration.findOneAndUpdate({ id, paymentId: { $exists: false } }, { $set: data }, { new: true, runValidators: true });
  if (!result) await throwProtectedOrMissing(id);
  return result;
}

async function updateStatus(id, status, actor) {
  requireAdmin(actor);
  if (!STATUSES.includes(status)) throw new AppError(400, 'Trạng thái không hợp lệ');
  const result = await Registration.findOneAndUpdate({ id, paymentId: { $exists: false } }, { $set: { status, ...(status === 'contacted' ? { contactedAt: new Date() } : {}) } }, { new: true, runValidators: true });
  if (!result) await throwProtectedOrMissing(id);
  return withRelations(result);
}

async function remove(id, actor) {
  requireAdmin(actor);
  const result = await Registration.findOneAndDelete({ id, paymentId: { $exists: false } });
  if (!result) await throwProtectedOrMissing(id);
}

module.exports = { create, findAll, findById, update, updateStatus, remove, validateInput };
