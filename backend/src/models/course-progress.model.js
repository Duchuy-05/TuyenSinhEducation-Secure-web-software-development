const mongoose = require('mongoose');

// Các bài học mà một học viên đã đánh dấu hoàn thành trong một khóa học.
// courseKey chung cho mọi phiên bản của khóa học, nên đăng bản sửa không làm mất tiến độ.
const schema = new mongoose.Schema({
  userId: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  courseKey: { type: String, required: true },
  lessonIds: { type: [String], default: [] },
}, { collection: 'course_progress', timestamps: true, id: false });

schema.index({ userId: 1, courseKey: 1 }, { unique: true });
module.exports = mongoose.models.CourseProgress || mongoose.model('CourseProgress', schema);
