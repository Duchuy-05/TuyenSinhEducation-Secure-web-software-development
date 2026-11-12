const Schedule = require('../models/schedule.model');
const Class = require('../models/class.model');
const Course = require('../models/course.model');
const Enrollment = require('../models/class-enrollment.model');
const { serializeSchedule } = require('../serializers/learning.serializer');
const ids = require('./id.service');
const { requireClassAccess } = require('./class-enrollment.service');
const { AppError } = require('../utils/app-error');
const mongoose = require('mongoose');

const WRITE_FIELDS = ['sessionTitle', 'sessionNumber', 'startTime', 'endTime', 'location'];
function selectFields(data) {
  return Object.fromEntries(WRITE_FIELDS.filter(field => data[field] !== undefined).map(field => [field, data[field]]));
}

async function create(data, actor) {
  await requireClassAccess(data.classId, actor);
  const id = await ids.getNextId('schedules');
  return Schedule.create({ ...selectFields(data), id, classId: data.classId, status: 'upcoming' });
}

async function update(id, data, actor) {
  const schedule = await Schedule.findOne({ id });
  if (!schedule) throw new AppError(404, 'Không tìm thấy buổi học');
  await requireClassAccess(schedule.classId, actor);
  const start = data.startTime === undefined ? schedule.startTime : data.startTime;
  const end = data.endTime === undefined ? schedule.endTime : data.endTime;
  if (start && end && new Date(end) < new Date(start)) throw new AppError(400, 'Thời gian kết thúc không hợp lệ');
  Object.assign(schedule, selectFields(data));
  return schedule.save();
}

async function remove(id, actor) {
  const schedule = await Schedule.findOne({ id });
  if (!schedule) throw new AppError(404, 'Không tìm thấy buổi học');
  await requireClassAccess(schedule.classId, actor);
  await schedule.deleteOne();
  return schedule;
}

async function findUpcomingForUser(actor) {
  if (!actor || !Number.isSafeInteger(actor.id) || actor.id < 1) throw new AppError(401, 'Vui lòng đăng nhập');
  const enrollments = await Enrollment.find({ userId: actor.id, status: 'active' }).select('classId').lean();
  const classIds = [...new Set(enrollments.map(item => item.classId))];
  if (!classIds.length) return [];
  const schedules = await Schedule.find({ classId: { $in: classIds }, startTime: { $gte: new Date() } }).sort({ startTime: 1, id: 1 }).lean();
  const classes = await Class.find({ id: { $in: classIds } }).lean();
  const courses = await Course.find({ id: { $in: classes.map(item => item.courseId) } }).lean();
  const coursesById = new Map(courses.map(course => [course.id, course]));
  const classesById = new Map(classes.map(item => [item.id, { ...item, course: coursesById.get(item.courseId) || null }]));
  return schedules.map(schedule => serializeSchedule({ ...schedule, class: classesById.get(schedule.classId) || null }));
}

async function requireReadAccess(classId, actor) {
  if (!actor || !Number.isSafeInteger(actor.id) || actor.id < 1) throw new AppError(401, 'Vui lòng đăng nhập');
  if (actor.role === 'student') {
    if (!await Enrollment.exists({ classId, userId: actor.id, status: 'active' })) throw new AppError(403, 'Không có quyền xem lịch học');
    return;
  }
  await requireClassAccess(classId, actor);
}

async function findByClass(classId, actor) {
  await requireReadAccess(classId, actor);
  const schedules = await Schedule.find({ classId }).sort({ sessionNumber: 1, id: 1 }).lean();
  return schedules.map(serializeSchedule);
}

async function findById(id, actor) {
  const schedule = await Schedule.findOne({ id }).lean();
  if (!schedule) return null;
  await requireReadAccess(schedule.classId, actor);
  const classRecord = await Class.findOne({ id: schedule.classId }).lean();
  return serializeSchedule({ ...schedule, class: classRecord });
}

async function bulkCreate(classId, sessions, actor) {
  if (!Array.isArray(sessions) || sessions.length < 1 || sessions.length > 100 ||
      sessions.some(item => !item || typeof item !== 'object' || Array.isArray(item))) {
    throw new AppError(400, 'Danh sách buổi học không hợp lệ');
  }
  await requireClassAccess(classId, actor);
  const session = await mongoose.startSession();
  let created;
  try {
    await session.withTransaction(async () => {
      const records = [];
      for (const [index, item] of sessions.entries()) {
        records.push({ ...selectFields(item), id: await ids.getNextId('schedules', { session }), classId, sessionNumber: index + 1, status: 'upcoming' });
      }
      created = await Schedule.insertMany(records, { session });
    });
  } finally { await session.endSession(); }
  return created;
}

module.exports = { create, update, remove, bulkCreate, findUpcomingForUser, findByClass, findById };
