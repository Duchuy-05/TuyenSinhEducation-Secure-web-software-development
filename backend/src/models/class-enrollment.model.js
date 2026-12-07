const mongoose = require('mongoose');

const numericId = { type: Number, required: true, min: 1, validate: Number.isSafeInteger };
const schema = new mongoose.Schema({
  id: { ...numericId, unique: true },
  classId: numericId,
  userId: numericId,
  enrolledAt: { type: Date, required: true },
  status: { type: String, enum: ['active', 'completed', 'dropped'], default: 'active' },
}, { collection: 'class_enrollments', id: false });
schema.index({ classId: 1, userId: 1 }, { unique: true });

module.exports = mongoose.models.ClassEnrollment || mongoose.model('ClassEnrollment', schema);
