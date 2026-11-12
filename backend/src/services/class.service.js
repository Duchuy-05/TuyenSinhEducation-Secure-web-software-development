const Class = require('../models/class.model');
const Course = require('../models/course.model');
const Teacher = require('../models/teacher.model');
const Schedule = require('../models/schedule.model');
const Enrollment = require('../models/class-enrollment.model');
const { serializeClass } = require('../serializers/learning.serializer');
const ids = require('./id.service');
const { AppError } = require('../utils/app-error');

const CREATE_FIELDS = ['courseId', 'className', 'startDate', 'endDate', 'maxStudents', 'status'];
const UPDATE_FIELDS = ['className', 'startDate', 'endDate', 'maxStudents', 'status'];

function selectFields(input, fields) {
  return Object.fromEntries(fields.filter(field => input[field] !== undefined).map(field => [field, input[field]]));
}

async function teacherIdForActor(actor) {
  if (actor?.role !== 'teacher') throw new AppError(403, 'Không có quyền quản lý lớp');
  const teacher = await Teacher.findOne({ userId: actor.id });
  if (!teacher) throw new AppError(403, 'Không tìm thấy hồ sơ giáo viên');
  return teacher.id;
}

async function create(data, actor) {
  if (!actor || !['admin', 'teacher'].includes(actor.role)) throw new AppError(403, 'Không có quyền tạo lớp');
  if (!await Course.exists({ id: data.courseId })) throw new AppError(404, 'Không tìm thấy khóa học');
  const teacherId = actor.role === 'admin' ? data.teacherId : await teacherIdForActor(actor);
  if (!await Teacher.exists({ id: teacherId })) throw new AppError(404, 'Không tìm thấy giáo viên');
  if (actor.role === 'teacher' && !await Course.exists({ id: data.courseId, teacherId })) {
    throw new AppError(403, 'Không có quyền tạo lớp cho khóa học này');
  }
  const id = await ids.getNextId('classes');
  return Class.create({ ...selectFields(data, CREATE_FIELDS), id, teacherId });
}

async function update(id, data, actor) {
  if (!actor || !['admin', 'teacher'].includes(actor.role)) throw new AppError(403, 'Không có quyền cập nhật lớp');
  const classRecord = await Class.findOne({ id });
  if (!classRecord) throw new AppError(404, 'Không tìm thấy lớp học');
  if (actor.role === 'teacher' && classRecord.teacherId !== await teacherIdForActor(actor)) {
    throw new AppError(403, 'Không có quyền cập nhật lớp');
  }
  const start = data.startDate === undefined ? classRecord.startDate : data.startDate;
  const end = data.endDate === undefined ? classRecord.endDate : data.endDate;
  if (start && end && new Date(end) < new Date(start)) throw new AppError(400, 'Ngày kết thúc không hợp lệ');
  Object.assign(classRecord, selectFields(data, UPDATE_FIELDS));
  return classRecord.save();
}

async function hydrateClasses(classes) {
  if (!classes.length) return [];
  const classIds = classes.map(item => item.id);
  const courseIds = [...new Set(classes.map(item => item.courseId))];
  const teacherIds = [...new Set(classes.map(item => item.teacherId))];
  const [courses, teachers, schedules, enrollments] = await Promise.all([
    Course.find({ id: { $in: courseIds } }).lean(),
    Teacher.find({ id: { $in: teacherIds } }).lean(),
    Schedule.find({ classId: { $in: classIds } }).sort({ sessionNumber: 1, id: 1 }).lean(),
    Enrollment.find({ classId: { $in: classIds } }).sort({ enrolledAt: -1, id: -1 }).lean(),
  ]);
  const courseById = new Map(courses.map(course => [course.id, course]));
  const teacherById = new Map(teachers.map(teacher => [teacher.id, teacher]));
  return classes.map(item => serializeClass({
    ...item, course: courseById.get(item.courseId) || null, teacher: teacherById.get(item.teacherId) || null,
    schedules: schedules.filter(schedule => schedule.classId === item.id),
    enrollments: enrollments.filter(enrollment => enrollment.classId === item.id),
  }));
}

async function findAll() {
  return hydrateClasses(await Class.find({}).sort({ startDate: 1, id: 1 }).lean());
}

async function findById(id) {
  const record = await Class.findOne({ id }).lean();
  if (!record) return null;
  const [result] = await hydrateClasses([record]);
  return result;
}

module.exports = { create, update, findAll, findById };
