const Payment = require('../models/payment.model');
const User = require('../models/user.model');
const Course = require('../models/course.model');
const { getNextId } = require('./id.service');
const { cancelPendingPayment } = require('./payment-cancel.service');
const { findPublishedVersion, getVersionIds } = require('./course-version.service');
const { AppError } = require('../utils/app-error');

function requireNumericId(value) {
  if (!Number.isSafeInteger(value) || value <= 0) throw new AppError(400, 'ID không hợp lệ');
}

async function createCoursePaymentLink(userId, courseId, { payos, frontendUrl }) {
  requireNumericId(userId);
  requireNumericId(courseId);
  const [user, exactCourse] = await Promise.all([
    User.findOne({ id: userId }),
    Course.findOne({ id: courseId, status: 'published' }),
  ]);
  // Id trên link cũ có thể thuộc phiên bản đã thay thế: thanh toán cho phiên bản đang xuất bản.
  const course = exactCourse || (user && await findPublishedVersion(courseId));
  if (!user || !course) throw new AppError(404, 'Không tìm thấy người dùng hoặc khóa học');
  const amount = course.discountPrice ?? course.price;
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new AppError(400, 'Giá khóa học không hợp lệ');
  courseId = course.id;
  const ofCourse = { userId, courseId: { $in: await getVersionIds(course) } };
  // Import chỉ được chạy khi dừng ghi; đơn cũ chưa được đối soát không có khóa activeKey đáng tin cậy.
  if (await Payment.exists({ ...ofCourse, legacyImported: { $ne: false } })) throw new AppError(409, 'Đơn cũ cần đối soát trước khi tạo thanh toán');
  if (await Payment.exists({ ...ofCourse, status: 'paid' })) throw new AppError(409, 'Khóa học đã được thanh toán');

  const activeKey = `${userId}:${course.courseGroupId || courseId}`;
  const existing = await Payment.findOne({ ...ofCourse, status: 'pending' }).sort({ createdAt: -1, id: -1 });
  // Giá đã đổi: hủy link giá cũ rồi tạo link mới, để học viên không trả sai giá hoặc trả hai lần.
  const isRepriced = existing?.linkState === 'ready' && existing.amount !== amount;
  if (isRepriced) {
    if (!await cancelPendingPayment(existing, payos, 'Khóa học đã đổi giá')) throw new AppError(409, 'Đơn thanh toán đang chờ đối soát');
  } else if (existing) {
    const isUsable = existing.checkoutUrl && existing.qrCodeUrl &&
      (!existing.paymentLinkExpiresAt || existing.paymentLinkExpiresAt > new Date());
    if (isUsable) return existing;
    throw new AppError(409, 'Đơn thanh toán đang chờ đối soát');
  }
  const id = await getNextId('payments');
  const orderCode = await getNextId('payment_order_codes');
  let payment;
  try {
    payment = await Payment.create({ id, orderCode: String(orderCode), userId, courseId, amount, activeKey, linkState: 'creating' });
  } catch (error) {
    if (error.code === 11000) throw new AppError(409, 'Đơn thanh toán đang chờ xử lý');
    throw error;
  }

  let result;
  try {
    result = await payos.paymentRequests.create({
      orderCode, amount, description: `THANH TOAN KHOA HOC ${courseId}`.slice(0, 25),
      returnUrl: `${frontendUrl}/khoa-hoc/${courseId}?payment=success`,
      cancelUrl: `${frontendUrl}/khoa-hoc/${courseId}?payment=cancel`,
    });
    if (!result || result.orderCode !== orderCode || result.amount !== amount ||
        typeof result.checkoutUrl !== 'string' || !result.checkoutUrl ||
        typeof result.qrCode !== 'string' || !result.qrCode) {
      throw new Error('Invalid payment provider response');
    }
  } catch (error) {
    // Học viên chưa nhận được link nào nên đơn này được coi là thất bại và nhả activeKey,
    // để lần thử sau tạo được đơn mới. linkState 'unknown' giữ lại cho admin đối soát với PayOS.
    // Nếu PayOS vẫn ghi nhận tiền cho orderCode này, webhook trạng thái '00' vẫn xử lý đúng.
    await Payment.updateOne(
      { id },
      { $set: { status: 'failed', linkState: 'unknown' }, $unset: { activeKey: 1 } },
    );
    throw new AppError(503, 'Không thể tạo liên kết thanh toán, vui lòng thử lại sau');
  }
  payment.checkoutUrl = result.checkoutUrl || null;
  payment.qrCodeUrl = result.qrCode || null;
  payment.paymentLinkExpiresAt = result.expiredAt ? new Date(result.expiredAt * 1000) : null;
  payment.linkState = 'ready';
  await payment.save();
  return payment;
}

async function reconcilePaymentLink(orderCode, actor, { payos }) {
  if (actor?.role !== 'admin') throw new AppError(403, 'Không có quyền đối soát');
  if (typeof orderCode !== 'string' || !/^[1-9]\d*$/.test(orderCode) || !Number.isSafeInteger(Number(orderCode))) throw new AppError(400, 'Mã đơn hàng không hợp lệ');
  const payment = await Payment.findOne({ orderCode });
  if (!payment) throw new AppError(404, 'Không tìm thấy đơn hàng');
  const provider = await payos.paymentRequests.get(Number(orderCode));
  if (provider.orderCode !== Number(orderCode) || provider.amount !== payment.amount) throw new AppError(409, 'Dữ liệu đối soát không khớp');
  const isUnpaidTerminal = ['CANCELLED', 'EXPIRED'].includes(provider.status) && provider.amountPaid === 0;
  if (isUnpaidTerminal) {
    await Payment.updateOne({ id: payment.id, status: { $in: ['pending', 'failed'] } }, {
      $set: { status: 'cancelled' }, $unset: { activeKey: 1 },
    }, { runValidators: true });
  }
  // SDK get không trả lại checkoutUrl hay qrCode; cần đối soát thủ công nếu đã mất chúng.
  return { orderCode, providerStatus: provider.status, requiresManualRecovery: !isUnpaidTerminal && (!payment.checkoutUrl || !payment.qrCodeUrl) };
}

async function findByOrderCode(orderCode, actor) {
  if (typeof orderCode !== 'string' || !/^[1-9]\d*$/.test(orderCode) || !Number.isSafeInteger(Number(orderCode))) throw new AppError(400, 'Mã đơn hàng không hợp lệ');
  const payment = await Payment.findOne({ orderCode }).lean();
  if (!payment) throw new AppError(404, 'Không tìm thấy đơn hàng');
  if (!actor || (actor.role !== 'admin' && actor.id !== payment.userId)) throw new AppError(403, 'Không có quyền xem đơn hàng');
  const [course, user] = await Promise.all([
    Course.findOne({ id: payment.courseId }).lean(),
    User.findOne({ id: payment.userId }).select('id fullName email phone avatarUrl role isVerified createdAt updatedAt').lean(),
  ]);
  return { ...payment, course, user };
}

module.exports = { createCoursePaymentLink, reconcilePaymentLink, findByOrderCode };
