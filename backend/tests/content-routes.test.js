const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

test('pending content routes validate input and enforce access before calling services', async () => {
  const express = require('express');
  const jwt = require('jsonwebtoken');
  const original = Module._load;
  const oldEnv = Object.fromEntries(['ACCESS_TOKEN_SECRET', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'].map(key => [key, process.env[key]]));
  Object.assign(process.env, { ACCESS_TOKEN_SECRET: 'content-test', CLOUDINARY_CLOUD_NAME: 'test', CLOUDINARY_API_KEY: 'test', CLOUDINARY_API_SECRET: 'test' });
  let received;
  const postService = {
    findOne: async filter => ({ id: 1, title: filter.slug || 'Title' }),
    create: async (data, actor) => { received = { data, actor }; return { id: 2, ...data }; },
  };
  const announcementService = { create: async (data, actor) => { received = { data, actor }; return { id: 3, ...data }; } };
  Module._load = function(request, parent, ...args) {
    if (request === '../services/post.service') return postService;
    if (request === '../services/announcement.service') return announcementService;
    return original.call(this, request, parent, ...args);
  };
  let postRouter, announcementRouter;
  try {
    postRouter = require('../src/routers/pending/post.router');
    announcementRouter = require('../src/routers/pending/announcement.router');
  } finally { Module._load = original; }
  const app = express();
  app.use(express.json()); app.use(require('cookie-parser')());
  app.use(postRouter); app.use(announcementRouter);
  app.use(require('../src/middlewares/error.middleware').sendError);
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const cookie = role => `access_token=${jwt.sign({ id: 7, role }, 'content-test')}`;
  const json = { 'content-type': 'application/json' };
  try {
    assert.equal((await fetch(`${base}/posts/valid-post`)).status, 200);
    assert.equal((await fetch(`${base}/posts/01`)).status, 400);
    assert.equal((await fetch(`${base}/announcements?classId=5`)).status, 401);
    const student = await fetch(`${base}/posts`, { method: 'POST', headers: { ...json, cookie: cookie('student') }, body: '{}' });
    assert.equal(student.status, 403);
    const invalid = await fetch(`${base}/posts`, { method: 'POST', headers: { ...json, cookie: cookie('admin') }, body: JSON.stringify({ content: 'Text' }) });
    assert.equal(invalid.status, 400);
    const created = await fetch(`${base}/posts`, { method: 'POST', headers: { ...json, cookie: cookie('admin') }, body: JSON.stringify({ title: ' T ', content: 'Text', thumbnailUrl: 'attacker', role: 'admin' }) });
    assert.equal(created.status, 201);
    assert.deepEqual(received, { data: { title: 'T', content: 'Text' }, actor: { id: 7, role: 'admin' } });
    const announcement = await fetch(`${base}/announcements`, { method: 'POST', headers: { ...json, cookie: cookie('teacher') }, body: JSON.stringify({ classId: 5, title: 'T', content: 'Text', teacherId: 999 }) });
    assert.equal(announcement.status, 201);
    assert.deepEqual(received, { data: { classId: 5, title: 'T', content: 'Text' }, actor: { id: 7, role: 'teacher' } });
  } finally {
    await new Promise(resolve => server.close(resolve));
    for (const [key, value] of Object.entries(oldEnv)) if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
});
