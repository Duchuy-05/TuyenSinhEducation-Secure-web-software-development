const { test } = require('node:test');
const assert = require('node:assert/strict');
const uri = process.env.LEARNING_MONGODB_URI;

const lessonCourse = (blocks, extra = {}) => ({
  format: 'online', courseData: [{ id: 'u1', title: 'C & C++', items: [{ id: 'l1', title: 'if a < b & c' }] }], blocks: { l1: blocks }, ...extra,
});
const quiz = (data = {}) => ({ id: 'q1', type: 'quiz', data: { question: '1 + 1?', options: ['1', '2'], correctIndex: 1, ...data } });
const text = { id: 't1', type: 'text', data: { content: 'Xin chào' } };

test('publishing refuses empty courses and unfinished blocks with a clear reason', () => {
  const { assertPublishable } = require('../src/services/course-content.service');
  const refused = [
    [{ courseData: [], blocks: {} }, /ít nhất một bài học/],
    [{ courseData: [{ title: 'A', items: [] }], blocks: {} }, /ít nhất một bài học/],
    [lessonCourse([]), /chưa có nội dung/],
    [lessonCourse([{ type: 'text', data: { content: ' ' } }]), /if a < b & c.*văn bản/],
    [lessonCourse([text, { type: 'image', data: {} }]), /hình ảnh/],
    [lessonCourse([{ type: 'video', data: { url: 'blob:http://localhost/x' } }]), /video/],
    [lessonCourse([quiz({ question: '' })]), /câu hỏi trắc nghiệm/],
    [lessonCourse([quiz({ options: ['1', ''] })]), /câu hỏi trắc nghiệm/],
    [lessonCourse([quiz({ correctIndex: 5 })]), /câu hỏi trắc nghiệm/],
    [lessonCourse([{ type: 'quiz', data: {} }]), /câu hỏi trắc nghiệm/],
  ];
  for (const [course, message] of refused) {
    assert.throws(() => assertPublishable(course), error => error.status === 400 && message.test(error.message), String(message));
  }
  assertPublishable(lessonCourse([text, quiz()]));
  assertPublishable(lessonCourse([quiz({ correctIndex: undefined })]));
  assertPublishable(lessonCourse([], { format: 'offline' }));
});

test('learner blocks carry only what is needed and never the quiz answer', () => {
  const { toLearnerBlocks } = require('../src/services/course-content.service');
  assert.deepEqual(toLearnerBlocks([
    { ...text, secret: 1 }, quiz({ explanation: 'x' }),
    { id: 'v', type: 'video', data: { url: 'https://youtu.be/abcdefghijk', file: {} } },
    { id: 'i', type: 'image', data: { url: 'javascript:alert(1)' } }, null,
  ]), [
    { id: 't1', type: 'text', data: { content: 'Xin chào' } },
    { id: 'q1', type: 'quiz', data: { question: '1 + 1?', options: ['1', '2'] } },
    { id: 'v', type: 'video', data: { url: 'https://youtu.be/abcdefghijk' } },
    { id: 'i', type: 'image', data: { url: '' } },
  ]);
});

test('quiz answers are validated before reaching the service', () => {
  const { validateQuizAnswer } = require('../src/validators/learning.validator');
  assert.deepEqual(validateQuizAnswer({ blockId: 'q1', answer: 0, extra: 1 }), { blockId: 'q1', answer: 0 });
  for (const input of [null, {}, { blockId: '', answer: 0 }, { blockId: 'q', answer: '0' }, { blockId: 'q', answer: -1 }, { blockId: { $ne: 1 }, answer: 0 }]) {
    assert.throws(() => validateQuizAnswer(input), error => error.status === 400);
  }
});

test('lesson progress input is validated before reaching the service', () => {
  const { validateLessonProgress } = require('../src/validators/learning.validator');
  assert.deepEqual(validateLessonProgress({ lessonId: 'l1', completed: false, userId: 9 }), { lessonId: 'l1', completed: false });
  for (const input of [null, {}, { lessonId: '', completed: true }, { lessonId: 'l1' }, { lessonId: 'l1', completed: 'true' }, { lessonId: { $ne: 1 }, completed: true }]) {
    assert.throws(() => validateLessonProgress(input), error => error.status === 400);
  }
});

test('students open only courses they own, in every version, and can confirm a paid order', { skip: !uri && 'LEARNING_MONGODB_URI is not configured' }, async () => {
  const mongoose = require('mongoose');
  const Counter = require('../src/models/counter.model');
  const Teacher = require('../src/models/teacher.model');
  const User = require('../src/models/user.model');
  const Course = require('../src/models/course.model');
  const Syllabus = require('../src/models/course-syllabus.model');
  const Payment = require('../src/models/payment.model');
  const Registration = require('../src/models/registration.model');
  const CourseProgress = require('../src/models/course-progress.model');
  const ids = require('../src/services/id.service');
  const courses = require('../src/services/course.service');
  const mine = require('../src/services/my-course.service');
  const { confirmOrder } = require('../src/services/payment-webhook.service');
  const base = Date.now();
  const teacher = { id: base + 1, role: 'teacher' };
  const buyer = { id: base + 10, role: 'student' };
  const stranger = { id: base + 11, role: 'student' };
  const counters = ['courses', 'course_syllabuses', 'registrations'];
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000 });
  try {
    await Teacher.create({ id: base, userId: base + 1, fullName: 'Teacher' });
    await User.create({ id: buyer.id, fullName: 'Buyer', email: `${base}@test.invalid` });
    for (const name of counters) await ids.initializeCounter(name, base);
    const group = (await courses.createDraft('V1', teacher)).courseGroupId;
    await assert.rejects(courses.publishDraft(group, teacher), error => error.status === 400);
    assert.equal((await Course.findOne({ courseGroupId: group })).status, 'draft');
    await courses.updateDraft(group, lessonCourse([text, quiz()], { price: 1000 }), teacher);
    const oldId = (await courses.publishDraft(group, teacher)).id;
    // Tên chương, bài học giữ nguyên ký tự đặc biệt.
    const detail = await courses.findPublishedById(oldId);
    assert.deepEqual([detail.syllabus[0].title, detail.syllabus[0].lessons[0].title], ['C & C++', 'if a < b & c']);

    // Đơn chưa trả: chưa sở hữu. PayOS xác nhận đủ tiền thì sở hữu, kể cả khi webhook không tới được.
    await Payment.create({ id: base, orderCode: String(base), userId: buyer.id, courseId: oldId, amount: 1000, linkState: 'ready' });
    assert.deepEqual(await mine.findMine(buyer), []);
    assert.deepEqual(await mine.findStats(buyer), { purchasedCourses: 0, totalSpent: 0, completedCourses: 0 });
    await assert.rejects(mine.findContent(oldId, buyer), error => error.status === 403);
    const provider = { orderCode: base, amount: 1000, amountPaid: 0, status: 'PENDING', transactions: [] };
    const payos = { paymentRequests: { get: async () => provider } };
    const code = String(base);
    await assert.rejects(confirmOrder(code, stranger, { payos }), error => error.status === 403);
    assert.equal((await confirmOrder(code, buyer, { payos })).status, 'pending');
    Object.assign(provider, { amountPaid: 500, status: 'PAID' });
    assert.equal((await confirmOrder(code, buyer, { payos })).status, 'pending');
    provider.amountPaid = 1000;
    assert.equal((await confirmOrder(code, buyer, { payos })).status, 'paid');
    assert.equal((await confirmOrder(code, buyer, { payos })).status, 'paid');
    assert.equal(await Registration.countDocuments({ paymentId: base }), 1);

    // Mua bản cũ vẫn học được bản mới nhất, và chỉ thấy một khóa học.
    await courses.updateDraft(group, { title: 'V2' }, teacher);
    const newId = (await courses.publishDraft(group, teacher)).id;
    await courses.updateDraft(group, { title: 'V3 đang sửa' }, teacher);
    const list = await mine.findMine(buyer);
    assert.deepEqual(list.map(item => [item.id, item.title, item.lessonCount, item.teacher.fullName]), [[newId, 'V2', 1, 'Teacher']]);
    for (const id of [oldId, newId]) {
      const content = await mine.findContent(id, buyer);
      assert.equal(content.title, 'V2');
      assert.equal(content.units[0].lessons[0].blocks.length, 2);
      assert.doesNotMatch(JSON.stringify([content, list]), /correctIndex/);
    }
    await assert.rejects(mine.findContent(newId, stranger), error => error.status === 403);
    assert.deepEqual(await mine.checkQuiz(oldId, { blockId: 'q1', answer: 1 }, buyer), { correct: true });
    assert.deepEqual(await mine.checkQuiz(oldId, { blockId: 'q1', answer: 0 }, buyer), { correct: false });
    await assert.rejects(mine.checkQuiz(oldId, { blockId: 't1', answer: 0 }, buyer), error => error.status === 404);
    await assert.rejects(mine.checkQuiz(oldId, { blockId: 'q1', answer: 1 }, stranger), error => error.status === 403);

    // Tiến độ: chỉ người sở hữu ghi được, giữ nguyên qua các phiên bản, có thêm bài mới thì chưa hoàn thành.
    const stats = completedCourses => ({ purchasedCourses: 1, totalSpent: 1000, completedCourses });
    const mark = (completed, lessonId = 'l1', actor = buyer) => mine.setLessonCompleted(oldId, { lessonId, completed }, actor);
    assert.deepEqual(await mine.findStats(buyer), stats(0));
    await assert.rejects(mark(true, 'l1', stranger), error => error.status === 403);
    await assert.rejects(mark(true, 'không-có'), error => error.status === 404);
    await Promise.all([mark(true), mark(true)]);
    assert.deepEqual((await CourseProgress.find({ userId: buyer.id }).lean()).map(item => item.lessonIds), [['l1']]);
    assert.deepEqual((await mine.findContent(newId, buyer)).completedLessonIds, ['l1']);
    assert.deepEqual(await mine.findStats(buyer), stats(1));
    assert.deepEqual(await mine.findStats(stranger), { purchasedCourses: 0, totalSpent: 0, completedCourses: 0 });
    await mark(false);
    assert.deepEqual(await mine.findStats(buyer), stats(0));
    await mark(true);
    const twoLessons = lessonCourse([text]);
    twoLessons.courseData[0].items.push({ id: 'l2', title: 'Bài mới' });
    await courses.updateDraft(group, twoLessons, teacher);
    await courses.publishDraft(group, teacher);
    assert.deepEqual(await mine.findStats(buyer), stats(0));
    await mark(true, 'l2');
    assert.deepEqual(await mine.findStats(buyer), stats(1));

    // Giảng viên gỡ khóa học xuống: người đã mua vẫn học được.
    await courses.unpublish(group, teacher);
    assert.equal((await mine.findMine(buyer)).length, 1);
    assert.equal((await mine.findContent(oldId, buyer)).units.length, 1);

    // Khóa do admin tạo chỉ có giáo trình; admin xác nhận đăng ký cũng là sở hữu, đăng ký chờ thì không.
    await Course.create({ id: base + 50, title: 'Admin', status: 'published' });
    await Syllabus.create({ id: base + 51, courseId: base + 50, orderIndex: 1, title: 'Chương', description: 'Mô tả' });
    await Registration.create({ id: base + 52, userId: buyer.id, courseId: base + 50, contactName: 'B', contactEmail: 'b@test.invalid' });
    await assert.rejects(mine.findContent(base + 50, buyer), error => error.status === 403);
    await Registration.updateOne({ id: base + 52 }, { $set: { status: 'confirmed' } });
    assert.equal((await mine.findMine(buyer)).length, 2);
    assert.deepEqual((await mine.findContent(base + 50, buyer)).units, [{ id: String(base + 51), title: 'Chương', description: 'Mô tả', lessons: [] }]);
    // Đăng ký do admin xác nhận không có đơn thanh toán nên không cộng tiền; khóa chưa có bài học thì không tính là hoàn thành.
    assert.deepEqual(await mine.findStats(buyer), { purchasedCourses: 2, totalSpent: 1000, completedCourses: 1 });
  } finally {
    await CourseProgress.deleteMany({ userId: buyer.id });
    await Syllabus.deleteMany({ courseId: { $gte: base } });
    await Course.deleteMany({ $or: [{ teacherId: base }, { id: base + 50 }] });
    await Payment.deleteMany({ userId: buyer.id });
    await Registration.deleteMany({ userId: buyer.id });
    await User.deleteOne({ id: buyer.id });
    await Teacher.deleteOne({ id: base });
    await Counter.deleteMany({ _id: { $in: counters } });
    await mongoose.disconnect();
  }
});
