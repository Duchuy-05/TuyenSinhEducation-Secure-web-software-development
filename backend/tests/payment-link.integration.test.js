const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { requireIsolatedDatabase } = require('./commerce-test-db');
const uri = process.env.COMMERCE_MONGODB_URI;

test('payment link creation persists its identity before calling the provider and reuses it', { skip: uri ? false : 'COMMERCE_MONGODB_URI is not configured' }, async () => {
  await mongoose.connect(requireIsolatedDatabase(uri), { serverSelectionTimeoutMS: 5000 });
  const User = require('../src/models/user.model');
  const Course = require('../src/models/course.model');
  const Payment = require('../src/models/payment.model');
  const { initializeCounter } = require('../src/services/id.service');
  const base = Date.now();
  try {
    await Promise.all([Payment.init(), User.init(), Course.init()]);
    await initializeCounter('payments', base + 100);
    await initializeCounter('payment_order_codes', base + 200);
    await User.create({ id: base, fullName: 'Test', email: `${base}@test.invalid` });
    await Course.create({ id: base + 1, title: 'Course', status: 'published', price: 10000 });
    const { createCoursePaymentLink, reconcilePaymentLink, findByOrderCode } = require('../src/services/payment.service');
    let calls = 0;
    const payos = { paymentRequests: { create: async data => {
      calls++;
      const persisted = await Payment.findOne({ orderCode: String(data.orderCode) });
      assert.equal(persisted.linkState, 'creating');
      return { orderCode: data.orderCode, amount: data.amount, checkoutUrl: 'https://pay.test/checkout', qrCode: 'https://pay.test/qr' };
    } } };
    const first = await createCoursePaymentLink(base, base + 1, { payos, frontendUrl: 'https://test.invalid' });
    const second = await createCoursePaymentLink(base, base + 1, { payos, frontendUrl: 'https://test.invalid' });
    assert.equal(first.id, second.id);
    assert.equal(calls, 1);
    assert.equal(first.linkState, 'ready');
    assert.equal((await findByOrderCode(first.orderCode, { id: base, role: 'student' })).id, first.id);
    await assert.rejects(findByOrderCode(first.orderCode, { id: base + 10, role: 'student' }), error => error.status === 403);
    assert.equal(await Payment.countDocuments({ userId: base, courseId: base + 1 }), 1);
    await Course.create({ id: base + 2, title: 'Second', status: 'published', price: 20000 });
    let attempts = 0;
    const timeoutProvider = { paymentRequests: { create: async () => { attempts++; throw new Error('timeout'); } } };
    await assert.rejects(createCoursePaymentLink(base, base + 2, { payos: timeoutProvider, frontendUrl: 'https://test.invalid' }), error => error.status === 503);
    await assert.rejects(createCoursePaymentLink(base, base + 2, { payos: timeoutProvider, frontendUrl: 'https://test.invalid' }), error => error.status === 503);
    // Đơn lỗi nhả activeKey nên học viên được thử lại ngay.
    assert.equal(attempts, 2);
    const pending = await Payment.findOne({ userId: base, courseId: base + 2 });
    assert.equal(pending.linkState, 'unknown');
    const reconciled = await reconcilePaymentLink(pending.orderCode, { role: 'admin' }, { payos: { paymentRequests: { get: async orderCode => ({ orderCode, amount: 20000, amountPaid: 0, status: 'PENDING' }) } } });
    assert.equal(reconciled.providerStatus, 'PENDING');
    assert.equal(reconciled.requiresManualRecovery, true);
    await assert.rejects(reconcilePaymentLink(pending.orderCode, { role: 'student' }, { payos: {} }), error => error.status === 403);
    await reconcilePaymentLink(pending.orderCode, { role: 'admin' }, { payos: { paymentRequests: { get: async orderCode => ({ orderCode, amount: 20000, amountPaid: 0, status: 'EXPIRED' }) } } });
    assert.equal((await Payment.findOne({ id: pending.id })).status, 'cancelled');
    assert.equal((await Payment.findOne({ id: pending.id })).activeKey, undefined);
    const retry = await createCoursePaymentLink(base, base + 2, { payos, frontendUrl: 'https://test.invalid' });
    assert.notEqual(retry.id, pending.id);
    assert.equal(calls, 2);
    await Course.create({ id: base + 3, title: 'Imported', status: 'published', price: 30000 });
    await Payment.create({ id: base + 4, userId: base, courseId: base + 3, orderCode: String(base + 5), amount: 30000, legacyImported: true, checkoutUrl: 'https://pay.test/legacy', qrCodeUrl: 'https://pay.test/legacy-qr', paymentLinkExpiresAt: new Date(Date.now() + 60000) });
    await assert.rejects(createCoursePaymentLink(base, base + 3, { payos, frontendUrl: 'https://test.invalid' }), error => error.status === 409);
    await Promise.all([
      Payment.updateOne({ id: base + 4 }, { $set: { status: 'paid' } }),
      assert.rejects(createCoursePaymentLink(base, base + 3, { payos, frontendUrl: 'https://test.invalid' }), error => error.status === 409),
    ]);
    assert.equal(calls, 2);
    await Course.create({ id: base + 6, title: 'Malformed response', status: 'published', price: 40000 });
    const badProvider = { paymentRequests: { create: async () => ({ checkoutUrl: 'https://pay.test/checkout' }) } };
    await assert.rejects(createCoursePaymentLink(base, base + 6, { payos: badProvider, frontendUrl: 'https://test.invalid' }), error => error.status === 503);
    assert.equal((await Payment.findOne({ userId: base, courseId: base + 6 })).linkState, 'unknown');
    await Course.create({ id: base + 7, title: 'Concurrent', status: 'published', price: 50000 });
    let releaseProvider, notifyStarted, concurrentCalls = 0;
    const started = new Promise(resolve => { notifyStarted = resolve; });
    const pause = new Promise(resolve => { releaseProvider = resolve; });
    const slowProvider = { paymentRequests: { create: async data => {
      concurrentCalls++; notifyStarted(); await pause;
      return { orderCode: data.orderCode, amount: data.amount, checkoutUrl: 'https://pay.test/checkout', qrCode: 'qr' };
    } } };
    const creating = createCoursePaymentLink(base, base + 7, { payos: slowProvider, frontendUrl: 'https://test.invalid' });
    await started;
    try { await assert.rejects(createCoursePaymentLink(base, base + 7, { payos: slowProvider, frontendUrl: 'https://test.invalid' }), error => error.status === 409); }
    finally { releaseProvider(); }
    await creating;
    assert.equal(concurrentCalls, 1);
  } finally {
    await Payment.deleteMany({ userId: base });
    await Course.deleteMany({ id: { $in: [base + 1, base + 2, base + 3, base + 6, base + 7] } });
    await User.deleteOne({ id: base });
    await mongoose.disconnect();
  }
});
