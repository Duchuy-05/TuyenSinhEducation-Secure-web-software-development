const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const registration = require('../src/services/registration.service');
const { sendError } = require('../src/middlewares/error.middleware');

test('registration HTTP validates input, preserves response format and protects management', async () => {
  const original = registration.create;
  let captured;
  registration.create = async data => { captured = data; return { id: 7, ...data, status: 'pending', passwordHash: 'secret', _id: 'private' }; };
  const app = express();
  app.use(express.json());
  app.use(require('../src/routers/registration.mongo-router'));
  app.use(sendError);
  const server = app.listen(0);
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const response = await fetch(`${base}/registrations`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ courseId: '5', contactName: ' A ', contactEmail: 'a@test.invalid', contactPhone: '123', status: 'confirmed', userId: 8 }) });
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.status, 201);
    assert.equal(body.data.status, 'pending');
    assert.equal(body.data._id, undefined);
    assert.equal(captured.courseId, 5);
    assert.equal(captured.userId, undefined);
    assert.equal((await fetch(`${base}/registrations`)).status, 401);
    const invalid = await fetch(`${base}/registrations`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ courseId: '5x' }) });
    assert.equal(invalid.status, 400);
  } finally { registration.create = original; await new Promise(resolve => server.close(resolve)); }
});

test('payment HTTP enforces authentication and forwards provider failures as errors', async () => {
  const jwt = require('jsonwebtoken');
  const payment = require('../src/services/payment.service');
  const webhook = require('../src/services/payment-webhook.service');
  const create = payment.createCoursePaymentLink, handle = webhook.handlePayOSWebhook;
  const keys = ['ACCESS_TOKEN_SECRET', 'PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY'];
  const old = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  for (const key of keys) process.env[key] = 'test-secret';
  payment.createCoursePaymentLink = async () => ({ id: 1, orderCode: '12', amount: 5000, status: 'pending', qrCodeUrl: 'qr', checkoutUrl: 'checkout' });
  webhook.handlePayOSWebhook = async () => { throw new Error('private provider failure'); };
  const app = express(); app.use(express.json()); app.use(require('cookie-parser')());
  app.use(require('../src/routers/payment.mongo-router')); app.use(sendError);
  const server = app.listen(0);
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const token = jwt.sign({ id: 3, role: 'student' }, process.env.ACCESS_TOKEN_SECRET);
    assert.equal((await fetch(`${base}/payments/courses/3/create-link`, { method: 'POST' })).status, 401);
    assert.equal((await fetch(`${base}/payments/orders/not-a-number`, { headers: { cookie: `access_token=${token}` } })).status, 400);
    const created = await fetch(`${base}/payments/courses/3/create-link`, { method: 'POST', headers: { cookie: `access_token=${token}`, origin: 'http://localhost:5173' } });
    assert.equal(created.status, 201);
    assert.equal((await created.json()).data.qrCode, 'qr');
    const failed = await fetch(`${base}/payments/payos-webhook`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(failed.status, 500);
    assert.doesNotMatch(await failed.text(), /private provider failure/);
  } finally {
    payment.createCoursePaymentLink = create; webhook.handlePayOSWebhook = handle;
    for (const key of keys) { if (old[key] === undefined) delete process.env[key]; else process.env[key] = old[key]; }
    await new Promise(resolve => server.close(resolve));
  }
});
