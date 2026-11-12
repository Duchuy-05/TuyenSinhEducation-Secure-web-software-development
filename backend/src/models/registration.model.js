const mongoose = require('mongoose');

const numericId = { type: Number, min: 1, validate: Number.isSafeInteger };
const registrationSchema = new mongoose.Schema({
  id: { ...numericId, required: true, unique: true },
  userId: numericId,
  courseId: { ...numericId, required: true },
  paymentId: numericId,
  contactName: { type: String, required: true, trim: true },
  contactEmail: { type: String, required: true, trim: true },
  contactPhone: { type: String, default: '', trim: true },
  note: { type: String, default: null },
  status: { type: String, enum: ['pending', 'contacted', 'confirmed', 'cancelled'], default: 'pending' },
  handledBy: { type: String, default: null },
  registeredAt: { type: Date, default: Date.now },
  contactedAt: { type: Date, default: null },
}, { collection: 'registrations', id: false });

registrationSchema.index({ paymentId: 1 }, { unique: true, partialFilterExpression: { paymentId: { $type: 'number' } } });
module.exports = mongoose.models.Registration || mongoose.model('Registration', registrationSchema);
