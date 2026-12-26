const { test } = require('node:test');
const assert = require('node:assert/strict');

test('class creation checks referenced course and assigned teacher', async () => {
  const Course = require('../src/models/course.model');
  const Teacher = require('../src/models/teacher.model');
  const Class = require('../src/models/class.model');
  const ids = require('../src/services/id.service');
  const service = require('../src/services/class.service');
  const originals = [Course.exists, Teacher.exists, Class.create, ids.getNextId];
  let saved;
  Course.exists = async () => ({ id: 1 });
  Teacher.exists = async () => ({ id: 2 });
  ids.getNextId = async () => 3;
  Class.create = async data => { saved = data; return data; };
  try {
    await service.create({ courseId: 1, teacherId: 2, className: 'A', startDate: new Date(), role: 'admin' }, { id: 4, role: 'admin' });
    assert.equal(saved.id, 3);
    assert.equal(saved.courseId, 1);
    assert.equal(saved.teacherId, 2);
    assert.equal(saved.role, undefined);
    Course.exists = async () => null;
    await assert.rejects(service.create({ courseId: 1, teacherId: 2 }, { id: 4, role: 'admin' }), e => e.status === 404);
  } finally { [Course.exists, Teacher.exists, Class.create, ids.getNextId] = originals; }
});

test('class update refuses edits from another teacher', async () => {
  const Class = require('../src/models/class.model');
  const Teacher = require('../src/models/teacher.model');
  const service = require('../src/services/class.service');
  const originals = [Class.findOne, Teacher.findOne];
  let saved = false;
  Class.findOne = async () => ({ id: 1, teacherId: 2, save: async () => { saved = true; } });
  Teacher.findOne = async () => ({ id: 3 });
  try {
    await assert.rejects(service.update(1, { className: 'B' }, { id: 8, role: 'teacher' }), e => e.status === 403);
    assert.equal(saved, false);
  } finally { [Class.findOne, Teacher.findOne] = originals; }
});

test('class and schedule updates reject end dates before persisted start dates', async () => {
  const Class = require('../src/models/class.model');
  const Schedule = require('../src/models/schedule.model');
  const classService = require('../src/services/class.service');
  const scheduleService = require('../src/services/schedule.service');
  const originals = [Class.findOne, Schedule.findOne];
  const start = new Date('2027-01-02');
  Class.findOne = async () => ({ id: 1, teacherId: 2, startDate: start, save: async () => { throw new Error('unexpected save'); } });
  Schedule.findOne = async () => ({ id: 3, classId: 1, startTime: start, save: async () => { throw new Error('unexpected save'); } });
  try {
    const actor = { id: 7, role: 'admin' };
    await assert.rejects(classService.update(1, { endDate: new Date('2027-01-01') }, actor), error => error.status === 400);
    await assert.rejects(scheduleService.update(3, { endTime: new Date('2027-01-01') }, actor), error => error.status === 400);
  } finally { [Class.findOne, Schedule.findOne] = originals; }
});

test('schedule create restricts class access and ignores privileged fields', async () => {
  const Class = require('../src/models/class.model');
  const Schedule = require('../src/models/schedule.model');
  const ids = require('../src/services/id.service');
  const service = require('../src/services/schedule.service');
  const originals = [Class.findOne, Schedule.create, ids.getNextId];
  let saved;
  Class.findOne = async () => ({ id: 1, teacherId: 2 });
  ids.getNextId = async () => 5;
  Schedule.create = async data => { saved = data; return data; };
  try {
    await service.create({ classId: 1, sessionTitle: 'Lesson', sessionNumber: 1, startTime: new Date(), endTime: new Date(), status: 'completed' }, { id: 4, role: 'admin' });
    assert.equal(saved.status, 'upcoming');
    assert.equal(saved.id, 5);
    await assert.rejects(service.create({ classId: 1 }, { id: 4, role: 'student' }), e => e.status === 403);
  } finally { [Class.findOne, Schedule.create, ids.getNextId] = originals; }
});

test('class schedule reads require enrollment for students', async () => {
  const Enrollment = require('../src/models/class-enrollment.model');
  const Schedule = require('../src/models/schedule.model');
  const service = require('../src/services/schedule.service');
  const originals = [Enrollment.exists, Schedule.find];
  let read = false;
  Enrollment.exists = async () => null;
  Schedule.find = () => { read = true; throw new Error('unexpected read'); };
  try {
    await assert.rejects(service.findByClass(1, { id: 4, role: 'student' }), error => error.status === 403);
    assert.equal(read, false);
  } finally { [Enrollment.exists, Schedule.find] = originals; }
});

test('teacher course creation uses the authenticated teacher profile', async () => {
  const Course = require('../src/models/course.model');
  const Teacher = require('../src/models/teacher.model');
  const ids = require('../src/services/id.service');
  const service = require('../src/services/course.service');
  const originals = [Course.create, Teacher.findOne, ids.getNextId];
  let saved;
  Teacher.findOne = async () => ({ id: 2, userId: 7 });
  ids.getNextId = async () => 9;
  Course.create = async data => { saved = data; return data; };
  try {
    await service.create({ title: 'A', teacherId: 99, status: 'published', price: 100 }, { id: 7, role: 'teacher' });
    assert.equal(saved.id, 9);
    assert.equal(saved.teacherId, 2);
    assert.equal(saved.status, 'draft');
  } finally { [Course.create, Teacher.findOne, ids.getNextId] = originals; }
});

test('syllabus creation verifies course ownership and sanitizes HTML', async () => {
  const Course = require('../src/models/course.model');
  const Teacher = require('../src/models/teacher.model');
  const Syllabus = require('../src/models/course-syllabus.model');
  const ids = require('../src/services/id.service');
  const service = require('../src/services/course-syllabus.service');
  const originals = [Course.findOne, Teacher.findOne, Syllabus.create, ids.getNextId];
  let saved;
  Course.findOne = async () => ({ id: 1, teacherId: 2 });
  Teacher.findOne = async () => ({ id: 2, userId: 7 });
  ids.getNextId = async () => 9;
  Syllabus.create = async data => { saved = data; return data; };
  try {
    await service.create({ courseId: 1, title: 'Lesson', description: '<b>Hi</b><script>bad()</script>' }, { id: 7, role: 'teacher' });
    assert.equal(saved.courseId, 1);
    assert.equal(saved.description, '<b>Hi</b>');
    await service.create({ courseId: 1, title: 'Lesson', description: '[{"title":"<img src=x onerror=bad()>Hello"}]' }, { id: 7, role: 'teacher' });
    assert.equal(JSON.stringify(JSON.parse(saved.description)).includes('onerror'), false);
    Teacher.findOne = async () => ({ id: 3 });
    await assert.rejects(service.create({ courseId: 1, title: 'Lesson' }, { id: 7, role: 'teacher' }), e => e.status === 403);
  } finally { [Course.findOne, Teacher.findOne, Syllabus.create, ids.getNextId] = originals; }
});

test('syllabus update sanitizes title and description', async () => {
  const Course = require('../src/models/course.model');
  const Syllabus = require('../src/models/course-syllabus.model');
  const service = require('../src/services/course-syllabus.service');
  const originals = [Course.findOne, Syllabus.findOne];
  const item = { id: 1, courseId: 2, save: async function () { return this; } };
  Course.findOne = async () => ({ id: 2 });
  Syllabus.findOne = async () => item;
  try {
    await service.update(1, { title: 'Title<script>bad()</script>', description: '<b>safe</b><script>bad()</script>' }, { id: 4, role: 'admin' });
    assert.equal(item.title, 'Title');
    assert.equal(item.description, '<b>safe</b>');
  } finally { [Course.findOne, Syllabus.findOne] = originals; }
});

test('learning validators reject unsafe identifiers and privileged fields', () => {
  const { validateEnrollmentCreate, validateEnrollmentBulk, validateEnrollmentStatus, validateClassUpdate, validateClassCreate, validateScheduleCreate, validateCourseUpdate, validateSyllabusCreate } = require('../src/validators/learning.validator');
  assert.deepEqual(validateEnrollmentCreate({ classId: '2', userId: '3', status: 'completed' }), { classId: 2, userId: 3 });
  assert.throws(() => validateEnrollmentCreate({ classId: '01', userId: 3 }), error => error.status === 400);
  assert.deepEqual(validateClassUpdate({ className: ' A ', teacherId: 99, courseId: 50 }), { className: 'A' });
  assert.throws(() => validateClassUpdate({ status: 'invalid' }), error => error.status === 400);
  assert.deepEqual(validateEnrollmentBulk({ classId: '2', userIds: ['3', 4] }), { classId: 2, userIds: [3, 4] });
  assert.throws(() => validateEnrollmentBulk({ classId: 2, userIds: [] }), error => error.status === 400);
  assert.deepEqual(validateEnrollmentStatus({ status: 'active', userId: 99 }), { status: 'active' });
  assert.throws(() => validateEnrollmentStatus({ status: 'unknown' }), error => error.status === 400);
  const cls = validateClassCreate({ courseId: '2', teacherId: '3', className: ' X ', startDate: '2027-01-01', maxStudents: '10' });
  assert.equal(cls.courseId, 2); assert.equal(cls.teacherId, 3); assert.equal(cls.className, 'X'); assert.equal(cls.maxStudents, 10);
  assert.throws(() => validateClassCreate({ courseId: 2, teacherId: 3, className: 'X', startDate: 'bad' }), error => error.status === 400);
  assert.throws(() => validateScheduleCreate({ classId: 2, sessionTitle: 'A', sessionNumber: 1, startTime: '2027-01-02', endTime: '2027-01-01' }), error => error.status === 400);
  assert.deepEqual(validateCourseUpdate({ title: ' A ', status: 'published', price: 100 }), { title: 'A', price: 100 });
  assert.throws(() => validateCourseUpdate({ price: 1.5 }), error => error.status === 400);
  assert.deepEqual(validateSyllabusCreate({ courseId: '3', title: ' Unit ', orderIndex: 1 }), { courseId: 3, title: 'Unit', orderIndex: 1 });
});

test('draft retrieval uses the authenticated teacher and prefers a draft', async () => {
  const Course = require('../src/models/course.model');
  const Teacher = require('../src/models/teacher.model');
  const service = require('../src/services/course.service');
  const originals = [Course.findOne, Teacher.findOne];
  const filters = [];
  Teacher.findOne = async () => ({ id: 2 });
  Course.findOne = filter => {
    filters.push(filter);
    return { sort: async () => filter.status === 'draft' ? { id: 3, title: 'Draft' } : null };
  };
  try {
    const course = await service.getDraft('group-a', { id: 7, role: 'teacher' });
    assert.equal(course.title, 'Draft');
    assert.deepEqual(filters, [{ courseGroupId: 'group-a', teacherId: 2, status: 'draft' }]);
  } finally { [Course.findOne, Teacher.findOne] = originals; }
});

test('draft update does not reassign its course group or owner', async () => {
  const mongoose = require('mongoose');
  const Course = require('../src/models/course.model');
  const Teacher = require('../src/models/teacher.model');
  const service = require('../src/services/course.service');
  const originals = [Course.findOne, Teacher.findOne, mongoose.startSession];
  const draft = { id: 3, courseGroupId: 'group-a', teacherId: 2, status: 'draft', title: 'Old', save: async function () { return this; } };
  Teacher.findOne = async () => ({ id: 2 });
  Course.findOne = () => ({ sort: () => ({ session: async () => draft }) });
  mongoose.startSession = async () => ({ withTransaction: async fn => fn(), endSession: async () => {} });
  try {
    await service.updateDraft('group-a', { courseGroupId: 'group-b', teacherId: 5, status: 'published', title: 'New' }, { id: 7, role: 'teacher' });
    assert.equal(draft.courseGroupId, 'group-a');
    assert.equal(draft.teacherId, 2);
    assert.equal(draft.status, 'draft');
    assert.equal(draft.title, 'New');
  } finally { [Course.findOne, Teacher.findOne, mongoose.startSession] = originals; }
});

test('unpublish limits updates to the authenticated teacher course group', async () => {
  const Course = require('../src/models/course.model');
  const Teacher = require('../src/models/teacher.model');
  const service = require('../src/services/course.service');
  const mongoose = require('mongoose');
  const originals = [Course.findOne, Course.updateMany, Teacher.findOne, mongoose.startSession];
  let updated, found;
  const latest = { id: 3, status: 'published', save: async function () { return this; } };
  Teacher.findOne = async () => ({ id: 2 });
  Course.findOne = filter => { found = filter; return { sort: () => ({ session: async () => latest }) }; };
  mongoose.startSession = async () => ({ withTransaction: async fn => fn(), endSession: async () => {} });
  Course.updateMany = async (...args) => { updated = args; };
  try {
    assert.deepEqual(await service.unpublish('group-a', { id: 7, role: 'teacher' }), { courseGroupId: 'group-a', status: 'draft' });
    assert.deepEqual([found.courseGroupId, found.teacherId], ['group-a', 2]);
    assert.deepEqual(updated[0], { courseGroupId: 'group-a', teacherId: 2, status: 'published', id: { $ne: 3 } });
    assert.equal(latest.status, 'draft');
  } finally { [Course.findOne, Course.updateMany, Teacher.findOne, mongoose.startSession] = originals; }
});

test('lecturer list requires a teacher profile and restricts the query to it', async () => {
  const Course = require('../src/models/course.model');
  const Teacher = require('../src/models/teacher.model');
  const service = require('../src/services/course.service');
  const originals = [Course.aggregate, Teacher.findOne];
  let pipeline;
  Teacher.findOne = async () => ({ id: 2 });
  Course.aggregate = async value => { pipeline = value; return [{ id: 3, teacherId: 2, title: 'Course' }]; };
  try {
    const list = await service.findMine({ id: 7, role: 'teacher' });
    assert.equal(list[0].id, 3);
    assert.deepEqual(pipeline[0], { $match: { teacherId: 2, status: { $ne: 'archived' } } });
    await assert.rejects(service.findMine({ id: 7, role: 'student' }), error => error.status === 403);
  } finally { [Course.aggregate, Teacher.findOne] = originals; }
});
