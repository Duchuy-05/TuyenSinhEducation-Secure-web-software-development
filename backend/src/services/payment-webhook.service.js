const mongoose = require('mongoose');
const Payment = require('../models/payment.model');
const Registration = require('../models/registration.model');
const User = require('../models/user.model');
const { getNextId } = require('./id.service');
const { AppError } = require('../utils/app-error');
const { findByOrderCode } = require('./payment.service');

// Chỉ gọi sau khi SDK xác minh chữ ký; không dùng dữ liệu trình duyệt để xác nhận thanh toán.
async function processVerifiedWebhook(event) {
  if (!event || !Number.isSafeInteger(event.orderCode) || event.orderCode <= 0 ||
      !Number.isSafeInteger(event.amount) || event.amount <= 0 || typeof event.code !== 'string') {
    throw new AppError(400, 'Dữ liệu webhook không hợp lệ');
  }
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const payment = await Payment.findOne({ orderCode: String(event.orderCode) }).session(session);
      if (!payment || payment.amount !== event.amount) throw new AppError(400, 'Đơn hàng hoặc số tiền không khớp');

      if (event.code !== '00') {
        if (payment.status === 'paid' && !await Registration.exists({ paymentId: payment.id }).session(session)) {
          throw new AppError(409, 'Đơn đã thanh toán thiếu đăng ký; cần đối soát');
        }
        if (payment.status !== 'paid') {
          // Đơn thất bại phải nhả activeKey, nếu không học viên không thể thanh toán lại khóa học này.
          await Payment.updateOne(
            { id: payment.id },
            { $set: { status: 'failed' }, $unset: { activeKey: 1 } },
            { session, runValidators: true },
          );
        }
        return;
      }

      const registrationExists = await Registration.exists({ paymentId: payment.id }).session(session);
      if (!registrationExists && payment.legacyImported) {
        throw new AppError(409, 'Đơn nhập từ hệ thống cũ cần đối soát đăng ký');
      }
      // Ghi cùng payment để các webhook đồng thời xung đột và transaction được thử lại.
      await Payment.updateOne({ id: payment.id }, { $set: {
        status: 'paid', paymentMethod: 'payos_auto',
        payosTransactionId: event.reference || event.paymentLinkId || null,
        paymentNote: event.desc || null,
      } }, { session, runValidators: true });
      if (registrationExists) return;
      const user = await User.findOne({ id: payment.userId }).session(session);
      if (!user) throw new AppError(409, 'Không tìm thấy người dùng của đơn hàng');
      const registrationId = await getNextId('registrations', { session });
      await Registration.create([{
        id: registrationId, paymentId: payment.id, userId: payment.userId,
        courseId: payment.courseId, contactName: user.fullName, contactEmail: user.email,
        contactPhone: user.phone || '', status: 'confirmed', handledBy: 'system_payos',
        contactedAt: new Date(), note: `Đăng ký tự động sau thanh toán PayOS. Mã đơn: ${payment.orderCode}`,
      }], { session });
    });
  } finally {
    await session.endSession();
  }
}

async function handlePayOSWebhook(payload, payos) {
  const event = await payos.webhooks.verify(payload);
  await processVerifiedWebhook(event);
  return event;
}

// Học viên quay lại từ trang thanh toán: hỏi thẳng PayOS thay vì chỉ chờ webhook (webhook có thể chậm hoặc không tới được).
// Kết quả lấy từ PayOS bằng khóa của server, không tin tham số trên trình duyệt.
async function confirmOrder(orderCode, actor, { payos }) {
  const payment = await findByOrderCode(orderCode, actor);
  if (payment.status === 'paid') return payment;
  let provider;
  try { provider = await payos.paymentRequests.get(Number(orderCode)); }
  catch { throw new AppError(503, 'Chưa kiểm tra được thanh toán, vui lòng thử lại sau'); }
  const isPaid = provider?.status === 'PAID' && provider.orderCode === Number(orderCode) &&
    provider.amount === payment.amount && provider.amountPaid === payment.amount;
  if (!isPaid) return payment;
  await processVerifiedWebhook({ orderCode: provider.orderCode, amount: provider.amount, code: '00', reference: provider.transactions?.[0]?.reference });
  return findByOrderCode(orderCode, actor);
}

async function associateLegacyRegistration(paymentId, registrationId, actor, { payos }) {
  if (actor?.role !== 'admin') throw new AppError(403, 'Không có quyền đối soát');
  if (![paymentId, registrationId].every(id => Number.isSafeInteger(id) && id > 0)) throw new AppError(400, 'ID không hợp lệ');
  const payment = await Payment.findOne({ id: paymentId, legacyImported: true });
  if (!payment) throw new AppError(404, 'Không tìm thấy đơn nhập từ hệ thống cũ');
  const orderCode = Number(payment.orderCode);
  if (!Number.isSafeInteger(orderCode) || orderCode <= 0) throw new AppError(409, 'Mã đơn không hợp lệ');
  const provider = await payos.paymentRequests.get(orderCode);
  if (provider.orderCode !== orderCode || provider.amount !== payment.amount ||
      provider.amountPaid !== payment.amount || provider.status !== 'PAID') {
    throw new AppError(409, 'Thanh toán chưa được provider xác nhận đầy đủ');
  }
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const current = await Payment.findOne({ id: paymentId, legacyImported: true }).session(session);
      if (!current || current.amount !== provider.amount || current.orderCode !== String(orderCode)) throw new AppError(409, 'Đơn hàng đã thay đổi');
      const registration = await Registration.findOne({ id: registrationId }).session(session);
      if (!registration || registration.userId !== current.userId || registration.courseId !== current.courseId || registration.status !== 'confirmed') {
        throw new AppError(409, 'Đăng ký không khớp đơn hàng đã thanh toán');
      }
      if (registration.paymentId !== undefined && registration.paymentId !== null && registration.paymentId !== paymentId) throw new AppError(409, 'Đăng ký đã gắn đơn hàng khác');
      await Payment.updateOne({ id: paymentId }, { $set: { status: 'paid', paymentMethod: 'payos_auto' } }, { session, runValidators: true });
      registration.paymentId = paymentId;
      await registration.save({ session });
    });
  } finally { await session.endSession(); }
}

module.exports = { handlePayOSWebhook, confirmOrder, processVerifiedWebhook, associateLegacyRegistration };
