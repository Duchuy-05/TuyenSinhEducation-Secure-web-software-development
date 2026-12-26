const { parseNumericId } = require('./id.validator');
const { AppError } = require('../utils/app-error');
const { assertSafeInput } = require('../security/inputValidation');

function requireObject(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AppError(400, 'Dữ liệu không hợp lệ');
}

function validateEnrollmentCreate(input) {
  requireObject(input);
  return { classId: parseNumericId(input.classId), userId: parseNumericId(input.userId) };
}

function validateEnrollmentBulk(input) {
  requireObject(input);
  if (!Array.isArray(input.userIds) || input.userIds.length < 1 || input.userIds.length > 100) {
    throw new AppError(400, 'Danh sách học viên không hợp lệ');
  }
  return { classId: parseNumericId(input.classId), userIds: input.userIds.map(parseNumericId) };
}

function validateEnrollmentStatus(input) {
  requireObject(input);
  if (!['active', 'completed', 'dropped'].includes(input.status)) throw new AppError(400, 'Trạng thái không hợp lệ');
  return { status: input.status };
}

function validateClassUpdate(input) {
  requireObject(input);
  const result = {};
  if (input.className !== undefined) {
    if (typeof input.className !== 'string' || !input.className.trim() || input.className.length > 255) throw new AppError(400, 'Tên lớp không hợp lệ');
    result.className = input.className.trim();
  }
  for (const field of ['startDate', 'endDate']) {
    if (input[field] === undefined) continue;
    if (field === 'endDate' && input[field] === null) { result[field] = null; continue; }
    if (typeof input[field] !== 'string' || !input[field].trim()) throw new AppError(400, 'Ngày không hợp lệ');
    const date = new Date(input[field]);
    if (Number.isNaN(date.getTime())) throw new AppError(400, 'Ngày không hợp lệ');
    result[field] = date;
  }
  if (input.maxStudents !== undefined) result.maxStudents = parseNumericId(input.maxStudents);
  if (input.status !== undefined) {
    if (!['upcoming', 'ongoing', 'completed'].includes(input.status)) throw new AppError(400, 'Trạng thái không hợp lệ');
    result.status = input.status;
  }
  return result;
}

function validateClassCreate(input) {
  const result = validateClassUpdate(input);
  result.courseId = parseNumericId(input.courseId);
  if (input.teacherId !== undefined) result.teacherId = parseNumericId(input.teacherId);
  if (!result.className || !result.startDate) throw new AppError(400, 'Thiếu thông tin lớp học');
  if (result.endDate && result.endDate < result.startDate) throw new AppError(400, 'Ngày kết thúc không hợp lệ');
  return result;
}

function validateScheduleUpdate(input) {
  requireObject(input);
  const result = {};
  if (input.sessionTitle !== undefined) {
    if (typeof input.sessionTitle !== 'string' || !input.sessionTitle.trim() || input.sessionTitle.length > 255) throw new AppError(400, 'Tên buổi học không hợp lệ');
    result.sessionTitle = input.sessionTitle.trim();
  }
  if (input.sessionNumber !== undefined) result.sessionNumber = parseNumericId(input.sessionNumber);
  for (const field of ['startTime', 'endTime']) {
    if (input[field] === undefined) continue;
    if (typeof input[field] !== 'string' || !input[field].trim()) throw new AppError(400, 'Thời gian không hợp lệ');
    const date = new Date(input[field]);
    if (Number.isNaN(date.getTime())) throw new AppError(400, 'Thời gian không hợp lệ');
    result[field] = date;
  }
  if (result.startTime && result.endTime && result.endTime < result.startTime) throw new AppError(400, 'Thời gian kết thúc không hợp lệ');
  if (input.location !== undefined) {
    if (input.location !== null && (typeof input.location !== 'string' || input.location.length > 255)) throw new AppError(400, 'Địa điểm không hợp lệ');
    result.location = input.location === null ? null : input.location.trim();
  }
  return result;
}

function validateScheduleCreate(input) {
  const result = validateScheduleUpdate(input);
  result.classId = parseNumericId(input.classId);
  if (!result.sessionTitle || !result.sessionNumber || !result.startTime || !result.endTime) throw new AppError(400, 'Thiếu thông tin buổi học');
  return result;
}

function validateScheduleBulk(input) {
  requireObject(input);
  if (!Array.isArray(input.sessions) || !input.sessions.length || input.sessions.length > 100) throw new AppError(400, 'Danh sách buổi học không hợp lệ');
  const classId = parseNumericId(input.classId);
  const sessions = input.sessions.map((item, index) => validateScheduleCreate({ ...item, classId, sessionNumber: index + 1 }));
  return { classId, sessions };
}

function validateCourseUpdate(input) {
  requireObject(input);
  assertSafeInput(input);
  const result = {};
  const lengths = { title: 255, category: 255, shortDesc: 10000, target: 10000, imageUrl: 2048, duration: 255, frequency: 255, lessonDuration: 255, classSize: 255 };
  for (const [field, max] of Object.entries(lengths)) {
    if (input[field] === undefined) continue;
    if (input[field] === null && field !== 'title') { result[field] = null; continue; }
    if (typeof input[field] !== 'string' || input[field].length > max || (field === 'title' && !input[field].trim())) throw new AppError(400, `Trường ${field} không hợp lệ`);
    result[field] = input[field].trim();
  }
  for (const field of ['price', 'discountPrice', 'sessionCount']) {
    if (input[field] === undefined) continue;
    if (input[field] === null && field !== 'price') { result[field] = null; continue; }
    if (!Number.isSafeInteger(input[field]) || input[field] < 0) throw new AppError(400, `Trường ${field} không hợp lệ`);
    result[field] = input[field];
  }
  if (input.format !== undefined) {
    if (!['online', 'offline', 'hybrid'].includes(input.format)) throw new AppError(400, 'Hình thức học không hợp lệ');
    result.format = input.format;
  }
  for (const field of ['courseData', 'blocks']) {
    if (input[field] === undefined) continue;
    if (input[field] !== null && typeof input[field] !== 'object') throw new AppError(400, `Trường ${field} không hợp lệ`);
    result[field] = input[field];
  }
  return result;
}

function validateCourseCreate(input) {
  const result = validateCourseUpdate(input);
  if (!result.title) throw new AppError(400, 'Thiếu tên khóa học');
  if (input.teacherId !== undefined && input.teacherId !== null) result.teacherId = parseNumericId(input.teacherId);
  return result;
}

// Chỉ dùng cho route admin: cho phép admin chọn trạng thái draft/published. Route giáo viên vẫn bỏ qua status.
function withAdminStatus(validate) {
  return input => {
    const result = validate(input);
    if (input.status !== undefined) {
      if (!['draft', 'published'].includes(input.status)) throw new AppError(400, 'Trạng thái không hợp lệ');
      result.status = input.status;
    }
    return result;
  };
}
const validateAdminCourseUpdate = withAdminStatus(validateCourseUpdate);
const validateAdminCourseCreate = withAdminStatus(validateCourseCreate);

function validateQuizAnswer(input) {
  requireObject(input);
  if (typeof input.blockId !== 'string' || !input.blockId || input.blockId.length > 255) throw new AppError(400, 'Câu hỏi không hợp lệ');
  if (!Number.isSafeInteger(input.answer) || input.answer < 0) throw new AppError(400, 'Câu trả lời không hợp lệ');
  return { blockId: input.blockId, answer: input.answer };
}

function validateSyllabusUpdate(input) {
  requireObject(input);
  assertSafeInput(input);
  const result = {};
  if (input.title !== undefined) {
    if (typeof input.title !== 'string' || !input.title.trim() || input.title.length > 255) throw new AppError(400, 'Tiêu đề không hợp lệ');
    result.title = input.title.trim();
  }
  if (input.orderIndex !== undefined) {
    if (!Number.isSafeInteger(input.orderIndex) || input.orderIndex < 0) throw new AppError(400, 'Thứ tự không hợp lệ');
    result.orderIndex = input.orderIndex;
  }
  if (input.description !== undefined) {
    if (input.description !== null && typeof input.description !== 'string' && typeof input.description !== 'object') throw new AppError(400, 'Mô tả không hợp lệ');
    if (typeof input.description === 'string' && input.description.length > 100000) throw new AppError(400, 'Mô tả quá dài');
    result.description = input.description;
  }
  return result;
}

function validateSyllabusCreate(input) {
  const result = validateSyllabusUpdate(input);
  if (!result.title) throw new AppError(400, 'Thiếu tiêu đề giáo trình');
  result.courseId = parseNumericId(input.courseId);
  return result;
}

function validateSyllabusBulk(input) {
  requireObject(input);
  if (!Array.isArray(input.syllabus) || input.syllabus.length > 200) throw new AppError(400, 'Danh sách giáo trình không hợp lệ');
  return { syllabus: input.syllabus.map(item => {
    const result = validateSyllabusUpdate(item);
    if (!result.title) throw new AppError(400, 'Thiếu tiêu đề giáo trình');
    return result;
  }) };
}

module.exports = { validateQuizAnswer, validateEnrollmentCreate, validateEnrollmentBulk, validateEnrollmentStatus, validateClassUpdate, validateClassCreate, validateScheduleUpdate, validateScheduleCreate, validateScheduleBulk, validateCourseUpdate, validateCourseCreate, validateAdminCourseUpdate, validateAdminCourseCreate, validateSyllabusUpdate, validateSyllabusCreate, validateSyllabusBulk };
