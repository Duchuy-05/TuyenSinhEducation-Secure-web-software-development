const Payment = require('../models/payment.model');

// Hủy link đang chờ trên PayOS rồi mới đánh dấu đơn đã hủy.
// Trả về false nếu PayOS không xác nhận đã hủy, ví dụ học viên vừa trả tiền: khi đó không được bỏ qua đơn này.
async function cancelPendingPayment(payment, payos, reason) {
  const orderCode = Number(payment.orderCode);
  let provider;
  try {
    provider = await payos.paymentRequests.cancel(orderCode, reason);
  } catch {
    // Link có thể đã hết hạn hoặc đã hủy từ trước: hỏi lại trạng thái thật.
    try { provider = await payos.paymentRequests.get(orderCode); } catch { return false; }
  }
  if (!['CANCELLED', 'EXPIRED'].includes(provider?.status) || provider.amountPaid !== 0) return false;
  await Payment.updateOne(
    { id: payment.id, status: 'pending' },
    { $set: { status: 'cancelled' }, $unset: { activeKey: 1 } },
    { runValidators: true },
  );
  return true;
}

module.exports = { cancelPendingPayment };
