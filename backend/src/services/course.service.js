const Course = require('../models/course.model');
const Teacher = require('../models/teacher.model');
const Syllabus = require('../models/course-syllabus.model');
const LearningClass = require('../models/class.model');
const Registration = require('../models/registration.model');
const Payment = require('../models/payment.model');
const mongoose = require('mongoose');
const sanitizeHtml = require('sanitize-html');
const { randomUUID } = require('node:crypto');
const ids = require('./id.service');
const { AppError } = require('../utils/app-error');
const { serialize } = require('../serializers');
const { getPayOS: createPayOS } = require('../config/payos.config');
const { cancelPendingPayment } = require('./payment-cancel.service');
const { findPublishedVersion, getVersionIds } = require('./course-version.service');
const { serializeCourse } = require('../serializers/learning.serializer');
const { parsePagination } = require('../security/inputValidation');

const WRITABLE_FIELDS = ['category', 'title', 'shortDesc', 'target', 'imageUrl', 'duration', 'sessionCount', 'frequency', 'lessonDuration', 'classSize', 'format', 'price', 'discountPrice', 'courseData', 'blocks'];

function pickFields(input) {
  return Object.fromEntries(WRITABLE_FIELDS.filter(field => input[field] !== undefined).map(field => [field, input[field]]));
}

async function requireCourseAccess(course, actor) {
  if (!actor || !['admin', 'teacher'].includes(actor.role)) throw new AppError(403, 'Không có quyền quản lý khóa học');
  if (actor.role === 'admin') return;
  const teacher = await Teacher.findOne({ userId: actor.id });
  if (!teacher || teacher.id !== course.teacherId) throw new AppError(403, 'Không có quyền quản lý khóa học');
}

async function create(data, actor) {
  if (!actor || !['admin', 'teacher'].includes(actor.role)) throw new AppError(403, 'Không có quyền tạo khóa học');
  let teacherId = data.teacherId;
  if (actor.role === 'teacher') {
    const teacher = await Teacher.findOne({ userId: actor.id });
    if (!teacher) throw new AppError(403, 'Không tìm thấy hồ sơ giáo viên');
    teacherId = teacher.id;
  } else if (teacherId != null && !await Teacher.exists({ id: teacherId })) {
    throw new AppError(404, 'Không tìm thấy giáo viên');
  }
  const id = await ids.getNextId('courses');
  // Admin được chọn trạng thái ngay khi tạo; giáo viên luôn bắt đầu bằng bản nháp (phải qua publishDraft).
  const status = actor.role === 'admin' && data.status === 'published' ? 'published' : 'draft';
  return Course.create({ ...pickFields(data), id, teacherId, courseGroupId: randomUUID(), status });
}

async function update(id, data, actor) {
  const course = await Course.findOne({ id });
  if (!course) throw new AppError(404, 'Không tìm thấy khóa học');
  await requireCourseAccess(course, actor);
  Object.assign(course, pickFields(data));
  if (actor.role === 'admin' && ['draft', 'published'].includes(data.status)) course.status = data.status;
  return course.save();
}

// Xóa mọi phiên bản của một khóa học. Quy tắc (xét trên tất cả phiên bản):
// - Chặn (409) nếu còn lớp học liên kết.
// - Chặn (409) nếu đã có thanh toán thành công (status 'paid'): tiền đã nhận, không được xóa mất dữ liệu.
// - Giáo trình (syllabus) là nội dung thuộc khóa học nên bị xóa theo.
// - Đăng ký (registration) được giữ lại nhưng bỏ liên kết courseId.
// - Link thanh toán đang chờ được hủy trên PayOS trước, để không ai trả tiền cho khóa học đã xóa.
async function assertRemovable(linked, options) {
  if (await LearningClass.exists(linked, options)) {
    throw new AppError(409, 'Không thể xóa khóa học đang có lớp học');
  }
  if (await Payment.exists({ ...linked, status: 'paid' }, options)) {
    throw new AppError(409, 'Không thể xóa khóa học đã có giao dịch thanh toán');
  }
}

async function removeVersions(versionIds, { getPayOS = createPayOS } = {}) {
  const linked = { courseId: { $in: versionIds } };
  const busy = () => new AppError(409, 'Có học viên đang thanh toán khóa học này, chưa thể xóa. Vui lòng thử lại sau');
  await assertRemovable(linked);
  const pending = await Payment.find({ ...linked, status: 'pending' });
  for (const payment of pending) {
    if (!await cancelPendingPayment(payment, getPayOS(), 'Khóa học đã bị xóa')) throw busy();
  }
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      // Kiểm tra lại trong transaction: có thể vừa phát sinh lớp học hoặc đơn mới.
      await assertRemovable(linked, { session });
      if (await Payment.exists({ ...linked, status: 'pending' }, { session })) throw busy();
      await Syllabus.deleteMany(linked, { session });
      await Registration.updateMany(linked, { $unset: { courseId: '' } }, { session });
      await Course.deleteMany({ id: { $in: versionIds } }, { session });
    });
  } finally { await session.endSession(); }
}

// Admin xóa khóa học: xóa cả nhóm phiên bản, không để sót bản cũ ở trang giảng viên.
async function remove(id, actor, options) {
  if (!actor || actor.role !== 'admin') throw new AppError(403, 'Không có quyền xóa khóa học');
  const course = await Course.findOne({ id });
  if (!course) throw new AppError(404, 'Không tìm thấy khóa học');
  await removeVersions(await getVersionIds(course), options);
}

// Giảng viên xóa khóa học của chính mình, cùng quy tắc với admin.
async function removeDraftGroup(courseGroupId, actor, options) {
  const teacherId = await teacherForDraft(actor);
  const versionIds = await Course.distinct('id', { courseGroupId, teacherId });
  if (!versionIds.length) throw new AppError(404, 'Không tìm thấy khóa học hoặc bạn không có quyền');
  await removeVersions(versionIds, options);
}

async function teacherForDraft(actor) {
  if (actor?.role !== 'teacher') throw new AppError(403, 'Không có quyền quản lý bản nháp');
  const teacher = await Teacher.findOne({ userId: actor.id });
  if (!teacher) throw new AppError(403, 'Không tìm thấy hồ sơ giáo viên');
  return teacher.id;
}

async function createDraft(title, actor) {
  return create({ title, courseData: [], blocks: {}, price: 0 }, actor);
}

async function getDraft(courseGroupId, actor) {
  const teacherId = await teacherForDraft(actor);
  const filter = { courseGroupId, teacherId };
  const draft = await Course.findOne({ ...filter, status: 'draft' }).sort({ createdAt: -1, id: -1 });
  if (draft) return draft;
  const published = await Course.findOne({ ...filter, status: 'published' }).sort({ createdAt: -1, id: -1 });
  if (!published) throw new AppError(404, 'Không tìm thấy khóa học hoặc bạn không có quyền');
  return published;
}

async function updateDraft(courseGroupId, data, actor) {
  const teacherId = await teacherForDraft(actor);
  const session = await mongoose.startSession();
  let saved;
  try {
    await session.withTransaction(async () => {
      const filter = { courseGroupId, teacherId };
      let draft = await Course.findOne({ ...filter, status: 'draft' }).sort({ createdAt: -1, id: -1 }).session(session);
      if (!draft) {
        const published = await Course.findOne({ ...filter, status: 'published' }).sort({ createdAt: -1, id: -1 }).session(session);
        if (!published) throw new AppError(404, 'Không tìm thấy khóa học hoặc bạn không có quyền');
        const id = await ids.getNextId('courses', { session });
        draft = new Course({ ...pickFields(published), id, courseGroupId, teacherId, userId: published.userId, status: 'draft' });
      }
      Object.assign(draft, pickFields(data));
      saved = await draft.save({ session });
    });
  } finally { await session.endSession(); }
  return saved;
}

function sanitizeJson(value) {
  if (typeof value === 'string') return sanitizeHtml(value);
  if (Array.isArray(value)) return value.map(sanitizeJson);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, sanitizeJson(item)]));
  return value;
}

async function publishDraft(courseGroupId, actor) {
  const teacherId = await teacherForDraft(actor);
  const session = await mongoose.startSession();
  let published;
  try {
    await session.withTransaction(async () => {
      const draft = await Course.findOne({ courseGroupId, teacherId, status: 'draft' }).sort({ createdAt: -1, id: -1 }).session(session);
      if (!draft) throw new AppError(404, 'Không tìm thấy bản nháp');
      // Lưu trữ mọi phiên bản khác, kể cả bản nháp cũ còn sót, để bản cũ không bị mở hoặc đăng lại nhầm.
      await Course.updateMany(
        { courseGroupId, teacherId, status: { $in: ['draft', 'published'] }, id: { $ne: draft.id } },
        { $set: { status: 'archived' } },
        { session },
      );
      draft.status = 'published';
      published = await draft.save({ session });
      if (Array.isArray(draft.courseData) && draft.courseData.length) {
        await Syllabus.deleteMany({ courseId: draft.id }, { session });
        const items = [];
        for (const [index, unit] of draft.courseData.entries()) {
          if (!unit || typeof unit !== 'object' || Array.isArray(unit)) throw new AppError(400, 'Chương học không hợp lệ');
          items.push({
            id: await ids.getNextId('course_syllabuses', { session }),
            courseId: draft.id,
            orderIndex: index + 1,
            title: sanitizeHtml(typeof unit.title === 'string' && unit.title ? unit.title : `Chương ${index + 1}`),
            description: JSON.stringify(sanitizeJson(unit.items || unit.lessons || [])),
          });
        }
        await Syllabus.insertMany(items, { session });
      }
    });
  } finally { await session.endSession(); }
  return published;
}

// Gỡ khóa học: chỉ phiên bản mới nhất thành bản nháp, các bản đang hiển thị khác được lưu trữ.
async function unpublish(courseGroupId, actor) {
  const teacherId = await teacherForDraft(actor);
  const filter = { courseGroupId, teacherId };
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const latest = await Course.findOne({ ...filter, status: { $in: ['draft', 'published'] } }).sort({ createdAt: -1, id: -1 }).session(session);
      if (!latest) throw new AppError(404, 'Không tìm thấy khóa học hoặc bạn không có quyền');
      // Không đổi updatedAt của bản lưu trữ: danh sách của giảng viên hiện bản có updatedAt mới nhất.
      await Course.updateMany(
        { ...filter, status: 'published', id: { $ne: latest.id } },
        { $set: { status: 'archived' } },
        { session, timestamps: false },
      );
      latest.status = 'draft';
      await latest.save({ session });
    });
  } finally { await session.endSession(); }
  return { courseGroupId, status: 'draft' };
}

// Một khóa học có nhiều phiên bản chung courseGroupId: chỉ giữ bản ghi đầu tiên (theo $sort phía trước) của mỗi nhóm.
// Dữ liệu cũ không có courseGroupId thì mỗi bản ghi là một khóa học riêng.
const GROUP_KEY = { group: { $ifNull: ['$courseGroupId', null] }, id: { $cond: [{ $eq: [{ $ifNull: ['$courseGroupId', null] }, null] }, '$id', null] } };
const FIRST_PER_GROUP = [
  { $group: { _id: GROUP_KEY, course: { $first: '$$ROOT' } } },
  { $replaceRoot: { newRoot: '$course' } },
];

function publishedPipeline() {
  return [
    { $match: { status: 'published' } },
    { $sort: { createdAt: -1, id: -1 } },
    ...FIRST_PER_GROUP,
    { $sort: { createdAt: -1, id: -1 } },
  ];
}

async function loadTeachers(courses) {
  const teacherIds = [...new Set(courses.map(course => course.teacherId).filter(Number.isSafeInteger))];
  const teachers = await Teacher.find({ id: { $in: teacherIds } }).lean();
  return new Map(teachers.map(teacher => [teacher.id, teacher]));
}

async function findPublished() {
  const courses = await Course.aggregate(publishedPipeline());
  const byId = await loadTeachers(courses);
  return courses.map(course => ({
    ...serialize(course, ['id', 'courseGroupId', 'category', 'title', 'shortDesc', 'imageUrl', 'price', 'discountPrice', 'status', 'createdAt']),
    teacher: serialize(byId.get(course.teacherId) || null, ['id', 'fullName']),
  }));
}

async function findPublishedPage(pageValue, limitValue) {
  const { page, limit } = parsePagination(pageValue, limitValue);
  const [result] = await Course.aggregate([...publishedPipeline(), { $facet: {
    data: [{ $skip: (page - 1) * limit }, { $limit: limit }],
    count: [{ $count: 'total' }],
  } }]);
  const total = result.count[0]?.total || 0;
  const byId = await loadTeachers(result.data);
  return {
    data: result.data.map(course => serializeCourse({ ...course, teacher: byId.get(course.teacherId) || null })),
    total, page, limit, totalPages: Math.ceil(total / limit),
  };
}

// Danh sách cho trang quản trị: gồm cả bản nháp do giảng viên tạo, mỗi khóa học tính một lần.
// Khóa học đang hiển thị được đại diện bằng bản published dù giảng viên đang sửa một bản nháp mới hơn.
async function findAdminPage(pageValue, limitValue, actor) {
  if (actor?.role !== 'admin') throw new AppError(403, 'Không có quyền truy cập');
  const { page, limit } = parsePagination(pageValue, limitValue);
  const [result] = await Course.aggregate([
    { $match: { status: { $in: ['published', 'draft'] } } },
    { $project: { courseData: 0, blocks: 0 } },
    { $addFields: { isDraft: { $eq: ['$status', 'draft'] } } },
    { $sort: { isDraft: 1, createdAt: -1, id: -1 } },
    ...FIRST_PER_GROUP,
    { $sort: { createdAt: -1, id: -1 } },
    { $facet: {
      data: [{ $skip: (page - 1) * limit }, { $limit: limit }],
      count: [{ $group: { _id: null, total: { $sum: 1 }, drafts: { $sum: { $cond: ['$isDraft', 1, 0] } } } }],
    } },
  ]);
  const { total = 0, drafts = 0 } = result.count[0] || {};
  const byId = await loadTeachers(result.data);
  return {
    data: result.data.map(course => serializeCourse({ ...course, teacher: byId.get(course.teacherId) || null })),
    total, publishedTotal: total - drafts, draftTotal: drafts, page, limit, totalPages: Math.ceil(total / limit),
  };
}

async function findPublishedDetail(filter) {
  const course = await Course.findOne({ ...filter, status: 'published' }).sort({ createdAt: -1, id: -1 }).lean();
  if (!course) return null;
  const [teacher, syllabus] = await Promise.all([
    course.teacherId ? Teacher.findOne({ id: course.teacherId }).lean() : null,
    Syllabus.find({ courseId: course.id }).sort({ orderIndex: 1, id: 1 }).lean(),
  ]);
  return serializeCourse({ ...course, teacher, syllabus });
}

async function findPublishedById(id) {
  const detail = await findPublishedDetail({ id });
  if (detail) return detail;
  // Link cũ trỏ tới phiên bản đã thay thế: trả về phiên bản đang xuất bản.
  const current = await findPublishedVersion(id);
  return current ? findPublishedDetail({ id: current.id }) : null;
}
async function findPublishedByGroup(courseGroupId) { return findPublishedDetail({ courseGroupId }); }

// Khóa học của giảng viên, mỗi khóa một dòng: ưu tiên bản nháp đang sửa (giống getDraft),
// kèm isPublished cho biết học viên có đang thấy khóa học hay không.
async function findMine(actor) {
  const teacherId = await teacherForDraft(actor);
  const courses = await Course.aggregate([
    { $match: { teacherId, status: { $ne: 'archived' } } },
    { $addFields: { isDraft: { $eq: ['$status', 'draft'] }, isPublished: { $eq: ['$status', 'published'] } } },
    { $sort: { isDraft: -1, createdAt: -1, id: -1 } },
    { $group: { _id: GROUP_KEY, course: { $first: '$$ROOT' }, isPublished: { $max: '$isPublished' } } },
    { $replaceRoot: { newRoot: { $mergeObjects: ['$course', { isPublished: '$isPublished' }] } } },
    { $sort: { updatedAt: -1, createdAt: -1, id: -1 } },
  ]);
  return courses.map(course => ({ ...serializeCourse(course), isPublished: Boolean(course.isPublished) }));
}

module.exports = { create, update, remove, removeDraftGroup, createDraft, getDraft, updateDraft, publishDraft, unpublish, findPublished, findPublishedPage, findAdminPage, findPublishedById, findPublishedByGroup, findMine, requireCourseAccess };
