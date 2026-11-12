const { test } = require('node:test');
const assert = require('node:assert/strict');

test('content services enforce authorship and sanitize stored posts', { skip: !process.env.CONTENT_MONGODB_URI && 'CONTENT_MONGODB_URI is not configured' }, async () => {
  const mongoose = require('mongoose');
  const { URL } = require('node:url');
  const uri = process.env.CONTENT_MONGODB_URI;
  if (!new URL(uri).pathname.endsWith('_test')) throw new Error('A dedicated _test database is required');
  const Post = require('../src/models/post.model');
  const Announcement = require('../src/models/announcement.model');
  const Class = require('../src/models/class.model');
  const Teacher = require('../src/models/teacher.model');
  const Enrollment = require('../src/models/class-enrollment.model');
  const Counter = require('../src/models/counter.model');
  const ids = require('../src/services/id.service');
  const posts = require('../src/services/post.service');
  const announcements = require('../src/services/announcement.service');
  const base = Date.now();
  const admin = { id: base + 1, role: 'admin' };
  const teacher = { id: base + 2, role: 'teacher' };
  const student = { id: base + 3, role: 'student' };
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000 });
  try {
    await Promise.all([Post.createIndexes(), Announcement.createIndexes()]);
    await ids.initializeCounter('posts', base);
    await ids.initializeCounter('announcements', base);
    await Teacher.create({ id: base + 4, userId: teacher.id, fullName: 'Teacher' });
    await Class.create({ id: base + 5, courseId: base + 6, teacherId: base + 4, className: 'Class', startDate: new Date() });
    await Enrollment.create({ id: base + 7, classId: base + 5, userId: student.id, enrolledAt: new Date() });
    const post = await posts.create({ title: `Post ${base}`, content: '<p onclick="bad()">Text<script>alert(1)</script></p>', status: 'published' }, admin);
    assert.doesNotMatch(post.content, /script|onclick/i);
    assert.equal((await posts.findOne({ id: post.id })).id, post.id);
    await assert.rejects(posts.update(post.id, { title: 'Hacked' }, student), error => error.status === 403);
    const item = await announcements.create({ classId: base + 5, title: 'Class news', content: 'Hello', teacherId: 999 }, teacher);
    assert.equal(item.teacherId, base + 4);
    assert.equal((await announcements.findByClass(base + 5, student))[0].id, item.id);
    await assert.rejects(announcements.findByClass(base + 5, { id: base + 8, role: 'student' }), error => error.status === 403);
    await assert.rejects(announcements.update(item.id, { title: 'Bad' }, student), error => error.status === 403);
    const previousEnv = Object.fromEntries(['ACCESS_TOKEN_SECRET', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'].map(key => [key, process.env[key]]));
    Object.assign(process.env, { ACCESS_TOKEN_SECRET: 'content-mongo-test', CLOUDINARY_CLOUD_NAME: 'test', CLOUDINARY_API_KEY: 'test', CLOUDINARY_API_SECRET: 'test' });
    const express = require('express');
    const app = express();
    app.use(express.json()); app.use(require('cookie-parser')());
    app.use(require('../src/routers/pending/post.router'));
    app.use(require('../src/routers/pending/announcement.router'));
    app.use(require('../src/middlewares/error.middleware').sendError);
    const server = app.listen(0);
    try {
      const url = `http://127.0.0.1:${server.address().port}`;
      const token = require('jsonwebtoken').sign(student, process.env.ACCESS_TOKEN_SECRET);
      const response = await fetch(`${url}/announcements/my`, { headers: { cookie: `access_token=${token}` } });
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.data[0].id, item.id);
      assert.equal(body.data[0].teacher.fullName, 'Teacher');
      assert.equal(body.data[0].teacher._id, undefined);
      assert.equal((await fetch(`${url}/posts/${post.id}`)).status, 200);
      assert.equal((await fetch(`${url}/announcements/${item.id}`)).status, 401);
    } finally {
      await new Promise(resolve => server.close(resolve));
      for (const [key, value] of Object.entries(previousEnv)) if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  } finally {
    await Announcement.deleteMany({ classId: base + 5 });
    await Post.deleteMany({ title: `Post ${base}` });
    await Enrollment.deleteOne({ id: base + 7 });
    await Class.deleteOne({ id: base + 5 });
    await Teacher.deleteOne({ id: base + 4 });
    await Counter.deleteMany({ _id: { $in: ['posts', 'announcements'] } });
    await mongoose.disconnect();
  }
});
