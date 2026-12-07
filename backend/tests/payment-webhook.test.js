// Kiểm thử webhook và tạo link thanh toán PayOS trên MongoDB (module Mongo, không còn SQL).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');

// PayOS đọc cấu hình từ biến môi trường khi xử lý webhook; đặt giá trị giả cho test.
process.env.PAYOS_CLIENT_ID = process.env.PAYOS_CLIENT_ID || 'test-client';
process.env.PAYOS_API_KEY = process.env.PAYOS_API_KEY || 'test-key';
process.env.PAYOS_CHECKSUM_KEY = process.env.PAYOS_CHECKSUM_KEY || 'test-checksum';

// Test 1: lỗi khi xử lý webhook phải trả 500 và không lộ chi tiết nội bộ.
test('payment webhook does not acknowledge a failed processing attempt', async () => {
  const webhook = require('../src/services/payment-webhook.service');
  const original = webhook.handlePayOSWebhook;
  // Controller gọi qua object module, nên thay hàm ở đây là đủ để giả lập lỗi DB.
  webhook.handlePayOSWebhook = async () => { throw new Error('database unavailable'); };
  const router = require('../src/routers/payment.router');
  const { sendError } = require('../src/middlewares/error.middleware');
  const app = express();
  app.use(express.json());
  app.use(router);
  app.use(sendError);
  const server = app.listen(0);
  try {
    await new Promise(resolve => server.once('listening', resolve));
    const res = await fetch(`http://127.0.0.1:${server.address().port}/payments/payos-webhook`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
    });
    const text = await res.text();
    assert.equal(res.status, 500);
    assert.doesNotMatch(text, /database unavailable/);
  } finally {
    webhook.handlePayOSWebhook = original;
    await new Promise(resolve => server.close(resolve));
  }
});

// Test 2: webhook có chữ ký hợp lệ nhưng số tiền khác đơn đã lưu phải bị từ chối, không đổi trạng thái đơn.
// Cần replica set MongoDB vì xử lý dùng transaction; bỏ qua nếu không cấu hình PAYMENT_MONGODB_URI.
test('payment webhook rejects a verified event whose amount differs from the stored order', {
  skip: !process.env.PAYMENT_MONGODB_URI && 'PAYMENT_MONGODB_URI is not configured',
}, async () => {
  const webhook = require('../src/services/payment-webhook.service');
  const Payment = require('../src/models/payment.model');
  await mongoose.connect(process.env.PAYMENT_MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
  const orderCode = 880000 + Math.floor(Math.random() * 10000);
  try {
    // Chèn trực tiếp để test không phụ thuộc vào luồng tạo đơn.
    await Payment.collection.insertOne({ id: orderCode, orderCode: String(orderCode), amount: 100, status: 'pending', userId: 1, courseId: 1, linkState: 'created' });
    // Giả lập SDK PayOS đã xác minh chữ ký và trả về số tiền 99 (khác 100 đã lưu).
    const payos = { webhooks: { verify: async () => ({ orderCode, amount: 99, code: '00' }) } };
    await assert.rejects(webhook.handlePayOSWebhook({}, payos), /số tiền/i);
    const stored = await Payment.collection.findOne({ id: orderCode });
    assert.equal(stored.status, 'pending');
    assert.equal(stored.amount, 100);
  } finally {
    await Payment.collection.deleteOne({ id: orderCode });
    await mongoose.disconnect();
  }
});

// Test 3: giá khóa học không hợp lệ phải bị chặn trước khi tạo đơn thanh toán.
test('course prices must be positive safe integer VND amounts', async () => {
  const payment = require('../src/services/payment.service');
  const User = require('../src/models/user.model');
  const Course = require('../src/models/course.model');
  const originalUser = User.findOne;
  const originalCourse = Course.findOne;
  const invalidPrices = [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, NaN];
  try {
    User.findOne = async () => ({ id: 1 });
    for (const price of invalidPrices) {
      Course.findOne = async () => ({ id: 1, price, discountPrice: undefined, status: 'published' });
      await assert.rejects(payment.createCoursePaymentLink(1, 1, { payos: {}, frontendUrl: 'http://x' }), err => err.status === 400, `price ${price}`);
    }
  } finally {
    User.findOne = originalUser;
    Course.findOne = originalCourse;
  }
});
