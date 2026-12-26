const { test } = require('node:test');
const assert = require('node:assert/strict');

test('replica set enforces enrollment uniqueness and class ownership', { skip: !process.env.LEARNING_MONGODB_URI && 'LEARNING_MONGODB_URI is not configured' }, async () => {
  const mongoose = require('mongoose');
  const Counter = require('../src/models/counter.model');
  const User = require('../src/models/user.model');
  const Teacher = require('../src/models/teacher.model');
  const Class = require('../src/models/class.model');
  const Enrollment = require('../src/models/class-enrollment.model');
  const ids = require('../src/services/id.service');
  const service = require('../src/services/class-enrollment.service');
  const base = Date.now();
  await mongoose.connect(process.env.LEARNING_MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
  try {
    await Promise.all([User.createIndexes(), Teacher.createIndexes(), Class.createIndexes(), Enrollment.createIndexes()]);
    await User.create({ id: base, fullName: 'Test', email: `learning-${base}@example.test` });
    await Teacher.create({ id: base + 1, userId: base + 2, fullName: 'Teacher' });
    await Class.create({ id: base + 3, courseId: base + 4, teacherId: base + 1, className: 'Test', startDate: new Date() });
    await ids.initializeCounter('class_enrollments', base);
    const teacher = { id: base + 2, role: 'teacher' };
    const result = await Promise.allSettled([
      service.create({ classId: base + 3, userId: base }, teacher),
      service.create({ classId: base + 3, userId: base }, teacher),
    ]);
    assert.equal(result.filter(item => item.status === 'fulfilled').length, 1);
    assert.equal(result.filter(item => item.status === 'rejected' && item.reason.status === 409).length, 1);
    assert.equal(await Enrollment.countDocuments({ classId: base + 3, userId: base }), 1);
    await assert.rejects(service.create({ classId: base + 3, userId: base }, { id: base + 5, role: 'teacher' }), error => error.status === 403);
  } finally {
    await Enrollment.deleteMany({ classId: base + 3, userId: base });
    await Class.deleteOne({ id: base + 3 });
    await Teacher.deleteOne({ id: base + 1 });
    await User.deleteOne({ id: base });
    await Counter.deleteOne({ _id: 'class_enrollments' });
    await mongoose.disconnect();
  }
});

test('publishing rolls back archived versions when syllabus persistence fails', { skip: !process.env.LEARNING_MONGODB_URI && 'LEARNING_MONGODB_URI is not configured' }, async () => {
  const mongoose = require('mongoose');
  const Counter = require('../src/models/counter.model');
  const Teacher = require('../src/models/teacher.model');
  const Course = require('../src/models/course.model');
  const Syllabus = require('../src/models/course-syllabus.model');
  const ids = require('../src/services/id.service');
  const service = require('../src/services/course.service');
  const base = Date.now();
  const group = `learning-${base}`;
  const insertMany = Syllabus.insertMany;
  await mongoose.connect(process.env.LEARNING_MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
  try {
    await Teacher.create({ id: base, userId: base + 1, fullName: 'Teacher' });
    await Course.create([{ id: base + 2, teacherId: base, courseGroupId: group, title: 'Old', status: 'published' }, { id: base + 3, teacherId: base, courseGroupId: group, title: 'Draft', status: 'draft', courseData: [{ title: 'Unit', items: [{ id: 'l', title: 'Lesson' }] }], blocks: { l: [{ id: 'b', type: 'text', data: { content: 'x' } }] } }]);
    await ids.initializeCounter('course_syllabuses', base);
    Syllabus.insertMany = async () => { throw new Error('injected syllabus failure'); };
    await assert.rejects(service.publishDraft(group, { id: base + 1, role: 'teacher' }), /injected syllabus failure/);
    assert.equal((await Course.findOne({ id: base + 2 })).status, 'published');
    assert.equal((await Course.findOne({ id: base + 3 })).status, 'draft');
    Syllabus.insertMany = insertMany;
    await service.publishDraft(group, { id: base + 1, role: 'teacher' });
    assert.equal((await Course.findOne({ id: base + 2 })).status, 'archived');
    assert.equal((await Course.findOne({ id: base + 3 })).status, 'published');
    assert.equal(await Syllabus.countDocuments({ courseId: base + 3 }), 1);
  } finally {
    Syllabus.insertMany = insertMany;
    await Syllabus.deleteMany({ courseId: base + 3 });
    await Course.deleteMany({ courseGroupId: group });
    await Teacher.deleteOne({ id: base });
    await Counter.deleteOne({ _id: 'course_syllabuses' });
    await mongoose.disconnect();
  }
});

test('published catalog returns latest versions with safe teacher details', { skip: !process.env.LEARNING_MONGODB_URI && 'LEARNING_MONGODB_URI is not configured' }, async () => {
  const mongoose = require('mongoose');
  const Teacher = require('../src/models/teacher.model');
  const Course = require('../src/models/course.model');
  const service = require('../src/services/course.service');
  const base = Date.now();
  const group = `catalog-${base}`;
  await mongoose.connect(process.env.LEARNING_MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
  try {
    await Teacher.create({ id: base, fullName: 'Teacher', bio: 'Biography' });
    await Course.create([
      { id: base + 1, teacherId: base, courseGroupId: group, title: 'Older', status: 'published', createdAt: new Date('2020-01-01') },
      { id: base + 2, teacherId: base, courseGroupId: group, title: 'Latest', status: 'published', createdAt: new Date('2021-01-01'), courseData: [{ title: 'Private draft detail' }] },
      { id: base + 3, teacherId: base, courseGroupId: group, title: 'Draft', status: 'draft' },
    ]);
    const result = (await service.findPublished()).filter(item => item.courseGroupId === group);
    assert.equal(result.length, 1);
    assert.equal(result[0].title, 'Latest');
    assert.equal(result[0].teacher.fullName, 'Teacher');
    assert.equal(result[0].teacher._id, undefined);
    assert.equal(result[0].courseData, undefined);
    assert.equal(result[0].teacher.bio, undefined);
  } finally {
    await Course.deleteMany({ courseGroupId: group });
    await Teacher.deleteOne({ id: base });
    await mongoose.disconnect();
  }
});

test('published catalog pagination counts groups and has stable pages', { skip: !process.env.LEARNING_MONGODB_URI && 'LEARNING_MONGODB_URI is not configured' }, async () => {
  const mongoose = require('mongoose');
  const Course = require('../src/models/course.model');
  const service = require('../src/services/course.service');
  const base = Date.now();
  const prefix = `page-${base}`;
  await mongoose.connect(process.env.LEARNING_MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
  try {
    await Course.create([
      { id: base, courseGroupId: `${prefix}-a`, title: 'A', status: 'published', createdAt: new Date('2021-01-01') },
      { id: base + 1, courseGroupId: `${prefix}-a`, title: 'A newer', status: 'published', createdAt: new Date('2022-01-01') },
      { id: base + 2, courseGroupId: `${prefix}-b`, title: 'B', status: 'published', createdAt: new Date('2021-01-01') },
    ]);
    const first = await service.findPublishedPage(1, 1);
    const second = await service.findPublishedPage(2, 1);
    assert.equal(first.total, 2);
    assert.equal(first.totalPages, 2);
    assert.equal(first.data[0].title, 'A newer');
    assert.equal(second.data[0].title, 'B');
  } finally {
    await Course.deleteMany({ courseGroupId: { $in: [`${prefix}-a`, `${prefix}-b`] } });
    await mongoose.disconnect();
  }
});

test('published course detail resolves syllabus by numeric courseId', { skip: !process.env.LEARNING_MONGODB_URI && 'LEARNING_MONGODB_URI is not configured' }, async () => {
  const mongoose = require('mongoose');
  const Course = require('../src/models/course.model');
  const Syllabus = require('../src/models/course-syllabus.model');
  const Teacher = require('../src/models/teacher.model');
  const service = require('../src/services/course.service');
  const base = Date.now();
  await mongoose.connect(process.env.LEARNING_MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
  try {
    await Teacher.create({ id: base, fullName: 'Teacher' });
    await Course.create({ id: base + 1, teacherId: base, courseGroupId: `detail-${base}`, title: 'Course', status: 'published' });
    await Syllabus.create({ id: base + 2, courseId: base + 1, title: 'Unit', orderIndex: 1, description: '[{"title":"Lesson"}]' });
    const detail = await service.findPublishedById(base + 1);
    assert.equal(detail.teacher.id, base);
    assert.deepEqual(detail.syllabus[0].lessons, [{ title: 'Lesson' }]);
    const syllabi = await require('../src/services/course-syllabus.service').findByCourse(base + 1);
    assert.equal(syllabi[0].course.id, base + 1);
    assert.deepEqual(syllabi[0].lessons, [{ title: 'Lesson' }]);
    const groupedSyllabi = await require('../src/services/course-syllabus.service').findByCourse(`detail-${base}`);
    assert.equal(groupedSyllabi[0].course.id, base + 1);
    assert.equal(await service.findPublishedById(base + 3), null);
  } finally {
    await Syllabus.deleteOne({ id: base + 2 });
    await Course.deleteOne({ id: base + 1 });
    await Teacher.deleteOne({ id: base });
    await mongoose.disconnect();
  }
});

test('class list hydrates numeric course and schedule references', { skip: !process.env.LEARNING_MONGODB_URI && 'LEARNING_MONGODB_URI is not configured' }, async () => {
  const mongoose = require('mongoose');
  const Course = require('../src/models/course.model');
  const Class = require('../src/models/class.model');
  const Teacher = require('../src/models/teacher.model');
  const Schedule = require('../src/models/schedule.model');
  const service = require('../src/services/class.service');
  const base = Date.now();
  await mongoose.connect(process.env.LEARNING_MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
  try {
    await Teacher.create({ id: base, fullName: 'Teacher' });
    await Course.create({ id: base + 1, title: 'Course' });
    await Class.create({ id: base + 2, teacherId: base, courseId: base + 1, className: 'Class', startDate: new Date() });
    await Schedule.create({ id: base + 3, classId: base + 2, sessionTitle: 'Session', sessionNumber: 1, startTime: new Date(), endTime: new Date() });
    const result = (await service.findAll()).find(item => item.id === base + 2);
    assert.equal(result.course.id, base + 1);
    assert.equal(result.teacher.id, base);
    assert.equal(result.schedules[0].id, base + 3);
    assert.equal(result._id, undefined);
  } finally {
    await Schedule.deleteOne({ id: base + 3 });
    await Class.deleteOne({ id: base + 2 });
    await Course.deleteOne({ id: base + 1 });
    await Teacher.deleteOne({ id: base });
    await mongoose.disconnect();
  }
});

test('upcoming schedules include only active enrollments and resolve class and course', { skip: !process.env.LEARNING_MONGODB_URI && 'LEARNING_MONGODB_URI is not configured' }, async () => {
  const mongoose = require('mongoose');
  const Course = require('../src/models/course.model');
  const Class = require('../src/models/class.model');
  const Schedule = require('../src/models/schedule.model');
  const Enrollment = require('../src/models/class-enrollment.model');
  const service = require('../src/services/schedule.service');
  const base = Date.now();
  await mongoose.connect(process.env.LEARNING_MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
  try {
    await Course.create({ id: base, title: 'Course' });
    await Class.create({ id: base + 1, courseId: base, teacherId: base + 2, className: 'Class', startDate: new Date() });
    await Enrollment.create({ id: base + 3, classId: base + 1, userId: base + 4, enrolledAt: new Date(), status: 'active' });
    await Schedule.create({ id: base + 5, classId: base + 1, sessionTitle: 'Session', sessionNumber: 1, startTime: new Date(Date.now() + 60000), endTime: new Date(Date.now() + 120000) });
    const result = await service.findUpcomingForUser({ id: base + 4, role: 'student' });
    assert.equal(result.length, 1);
    assert.equal(result[0].class.course.id, base);
    assert.equal(result[0]._id, undefined);
    assert.deepEqual(await service.findUpcomingForUser({ id: base + 6, role: 'student' }), []);
  } finally {
    await Schedule.deleteOne({ id: base + 5 });
    await Enrollment.deleteOne({ id: base + 3 });
    await Class.deleteOne({ id: base + 1 });
    await Course.deleteOne({ id: base });
    await mongoose.disconnect();
  }
});

test('bulk enrollment is atomic for a missing user and skips existing members', { skip: !process.env.LEARNING_MONGODB_URI && 'LEARNING_MONGODB_URI is not configured' }, async () => {
  const mongoose = require('mongoose');
  const Counter = require('../src/models/counter.model');
  const User = require('../src/models/user.model');
  const Class = require('../src/models/class.model');
  const Enrollment = require('../src/models/class-enrollment.model');
  const ids = require('../src/services/id.service');
  const service = require('../src/services/class-enrollment.service');
  const base = Date.now();
  await mongoose.connect(process.env.LEARNING_MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
  try {
    await User.create([{ id: base, fullName: 'A', email: `a-${base}@example.test` }, { id: base + 1, fullName: 'B', email: `b-${base}@example.test` }]);
    await Class.create({ id: base + 2, courseId: base + 3, teacherId: base + 4, className: 'Class', startDate: new Date() });
    await ids.initializeCounter('class_enrollments', base);
    await Enrollment.create({ id: base + 10, classId: base + 2, userId: base, enrolledAt: new Date() });
    const actor = { id: 1, role: 'admin' };
    await assert.rejects(service.bulkCreate({ classId: base + 2, userIds: [base + 1, base + 9] }, actor), error => error.status === 404);
    assert.equal(await Enrollment.countDocuments({ classId: base + 2 }), 1);
    const created = await service.bulkCreate({ classId: base + 2, userIds: [base, base + 1, base + 1] }, actor);
    assert.equal(created.length, 1);
    assert.equal(await Enrollment.countDocuments({ classId: base + 2 }), 2);
  } finally {
    await Enrollment.deleteMany({ classId: base + 2 });
    await Class.deleteOne({ id: base + 2 });
    await User.deleteMany({ id: { $in: [base, base + 1] } });
    await Counter.deleteOne({ _id: 'class_enrollments' });
    await mongoose.disconnect();
  }
});

test('bulk schedules are atomic when a session is invalid', { skip: !process.env.LEARNING_MONGODB_URI && 'LEARNING_MONGODB_URI is not configured' }, async () => {
  const mongoose = require('mongoose');
  const Counter = require('../src/models/counter.model');
  const Class = require('../src/models/class.model');
  const Schedule = require('../src/models/schedule.model');
  const ids = require('../src/services/id.service');
  const service = require('../src/services/schedule.service');
  const base = Date.now();
  await mongoose.connect(process.env.LEARNING_MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
  try {
    await Class.create({ id: base, courseId: base + 1, teacherId: base + 2, className: 'Class', startDate: new Date() });
    await ids.initializeCounter('schedules', base);
    const time = { startTime: new Date(), endTime: new Date(Date.now() + 60000) };
    const actor = { id: 1, role: 'admin' };
    await assert.rejects(service.bulkCreate(base, [{ sessionTitle: 'A', ...time }, { ...time }], actor));
    assert.equal(await Schedule.countDocuments({ classId: base }), 0);
    const result = await service.bulkCreate(base, [{ sessionTitle: 'A', ...time }, { sessionTitle: 'B', ...time }], actor);
    assert.deepEqual(result.map(item => item.sessionNumber), [1, 2]);
  } finally {
    await Schedule.deleteMany({ classId: base });
    await Class.deleteOne({ id: base });
    await Counter.deleteOne({ _id: 'schedules' });
    await mongoose.disconnect();
  }
});

test('enrollment reads return safe user and class details', { skip: !process.env.LEARNING_MONGODB_URI && 'LEARNING_MONGODB_URI is not configured' }, async () => {
  const mongoose = require('mongoose');
  const User = require('../src/models/user.model');
  const Class = require('../src/models/class.model');
  const Course = require('../src/models/course.model');
  const Enrollment = require('../src/models/class-enrollment.model');
  const service = require('../src/services/class-enrollment.service');
  const base = Date.now();
  await mongoose.connect(process.env.LEARNING_MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
  try {
    await User.create({ id: base, fullName: 'Student', email: `student-${base}@example.test`, passwordHash: 'secret' });
    await Course.create({ id: base + 1, title: 'Course' });
    await Class.create({ id: base + 2, courseId: base + 1, teacherId: base + 3, className: 'Class', startDate: new Date() });
    await Enrollment.create({ id: base + 4, classId: base + 2, userId: base, enrolledAt: new Date() });
    const members = await service.findByClass(base + 2, { id: 1, role: 'admin' });
    assert.equal(members[0].user.fullName, 'Student');
    assert.equal(members[0].user.passwordHash, undefined);
    const classes = await service.findForUser({ id: base, role: 'student' });
    assert.equal(classes[0].class.course.id, base + 1);
  } finally {
    await Enrollment.deleteOne({ id: base + 4 });
    await Class.deleteOne({ id: base + 2 });
    await Course.deleteOne({ id: base + 1 });
    await User.deleteOne({ id: base });
    await mongoose.disconnect();
  }
});

test('syllabus bulk replacement rolls back on invalid input', { skip: !process.env.LEARNING_MONGODB_URI && 'LEARNING_MONGODB_URI is not configured' }, async () => {
  const mongoose = require('mongoose');
  const Counter = require('../src/models/counter.model');
  const Course = require('../src/models/course.model');
  const Syllabus = require('../src/models/course-syllabus.model');
  const ids = require('../src/services/id.service');
  const service = require('../src/services/course-syllabus.service');
  const base = Date.now();
  await mongoose.connect(process.env.LEARNING_MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
  try {
    await Course.create({ id: base, title: 'Course' });
    await Syllabus.create({ id: base + 1, courseId: base, title: 'Original' });
    await ids.initializeCounter('course_syllabuses', base + 10);
    const actor = { id: 1, role: 'admin' };
    await assert.rejects(service.replaceAll(base, [{ title: 'Valid' }, { title: '' }], actor));
    assert.equal((await Syllabus.findOne({ courseId: base })).title, 'Original');
    await service.replaceAll(base, [{ title: 'New', description: [{ title: 'Lesson' }] }], actor);
    const result = await Syllabus.find({ courseId: base });
    assert.equal(result.length, 1);
    assert.equal(result[0].title, 'New');
  } finally {
    await Syllabus.deleteMany({ courseId: base });
    await Course.deleteOne({ id: base });
    await Counter.deleteOne({ _id: 'course_syllabuses' });
    await mongoose.disconnect();
  }
});

test('editing a published-only group creates a separate draft and preserves public data', { skip: !process.env.LEARNING_MONGODB_URI && 'LEARNING_MONGODB_URI is not configured' }, async () => {
  const mongoose = require('mongoose');
  const Counter = require('../src/models/counter.model');
  const Teacher = require('../src/models/teacher.model');
  const Course = require('../src/models/course.model');
  const ids = require('../src/services/id.service');
  const service = require('../src/services/course.service');
  const base = Date.now();
  const group = `draft-${base}`;
  await mongoose.connect(process.env.LEARNING_MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
  try {
    await Teacher.create({ id: base, userId: base + 1, fullName: 'Teacher' });
    await Course.create({ id: base + 2, teacherId: base, courseGroupId: group, title: 'Public', status: 'published' });
    await ids.initializeCounter('courses', base + 10);
    const draft = await service.updateDraft(group, { title: 'Unpublished change' }, { id: base + 1, role: 'teacher' });
    const publicCourse = await Course.findOne({ id: base + 2 });
    assert.equal(publicCourse.title, 'Public');
    assert.equal(publicCourse.status, 'published');
    assert.notEqual(draft.id, publicCourse.id);
    assert.equal(draft.status, 'draft');
    assert.equal(draft.title, 'Unpublished change');
  } finally {
    await Course.deleteMany({ courseGroupId: group });
    await Teacher.deleteOne({ id: base });
    await Counter.deleteOne({ _id: 'courses' });
    await mongoose.disconnect();
  }
});

test('staged HTTP class endpoints persist and hydrate Mongo records', { skip: !process.env.LEARNING_MONGODB_URI && 'LEARNING_MONGODB_URI is not configured' }, async () => {
  process.env.CLOUDINARY_CLOUD_NAME = 'test';
  process.env.CLOUDINARY_API_KEY = 'test';
  process.env.CLOUDINARY_API_SECRET = 'test';
  process.env.ACCESS_TOKEN_SECRET = 'learning-http-test-secret';
  const mongoose = require('mongoose');
  const express = require('express');
  const jwt = require('jsonwebtoken');
  const Counter = require('../src/models/counter.model');
  const Course = require('../src/models/course.model');
  const Class = require('../src/models/class.model');
  const Teacher = require('../src/models/teacher.model');
  const ids = require('../src/services/id.service');
  const { sendError } = require('../src/middlewares/error.middleware');
  const base = Date.now();
  await mongoose.connect(process.env.LEARNING_MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
  const app = express();
  app.use(express.json());
  app.use(require('cookie-parser')());
  app.use(require('../src/routers/learning.router'));
  app.use(sendError);
  const server = app.listen(0);
  try {
    await Teacher.create({ id: base, fullName: 'Teacher' });
    await Course.create({ id: base + 1, title: 'Course' });
    await ids.initializeCounter('classes', base + 10);
    const token = jwt.sign({ id: 1, role: 'admin' }, process.env.ACCESS_TOKEN_SECRET);
    const headers = { cookie: `access_token=${token}`, 'content-type': 'application/json' };
    const url = `http://127.0.0.1:${server.address().port}/classes`;
    const created = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ courseId: base + 1, teacherId: base, className: 'Class', startDate: '2027-01-01' }) });
    assert.equal(created.status, 201);
    const item = (await created.json()).data;
    assert.equal(item.className, 'Class');
    assert.equal(item._id, undefined);
    const detail = await fetch(`${url}/${item.id}`);
    assert.equal(detail.status, 200);
    assert.equal((await detail.json()).data.course.id, base + 1);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await Class.deleteMany({ courseId: base + 1 });
    await Course.deleteOne({ id: base + 1 });
    await Teacher.deleteOne({ id: base });
    await Counter.deleteOne({ _id: 'classes' });
    await mongoose.disconnect();
  }
});

test('unpublish and republish keep the newest course version', { skip: !process.env.LEARNING_MONGODB_URI && 'LEARNING_MONGODB_URI is not configured' }, async () => {
  const mongoose = require('mongoose');
  const Counter = require('../src/models/counter.model');
  const Teacher = require('../src/models/teacher.model');
  const Syllabus = require('../src/models/course-syllabus.model');
  const Course = require('../src/models/course.model');
  const ids = require('../src/services/id.service');
  const service = require('../src/services/course.service');
  const base = Date.now();
  const actor = { id: base + 1, role: 'teacher' };
  const groups = [];
  await mongoose.connect(process.env.LEARNING_MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
  const versions = async group => (await Course.find({ courseGroupId: group }).sort({ id: 1 }).lean()).map(item => `${item.title}:${item.status}`);
  try {
    await Teacher.create({ id: base, userId: base + 1, fullName: 'Teacher' });
    await ids.initializeCounter('courses', base);
    await ids.initializeCounter('course_syllabuses', base);
    const content = { courseData: [{ title: 'Unit', items: [{ id: 'l', title: 'Lesson' }] }], blocks: { l: [{ id: 'b', type: 'text', data: { content: 'x' } }] } };
    // Gỡ bản đã xuất bản lần hai rồi đăng lại: phải là bản mới.
    const first = (await service.createDraft('Old', actor)).courseGroupId; groups.push(first);
    await service.updateDraft(first, content, actor);
    await service.publishDraft(first, actor);
    await service.updateDraft(first, { title: 'New' }, actor);
    await service.publishDraft(first, actor);
    await service.unpublish(first, actor);
    assert.deepEqual(await versions(first), ['Old:archived', 'New:draft']);
    await service.publishDraft(first, actor);
    assert.deepEqual(await versions(first), ['Old:archived', 'New:published']);
    // Gỡ khi đang có bản nháp mới hơn: giữ bản nháp, danh sách của giảng viên cũng hiện bản nháp.
    const second = (await service.createDraft('Live', actor)).courseGroupId; groups.push(second);
    await service.updateDraft(second, content, actor);
    await service.publishDraft(second, actor);
    await service.updateDraft(second, { title: 'Editing' }, actor);
    await service.unpublish(second, actor);
    assert.deepEqual(await versions(second), ['Live:archived', 'Editing:draft']);
    assert.equal((await service.findMine(actor)).find(item => item.courseGroupId === second).title, 'Editing');
    // Dữ liệu đã hỏng từ lỗi cũ (nhiều bản nháp): đăng bản mới nhất, không để sót bản nháp cũ.
    const third = `learning-${base}`; groups.push(third);
    await Course.create([{ id: base + 500, teacherId: base, courseGroupId: third, title: 'Old', status: 'draft' }]);
    await Course.create([{ id: base + 501, teacherId: base, courseGroupId: third, title: 'New', status: 'draft', ...content }]);
    await service.publishDraft(third, actor);
    assert.deepEqual(await versions(third), ['Old:archived', 'New:published']);
    assert.equal((await service.getDraft(third, actor)).title, 'New');
  } finally {
    await Course.deleteMany({ courseGroupId: { $in: groups } });
    await Teacher.deleteOne({ id: base });
    await Syllabus.deleteMany({ courseId: { $gte: base } });
    await Counter.deleteMany({ _id: { $in: ['courses', 'course_syllabuses'] } });
    await mongoose.disconnect();
  }
});

test('teachers delete only their own unused courses and see live courses with pending edits', { skip: !process.env.LEARNING_MONGODB_URI && 'LEARNING_MONGODB_URI is not configured' }, async () => {
  const mongoose = require('mongoose');
  const Counter = require('../src/models/counter.model');
  const Teacher = require('../src/models/teacher.model');
  const Course = require('../src/models/course.model');
  const Class = require('../src/models/class.model');
  const Syllabus = require('../src/models/course-syllabus.model');
  const Payment = require('../src/models/payment.model');
  const Registration = require('../src/models/registration.model');
  const ids = require('../src/services/id.service');
  const service = require('../src/services/course.service');
  const base = Date.now();
  const actor = { id: base + 1, role: 'teacher' };
  const other = { id: base + 3, role: 'teacher' };
  const admin = { id: 1, role: 'admin' };
  await mongoose.connect(process.env.LEARNING_MONGODB_URI, { serverSelectionTimeoutMS: 3000 });
  const republished = async () => {
    const group = (await service.createDraft('Old', actor)).courseGroupId;
    await service.updateDraft(group, { courseData: [{ title: 'Unit', items: [{ id: 'l', title: 'Lesson' }] }], blocks: { l: [{ id: 'b', type: 'text', data: { content: 'x' } }] } }, actor);
    const old = await service.publishDraft(group, actor);
    await service.updateDraft(group, { title: 'New' }, actor);
    return { group, oldId: old.id };
  };
  try {
    await Teacher.create([{ id: base, userId: base + 1, fullName: 'Teacher' }]);
    await Teacher.create([{ id: base + 2, userId: base + 3, fullName: 'Other' }]);
    await ids.initializeCounter('courses', base);
    await ids.initializeCounter('course_syllabuses', base);

    const { group, oldId } = await republished();
    const mine = async () => (await service.findMine(actor)).find(item => item.courseGroupId === group);
    let item = await mine();
    assert.deepEqual([item.title, item.status, item.isPublished], ['New', 'draft', true]);
    await service.publishDraft(group, actor);
    item = await mine();
    assert.deepEqual([item.title, item.status, item.isPublished], ['New', 'published', true]);
    await service.unpublish(group, actor);
    item = await mine();
    assert.deepEqual([item.status, item.isPublished], ['draft', false]);

    await assert.rejects(service.removeDraftGroup(group, other), error => error.status === 404);
    await assert.rejects(service.removeDraftGroup(group, { id: 9, role: 'student' }), error => error.status === 403);
    // Lớp học và thanh toán gắn với phiên bản cũ vẫn phải chặn xóa.
    await Class.collection.insertOne({ id: base, courseId: oldId });
    await assert.rejects(service.removeDraftGroup(group, actor), error => error.status === 409);
    await Class.collection.deleteOne({ id: base });
    await Payment.collection.insertOne({ id: base, courseId: oldId, status: 'paid', orderCode: String(base) });
    await assert.rejects(service.removeDraftGroup(group, actor), error => error.status === 409);
    assert.equal(await Course.countDocuments({ courseGroupId: group }), 2);
    await Payment.collection.deleteOne({ id: base });
    await Registration.collection.insertOne({ id: base, courseId: oldId });
    await service.removeDraftGroup(group, actor);
    assert.equal(await Course.countDocuments({ courseGroupId: group }), 0);
    assert.equal(await Syllabus.countDocuments({ courseId: { $gte: base } }), 0);
    assert.equal((await Registration.findOne({ id: base }).lean()).courseId, undefined);
    assert.equal(await mine(), undefined);

    const second = await republished();
    await service.remove(second.oldId, admin);
    assert.equal(await Course.countDocuments({ courseGroupId: second.group }), 0);
    // Khóa học admin đã xóa trước đây chỉ còn bản lưu trữ: không hiện thẻ hỏng cho giảng viên nữa.
    await Course.create([{ id: base + 900, teacherId: base, courseGroupId: `leftover-${base}`, title: 'Leftover', status: 'archived' }]);
    assert.deepEqual(await service.findMine(actor), []);
  } finally {
    await Course.deleteMany({ teacherId: base });
    await Syllabus.deleteMany({ courseId: { $gte: base } });
    for (const Model of [Class, Payment, Registration]) await Model.collection.deleteOne({ id: base });
    await Teacher.deleteMany({ id: { $in: [base, base + 2] } });
    await Counter.deleteMany({ _id: { $in: ['courses', 'course_syllabuses'] } });
    await mongoose.disconnect();
  }
});
