const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true, min: 1, validate: Number.isSafeInteger },
  userId: { type: Number, min: 1, validate: Number.isSafeInteger },
  fullName: { type: String, required: true },
  email: { type: String, trim: true, lowercase: true },
  phone: String,
  title: String,
  experience: String,
  company: String,
  specialization: String,
  bio: String,
  avatarUrl: String,
}, { collection: 'teachers', timestamps: true, id: false });
schema.index({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } });
schema.index({ userId: 1 }, { unique: true, partialFilterExpression: { userId: { $type: 'number' } } });
module.exports = mongoose.models.TeacherIdentity || mongoose.model('TeacherIdentity', schema);
