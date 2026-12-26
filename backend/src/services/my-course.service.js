const Course = require('../models/course.model');
const Teacher = require('../models/teacher.model');
const Syllabus = require('../models/course-syllabus.model');
const Payment = require('../models/payment.model');
const Registration = require('../models/registration.model');
const CourseProgress = require('../models/course-progress.model');
const { getVersionIds } = require('./course-version.service');
const { toLearnerBlocks, lessonsOf, blocksOf, quizOf } = require('./course-content.service');
const { serializeCourse, serializeSyllabus } = require('../serializers/learning.serializer');
const { AppError } = require('../utils/app-error');

// Học viên sở hữu khóa học khi đã thanh toán thành công, hoặc có đăng ký được xác nhận gắn với tài khoản.
const paidBy = userId => ({ userId, status: 'paid' });
const confirmedFor = userId => ({ userId, status: 'confirmed' });

// Phiên bản học viên được học: bản đang xuất bản, hoặc bản mới nhất nếu khóa học đã gỡ xuống.
function pickVersion(versions) {
  const newest = [...versions].sort((a, b) => (new Date(b.createdAt || 0) - new Date(a.createdAt || 0)) || b.id - a.id);
  return newest.find(version => version.status === 'published') || newest[0];
}

const courseKeyOf = course => course.courseGroupId || String(course.id);
const hasBuilderContent = course => Array.isArray(course.courseData) && course.courseData.some(Boolean);

// Chương và bài học theo đúng thứ tự học viên nhìn thấy.
// Khóa do admin tạo chỉ có giáo trình, không có nội dung soạn trong trình tạo khóa học.
function unitsOf(course, syllabus) {
  if (hasBuilderContent(course)) {
    return course.courseData.filter(Boolean).map((unit, index) => ({
      id: String(unit.id ?? index), title: unit.title || `Chương ${index + 1}`,
      lessons: lessonsOf(unit).map(lesson => ({
        id: String(lesson.id), title: lesson.title, duration: lesson.duration || '',
        blocks: toLearnerBlocks(blocksOf(course, lesson)),
      })),
    }));
  }
  return syllabus.map(serializeSyllabus).map(item => ({
    id: String(item.id), title: item.title,
    description: item.lessons.length ? '' : item.description || '',
    lessons: item.lessons.map((lesson, index) => ({ id: `${item.id}-${lesson.id ?? index}`, title: lesson.title, duration: lesson.duration || '', blocks: [] })),
  }));
}
const lessonIdsOf = units => units.flatMap(unit => unit.lessons.map(lesson => lesson.id));

async function findSyllabus(courses) {
  const ids = courses.filter(course => !hasBuilderContent(course)).map(course => course.id);
  return ids.length ? Syllabus.find({ courseId: { $in: ids } }).sort({ orderIndex: 1, id: 1 }).lean() : [];
}

// Phiên bản đang học của từng khóa học mà học viên sở hữu, chưa gồm nội dung bài học.
async function findOwnedCourses(actor) {
  const [paid, confirmed] = await Promise.all([
    Payment.distinct('courseId', paidBy(actor.id)),
    Registration.distinct('courseId', confirmedFor(actor.id)),
  ]);
  const ownedIds = [...new Set([...paid, ...confirmed])];
  if (!ownedIds.length) return [];
  const groupIds = (await Course.distinct('courseGroupId', { id: { $in: ownedIds } })).filter(Boolean);
  const versions = await Course.find({ $or: [{ id: { $in: ownedIds } }, { courseGroupId: { $in: groupIds } }] }).select('-blocks').lean();

  const byCourse = new Map();
  for (const version of versions) {
    const key = version.courseGroupId || version.id;
    byCourse.set(key, [...(byCourse.get(key) || []), version]);
  }
  return [...byCourse.values()].map(pickVersion);
}

async function findMine(actor) {
  const courses = await findOwnedCourses(actor);
  const teachers = await Teacher.find({ id: { $in: courses.map(course => course.teacherId).filter(Boolean) } }).lean();
  const teacherById = new Map(teachers.map(teacher => [teacher.id, teacher]));
  return courses.map(course => ({
    ...serializeCourse({ ...course, teacher: teacherById.get(course.teacherId) || null }),
    lessonCount: (Array.isArray(course.courseData) ? course.courseData : []).reduce((total, unit) => total + (unit ? lessonsOf(unit).length : 0), 0),
  }));
}

async function requireOwnedCourse(id, actor) {
  const requested = await Course.findOne({ id }).lean();
  if (!requested) throw new AppError(404, 'Không tìm thấy khóa học');
  const courseId = { $in: await getVersionIds(requested) };
  const isOwner = await Payment.exists({ ...paidBy(actor.id), courseId }) || await Registration.exists({ ...confirmedFor(actor.id), courseId });
  if (!isOwner) throw new AppError(403, 'Bạn chưa sở hữu khóa học này');
  return requested.courseGroupId ? pickVersion(await Course.find({ courseGroupId: requested.courseGroupId }).lean()) : requested;
}

async function findContent(id, actor) {
  const course = await requireOwnedCourse(id, actor);
  const teacher = course.teacherId ? await Teacher.findOne({ id: course.teacherId }).lean() : null;
  const { courseData, ...info } = serializeCourse({ ...course, teacher });
  const units = unitsOf(course, await findSyllabus([course]));
  const progress = await CourseProgress.findOne({ userId: actor.id, courseKey: courseKeyOf(course) }).lean();
  const completed = new Set(progress?.lessonIds);
  return { ...info, units, completedLessonIds: lessonIdsOf(units).filter(lessonId => completed.has(lessonId)) };
}

// Đánh dấu hoặc bỏ đánh dấu một bài học đã hoàn thành.
async function setLessonCompleted(id, { lessonId, completed }, actor) {
  const course = await requireOwnedCourse(id, actor);
  const lessonIds = lessonIdsOf(unitsOf(course, await findSyllabus([course])));
  if (!lessonIds.includes(lessonId)) throw new AppError(404, 'Không tìm thấy bài học');
  const filter = { userId: actor.id, courseKey: courseKeyOf(course) };
  if (completed) await CourseProgress.updateOne(filter, { $addToSet: { lessonIds: lessonId } }, { upsert: true });
  else await CourseProgress.updateOne(filter, { $pull: { lessonIds: lessonId } });
  return { lessonId, completed };
}

// Số liệu trang Tổng quan của học viên. Khóa học hoàn thành khi mọi bài học hiện có đều đã được đánh dấu.
async function findStats(actor) {
  const [courses, spent] = await Promise.all([
    findOwnedCourses(actor),
    Payment.aggregate([{ $match: paidBy(actor.id) }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
  ]);
  const [syllabus, progress] = await Promise.all([
    findSyllabus(courses),
    CourseProgress.find({ userId: actor.id, courseKey: { $in: courses.map(courseKeyOf) } }).lean(),
  ]);
  const completedByCourse = new Map(progress.map(item => [item.courseKey, new Set(item.lessonIds)]));
  const isCompleted = course => {
    const lessonIds = lessonIdsOf(unitsOf(course, syllabus.filter(item => item.courseId === course.id)));
    const completed = completedByCourse.get(courseKeyOf(course));
    return Boolean(completed) && lessonIds.length > 0 && lessonIds.every(lessonId => completed.has(lessonId));
  };
  return { purchasedCourses: courses.length, totalSpent: spent[0]?.total || 0, completedCourses: courses.filter(isCompleted).length };
}

// Chấm quiz ở server để đáp án không bị lộ trong dữ liệu trang học.
async function checkQuiz(id, { blockId, answer }, actor) {
  const course = await requireOwnedCourse(id, actor);
  const lessons = (Array.isArray(course.courseData) ? course.courseData : []).filter(Boolean).flatMap(lessonsOf);
  const block = lessons.flatMap(lesson => blocksOf(course, lesson)).find(item => item.type === 'quiz' && String(item.id) === blockId);
  if (!block) throw new AppError(404, 'Không tìm thấy câu hỏi');
  return { correct: quizOf(block).correctIndex === answer };
}

module.exports = { findMine, findStats, findContent, checkQuiz, setLessonCompleted };
