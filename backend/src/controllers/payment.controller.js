const payment = require('../services/payment.service');
const webhook = require('../services/payment-webhook.service');
const { serializePayment } = require('../serializers/commerce.serializer');
const { getPayOS } = require('../config/payos.config');
const { successHandler } = require('../utils/response-handler');
const { getActor } = require('../utils/actor');

// Tạo link/QR thanh toán cho một khóa học (yêu cầu đăng nhập).
async function createLink(req, res) {
  const actor = getActor(req);
  const order = await payment.createCoursePaymentLink(
    actor.id,
    req.validated.courseId,
    {
      payos: getPayOS(),
      frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
    },
  );
  // Chỉ trả các trường FE cần, không trả toàn bộ document đơn hàng.
  return res.status(201).json(
    successHandler(201, 'Tạo mã QR thanh toán thành công', {
      id: order.id,
      orderCode: order.orderCode,
      amount: order.amount,
      status: order.status,
      checkoutUrl: order.checkoutUrl,
      qrCode: order.qrCodeUrl,
      paymentLinkExpiresAt: order.paymentLinkExpiresAt,
    }),
  );
}

// Trạng thái một đơn hàng theo orderCode (chỉ chủ đơn hoặc quản trị).
async function getOrder(req, res) {
  const order = await payment.findByOrderCode(
    req.params.orderCode,
    getActor(req),
  );
  return res.status(200).json(
    successHandler(200, 'Lấy trạng thái đơn hàng thành công', serializePayment(order)),
  );
}

// Kiểm tra lại đơn với PayOS và ghi nhận nếu đã trả đủ tiền.
async function confirmOrder(req, res) {
  const order = await webhook.confirmOrder(req.params.orderCode, getActor(req), { payos: getPayOS() });
  return res.status(200).json(
    successHandler(200, 'Kiểm tra thanh toán thành công', serializePayment(order)),
  );
}

// Webhook từ PayOS. Định dạng phản hồi { error, message, data } là bắt buộc theo PayOS.
async function handleWebhook(req, res) {
  await webhook.handlePayOSWebhook(req.body, getPayOS());
  return res.status(200).json({ error: 0, message: 'ok', data: null });
}

module.exports = { createLink, getOrder, confirmOrder, handleWebhook };
