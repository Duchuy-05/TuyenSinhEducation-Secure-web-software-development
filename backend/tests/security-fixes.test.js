// Kiểm thử các lỗi đã sửa sau code review: giải phóng activeKey khi webhook thất bại,
// trust proxy cấu hình được, từ chối secret mẫu, và docker-compose không dùng secret mặc định.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');

// ---------- 1. Webhook thất bại phải nhả activeKey ----------
test('a failed PayOS webhook releases activeKey so the student can pay again', async () => {
  const Payment = require('../src/models/payment.model');
  const Registration = require('../src/models/registration.model');
  const { processVerifiedWebhook } = require('../src/services/payment-webhook.service');

  const originals = {
    startSession: mongoose.startSession,
    findOne: Payment.findOne,
    updateOne: Payment.updateOne,
    exists: Registration.exists,
  };
  const updates = [];
  const pending = { id: 9, amount: 100, status: 'pending', activeKey: '1:2' };
  mongoose.startSession = async () => ({ withTransaction: async fn => fn(), endSession: async () => {} });
  Payment.findOne = () => ({ session: async () => pending });
  Payment.updateOne = async (filter, update) => { updates.push({ filter, update }); };
  Registration.exists = () => ({ session: async () => null });
  try {
    // code khác '00' nghĩa là PayOS báo thanh toán không thành công.
    await processVerifiedWebhook({ orderCode: 5, amount: 100, code: '01' });
    assert.equal(updates.length, 1);
    assert.deepEqual(updates[0].filter, { id: 9 });
    assert.equal(updates[0].update.$set.status, 'failed');
    assert.equal(updates[0].update.$unset.activeKey, 1);
  } finally {
    mongoose.startSession = originals.startSession;
    Payment.findOne = originals.findOne;
    Payment.updateOne = originals.updateOne;
    Registration.exists = originals.exists;
  }
});

// ---------- 2. trust proxy đọc từ TRUST_PROXY, mặc định false ----------
test('trust proxy defaults to false and accepts only a non-negative hop count', () => {
  // Nạp app cần cấu hình Cloudinary, dùng giá trị giả cho test.
  process.env.CLOUDINARY_CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME || 'test';
  process.env.CLOUDINARY_API_KEY = process.env.CLOUDINARY_API_KEY || 'test';
  process.env.CLOUDINARY_API_SECRET = process.env.CLOUDINARY_API_SECRET || 'test';
  const { resolveTrustProxy } = require('../src/app');
  assert.equal(resolveTrustProxy(undefined), false);
  assert.equal(resolveTrustProxy(''), false);
  assert.equal(resolveTrustProxy('1'), 1);
  assert.equal(resolveTrustProxy('0'), 0);
  // Không cho phép 'true' vì khi đó client có thể tự giả mạo X-Forwarded-For.
  assert.throws(() => resolveTrustProxy('true'), /TRUST_PROXY/);
  assert.throws(() => resolveTrustProxy('-1'), /TRUST_PROXY/);
});

// ---------- 3. Secret mẫu bị từ chối và không bị in ra ----------
test('startup rejects placeholder JWT secrets without echoing them', () => {
  const { validateEnv, REQUIRED_ENV_KEYS } = require('../src/config/env');
  const env = Object.fromEntries(REQUIRED_ENV_KEYS.map(key => [key, 'present-value']));
  env.ACCESS_TOKEN_SECRET = 'replace_with_long_random_access_secret';
  let message = '';
  try { validateEnv(env); } catch (error) { message = error.message; }
  assert.match(message, /ACCESS_TOKEN_SECRET/);
  assert.doesNotMatch(message, /replace_with_long_random_access_secret/);
  // Secret thật thì vượt qua kiểm tra.
  env.ACCESS_TOKEN_SECRET = 'a-real-random-secret-value';
  assert.doesNotThrow(() => validateEnv(env));
});

// ---------- 4. docker-compose không có secret mặc định ----------
test('compose requires JWT secrets from the environment instead of defaults', () => {
  const compose = fs.readFileSync(path.join(__dirname, '../../docker-compose.yml'), 'utf8');
  assert.match(compose, /ACCESS_TOKEN_SECRET:\s*\$\{ACCESS_TOKEN_SECRET:\?/);
  assert.match(compose, /REFRESH_TOKEN_SECRET:\s*\$\{REFRESH_TOKEN_SECRET:\?/);
  assert.doesNotMatch(compose, /replace_with_long_random/);
});
