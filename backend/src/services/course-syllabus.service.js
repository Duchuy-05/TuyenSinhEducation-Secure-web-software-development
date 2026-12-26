const sanitizeHtml = require('sanitize-html');
const Course = require('../models/course.model');
const Syllabus = require('../models/course-syllabus.model');
const ids = require('./id.service');
const { requireCourseAccess } = require('./course.service');
const { AppError } = require('../utils/app-error');
const mongoose = require('mongoose');
const { serializeSyllabus } = require('../serializers/learning.serializer');

async function requireCourse(courseId, actor) {
  const course = typeof courseId === 'string'
    ? await Course.findOne({ courseGroupId: courseId }).sort({ updatedAt: -1, id: -1 })
    : await Course.findOne({ id: courseId });
  if (!course) throw new AppError(404, 'Không tìm thấy khóa học');
  await requireCourseAccess(course, actor);
  return course;
}

// Tên chương là văn bản thường: bỏ thẻ HTML nhưng giữ nguyên ký tự &, <, > (ví dụ "C & C++").
function plainTitle(value) {
  if (typeof value !== 'string') return value;
  return sanitizeHtml(value).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
}

function sanitizeDescription(value) {
  if (value == null) return value;
  if (typeof value === 'string') return sanitizeHtml(value);
  if (Array.isArray(value)) return JSON.stringify(value.map(sanitizeJson));
  if (typeof value === 'object') return JSON.stringify(sanitizeJson(value));
  throw new AppError(400, 'Mô tả không hợp lệ');
}

function sanitizeJson(value) {
  if (typeof value === 'string') return sanitizeHtml(value);
  if (Array.isArray(value)) return value.map(sanitizeJson);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, sanitizeJson(item)]));
  return value;
}

async function create(data, actor) {
  await requireCourse(data.courseId, actor);
  const id = await ids.getNextId('course_syllabuses');
  return Syllabus.create({ id, courseId: data.courseId, orderIndex: data.orderIndex, title: plainTitle(data.title), description: sanitizeDescription(data.description) });
}

async function update(id, data, actor) {
  const syllabus = await Syllabus.findOne({ id });
  if (!syllabus) throw new AppError(404, 'Không tìm thấy giáo trình');
  await requireCourse(syllabus.courseId, actor);
  if (data.title !== undefined) syllabus.title = plainTitle(data.title);
  if (data.orderIndex !== undefined) syllabus.orderIndex = data.orderIndex;
  if (data.description !== undefined) syllabus.description = sanitizeDescription(data.description);
  return syllabus.save();
}

async function remove(id, actor) {
  const syllabus = await Syllabus.findOne({ id });
  if (!syllabus) throw new AppError(404, 'Không tìm thấy giáo trình');
  await requireCourse(syllabus.courseId, actor);
  await syllabus.deleteOne();
  return syllabus;
}

async function writeBulk(courseId, items, actor, replace) {
  if (!Array.isArray(items) || items.length > 200 || items.some(item => !item || typeof item !== 'object' || Array.isArray(item))) {
    throw new AppError(400, 'Danh sách giáo trình không hợp lệ');
  }
  const course = await requireCourse(courseId, actor);
  courseId = course.id;
  const session = await mongoose.startSession();
  let created = [];
  try {
    await session.withTransaction(async () => {
      if (replace) await Syllabus.deleteMany({ courseId }, { session });
      const records = [];
      for (const [index, item] of items.entries()) {
        records.push({
          id: await ids.getNextId('course_syllabuses', { session }), courseId,
          orderIndex: item.orderIndex === undefined ? index + 1 : item.orderIndex,
          title: plainTitle(item.title),
          description: sanitizeDescription(item.description),
        });
      }
      created = records.length ? await Syllabus.insertMany(records, { session }) : [];
    });
  } finally { await session.endSession(); }
  return created;
}

async function createBulk(courseId, items, actor) { return writeBulk(courseId, items, actor, false); }
async function replaceAll(courseId, items, actor) { await writeBulk(courseId, items, actor, true); return true; }

async function hydrate(items) {
  const courses = await Course.find({ id: { $in: items.map(item => item.courseId) } }).lean();
  const byId = new Map(courses.map(course => [course.id, course]));
  return items.map(item => serializeSyllabus({ ...item, course: byId.get(item.courseId) || null }));
}

async function findAll() {
  return hydrate(await Syllabus.find({}).sort({ orderIndex: 1, id: 1 }).lean());
}
async function findById(id) {
  const item = await Syllabus.findOne({ id }).lean();
  if (!item) return null;
  const [result] = await hydrate([item]);
  return result;
}
async function findByCourse(courseId) {
  if (typeof courseId === 'string') {
    const course = await Course.findOne({ courseGroupId: courseId, status: 'published' }).sort({ createdAt: -1, id: -1 }).lean();
    if (!course) return [];
    courseId = course.id;
  }
  return hydrate(await Syllabus.find({ courseId }).sort({ orderIndex: 1, id: 1 }).lean());
}

module.exports = { create, update, remove, createBulk, replaceAll, findAll, findById, findByCourse };
