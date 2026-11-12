const { test } = require('node:test');
const assert = require('node:assert/strict');

test('enrollment controller passes validated data and actor to service', async () => {
  const service = require('../src/services/class-enrollment.service');
  const controller = require('../src/controllers/class-enrollment.controller');
  const old = service.create;
  let received;
  service.create = async (...args) => { received = args; return { id: 3, classId: 1, userId: 2, status: 'active', _id: 'private' }; };
  const response = { status(code) { this.code = code; return this; }, json(value) { this.body = value; return this; } };
  try {
    await controller.create({ user: { id: '7', role: 'teacher', extra: 'ignored' }, validated: { body: { classId: 1, userId: 2 } } }, response);
    assert.deepEqual(received, [{ classId: 1, userId: 2 }, { id: 7, role: 'teacher' }]);
    assert.equal(response.code, 201);
    assert.equal(response.body.data._id, undefined);
  } finally { service.create = old; }
});

test('class and schedule controllers serialize results and pass actors', async () => {
  const classService = require('../src/services/class.service');
  const scheduleService = require('../src/services/schedule.service');
  const classController = require('../src/controllers/class.controller');
  const scheduleController = require('../src/controllers/schedule.controller');
  const originals = [classService.create, scheduleService.create];
  const captured = [];
  classService.create = async (...args) => { captured.push(args); return { id: 1, className: 'Class', _id: 'private' }; };
  scheduleService.create = async (...args) => { captured.push(args); return { id: 2, classId: 1, sessionTitle: 'Session', __v: 1 }; };
  const response = { status(code) { this.code = code; return this; }, json(value) { this.body = value; return this; } };
  const request = { user: { id: '7', role: 'teacher' }, validated: { body: { classId: 1 } } };
  try {
    await classController.create(request, response);
    assert.equal(response.code, 201);
    assert.equal(response.body.data._id, undefined);
    await scheduleController.create(request, response);
    assert.equal(response.code, 201);
    assert.equal(response.body.data.__v, undefined);
    assert.deepEqual(captured.map(args => args[1]), [{ id: 7, role: 'teacher' }, { id: 7, role: 'teacher' }]);
  } finally { [classService.create, scheduleService.create] = originals; }
});

test('course and syllabus controllers return their service results without database fields', async () => {
  const courseService = require('../src/services/course.service');
  const syllabusService = require('../src/services/course-syllabus.service');
  const courseController = require('../src/controllers/course.controller');
  const syllabusController = require('../src/controllers/course-syllabus.controller');
  const originals = [courseService.findPublishedById, syllabusService.create];
  courseService.findPublishedById = async () => ({ id: 1, title: 'Course' });
  syllabusService.create = async () => ({ id: 2, courseId: 1, title: 'Unit', _id: 'private' });
  const response = { status(code) { this.code = code; return this; }, json(value) { this.body = value; return this; } };
  try {
    await courseController.getOne({ validated: { id: 1 } }, response);
    assert.equal(response.body.data.title, 'Course');
    await syllabusController.create({ user: { id: 7, role: 'admin' }, validated: { body: { courseId: 1, title: 'Unit' } } }, response);
    assert.equal(response.code, 201);
    assert.equal(response.body.data._id, undefined);
  } finally { [courseService.findPublishedById, syllabusService.create] = originals; }
});
