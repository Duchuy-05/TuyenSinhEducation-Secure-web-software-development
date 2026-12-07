const mongoose = require('mongoose');

const numericId = { type: Number, required: true, min: 1, validate: Number.isSafeInteger };
const schema = new mongoose.Schema({
  id: { ...numericId, unique: true },
  courseId: numericId,
  teacherId: numericId,
  className: { type: String, required: true },
  startDate: { type: Date, required: true },
  endDate: Date,
  maxStudents: { type: Number, min: 1, validate: Number.isSafeInteger, default: 30 },
  status: { type: String, enum: ['upcoming', 'ongoing', 'completed'], default: 'upcoming' },
}, { collection: 'classes', id: false });

module.exports = mongoose.models.LearningClass || mongoose.model('LearningClass', schema);
