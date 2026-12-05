const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

test('pending post routes delete uploaded images when validation or persistence fails', async () => {
  const express = require('express');
  const jwt = require('jsonwebtoken');
  const oldSecret = process.env.ACCESS_TOKEN_SECRET;
  process.env.ACCESS_TOKEN_SECRET = 'cleanup-test';
  const removed = [];
  const original = Module._load;
  Module._load = function(request, parent, ...args) {
    if (request === '../services/post.service') return { create: async () => { throw new Error('database error'); } };
    if (request === '../middlewares/upload.middleware') return { uploadCourseImage: { single: () => (req, res, next) => { req.file = { path: 'https://example.test/image', filename: 'test/orphan' }; next(); } } };
    if (request === '../config/cloudinary.config' || request === '../../config/cloudinary.config') return { uploader: { destroy: async id => { removed.push(id); return { result: 'ok' }; } } };
    return original.call(this, request, parent, ...args);
  };
  // The stub stays active until the test ends: cleanup loads the Cloudinary config lazily, at request time.
  const router = require('../src/routers/post.router');
  const app = express();
  app.use(express.json()); app.use(require('cookie-parser')()); app.use(router);
  app.use(require('../src/middlewares/error.middleware').sendError);
  const server = app.listen(0);
  const url = `http://127.0.0.1:${server.address().port}/posts`;
  const headers = { 'content-type': 'application/json', cookie: `access_token=${jwt.sign({ id: 1, role: 'admin' }, 'cleanup-test')}` };
  try {
    assert.equal((await fetch(url, { method: 'POST', headers, body: JSON.stringify({ content: 'body' }) })).status, 400);
    assert.equal((await fetch(url, { method: 'POST', headers, body: JSON.stringify({ title: 'title', content: 'body' }) })).status, 500);
    assert.deepEqual(removed, ['test/orphan', 'test/orphan']);
  } finally {
    Module._load = original;
    await new Promise(resolve => server.close(resolve));
    if (oldSecret === undefined) delete process.env.ACCESS_TOKEN_SECRET; else process.env.ACCESS_TOKEN_SECRET = oldSecret;
  }
});
