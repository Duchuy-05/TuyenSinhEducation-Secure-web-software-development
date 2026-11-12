const Announcement = require('../models/announcement.model');
const Enrollment = require('../models/class-enrollment.model');
const Class = require('../models/class.model');
const Course = require('../models/course.model');
const Teacher = require('../models/teacher.model');
const ids = require('./id.service');
const { requireClassAccess } = require('./class-enrollment.service');
const { validateAnnouncement } = require('../validators/content.validator');
const { serializeAnnouncement } = require('../serializers/content.serializer');
const { AppError } = require('../utils/app-error');

function validateId(id) {
  if (!Number.isSafeInteger(id) || id <= 0) throw new AppError(400, 'Mã không hợp lệ');
}

async function requireReadAccess(classId, actor) {
  validateId(classId);
  if (!actor) throw new AppError(401, 'Vui lòng đăng nhập');
  if (actor.role === 'admin' || actor.role === 'teacher') return requireClassAccess(classId, actor);
  if (actor.role !== 'student' || !Number.isSafeInteger(actor.id) ||
      !await Enrollment.exists({ classId, userId: actor.id, status: 'active' })) {
    throw new AppError(403, 'Không có quyền xem thông báo lớp');
  }
}

async function hydrate(items) {
  if (!items.length) return [];
  const classIds = [...new Set(items.map(item => item.classId))];
  const teacherIds = [...new Set(items.map(item => item.teacherId))];
  const [classes, teachers] = await Promise.all([
    Class.find({ id: { $in: classIds } }).select('id courseId teacherId className startDate endDate maxStudents status').lean(),
    Teacher.find({ id: { $in: teacherIds } }).select('id fullName avatarUrl').lean(),
  ]);
  const courseIds = [...new Set(classes.map(item => item.courseId))];
  const courses = await Course.find({ id: { $in: courseIds } }).select('id title imageUrl').lean();
  const courseMap = new Map(courses.map(item => [item.id, item]));
  const classMap = new Map(classes.map(item => [item.id, { ...item, course: courseMap.get(item.courseId) || null }]));
  const teacherMap = new Map(teachers.map(item => [item.id, item]));
  return items.map(item => serializeAnnouncement({ ...item, class: classMap.get(item.classId) || null, teacher: teacherMap.get(item.teacherId) || null }));
}

async function findByClass(classId, actor) {
  await requireReadAccess(classId, actor);
  return hydrate(await Announcement.find({ classId }).sort({ isPinned: -1, createdAt: -1, id: -1 }).lean());
}

async function findMine(actor) {
  if (!actor || !Number.isSafeInteger(actor.id)) throw new AppError(401, 'Vui lòng đăng nhập');
  const enrollments = await Enrollment.find({ userId: actor.id, status: 'active' }).select('classId').lean();
  if (!enrollments.length) return [];
  const classIds = enrollments.map(item => item.classId);
  return hydrate(await Announcement.find({ classId: { $in: classIds } }).sort({ isPinned: -1, createdAt: -1, id: -1 }).lean());
}

async function findById(id, actor) {
  validateId(id);
  const item = await Announcement.findOne({ id }).lean();
  if (!item) throw new AppError(404, 'Không tìm thấy thông báo');
  await requireReadAccess(item.classId, actor);
  return (await hydrate([item]))[0];
}

async function create(data, actor) {
  const values = validateAnnouncement(data, { creating: true });
  const classRecord = await requireClassAccess(values.classId, actor);
  if (!await Teacher.exists({ id: classRecord.teacherId })) throw new AppError(404, 'Không tìm thấy giáo viên của lớp');
  const id = await ids.getNextId('announcements');
  return serializeAnnouncement(await Announcement.create({ ...values, teacherId: classRecord.teacherId, id }));
}

async function update(id, data, actor) {
  validateId(id);
  const item = await Announcement.findOne({ id });
  if (!item) throw new AppError(404, 'Không tìm thấy thông báo');
  await requireClassAccess(item.classId, actor);
  Object.assign(item, validateAnnouncement(data));
  return serializeAnnouncement(await item.save());
}

async function remove(id, actor) {
  validateId(id);
  const item = await Announcement.findOne({ id });
  if (!item) throw new AppError(404, 'Không tìm thấy thông báo');
  await requireClassAccess(item.classId, actor);
  await item.deleteOne();
}

module.exports = { findByClass, findMine, findById, create, update, remove };
