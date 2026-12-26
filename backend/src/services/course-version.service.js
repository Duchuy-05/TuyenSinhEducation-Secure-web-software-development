const Course = require('../models/course.model');

// Mỗi lần đăng bản sửa, khóa học có thêm một phiên bản với id mới nhưng chung courseGroupId.
// Link, đơn hàng và lớp học có thể còn giữ id cũ, nên phải quy về cùng một khóa học.

// Id của mọi phiên bản. Dữ liệu cũ không có courseGroupId thì mỗi bản ghi là một khóa học riêng.
async function getVersionIds(course) {
  return course.courseGroupId ? Course.distinct('id', { courseGroupId: course.courseGroupId }) : [course.id];
}

// Phiên bản đang xuất bản của khóa học mà id (có thể đã cũ) thuộc về.
async function findPublishedVersion(id) {
  const course = await Course.findOne({ id });
  if (!course || course.status === 'published') return course;
  if (!course.courseGroupId) return null;
  return Course.findOne({ courseGroupId: course.courseGroupId, status: 'published' }).sort({ createdAt: -1, id: -1 });
}

module.exports = { getVersionIds, findPublishedVersion };
