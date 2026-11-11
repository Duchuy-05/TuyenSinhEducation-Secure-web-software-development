const test = require('node:test');
const assert = require('node:assert/strict');

test('cloudinary.config ném lỗi rõ ràng khi thiếu biến môi trường', () => {
  delete process.env.CLOUDINARY_CLOUD_NAME;
  assert.throws(() => require('./cloudinary.config'), /CLOUDINARY_CLOUD_NAME/);
});

test('cloudinary.config export SDK v2 đã cấu hình từ biến môi trường', () => {
  process.env.CLOUDINARY_CLOUD_NAME = 'demo-cloud';
  process.env.CLOUDINARY_API_KEY = '123456';
  process.env.CLOUDINARY_API_SECRET = 'demo-secret';

  const cloudinary = require('./cloudinary.config');
  assert.equal(typeof cloudinary.uploader.upload, 'function');
  assert.equal(cloudinary.config().cloud_name, 'demo-cloud');
});
