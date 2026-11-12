const mongoose = require('mongoose');

const numericId = { type: Number, required: true, min: 1, validate: Number.isSafeInteger };
const schema = new mongoose.Schema({
  id: { ...numericId, unique: true },
  classId: numericId,
  sessionTitle: { type: String, required: true },
  sessionNumber: { type: Number, required: true, validate: Number.isSafeInteger },
  startTime: { type: Date, required: true },
  endTime: { type: Date, required: true },
  location: String,
  status: { type: String, enum: ['upcoming', 'ongoing', 'completed'], default: 'upcoming' },
}, { collection: 'schedules', id: false });

module.exports = mongoose.models.Schedule || mongoose.model('Schedule', schema);
