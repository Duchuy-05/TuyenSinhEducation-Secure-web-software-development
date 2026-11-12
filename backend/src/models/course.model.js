const mongoose = require('mongoose');

const optionalInteger = value => value == null || Number.isSafeInteger(value);
const optionalId = { type: Number, min: 1, validate: optionalInteger };
const money = { type: Number, min: 0, validate: optionalInteger };

const schema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true, min: 1, validate: Number.isSafeInteger },
  courseGroupId: String,
  teacherId: optionalId,
  userId: optionalId,
  category: String,
  title: { type: String, required: true },
  shortDesc: String,
  target: String,
  imageUrl: String,
  duration: String,
  sessionCount: { type: Number, min: 0, validate: optionalInteger },
  frequency: String,
  lessonDuration: String,
  classSize: String,
  format: { type: String, enum: ['online', 'offline', 'hybrid'], default: 'online' },
  price: { ...money, default: 0 },
  discountPrice: money,
  status: { type: String, enum: ['draft', 'published', 'archived'], default: 'draft' },
  courseData: mongoose.Schema.Types.Mixed,
  blocks: mongoose.Schema.Types.Mixed,
}, { collection: 'courses', timestamps: true, id: false });

module.exports = mongoose.models.Course || mongoose.model('Course', schema);
