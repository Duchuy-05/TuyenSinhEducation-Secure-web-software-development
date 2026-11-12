const { test } = require('node:test');
const assert = require('node:assert/strict');

test('staged learning router validates input and passes authorization to controllers', async () => {
  process.env.CLOUDINARY_CLOUD_NAME = 'test';
  process.env.CLOUDINARY_API_KEY = 'test';
  process.env.CLOUDINARY_API_SECRET = 'test';
  process.env.ACCESS_TOKEN_SECRET = 'staging-test-secret';
  const express = require('express');
  const jwt = require('jsonwebtoken');
  const { sendError } = require('../src/middlewares/error.middleware');
  const service = require('../src/services/class.service');
  const syllabusService = require('../src/services/course-syllabus.service');
  const old = service.create;
  const oldSyllabus = syllabusService.findByCourse;
  let captured;
  let courseIdentifier;
  service.create = async (data, actor) => { captured = { data, actor }; return { id: 1, ...data }; };
  syllabusService.findByCourse = async id => { courseIdentifier = id; return []; };
  const app = express();
  app.use(express.json());
  app.use(require('cookie-parser')());
  app.use(require('../src/routers/staging/learning'));
  app.use(sendError);
  const server = app.listen(0);
  try {
    const token = jwt.sign({ id: 7, role: 'teacher' }, process.env.ACCESS_TOKEN_SECRET);
    const headers = { 'content-type': 'application/json', cookie: `access_token=${token}` };
    const base = `http://127.0.0.1:${server.address().port}`;
    const result = await fetch(`${base}/classes`, { method: 'POST', headers, body: JSON.stringify({ courseId: '3', className: ' A ', startDate: '2027-01-01', teacherId: 99 }) });
    assert.equal(result.status, 201);
    assert.equal(captured.data.className, 'A');
    assert.equal(captured.data.courseId, 3);
    assert.deepEqual(captured.actor, { id: 7, role: 'teacher' });
    const denied = await fetch(`${base}/classes`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(denied.status, 401);
    const syllabus = await fetch(`${base}/courses/group-example/syllabi`);
    assert.equal(syllabus.status, 200);
    assert.equal(courseIdentifier, 'group-example');
  } finally { service.create = old; syllabusService.findByCourse = oldSyllabus; await new Promise(resolve => server.close(resolve)); }
});
