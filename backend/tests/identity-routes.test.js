const { test } = require('node:test');
const assert = require('node:assert/strict');

test('identity routers load with their real controllers', () => {
  process.env.CLOUDINARY_CLOUD_NAME = 'test';
  process.env.CLOUDINARY_API_KEY = 'test';
  process.env.CLOUDINARY_API_SECRET = 'test';
  assert.ok(require('../src/routers/user.router').default);
  assert.ok(require('../src/routers/teacher.router').default);
});

test('identity controllers expose the handlers registered by their routers', () => {
  const user = require('../src/controllers/user.controller');
  const teacher = require('../src/controllers/teacher.controller');
  for (const name of ['getAll', 'getOne', 'remove', 'updateProfile', 'changePassword']) {
    assert.equal(typeof user[name], 'function');
  }
  for (const name of ['getAll', 'getPaginated', 'getOne', 'create', 'update', 'remove', 'uploadAvatar']) {
    assert.equal(typeof teacher[name], 'function');
  }
});

test('identity endpoints validate IDs and profiles before calling services', async () => {
  const express = require('express');
  const jwt = require('jsonwebtoken');
  const { sendError } = require('../src/middlewares/error.middleware');
  const { UserService } = require('../src/services/user.service');
  const oldSecret = process.env.ACCESS_TOKEN_SECRET;
  process.env.ACCESS_TOKEN_SECRET = 'identity-test-secret';
  const original = UserService.updateProfile;
  let captured;
  UserService.updateProfile = async (id, data, actor) => {
    captured = { id, data, actor };
    return { id, ...data, role: actor.role, passwordHash: 'secret' };
  };
  const app = express();
  app.use(express.json());
  app.use(require('cookie-parser')());
  app.use(require('../src/routers/user.router').default);
  app.use(require('../src/routers/teacher.router').default);
  app.use(sendError);
  const server = app.listen(0);
  const token = jwt.sign({ id: 7, role: 'student' }, process.env.ACCESS_TOKEN_SECRET);
  const headers = { 'content-type': 'application/json', cookie: `access_token=${token}` };
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const invalidId = await fetch(`${base}/teachers/invalid`);
    assert.equal(invalidId.status, 400);
    const invalidQuery = await fetch(`${base}/teachers/pagination?limit=101`);
    assert.equal(invalidQuery.status, 400);
    const result = await fetch(`${base}/users/me`, { method: 'PUT', headers, body: JSON.stringify({ fullName: '  An  ', role: 'admin' }) });
    assert.equal(result.status, 200);
    assert.deepEqual(captured, { id: 7, data: { fullName: 'An' }, actor: { id: 7, role: 'student' } });
    const payload = await result.json();
    assert.equal(payload.data.fullName, 'An');
    assert.equal(payload.data.passwordHash, undefined);
  } finally {
    UserService.updateProfile = original;
    if (oldSecret === undefined) delete process.env.ACCESS_TOKEN_SECRET; else process.env.ACCESS_TOKEN_SECRET = oldSecret;
    await new Promise(resolve => server.close(resolve));
  }
});

test('identity deletion is blocked while related records remain in SQL', async () => {
  const { UserService } = require('../src/services/user.service');
  const { TeacherService } = require('../src/services/teacher.service');
  const actor = { id: 1, role: 'admin' };
  await assert.rejects(UserService.deleteUser(2, actor), error => error.status === 409);
  await assert.rejects(TeacherService.deleteTeacher(2, actor), error => error.status === 409);
});
