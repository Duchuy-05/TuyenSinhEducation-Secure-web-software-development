const test = require('node:test');
const assert = require('node:assert/strict');
const { connectDatabase } = require('./db');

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
