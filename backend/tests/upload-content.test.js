const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Writable } = require('node:stream');
const Module = require('node:module');

test('image uploads validate bytes, extension and declared MIME before Cloudinary', async () => {
  const express = require('express');
  let uploads = 0, removals = 0;
  const cloudinary = { uploader: { destroy(id, callback) { removals++; callback(null, { result: 'ok' }); }, upload_stream(options, callback) {
    uploads++;
    return new Writable({ write(chunk, encoding, next) { next(); }, final(next) { callback(null, { secure_url: 'https://example.test/image.png', public_id: 'test/image', bytes: 68, format: 'png' }); next(); } });
  } } };
  const original = Module._load;
  Module._load = function(request, parent, ...args) {
    if (request === '../config/cloudinary.config') return cloudinary;
    return original.call(this, request, parent, ...args);
  };
  let uploadAvatar;
  try { ({ uploadAvatar } = require('../src/middlewares/upload.middleware')); } finally { Module._load = original; }
  const app = express();
  app.post('/upload', uploadAvatar.single('image'), (req, res) => res.json({ url: req.file.path }));
  app.use((err, req, res, next) => res.status(400).json({ error: err.code || 'invalid' }));
  const server = app.listen(0);
  const url = `http://127.0.0.1:${server.address().port}/upload`;
  const valid = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  async function send(bytes, mime, name) {
    const form = new FormData(); form.append('image', new Blob([bytes], { type: mime }), name);
    return fetch(url, { method: 'POST', body: form });
  }
  try {
    assert.equal((await send(Buffer.from('not an image'), 'image/png', 'fake.png')).status, 400);
    assert.equal((await send(Buffer.from('89504e470d0a1a0a', 'hex'), 'image/png', 'header-only.png')).status, 400);
    const forgedPng = Buffer.concat([
      Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'),
      Buffer.alloc(17), Buffer.from('49444154', 'hex'), Buffer.alloc(8),
      Buffer.from('0000000049454e44ae426082', 'hex'),
    ]);
    assert.equal((await send(forgedPng, 'image/png', 'forged.png')).status, 400);
    const tooWide = await require('sharp')({ create: { width: 8193, height: 1, channels: 3, background: 'red' } }).png().toBuffer();
    assert.equal((await send(tooWide, 'image/png', 'oversized-dimension.png')).status, 400);
    assert.equal((await send(valid, 'image/jpeg', 'fake.jpg')).status, 400);
    assert.equal((await send(valid, 'image/png', 'fake.jpg')).status, 400);
    assert.equal((await send(Buffer.alloc(2 * 1024 * 1024 + 1), 'image/png', 'huge.png')).status, 400);
    assert.equal(uploads, 0);
    const result = await send(valid, 'image/png', 'valid.png');
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), { url: 'https://example.test/image.png' });
    assert.equal(uploads, 1);
    const duplicated = new FormData();
    duplicated.append('image', new Blob([valid], { type: 'image/png' }), 'one.png');
    duplicated.append('image', new Blob([valid], { type: 'image/png' }), 'two.png');
    assert.equal((await fetch(url, { method: 'POST', body: duplicated })).status, 400);
    assert.equal(removals, 1);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('upload error middleware does not expose provider failures', () => {
  const { handleUploadError } = require('../src/middlewares/handleUploadError.middleware');
  let forwarded;
  const response = { status() { throw new Error('provider errors must reach the global handler'); } };
  const error = new Error('provider secret credentials');
  handleUploadError(error, {}, response, value => { forwarded = value; });
  assert.equal(forwarded, error);
});

test('upload controller responds with HTTP 400 when no file was supplied', async () => {
  const { UploadController } = require('../src/controllers/UploadController');
  const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await UploadController.uploadAvatar({}, res);
  assert.equal(res.code, 400);
  assert.equal(res.body.status, 400);
});
