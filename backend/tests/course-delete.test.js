const { test } = require('node:test');
const assert = require('node:assert/strict');

const SESSION = { withTransaction: fn => fn(), endSession: async () => {} };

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
    versions: [Course, 'distinct'],
    pendingPayments: [Payment, 'find'],
    startSession: [require('mongoose'), 'startSession'],
    courseDelete: [Course, 'deleteMany'],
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
      if (overrides[name]) return overrides[name](...args);
      return { startSession: SESSION, pendingPayments: [] }[name] ?? null;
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
    assert.ok(!stub.calls.some(([name]) => name === 'courseDelete'), 'course must not be deleted');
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
    assert.deepEqual(paymentCheck, [{ courseId: { $in: [5] }, status: 'paid' }, undefined]);
    // Không được xóa giáo trình, bỏ liên kết đăng ký hay xóa khóa học khi bị chặn.
    const names = stub.calls.map(([name]) => name);
    assert.ok(!names.includes('syllabusDelete'));
    assert.ok(!names.includes('registrationUpdate'));
    assert.ok(!names.includes('courseDelete'));
  } finally { stub.restore(); }
});

test('admin removal deletes every version of the course group with its syllabi', async () => {
  const { remove } = require('../src/services/course.service');
  const stub = stubModels({
    findOne: async () => ({ id: 5, courseGroupId: 'g' }),
    versions: async () => [4, 5, 6],
  });
  try {
    await remove(5, { id: 1, role: 'admin' });
    const names = stub.calls.map(([name]) => name);
    assert.deepEqual(names, ['findOne', 'versions', 'classExists', 'paymentExists', 'pendingPayments', 'startSession', 'classExists', 'paymentExists', 'paymentExists', 'syllabusDelete', 'registrationUpdate', 'courseDelete']);
    const args = name => stub.calls.find(([called]) => called === name)[1];
    const options = { session: SESSION };
    assert.deepEqual(args('versions'), ['id', { courseGroupId: 'g' }]);
    assert.deepEqual(args('classExists')[0], { courseId: { $in: [4, 5, 6] } });
    assert.deepEqual(args('syllabusDelete'), [{ courseId: { $in: [4, 5, 6] } }, options]);
    assert.deepEqual(args('registrationUpdate'), [{ courseId: { $in: [4, 5, 6] } }, { $unset: { courseId: '' } }, options]);
    assert.deepEqual(args('courseDelete'), [{ id: { $in: [4, 5, 6] } }, options]);
  } finally { stub.restore(); }
});

test('admin removal of an old course without a group deletes only that course', async () => {
  const { remove } = require('../src/services/course.service');
  const stub = stubModels({ findOne: async () => ({ id: 5 }) });
  try {
    await remove(5, { id: 1, role: 'admin' });
    assert.ok(!stub.calls.some(([name]) => name === 'versions'));
    assert.deepEqual(stub.calls.find(([name]) => name === 'courseDelete')[1][0], { id: { $in: [5] } });
  } finally { stub.restore(); }
});
