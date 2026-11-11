const { test } = require('node:test');
const assert = require('node:assert/strict');

test('numeric id validates canonical safe positive integers', () => {
  const { parseNumericId } = require('../src/validators/id.validator');
  assert.equal(parseNumericId('9007199254740991'), 9007199254740991);
  for (const value of ['0', '-1', '1.1', ' 1', '1 ', 'x', '01', '9007199254740992']) assert.throws(() => parseNumericId(value));
});
test('counter increments existing sequence atomically with session and refuses missing counter', async () => {
  const Counter = require('../src/models/counter.model');
  const { getNextId } = require('../src/services/id.service');
  const original = Counter.findOneAndUpdate;
  let sequence = 12;
  const session = {};
  Counter.findOneAndUpdate = async (filter, update, options) => {
    assert.deepEqual(filter, { _id: 'users', sequence: { $lt: Number.MAX_SAFE_INTEGER } });
    assert.deepEqual(update, { $inc: { sequence: 1 } });
    assert.equal(options.upsert, false); assert.equal(options.new, true); assert.equal(options.session, session);
    return { sequence: ++sequence };
  };
  try {
    assert.deepEqual(await Promise.all(Array.from({ length: 10 }, () => getNextId('users', { session }))), [13,14,15,16,17,18,19,20,21,22]);
    Counter.findOneAndUpdate = async () => null;
    await assert.rejects(getNextId('users'), /initializ/i);
  } finally { Counter.findOneAndUpdate = original; }
});
test('response handler preserves envelope signatures', () => {
  const h = require('../src/utils/response-handler');
  assert.deepEqual(h.successHandler(201, 'created'), { status: 201, message: 'created', data: null });
  assert.deepEqual(h.successHandler(200, 'ok', [1]), { status: 200, message: 'ok', data: [1] });
  assert.deepEqual(h.errorHandler(400, 'bad'), { status: 400, message: 'bad' });
});
test('serializer returns only explicitly permitted safe keys', () => {
  const { serialize } = require('../src/serializers');
  const result = serialize({ id: 4, fullName: 'A', _id: 'x', __v: 1, passwordHash: 'p', otp: '123', token: 'secret' }, ['id', 'fullName']);
  assert.deepEqual(result, { id: 4, fullName: 'A' });
  assert.throws(() => serialize({ id: 4, token: 'secret' }, ['id', 'token']));
});
test('error middleware maps known errors and hides unknown messages', () => {
  const { sendError } = require('../src/middlewares/error.middleware');
  const { AppError } = require('../src/utils/app-error');
  const { InputValidationError } = require('../src/security/inputValidation');
  const mongoose = require('mongoose');
  const unrelated = Object.assign(new Error('password=secret'), { name: 'ValidationError' });
  const cases = [[{ type: 'entity.parse.failed' },400], [{ type: 'entity.too.large' },413], [new InputValidationError('bad'),400], [new mongoose.Error.ValidationError(),400], [unrelated,500], [{ code: 11000 },409], [new AppError(429, 'slow down', 'RATE_LIMIT'),429], [Object.assign(new Error('password=secret'), {status: 400}),500]];
  for (const [err, status] of cases) {
    let body; const res = { status(n) { assert.equal(n, status); return this; }, json(value) { body = value; } };
    sendError(err, { requestId: 'req-1' }, res, () => assert.fail('unexpected next'));
    assert.equal(body.status, status); assert.ok(!body.message.includes('secret'));
  }
  const err = new Error('x'); let delegated; sendError(err, {}, { headersSent: true }, e => { delegated = e; }); assert.equal(delegated, err);
});
test('query validation applies allowlists and stable sorting', () => {
 const { parseListQuery } = require('../src/validators/query.validator');
 assert.deepEqual(parseListQuery({}, { sortFields: ['createdAt'], filterFields: ['status'] }), { page: 1, limit: 10, sort: { id: 1 }, filters: {} });
 assert.deepEqual(parseListQuery({ page: '2', limit: '100', sort: '-createdAt', status: 'active' }, { sortFields: ['createdAt'], filterFields: ['status'] }), { page: 2, limit: 100, sort: { createdAt: -1, id: 1 }, filters: { status: 'active' } });
 for (const query of [{ limit: '101' }, { sort: 'passwordHash' }, { unknown: 'x' }]) assert.throws(() => parseListQuery(query, { sortFields: ['createdAt'], filterFields: ['status'] }));
});

const http = require('node:http');
test('error middleware handles malformed JSON through the Express app', async () => {
  const Module = require('node:module');
  const original = Module._load;
  const dotenv = require('dotenv');
  const originalConfig = dotenv.config;
  dotenv.config = () => ({});
  Module._load = function(request, parent, ...rest) {
    if (request.endsWith('/upload.middleware')) return new Proxy({}, { get: () => ({ single: () => (req, res, next) => next() }) });
    if (request.endsWith('/models/DataSource')) return { AppDataSource: { getRepository: () => ({}) } };
    return original.call(this, request, parent, ...rest);
  };
  let createApp;
  try { ({ createApp } = require('../src/app')); } finally { Module._load = original; dotenv.config = originalConfig; }
  const server = createApp().listen(0);
  try {
    const result = await new Promise((resolve, reject) => {
      const req = http.request({ port: server.address().port, path: '/api/users', method: 'POST', headers: { 'content-type': 'application/json' } }, res => { let body = ''; res.on('data', c => body += c); res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(body) })); });
      req.on('error', reject); req.end('{');
    });
    assert.equal(result.status, 400); assert.equal(result.body.status, 400); assert.equal(result.body.message, 'Invalid JSON');
  } finally { await new Promise(resolve => server.close(resolve)); }
});
test('counter initialization preserves existing higher sequences and passes the migration session', async () => {
  const Counter = require('../src/models/counter.model');
  const { initializeCounter } = require('../src/services/id.service');
  const original = Counter.findOneAndUpdate;
  const session = {}; let stored = 20;
  Counter.findOneAndUpdate = async (filter, update, options) => {
    assert.deepEqual(filter, { _id: 'users' });
    assert.deepEqual(options, { upsert: true, new: true, session });
    stored = Math.max(stored, update.$max.sequence);
    return { sequence: stored };
  };
  try {
    assert.equal((await initializeCounter('users', 12, { session })).sequence, 20);
    assert.equal((await initializeCounter('users', 25, { session })).sequence, 25);
    await assert.rejects(initializeCounter('users', -1));
  } finally { Counter.findOneAndUpdate = original; }
});
