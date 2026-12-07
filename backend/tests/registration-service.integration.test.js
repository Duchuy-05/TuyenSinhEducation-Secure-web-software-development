const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { requireIsolatedDatabase } = require('./commerce-test-db');
const uri = process.env.COMMERCE_MONGODB_URI;

test('guest registrations validate course and cannot assign privileged fields', { skip: uri ? false : 'COMMERCE_MONGODB_URI is not configured' }, async () => {
  await mongoose.connect(requireIsolatedDatabase(uri), { serverSelectionTimeoutMS: 5000 });
  const Course = require('../src/models/course.model');
  const Registration = require('../src/models/registration.model');
  const { initializeCounter } = require('../src/services/id.service');
  const base = Date.now();
  try {
    await Promise.all([Course.init(), Registration.init()]);
    await initializeCounter('registrations', base + 100);
    await Course.create({ id: base, title: 'Test course' });
    const service = require('../src/services/registration.service');
    const body = { courseId: base, contactName: ' A ', contactEmail: 'a@example.test', contactPhone: '123', userId: 9, status: 'confirmed' };
    const result = await service.create(body);
    assert.equal(result.status, 'pending');
    assert.equal(result.userId, undefined);
    assert.equal(result.contactName, 'A');
    await assert.rejects(service.create({ ...body, courseId: base + 1 }), error => error.status === 404);
    await assert.rejects(service.findAll({ id: 9, role: 'student' }), error => error.status === 403);
    assert.equal((await service.findById(result.id, { id: 1, role: 'admin' })).id, result.id);
    await Registration.create({ id: base + 1, courseId: base, paymentId: base + 2, contactName: 'Paid', contactEmail: 'paid@test.invalid', contactPhone: '123', status: 'confirmed' });
    await assert.rejects(service.remove(base + 1, { id: 1, role: 'admin' }), error => error.status === 409);
    await assert.rejects(service.update(base + 1, { contactName: 'Changed' }, { id: 1, role: 'admin' }), error => error.status === 409);
  } finally {
    await Registration.deleteMany({ courseId: base });
    await Course.deleteOne({ id: base });
    await mongoose.disconnect();
  }
});
