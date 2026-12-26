const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Writable } = require('node:stream');
const Module = require('node:module');
const express = require('express');
const jwt = require('jsonwebtoken');

function withCloudinary(cloudinary, load) {
  const original = Module._load;
  Module._load = function(request, parent, ...args) {
    if (request.endsWith('/cloudinary.config')) return cloudinary;
    return original.call(this, request, parent, ...args);
  };
  try { return load(); } finally { Module._load = original; }
}

async function listen(app, run) {
  const server = app.listen(0);
  try {
    await new Promise(resolve => server.once('listening', resolve));
    return await run(`http://127.0.0.1:${server.address().port}`);
  } finally { await new Promise(resolve => server.close(resolve)); }
}

test('course drafts accept 1MB from signed-in users while other routes keep the 100KB limit', async () => {
  const previous = process.env.ACCESS_TOKEN_SECRET;
  process.env.ACCESS_TOKEN_SECRET = 'draft-limit';
  const service = require('../src/services/course.service');
  const original = service.updateDraft;
  let received;
  service.updateDraft = async (group, data) => { received = data; return { id: 1, title: 'A' }; };
  try {
    const { createApp } = withCloudinary({}, () => require('../src/app'));
    await listen(createApp(), async base => {
      const cookie = `access_token=${jwt.sign({ id: 7, role: 'teacher' }, 'draft-limit')}`;
      const put = (url, size, headers = {}) => fetch(base + url, {
        method: 'PUT', headers: { 'content-type': 'application/json', origin: 'http://localhost:5173', ...headers },
        body: JSON.stringify({ title: 'A', blocks: { l1: [{ type: 'text', data: { content: 'a'.repeat(size) } }] } }),
      });
      assert.equal((await put('/api/courses/draft/g', 300 * 1024, { cookie })).status, 200);
      assert.equal(received.blocks.l1[0].data.content.length, 300 * 1024);
      assert.equal((await put('/api/courses/draft/g', 1100 * 1024, { cookie })).status, 413);
      assert.equal((await put('/api/courses/draft/g', 300 * 1024)).status, 401);
      assert.equal((await put('/api/courses/1', 300 * 1024, { cookie })).status, 413);
    });
  } finally {
    service.updateDraft = original;
    if (previous === undefined) delete process.env.ACCESS_TOKEN_SECRET; else process.env.ACCESS_TOKEN_SECRET = previous;
  }
});

test('course video upload checks type and size and returns the stored URL', async () => {
  const stored = [];
  let options;
  const cloudinary = { uploader: {
    destroy(id, opts, callback) { callback(null, { result: 'ok' }); },
    upload_stream(opts, callback) {
      options = opts;
      const chunks = [];
      return new Writable({
        write(chunk, encoding, next) { chunks.push(chunk); next(); },
        final(next) {
          stored.push(Buffer.concat(chunks));
          callback(null, { secure_url: 'https://res.cloudinary.com/x/video.mp4', public_id: 'v', bytes: 1 });
          next();
        },
      });
    },
  } };
  const file = require.resolve('../src/middlewares/upload.middleware');
  const cached = require.cache[file];
  delete require.cache[file];
  let middleware;
  try { middleware = withCloudinary(cloudinary, () => require(file)); }
  finally { if (cached) require.cache[file] = cached; else delete require.cache[file]; }
  const { handleUploadError } = require('../src/middlewares/handleUploadError.middleware');
  const app = express();
  app.post('/video', middleware.createVideoUploader(1024).single('video'), handleUploadError, (req, res) => res.json({ url: req.file.path }));
  await listen(app, async base => {
    const send = async (bytes, type, name) => {
      const form = new FormData(); form.append('video', new Blob([bytes], { type }), name);
      const res = await fetch(`${base}/video`, { method: 'POST', body: form });
      return { status: res.status, body: await res.json() };
    };
    const mp4 = Buffer.concat([Buffer.from('0000001866747970', 'hex'), Buffer.from('isom'), Buffer.alloc(200, 1)]);
    assert.equal((await send(Buffer.from('<script>alert(1)</script>'), 'video/mp4', 'fake.mp4')).status, 400);
    assert.equal((await send(Buffer.from('short'), 'video/mp4', 'short.mp4')).status, 400);
    assert.equal((await send(mp4, 'video/mp4', 'wrong.exe')).status, 400);
    assert.equal(stored.length, 0);
    const huge = await send(Buffer.concat([mp4, Buffer.alloc(200 * 1024)]), 'video/mp4', 'huge.mp4');
    assert.equal(huge.status, 400);
    assert.match(huge.body.message, /dung lượng/);
    assert.equal(stored.length, 0);
    const ok = await send(mp4, 'video/mp4', 'ok.mp4');
    assert.deepEqual([ok.status, ok.body], [200, { url: 'https://res.cloudinary.com/x/video.mp4' }]);
    assert.ok(stored[0].equals(mp4));
    assert.equal(options.resource_type, 'video');
  });
});
