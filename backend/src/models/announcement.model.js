const mongoose = require('mongoose');

const requiredId = { type: Number, required: true, min: 1, validate: Number.isSafeInteger };
const announcementSchema = new mongoose.Schema({
  id: { ...requiredId, unique: true },
  classId: requiredId,
  teacherId: requiredId,
  title: { type: String, required: true, trim: true },
  content: { type: String, required: true },
  type: { type: String, enum: ['general', 'urgent', 'homework'], default: 'general' },
  isPinned: { type: Boolean, default: false },
}, { collection: 'announcements', timestamps: true, id: false });
announcementSchema.index({ classId: 1, isPinned: -1, createdAt: -1, id: -1 });
module.exports = mongoose.models.Announcement || mongoose.model('Announcement', announcementSchema);
