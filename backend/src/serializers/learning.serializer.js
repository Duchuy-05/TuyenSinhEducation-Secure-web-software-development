const { serialize } = require('./index');
const { serializeTeacher } = require('./teacher.serializer');
const { serializeUser } = require('./user.serializer');

function relation(value, serializer) {
  if (value == null) return value;
  return Array.isArray(value) ? value.map(serializer) : serializer(value);
}

// Dàn bài công khai: chỉ tên và thông tin chung của bài học, không kèm nội dung.
function outlineLessons(lessons) {
  return lessons.filter(lesson => lesson && typeof lesson === 'object')
    .map(lesson => serialize(lesson, ['id', 'title', 'isPreview', 'type', 'duration', 'orderIndex']));
}

function outlineUnits(units) {
  return units.filter(unit => unit && typeof unit === 'object').map(unit => {
    const result = serialize(unit, ['id', 'title', 'orderIndex']);
    const lessons = unit.items || unit.lessons;
    if (Array.isArray(lessons)) result.items = outlineLessons(lessons);
    return result;
  });
}

// Bản đầy đủ (nội dung bài học, đáp án quiz): chỉ dùng cho người soạn khóa học và admin.
function serializeCourseContent(course) {
  const result = serializeCourse(course);
  if (result) for (const key of ['courseData', 'blocks']) if (course[key] !== undefined) result[key] = course[key];
  return result;
}

// Bản mặc định, dùng cho mọi API khác: không có nội dung bài học.
function serializeCourse(course) {
  if (course == null) return null;
  const result = serialize(course, ['id', 'courseGroupId', 'teacherId', 'userId', 'category', 'title', 'shortDesc', 'target', 'imageUrl', 'duration', 'sessionCount', 'frequency', 'lessonDuration', 'classSize', 'format', 'price', 'discountPrice', 'status', 'createdAt', 'updatedAt']);
  if (Array.isArray(course.courseData)) result.courseData = outlineUnits(course.courseData);
  if (course.teacher !== undefined) result.teacher = serializeTeacher(course.teacher);
  if (course.syllabus !== undefined) {
    result.syllabus = relation(course.syllabus, serializeSyllabus);
    if (Array.isArray(result.syllabus) && result.syllabus.length === 0 && Array.isArray(course.courseData)) {
      result.syllabus = result.courseData.map((unit, index) => ({
        id: index + 1, orderIndex: index + 1, title: unit.title || `Chương ${index + 1}`,
        lessons: unit.items || [], items: unit.items || [],
      }));
    }
  }
  if (course.classes !== undefined) result.classes = relation(course.classes, serializeClass);
  return result;
}

function serializeClass(value) {
  if (value == null) return null;
  const result = serialize(value, ['id', 'courseId', 'teacherId', 'className', 'startDate', 'endDate', 'maxStudents', 'status']);
  if (value.course !== undefined) result.course = serializeCourse(value.course);
  if (value.teacher !== undefined) result.teacher = serializeTeacher(value.teacher);
  if (value.schedules !== undefined) result.schedules = relation(value.schedules, serializeSchedule);
  if (value.enrollments !== undefined) result.enrollments = relation(value.enrollments, serializeEnrollment);
  return result;
}

function serializeEnrollment(value) {
  if (value == null) return null;
  const result = serialize(value, ['id', 'classId', 'userId', 'enrolledAt', 'status']);
  if (value.user !== undefined) result.user = serializeUser(value.user);
  if (value.class !== undefined) result.class = serializeClass(value.class);
  return result;
}

function serializeSyllabus(value) {
  if (value == null) return null;
  const result = serialize(value, ['id', 'courseId', 'orderIndex', 'title']);
  if (value.description !== undefined) result.description = value.description;
  let lessons = [];
  if (Array.isArray(value.description)) result.description = lessons = outlineLessons(value.description);
  else if (typeof value.description === 'string' && value.description.trim().startsWith('[')) {
    try { const parsed = JSON.parse(value.description); if (Array.isArray(parsed)) { lessons = outlineLessons(parsed); result.description = JSON.stringify(lessons); } } catch { /* Mô tả cũ không phải JSON hợp lệ. */ }
  }
  if (value.course !== undefined) result.course = serializeCourse(value.course);
  return { ...result, lessons, items: lessons };
}

function serializeSchedule(value) {
  if (value == null) return null;
  const result = serialize(value, ['id', 'classId', 'sessionTitle', 'sessionNumber', 'startTime', 'endTime', 'location', 'status']);
  if (value.class !== undefined) result.class = serializeClass(value.class);
  return result;
}

module.exports = { serializeCourse, serializeCourseContent, serializeClass, serializeEnrollment, serializeSyllabus, serializeSchedule };
