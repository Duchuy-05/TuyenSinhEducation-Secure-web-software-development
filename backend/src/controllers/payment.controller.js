const { PayOS } = require('@payos/node');
const payment = require('../services/payment.service');
const webhook = require('../services/payment-webhook.service');
const { serializePayment } = require('../serializers/commerce.serializer');
const { getRequiredEnvValue } = require('../config/env');
const { successHandler } = require('../utils/response-handler');
const { AppError } = require('../utils/app-error');

function getPayOS() {
  return new PayOS({
    clientId: getRequiredEnvValue('PAYOS_CLIENT_ID'),
    apiKey: getRequiredEnvValue('PAYOS_API_KEY'),
    checksumKey: getRequiredEnvValue('PAYOS_CHECKSUM_KEY'),
  });
}
function getActor(req) {
  const id = Number(req.user?.id);
  if (!Number.isSafeInteger(id) || id <= 0) throw new AppError(401, 'Vui lòng đăng nhập để thanh toán');
  return { id, role: req.user.role };
}
async function createLink(req, res) {
  const actor = getActor(req);
  const order = await payment.createCoursePaymentLink(actor.id, req.validated.courseId, {
    payos: getPayOS(), frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  });
  return res.status(201).json(successHandler(201, 'Tạo mã QR thanh toán thành công', {
    id: order.id, orderCode: order.orderCode, amount: order.amount, status: order.status,
    checkoutUrl: order.checkoutUrl, qrCode: order.qrCodeUrl, paymentLinkExpiresAt: order.paymentLinkExpiresAt,
  }));
}
async function getOrder(req, res) {
  const order = await payment.findByOrderCode(req.params.orderCode, getActor(req));
  return res.status(200).json(successHandler(200, 'Lấy trạng thái đơn hàng thành công', serializePayment(order)));
}
async function handleWebhook(req, res) {
  await webhook.handlePayOSWebhook(req.body, getPayOS());
  return res.status(200).json({ error: 0, message: 'ok', data: null });
}
module.exports = { createLink, getOrder, handleWebhook };
