const test = require('node:test');
const assert = require('node:assert/strict');
const { connectDatabase, maskUri, describeConnectionError } = require('./db');

test('maskUri che user và mật khẩu nhưng giữ host, cổng và database', () => {
  const masked = maskUri('mongodb://web_security:secret@127.0.0.1:27017/tuyensinh_education?authSource=admin');
  assert.equal(masked, 'mongodb://***:***@127.0.0.1:27017/tuyensinh_education?authSource=admin');
  assert.doesNotMatch(masked, /secret|web_security/);
  assert.equal(maskUri('mongodb://127.0.0.1:27017/db'), 'mongodb://127.0.0.1:27017/db');
});

test('describeConnectionError giữ mã lỗi của driver và không chứa URI', () => {
  const error = Object.assign(new Error('Authentication failed.'), {
    name: 'MongoServerError', code: 18, codeName: 'AuthenticationFailed',
  });
  const summary = describeConnectionError(error);
  assert.equal(summary.codeName, 'AuthenticationFailed');
  assert.equal(summary.code, 18);
  assert.equal(summary.message, 'Authentication failed.');
  assert.equal(summary.reason, undefined);
  assert.deepEqual(Object.keys(summary).sort(), ['code', 'codeName', 'message', 'name', 'reason']);
});

test('connectDatabase từ chối URI rỗng hoặc không phải chuỗi', async () => {
  await assert.rejects(() => connectDatabase(''), /MONGODB_URI is required/);
  await assert.rejects(() => connectDatabase('   '), /MONGODB_URI is required/);
  await assert.rejects(() => connectDatabase(undefined), /MONGODB_URI is required/);
});

test('connectDatabase thất bại khi Mongo không truy cập được (server không được mở cổng)', async () => {
  await assert.rejects(() =>
    connectDatabase('mongodb://127.0.0.1:1/test', { serverSelectionTimeoutMS: 300 }),
  );
});
