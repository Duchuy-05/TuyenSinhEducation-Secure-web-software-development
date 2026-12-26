const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const Teacher = require('../src/models/teacher.model');
const Registration = require('../src/models/registration.model');
const courses = require('../src/services/course.service');
const dashboard = require('../src/services/dashboard.service');

test('month range follows Vietnam time, including year rollover', () => {
  // 17:00 UTC ngày 31/12 đã là 00:00 ngày 01/01 tại Việt Nam.
  const january = dashboard.currentMonthRange(new Date('2026-12-31T17:00:00Z'));
  assert.equal(january.start.toISOString(), '2026-12-31T17:00:00.000Z');
  assert.equal(january.end.toISOString(), '2027-01-31T17:00:00.000Z');
  const december = dashboard.currentMonthRange(new Date('2026-12-31T16:59:59Z'));
  assert.equal(december.start.toISOString(), '2026-11-30T17:00:00.000Z');
  assert.equal(december.end.toISOString(), '2026-12-31T17:00:00.000Z');
});

test('stats endpoint is admin only and returns the four figures', async t => {
  const previous = process.env.ACCESS_TOKEN_SECRET;
  process.env.ACCESS_TOKEN_SECRET = 'dashboard-test';
  t.after(() => {
    if (previous === undefined) delete process.env.ACCESS_TOKEN_SECRET;
    else process.env.ACCESS_TOKEN_SECRET = previous;
  });
  t.mock.method(Teacher, 'countDocuments', async () => 5);
  t.mock.method(Registration, 'countDocuments', async () => 3);
  const aggregate = t.mock.method(Registration, 'aggregate', async () => [{ total: 250000 }]);
  t.mock.method(courses, 'findPublishedPage', async () => ({ data: [], total: 2 }));

  const app = express();
  app.use(require('cookie-parser')());
  app.use(require('../src/routers/dashboard.router'));
  app.use(require('../src/middlewares/error.middleware').sendError);
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const get = role => fetch(`http://127.0.0.1:${server.address().port}/admin/dashboard/stats`, {
    headers: role ? { cookie: `access_token=${jwt.sign({ id: 1, role }, 'dashboard-test')}` } : {},
  });

  assert.equal((await get()).status, 401);
  assert.equal((await get('student')).status, 403);
  assert.equal((await get('teacher')).status, 403);
  const response = await get('admin');
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).data, {
    totalTeachers: 5, openCourses: 2, revenueThisMonth: 250000, pendingRegistrations: 3,
  });

  aggregate.mock.mockImplementation(async () => []);
  assert.equal((await dashboard.getStats({ id: 1, role: 'admin' })).revenueThisMonth, 0);
});

const uri = process.env.COMMERCE_MONGODB_URI;
test('stats count real documents by status and payment month', { skip: uri ? false : 'COMMERCE_MONGODB_URI is not configured' }, async () => {
  const mongoose = require('mongoose');
  const { requireIsolatedDatabase } = require('./commerce-test-db');
  const Course = require('../src/models/course.model');
  const Payment = require('../src/models/payment.model');
  await mongoose.connect(requireIsolatedDatabase(uri), { serverSelectionTimeoutMS: 5000 });
  const base = Date.now();
  const ids = { id: { $gte: base, $lt: base + 100 } };
  const admin = { id: 1, role: 'admin' };
  const now = new Date('2026-12-15T00:00:00Z');
  try {
    const before = await dashboard.getStats(admin, now);
    await Teacher.create([{ id: base, fullName: 'T', email: `t-${base}@example.test` }]);
    await Course.create([
      { id: base, title: 'Open', status: 'published' },
      { id: base + 1, title: 'Hidden', status: 'draft' },
    ]);
    const payment = (offset, amount, status) => ({ id: base + offset, orderCode: String(base + offset), userId: base, courseId: base, amount, status });
    await Payment.create([
      payment(1, 100, 'paid'), payment(2, 20, 'paid'), payment(3, 3000, 'paid'), payment(4, 40000, 'paid'), payment(5, 500000, 'cancelled'),
    ]);
    const registration = (offset, registeredAt, extra) => ({ id: base + offset, courseId: base, contactName: 'A', contactEmail: 'a@example.test', status: 'confirmed', registeredAt: new Date(registeredAt), ...extra });
    await Registration.create([
      registration(1, '2026-11-30T17:00:00Z', { paymentId: base + 1 }), // đúng đầu tháng 12 giờ Việt Nam
      registration(2, '2026-12-31T16:59:59Z', { paymentId: base + 2 }), // giây cuối tháng 12
      registration(3, '2026-11-30T16:59:59Z', { paymentId: base + 3 }), // còn thuộc tháng 11
      registration(4, '2026-12-31T17:00:00Z', { paymentId: base + 4 }), // đã sang tháng 1
      registration(5, '2026-12-10T00:00:00Z', { paymentId: base + 5 }), // chưa thanh toán thành công
      registration(6, '2026-12-10T00:00:00Z', { status: 'pending' }),
    ]);
    const after = await dashboard.getStats(admin, now);
    assert.deepEqual(Object.fromEntries(Object.keys(after).map(key => [key, after[key] - before[key]])), {
      totalTeachers: 1, openCourses: 1, revenueThisMonth: 120, pendingRegistrations: 1,
    });
  } finally {
    await Promise.all([Teacher, Course, Payment, Registration].map(model => model.deleteMany(ids)));
    await mongoose.disconnect();
  }
});
