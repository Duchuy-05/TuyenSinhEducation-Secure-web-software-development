const { test } = require('node:test');
const assert = require('node:assert/strict');

test('content services enforce admin access and sanitize stored posts', { skip: !process.env.CONTENT_MONGODB_URI && 'CONTENT_MONGODB_URI is not configured' }, async () => {
  const mongoose = require('mongoose');
  const { URL } = require('node:url');
  const uri = process.env.CONTENT_MONGODB_URI;
  if (!new URL(uri).pathname.endsWith('_test')) throw new Error('A dedicated _test database is required');
  const Post = require('../src/models/post.model');
  const Counter = require('../src/models/counter.model');
  const ids = require('../src/services/id.service');
  const posts = require('../src/services/post.service');
  const base = Date.now();
  const admin = { id: base + 1, role: 'admin' };
  const student = { id: base + 3, role: 'student' };
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000 });
  try {
    await Post.createIndexes();
    await ids.initializeCounter('posts', base);
    const post = await posts.create({ title: `Post ${base}`, content: '<p onclick="bad()">Text<script>alert(1)</script></p>', status: 'published' }, admin);
    assert.doesNotMatch(post.content, /script|onclick/i);
    assert.equal((await posts.findOne({ id: post.id })).id, post.id);
    await assert.rejects(posts.update(post.id, { title: 'Hacked' }, student), error => error.status === 403);
    const previousEnv = Object.fromEntries(['ACCESS_TOKEN_SECRET', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'].map(key => [key, process.env[key]]));
    Object.assign(process.env, { ACCESS_TOKEN_SECRET: 'content-mongo-test', CLOUDINARY_CLOUD_NAME: 'test', CLOUDINARY_API_KEY: 'test', CLOUDINARY_API_SECRET: 'test' });
    const express = require('express');
    const app = express();
    app.use(express.json()); app.use(require('cookie-parser')());
    app.use(require('../src/routers/post.router'));
    app.use(require('../src/middlewares/error.middleware').sendError);
    const server = app.listen(0);
    try {
      const url = `http://127.0.0.1:${server.address().port}`;
      assert.equal((await fetch(`${url}/posts/${post.id}`)).status, 200);
    } finally {
      await new Promise(resolve => server.close(resolve));
      for (const [key, value] of Object.entries(previousEnv)) if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  } finally {
    await Post.deleteMany({ title: `Post ${base}` });
    await Counter.deleteMany({ _id: 'posts' });
    await mongoose.disconnect();
  }
});
