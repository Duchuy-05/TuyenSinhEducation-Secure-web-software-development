const { test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const { createHmac } = require('node:crypto');

test('registration protects OTP with an application key before hashing', async () => {
  const User = require('../src/models/user.model');
  const { AuthService } = require('../src/services/auth.service');
  const { EmailService } = require('../src/services/email.service');
  const ids = require('../src/services/id.service');
  const previousEnv = { EMAIL_USER: process.env.EMAIL_USER, BREVO_API_KEY: process.env.BREVO_API_KEY, ACCESS_TOKEN_SECRET: process.env.ACCESS_TOKEN_SECRET };
  Object.assign(process.env, { EMAIL_USER: 'test@example.test', BREVO_API_KEY: 'test', ACCESS_TOKEN_SECRET: 'otp-test-key' });
  const originals = [User.findOne, User.prototype.save, ids.getNextId, EmailService.sendOtpEmail];
  let saved, otp;
  User.findOne = () => ({ select: async () => null });
  User.prototype.save = async function () { saved = this; return this; };
  ids.getNextId = async () => 1;
  EmailService.sendOtpEmail = async (email, code) => { otp = code; };
  try {
    await AuthService.registerUser('Test', 'test@example.test', 'Password!1');
    assert.equal(await bcrypt.compare(otp, saved.otpHash), false);
    const protectedOtp = createHmac('sha256', 'otp-test-key').update(otp).digest('hex');
    assert.equal(await bcrypt.compare(protectedOtp, saved.otpHash), true);
  } finally {
    [User.findOne, User.prototype.save, ids.getNextId, EmailService.sendOtpEmail] = originals;
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test('verification accepts only an OTP protected by the application key', async () => {
  const User = require('../src/models/user.model');
  const { AuthService } = require('../src/services/auth.service');
  const previousSecret = process.env.ACCESS_TOKEN_SECRET;
  process.env.ACCESS_TOKEN_SECRET = 'otp-test-key';
  const otpHash = await bcrypt.hash(createHmac('sha256', 'otp-test-key').update('123456').digest('hex'), 4);
  const original = User.findOneAndUpdate;
  const user = { id: 1, otpHash, otpAttempts: 0, otpExpiresAt: new Date(Date.now() + 60000) };
  User.findOneAndUpdate = (filter, update) => update.$inc
    ? { select: async () => user }
    : Promise.resolve(filter.otpHash === otpHash ? { id: 1, isVerified: true } : null);
  try {
    await assert.rejects(AuthService.verifyOtp('test@example.test', '654321'), error => error.status === 400);
    assert.deepEqual(await AuthService.verifyOtp('test@example.test', '123456'), { message: 'Account verified' });
  } finally {
    User.findOneAndUpdate = original;
    if (previousSecret === undefined) delete process.env.ACCESS_TOKEN_SECRET; else process.env.ACCESS_TOKEN_SECRET = previousSecret;
  }
});

test('auth middleware loads without SQL identity entities', () => {
  const Module = require('node:module');
  const middlewarePath = require.resolve('../src/middlewares/auth.middleware');
  const cached = require.cache[middlewarePath];
  delete require.cache[middlewarePath];
  const original = Module._load;
  Module._load = function (request, ...args) {
    if (request.includes('models/entities/User')) throw new Error('SQL identity must not be loaded');
    return original.call(this, request, ...args);
  };
  try {
    const { isAdmin } = require(middlewarePath);
    let called = false;
    isAdmin({ user: { role: 'admin' } }, {}, () => { called = true; });
    assert.equal(called, true);
  } finally {
    Module._load = original;
    delete require.cache[middlewarePath];
    if (cached) require.cache[middlewarePath] = cached;
  }
});

test('auth endpoints reject requests with no JSON body as client errors', async () => {
  const express = require('express');
  const app = express();
  app.use(express.json());
  app.use(require('../src/routers/auth.router'));
  const server = app.listen(0);
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    for (const path of ['/register', '/login', '/verify-otp', '/google']) {
      const response = await fetch(base + path, { method: 'POST' });
      assert.equal(response.status, 400, path);
    }
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
