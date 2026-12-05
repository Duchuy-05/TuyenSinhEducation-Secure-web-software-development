const { test } = require('node:test');
const assert = require('node:assert/strict');

// Thay thế các hàm model Mongoose mà course.service.remove dùng, rồi khôi phục sau mỗi test.
// overrides: { tên_hàm: async (...args) => kết_quả }. Mỗi lần gọi được ghi vào calls.
function stubModels(overrides) {
  const Course = require('../src/models/course.model');
  const LearningClass = require('../src/models/class.model');
  const Syllabus = require('../src/models/course-syllabus.model');
  const Payment = require('../src/models/payment.model');
  const Registration = require('../src/models/registration.model');
  const targets = {
    findOne: [Course, 'findOne'],
    deleteOne: [Course, 'deleteOne'],
    classExists: [LearningClass, 'exists'],
    paymentExists: [Payment, 'exists'],
    syllabusDelete: [Syllabus, 'deleteMany'],
    registrationUpdate: [Registration, 'updateMany'],
  };
  const originals = {};
  const calls = [];
  for (const [name, [model, method]] of Object.entries(targets)) {
    originals[name] = [model, method, model[method]];
    model[method] = async (...args) => {
      calls.push([name, args]);
      return overrides[name] ? overrides[name](...args) : null;
    };
  }
  return {
    calls,
    restore() {
      for (const [model, method, original] of Object.values(originals)) model[method] = original;
    },
  };
}

test('course removal requires an admin actor', async () => {
  const { remove } = require('../src/services/course.service');
  await assert.rejects(remove(5, { id: 1, role: 'teacher' }), err => err.status === 403);
  await assert.rejects(remove(5, undefined), err => err.status === 403);
});

test('course removal returns 404 when the course does not exist', async () => {
  const { remove } = require('../src/services/course.service');
  const stub = stubModels({ findOne: async () => null });
  try {
    await assert.rejects(remove(5, { id: 1, role: 'admin' }), err => err.status === 404);
  } finally { stub.restore(); }
});

test('course removal is blocked while classes still reference the course', async () => {
  const { remove } = require('../src/services/course.service');
  const stub = stubModels({
    findOne: async () => ({ id: 5 }),
    classExists: async () => ({ _id: 'class' }),
  });
  try {
    await assert.rejects(remove(5, { id: 1, role: 'admin' }), err => err.status === 409);
    assert.ok(!stub.calls.some(([name]) => name === 'deleteOne'), 'course must not be deleted');
  } finally { stub.restore(); }
});

test('course removal is blocked when a paid payment exists and deletes nothing', async () => {
  const { remove } = require('../src/services/course.service');
  const stub = stubModels({
    findOne: async () => ({ id: 5 }),
    classExists: async () => null,
    paymentExists: async () => ({ _id: 'payment' }),
  });
  try {
    await assert.rejects(remove(5, { id: 1, role: 'admin' }), err => err.status === 409);
    // Kiểm tra đúng điều kiện: chỉ tìm giao dịch đã thanh toán của khóa học này.
    const paymentCheck = stub.calls.find(([name]) => name === 'paymentExists')[1];
    assert.deepEqual(paymentCheck, [{ courseId: 5, status: 'paid' }]);
    // Không được xóa giáo trình, bỏ liên kết đăng ký hay xóa khóa học khi bị chặn.
    const names = stub.calls.map(([name]) => name);
    assert.ok(!names.includes('syllabusDelete'));
    assert.ok(!names.includes('registrationUpdate'));
    assert.ok(!names.includes('deleteOne'));
  } finally { stub.restore(); }
});

test('course removal deletes syllabi, unlinks registrations, then deletes the course', async () => {
  const { remove } = require('../src/services/course.service');
  const stub = stubModels({
    findOne: async () => ({ id: 5 }),
    classExists: async () => null,
    paymentExists: async () => null,
  });
  try {
    await remove(5, { id: 1, role: 'admin' });
    const names = stub.calls.map(([name]) => name);
    assert.deepEqual(names, [
      'findOne',
      'classExists',
      'paymentExists',
      'syllabusDelete',
      'registrationUpdate',
      'deleteOne',
    ]);
    const registration = stub.calls.find(([name]) => name === 'registrationUpdate')[1];
    assert.deepEqual(registration, [{ courseId: 5 }, { $unset: { courseId: '' } }]);
    assert.deepEqual(stub.calls.find(([name]) => name === 'deleteOne')[1], [{ id: 5 }]);
  } finally { stub.restore(); }
});
