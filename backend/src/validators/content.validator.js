const { AppError } = require('../utils/app-error');

function validateFields(input, fields) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new AppError(400, 'Dữ liệu không hợp lệ');
  const result = {};
  for (const [name, limit] of Object.entries(fields)) {
    if (input[name] === undefined) continue;
    if (typeof input[name] !== 'string' || input[name].length > limit) throw new AppError(400, `Trường ${name} không hợp lệ`);
    result[name] = input[name].trim();
  }
  return result;
}

function validatePost(input, { creating = false } = {}) {
  const result = validateFields(input, { title: 255, slug: 255, shortDesc: 5000, content: 500000, status: 20, authorName: 255, thumbnailUrl: 2048 });
  if ((creating || result.title !== undefined) && !result.title) throw new AppError(400, 'Tiêu đề không hợp lệ');
  if (creating && !result.content) throw new AppError(400, 'Nội dung không hợp lệ');
  if (result.status !== undefined && !['draft', 'published'].includes(result.status)) throw new AppError(400, 'Trạng thái không hợp lệ');
  return result;
}

function validateAnnouncement(input, { creating = false } = {}) {
  const result = validateFields(input, { title: 255, content: 500000, type: 20 });
  if ((creating || result.title !== undefined) && !result.title) throw new AppError(400, 'Tiêu đề không hợp lệ');
  if (creating && !result.content) throw new AppError(400, 'Nội dung không hợp lệ');
  if (result.type !== undefined && !['general', 'urgent', 'homework'].includes(result.type)) throw new AppError(400, 'Loại thông báo không hợp lệ');
  if (creating) {
    if (!Number.isSafeInteger(input.classId) || input.classId <= 0) throw new AppError(400, 'Mã lớp không hợp lệ');
    result.classId = input.classId;
  }
  if (input.isPinned !== undefined) {
    if (typeof input.isPinned !== 'boolean') throw new AppError(400, 'Trạng thái ghim không hợp lệ');
    result.isPinned = input.isPinned;
  }
  return result;
}

module.exports = { validatePost, validateAnnouncement };
