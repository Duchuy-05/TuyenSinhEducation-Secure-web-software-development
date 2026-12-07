const mongoose = require('mongoose');

const numericId = { type: Number, required: true, min: 1, validate: Number.isSafeInteger };
const paymentSchema = new mongoose.Schema({
  id: { ...numericId, unique: true },
  orderCode: { type: String, required: true },
  userId: numericId,
  courseId: numericId,
  amount: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  status: { type: String, enum: ['pending', 'paid', 'cancelled', 'failed'], default: 'pending' },
  paymentMethod: { type: String, enum: ['payos_auto', 'admin_manual'], default: null },
  payosTransactionId: { type: String, default: null },
  checkoutUrl: { type: String, default: null },
  qrCodeUrl: { type: String, default: null },
  paymentLinkExpiresAt: { type: Date, default: null },
  paymentNote: { type: String, default: null },
  activeKey: String,
  linkState: { type: String, enum: ['creating', 'ready', 'unknown'], default: 'creating' },
  legacyImported: { type: Boolean, default: false },
}, { collection: 'payments', timestamps: true, id: false });

paymentSchema.index({ orderCode: 1 }, { unique: true });
paymentSchema.index({ userId: 1, createdAt: -1 });
paymentSchema.index({ activeKey: 1 }, { unique: true, partialFilterExpression: { activeKey: { $type: 'string' } } });
module.exports = mongoose.models.Payment || mongoose.model('Payment', paymentSchema);
