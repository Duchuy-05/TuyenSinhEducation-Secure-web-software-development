const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true, min: 1, validate: Number.isSafeInteger },
  fullName: { type: String, required: true },
  email: { type: String, required: true, trim: true, lowercase: true },
  phone: String,
  passwordHash: { type: String, select: false },
  avatarUrl: String,
  googleId: String,
  role: { type: String, enum: ['student', 'teacher', 'admin'], default: 'student' },
  isVerified: { type: Boolean, default: false },
  otp: { type: String, select: false },
  otpHash: { type: String, select: false },
  otpExpiresAt: { type: Date, select: false },
  otpAttempts: { type: Number, default: 0, select: false },
}, { collection: 'users', timestamps: true, id: false });
schema.index({ email: 1 }, { unique: true });
schema.index({ googleId: 1 }, { unique: true, partialFilterExpression: { googleId: { $type: 'string' } } });
module.exports = mongoose.models.UserIdentity || mongoose.model('UserIdentity', schema);
