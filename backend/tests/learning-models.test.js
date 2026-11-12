const { test } = require('node:test');
const assert = require('node:assert/strict');

test('learning models retain numeric identifiers, collections, and original defaults', async () => {
  const Course = require('../src/models/course.model');
  const Class = require('../src/models/class.model');
  const Enrollment = require('../src/models/class-enrollment.model');
  const Syllabus = require('../src/models/course-syllabus.model');
  const Schedule = require('../src/models/schedule.model');
  const cases = [
    [Course, 'courses', { id: 1, title: 'Course', teacherId: 2 }, { format: 'online', status: 'draft', price: 0 }],
    [Class, 'classes', { id: 1, courseId: 1, teacherId: 2, className: 'Class', startDate: new Date() }, { maxStudents: 30, status: 'upcoming' }],
    [Enrollment, 'class_enrollments', { id: 1, classId: 1, userId: 2, enrolledAt: new Date() }, { status: 'active' }],
    [Syllabus, 'course_syllabuses', { id: 1, courseId: 1, title: 'Lesson' }, { orderIndex: 0 }],
    [Schedule, 'schedules', { id: 1, classId: 1, sessionTitle: 'Session', sessionNumber: 1, startTime: new Date(), endTime: new Date() }, { status: 'upcoming' }],
  ];
  for (const [Model, collection, input, defaults] of cases) {
    const document = new Model(input);
    await document.validate();
    assert.equal(Model.collection.name, collection);
    assert.equal(document.id, 1);
    for (const [key, value] of Object.entries(defaults)) assert.equal(document[key], value);
    assert.equal(Model.schema.options.id, false);
    assert.ok(Model.schema.indexes().some(([fields, options]) => fields.id === 1 && options.unique));
  }
  assert.ok(Enrollment.schema.indexes().some(([fields, options]) => fields.classId === 1 && fields.userId === 1 && options.unique));
});

test('learning models reject invalid IDs, states and monetary amounts', async () => {
  const Course = require('../src/models/course.model');
  const Enrollment = require('../src/models/class-enrollment.model');
  await assert.rejects(new Course({ id: Number.MAX_SAFE_INTEGER + 1, title: 'Invalid' }).validate());
  await assert.rejects(new Course({ id: 1, title: 'Invalid', price: 1.5 }).validate());
  await assert.rejects(new Enrollment({ id: 1, classId: 1, userId: 2, status: 'invalid', enrolledAt: new Date() }).validate());
});

test('course accepts nullable optional legacy numeric fields', async () => {
  const Course = require('../src/models/course.model');
  const course = new Course({ id: 1, title: 'Course', teacherId: null, userId: 12, sessionCount: null, discountPrice: null });
  await course.validate();
  assert.equal(course.userId, 12);
  assert.equal(require('../src/serializers/learning.serializer').serializeCourse(course).userId, 12);
});

test('learning serializers keep public course and enrollment fields and sanitize identities', () => {
  const { serializeCourse, serializeEnrollment } = require('../src/serializers/learning.serializer');
  const course = serializeCourse({ id: 1, title: 'A', price: 5, courseData: [{ title: 'Unit' }], _id: 'private', __v: 2, teacher: { id: 3, fullName: 'T', user: { id: 4, email: 't@example.test', passwordHash: 'secret' } } });
  assert.equal(course.id, 1);
  assert.deepEqual(course.courseData, [{ title: 'Unit' }]);
  assert.equal(course.teacher.user.email, 't@example.test');
  assert.equal(JSON.stringify(course).includes('secret'), false);
  assert.equal(course._id, undefined);
  const enrollment = serializeEnrollment({ id: 7, classId: 8, userId: 4, user: { id: 4, fullName: 'U', otpHash: 'secret' }, extra: 'private' });
  assert.equal(enrollment.user.fullName, 'U');
  assert.equal(enrollment.user.otpHash, undefined);
  assert.equal(enrollment.extra, undefined);
});

test('course serializer exposes syllabus lessons expected by existing clients', () => {
  const { serializeCourse } = require('../src/serializers/learning.serializer');
  const result = serializeCourse({ id: 1, title: 'A', syllabus: [{ id: 2, courseId: 1, orderIndex: 1, title: 'Unit', description: '[{"title":"Lesson"}]' }] });
  assert.deepEqual(result.syllabus[0].lessons, [{ title: 'Lesson' }]);
  assert.deepEqual(result.syllabus[0].items, [{ title: 'Lesson' }]);
});
