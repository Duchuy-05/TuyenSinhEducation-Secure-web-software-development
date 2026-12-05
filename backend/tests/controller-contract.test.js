// Kiểm thử hợp đồng controller của module MongoDB: payment và bản nháp khóa học.
const { test } = require('node:test');
const assert = require('node:assert/strict');

// PayOS đọc cấu hình từ biến môi trường khi tạo client; đặt giá trị giả cho test.
process.env.PAYOS_CLIENT_ID = process.env.PAYOS_CLIENT_ID || 'test-client';
process.env.PAYOS_API_KEY = process.env.PAYOS_API_KEY || 'test-key';
process.env.PAYOS_CHECKSUM_KEY = process.env.PAYOS_CHECKSUM_KEY || 'test-checksum';

// Giả lập đối tượng response của Express (status().json()).
function fakeResponse() {
  return {
    code: 200,
    body: undefined,
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test('payment controller contract returns the payment fields and webhook acknowledgement', async () => {
  const payment = require('../src/services/payment.service');
  const webhook = require('../src/services/payment-webhook.service');
  const controller = require('../src/controllers/payment.controller');
  const originalCreate = payment.createCoursePaymentLink;
  const originalWebhook = webhook.handlePayOSWebhook;
  // Controller gọi hàm qua object module, nên thay thuộc tính là đủ để cô lập service.
  payment.createCoursePaymentLink = async () => ({
    id: 3, orderCode: '123', amount: 100, status: 'pending',
    checkoutUrl: 'checkout', qrCodeUrl: 'qr', paymentLinkExpiresAt: null,
  });
  webhook.handlePayOSWebhook = async () => undefined;
  try {
    const res = fakeResponse();
    // req.validated.courseId đã được router chuyển thành số trước khi đến controller.
    await controller.createLink({ user: { id: 7, role: 'student' }, validated: { courseId: 2 } }, res);
    assert.equal(res.code, 201);
    assert.deepEqual(res.body.data, {
      id: 3, orderCode: '123', amount: 100, status: 'pending',
      checkoutUrl: 'checkout', qrCode: 'qr', paymentLinkExpiresAt: null,
    });

    const ack = fakeResponse();
    await controller.handleWebhook({ body: {} }, ack);
    assert.equal(ack.code, 200);
    assert.deepEqual(ack.body, { error: 0, message: 'ok', data: null });
  } finally {
    payment.createCoursePaymentLink = originalCreate;
    webhook.handlePayOSWebhook = originalWebhook;
  }
});

test('draft update passes the validated input and the actor, then returns the saved course', async () => {
  const service = require('../src/services/course.service');
  const controller = require('../src/controllers/course.controller');
  const original = service.updateDraft;
  let received;
  service.updateDraft = async (...args) => {
    received = args;
    return { id: 2, courseGroupId: 'group', title: 'Updated', courseData: [{ title: 'Unit', items: [] }], blocks: {} };
  };
  try {
    const input = { title: 'Updated', courseData: [{ title: 'Unit', items: [] }], blocks: {} };
    const res = fakeResponse();
    await controller.updateDraft({
      user: { id: 7, fullName: 'A', role: 'teacher' },
      validated: { courseGroupId: 'group', body: input },
    }, res);
    // Thứ tự tham số của service: (courseGroupId, dữ liệu đã validate, người thực hiện).
    assert.deepEqual(received, ['group', input, { id: 7, role: 'teacher' }]);
    assert.equal(res.code, 200);
    assert.equal(res.body.status, 200);
    assert.equal(res.body.data.title, 'Updated');
  } finally {
    service.updateDraft = original;
  }
});
