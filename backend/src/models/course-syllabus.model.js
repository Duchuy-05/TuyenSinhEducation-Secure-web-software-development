const mongoose = require('mongoose');

const numericId = { type: Number, required: true, min: 1, validate: Number.isSafeInteger };
const schema = new mongoose.Schema({
  id: { ...numericId, unique: true },
  courseId: numericId,
  orderIndex: { type: Number, validate: Number.isSafeInteger, default: 0 },
  title: { type: String, required: true },
  description: String,
}, { collection: 'course_syllabuses', id: false });

module.exports = mongoose.models.CourseSyllabus || mongoose.model('CourseSyllabus', schema);
