// Kiểm thử hợp đồng route của các router thương mại và nội dung (MongoDB), không dùng SQL.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const express = require('express');
const jwt = require('jsonwebtoken');

// Danh sách route được chụp từ các router gốc, giữ đúng thứ tự khai báo.
const routes = {
  registration: ['GET /registrations', 'GET /registrations/:id', 'PATCH /registrations/:id/status', 'POST /registrations', 'PUT /registrations/:id', 'DELETE /registrations/:id'],
  post: ['GET /posts', 'GET /posts/published', 'GET /posts/:slugOrId', 'POST /posts', 'PUT /posts/:id', 'DELETE /posts/:id'],
  upload: ['POST /upload/avatar', 'POST /upload/course-image'],
  payment: ['POST /payments/payos-webhook', 'POST /payments/courses/:courseId/create-link', 'GET /payments/orders/:orderCode'],
};
const routerDir = path.join(__dirname, '../src/routers');

// Nạp router với middleware upload được thay bằng bản giả (không cần Cloudinary khi test).
// Stub được giữ trong lúc nạp; các controller/service dùng thật.
function loadRouter(file, { stubUpload = true } = {}) {
  const original = Module._load;
  Module._load = function(request, parent, ...rest) {
    if (stubUpload && request.endsWith('/upload.middleware')) {
      return { uploadAvatar: { single: () => (req, res, next) => next() }, uploadCourseImage: { single: () => (req, res, next) => next() } };
    }
    return original.call(this, request, parent, ...rest);
  };
  try { return require(file); } finally { Module._load = original; }
}

test('commerce routers retain method, path, and order', () => {
  for (const [name, expected] of Object.entries(routes)) {
    const file = path.join(routerDir, name + '.router.js');
    assert.ok(fs.existsSync(file), name + ' router must exist');
    const router = loadRouter(file);
    assert.deepEqual(router.stack.filter(layer => layer.route).map(({ route }) => Object.keys(route.methods)[0].toUpperCase() + ' ' + route.path), expected);
  }
});

// Helper: chạy một router trong app Express tạm và trả về response.
async function requestThrough(router, { method, url, cookie, body }) {
  const { sendError } = require('../src/middlewares/error.middleware');
  const app = express();
  app.use(express.json());
  app.use(require('cookie-parser')());
  app.use(router);
  app.use(sendError);
  const server = app.listen(0);
  try {
    await new Promise(resolve => server.once('listening', resolve));
    const res = await fetch(`http://127.0.0.1:${server.address().port}${url}`, {
      method,
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

test('payment rejects an invalid course ID before reaching the service', async () => {
  const previousSecret = process.env.ACCESS_TOKEN_SECRET;
  process.env.ACCESS_TOKEN_SECRET = 'commerce-contract';
  const payment = require('../src/services/payment.service');
  const original = payment.createCoursePaymentLink;
  let calls = 0;
  payment.createCoursePaymentLink = async () => { calls++; throw new Error('service reached'); };
  try {
    const router = loadRouter(path.join(routerDir, 'payment.router.js'));
    const token = jwt.sign({ id: 1, role: 'student' }, process.env.ACCESS_TOKEN_SECRET);
    // Tham số courseId được validate trong router (router.param), nên lỗi xảy ra trước khi vào controller.
    const res = await requestThrough(router, {
      method: 'POST', url: '/payments/courses/bad/create-link', cookie: `access_token=${token}`, body: {},
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.status, 400);
    assert.equal(calls, 0);
  } finally {
    payment.createCoursePaymentLink = original;
    if (previousSecret === undefined) delete process.env.ACCESS_TOKEN_SECRET; else process.env.ACCESS_TOKEN_SECRET = previousSecret;
  }
});

test('post creation rejects a blank title before reaching the service', async () => {
  const previousSecret = process.env.ACCESS_TOKEN_SECRET;
  process.env.ACCESS_TOKEN_SECRET = 'commerce-contract';
  try {
    const router = loadRouter(path.join(routerDir, 'post.router.js'));
    const token = jwt.sign({ id: 1, role: 'admin' }, process.env.ACCESS_TOKEN_SECRET);
    const res = await requestThrough(router, {
      method: 'POST', url: '/posts', cookie: `access_token=${token}`, body: { title: '   ', content: 'body' },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.status, 400);
  } finally {
    if (previousSecret === undefined) delete process.env.ACCESS_TOKEN_SECRET; else process.env.ACCESS_TOKEN_SECRET = previousSecret;
  }
});
