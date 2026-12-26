const { test } = require('node:test');
const assert = require('node:assert/strict');
const uri = process.env.LEARNING_MONGODB_URI;

// PayOS giả: ghi nhớ trạng thái từng đơn như nhà cung cấp thật.
function fakePayOS() {
  const links = new Map();
  return {
    links,
    paymentRequests: {
      create: async data => {
        links.set(data.orderCode, { orderCode: data.orderCode, amount: data.amount, amountPaid: 0, status: 'PENDING', data });
        return { orderCode: data.orderCode, amount: data.amount, checkoutUrl: `https://pay.test/${data.orderCode}`, qrCode: 'qr' };
      },
      cancel: async orderCode => {
        const link = links.get(orderCode);
        if (!link || link.status !== 'PENDING') throw new Error('cannot cancel');
        link.status = 'CANCELLED';
        return link;
      },
      get: async orderCode => { const link = links.get(orderCode); if (!link) throw new Error('missing'); return link; },
    },
  };
}

test('course versions share one public link and one payment, and deletion cancels open payments', { skip: !uri && 'LEARNING_MONGODB_URI is not configured' }, async () => {
  const mongoose = require('mongoose');
  const Counter = require('../src/models/counter.model');
  const Teacher = require('../src/models/teacher.model');
  const User = require('../src/models/user.model');
  const Course = require('../src/models/course.model');
  const Payment = require('../src/models/payment.model');
  const ids = require('../src/services/id.service');
  const courses = require('../src/services/course.service');
  const { createCoursePaymentLink } = require('../src/services/payment.service');
  const base = Date.now();
  const teacher = { id: base + 1, role: 'teacher' };
  const counters = ['courses', 'course_syllabuses', 'payments', 'payment_order_codes'];
  const payos = fakePayOS();
  const options = { getPayOS: () => payos };
  const pay = (user, course) => createCoursePaymentLink(user, course, { payos, frontendUrl: 'https://test.invalid' });
  const publish = async (group, data) => { await courses.updateDraft(group, { courseData: [{ title: 'Unit', items: [{ id: 'l', title: 'Lesson' }] }], blocks: { l: [{ id: 'b', type: 'text', data: { content: 'x' } }] }, ...data }, teacher); return (await courses.publishDraft(group, teacher)).id; };
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000 });
  try {
    await Payment.init();
    await Teacher.create({ id: base, userId: base + 1, fullName: 'Teacher' });
    await User.create([{ id: base + 10, fullName: 'Paid', email: `${base}-a@test.invalid` }, { id: base + 11, fullName: 'Pending', email: `${base}-b@test.invalid` }]);
    for (const name of counters) await ids.initializeCounter(name, base);
    const group = (await courses.createDraft('V1', teacher)).courseGroupId;
    const oldId = await publish(group, { price: 1000 });

    const paid = await pay(base + 10, oldId);
    await Payment.updateOne({ id: paid.id }, { $set: { status: 'paid' }, $unset: { activeKey: 1 } });
    const pending = await pay(base + 11, oldId);

    // Bản sửa không đổi giá: link cũ vẫn mở được, không tạo đơn thứ hai.
    const sameId = await publish(group, { title: 'V2' });
    assert.equal((await courses.findPublishedById(oldId)).title, 'V2');
    await assert.rejects(pay(base + 10, sameId), error => error.status === 409);
    await assert.rejects(pay(base + 10, oldId), error => error.status === 409);
    assert.equal((await pay(base + 11, sameId)).id, pending.id);

    // Đổi giá: hủy link giá cũ rồi mới tạo link giá mới.
    const newId = await publish(group, { price: 2000 });
    const repriced = await pay(base + 11, oldId);
    assert.deepEqual([repriced.amount, repriced.courseId], [2000, newId]);
    assert.equal(payos.links.get(Number(pending.orderCode)).status, 'CANCELLED');
    assert.equal((await Payment.findOne({ id: pending.id })).status, 'cancelled');
    assert.equal(await Payment.countDocuments({ userId: base + 11, status: 'pending' }), 1);

    // Khóa đã gỡ xuống: link cũ không còn mở được và không thanh toán được.
    await courses.unpublish(group, teacher);
    assert.equal(await courses.findPublishedById(oldId), null);
    await assert.rejects(pay(base + 11, oldId), error => error.status === 404);

    // Xóa: link đang chờ phải được hủy trước; học viên vừa trả tiền thì không được xóa.
    const second = (await courses.createDraft('Delete', teacher)).courseGroupId;
    const secondId = await publish(second, { price: 3000 });
    const open = await pay(base + 11, secondId);
    const link = payos.links.get(Number(open.orderCode));
    Object.assign(link, { status: 'PAID', amountPaid: 3000 });
    await assert.rejects(courses.removeDraftGroup(second, teacher, options), error => error.status === 409);
    assert.equal(await Course.countDocuments({ courseGroupId: second }), 1);
    Object.assign(link, { status: 'PENDING', amountPaid: 0 });
    await courses.removeDraftGroup(second, teacher, options);
    assert.equal(link.status, 'CANCELLED');
    assert.equal((await Payment.findOne({ id: open.id })).status, 'cancelled');
    assert.equal(await Course.countDocuments({ courseGroupId: second }), 0);
  } finally {
    await require('../src/models/course-syllabus.model').deleteMany({ courseId: { $gte: base } });
    await Course.deleteMany({ teacherId: base });
    await Payment.deleteMany({ userId: { $in: [base + 10, base + 11] } });
    await User.deleteMany({ id: { $in: [base + 10, base + 11] } });
    await Teacher.deleteOne({ id: base });
    await Counter.deleteMany({ _id: { $in: counters } });
    await mongoose.disconnect();
  }
});
