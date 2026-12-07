const Class = require('../models/class.model');
const Enrollment = require('../models/class-enrollment.model');
const Teacher = require('../models/teacher.model');
const User = require('../models/user.model');
const Course = require('../models/course.model');
const { serializeEnrollment } = require('../serializers/learning.serializer');
const mongoose = require('mongoose');
const ids = require('./id.service');
const { AppError } = require('../utils/app-error');

async function requireClassAccess(classId, actor) {
  if (!actor || !['admin', 'teacher'].includes(actor.role)) throw new AppError(403, 'Không có quyền quản lý lớp');
  const classRecord = await Class.findOne({ id: classId });
  if (!classRecord) throw new AppError(404, 'Không tìm thấy lớp học');
  if (actor.role === 'admin') return classRecord;
  const teacher = await Teacher.findOne({ userId: actor.id });
  if (!teacher || teacher.id !== classRecord.teacherId) throw new AppError(403, 'Không có quyền quản lý lớp');
  return classRecord;
}

async function create({ classId, userId }, actor) {
  await requireClassAccess(classId, actor);
  if (!await User.exists({ id: userId })) throw new AppError(404, 'Không tìm thấy người dùng');
  const id = await ids.getNextId('class_enrollments');
  try {
    return await Enrollment.create({ id, classId, userId, enrolledAt: new Date(), status: 'active' });
  } catch (error) {
    if (error?.code === 11000 && error.keyPattern?.classId && error.keyPattern?.userId) {
      throw new AppError(409, 'Học viên đã có trong lớp');
    }
    throw error;
  }
}

async function updateStatus(id, status, actor) {
  if (!['active', 'completed', 'dropped'].includes(status)) throw new AppError(400, 'Trạng thái không hợp lệ');
  const enrollment = await Enrollment.findOne({ id });
  if (!enrollment) throw new AppError(404, 'Không tìm thấy học viên trong lớp');
  await requireClassAccess(enrollment.classId, actor);
  enrollment.status = status;
  return enrollment.save();
}

async function remove(id, actor) {
  const enrollment = await Enrollment.findOne({ id });
  if (!enrollment) throw new AppError(404, 'Không tìm thấy học viên trong lớp');
  await requireClassAccess(enrollment.classId, actor);
  await enrollment.deleteOne();
  return enrollment;
}

async function bulkCreate({ classId, userIds }, actor) {
  if (!Array.isArray(userIds) || userIds.length < 1 || userIds.length > 100 ||
      userIds.some(id => !Number.isSafeInteger(id) || id < 1)) {
    throw new AppError(400, 'Danh sách học viên không hợp lệ');
  }
  await requireClassAccess(classId, actor);
  const uniqueUserIds = [...new Set(userIds)];
  const session = await mongoose.startSession();
  let created = [];
  try {
    await session.withTransaction(async () => {
      const users = await User.find({ id: { $in: uniqueUserIds } }).select('id').session(session).lean();
      if (users.length !== uniqueUserIds.length) throw new AppError(404, 'Không tìm thấy người dùng');
      const existing = await Enrollment.find({ classId, userId: { $in: uniqueUserIds } }).select('userId').session(session).lean();
      const existingIds = new Set(existing.map(item => item.userId));
      const pending = [];
      for (const userId of uniqueUserIds) {
        if (existingIds.has(userId)) continue;
        pending.push({ id: await ids.getNextId('class_enrollments', { session }), classId, userId, enrolledAt: new Date(), status: 'active' });
      }
      created = pending.length ? await Enrollment.insertMany(pending, { session }) : [];
    });
  } catch (error) {
    if (error?.code === 11000 && error.keyPattern?.classId && error.keyPattern?.userId) throw new AppError(409, 'Học viên đã có trong lớp');
    throw error;
  } finally { await session.endSession(); }
  return created;
}

async function findByClass(classId, actor) {
  const classRecord = await requireClassAccess(classId, actor);
  const records = await Enrollment.find({ classId }).sort({ enrolledAt: -1, id: -1 }).lean();
  const users = await User.find({ id: { $in: records.map(record => record.userId) } }).lean();
  const usersById = new Map(users.map(user => [user.id, user]));
  const value = typeof classRecord.toObject === 'function' ? classRecord.toObject() : classRecord;
  return records.map(record => serializeEnrollment({ ...record, user: usersById.get(record.userId) || null, class: value }));
}

async function findForUser(actor) {
  if (!actor || !Number.isSafeInteger(actor.id) || actor.id < 1) throw new AppError(401, 'Vui lòng đăng nhập');
  const records = await Enrollment.find({ userId: actor.id }).sort({ enrolledAt: -1, id: -1 }).lean();
  const classes = await Class.find({ id: { $in: records.map(record => record.classId) } }).lean();
  const [courses, teachers] = await Promise.all([
    Course.find({ id: { $in: classes.map(item => item.courseId) } }).lean(),
    Teacher.find({ id: { $in: classes.map(item => item.teacherId) } }).lean(),
  ]);
  const coursesById = new Map(courses.map(course => [course.id, course]));
  const teachersById = new Map(teachers.map(teacher => [teacher.id, teacher]));
  const classesById = new Map(classes.map(item => [item.id, {
    ...item, course: coursesById.get(item.courseId) || null, teacher: teachersById.get(item.teacherId) || null,
  }]));
  return records.map(record => serializeEnrollment({ ...record, class: classesById.get(record.classId) || null }));
}

module.exports = { create, updateStatus, remove, bulkCreate, findByClass, findForUser, requireClassAccess };
