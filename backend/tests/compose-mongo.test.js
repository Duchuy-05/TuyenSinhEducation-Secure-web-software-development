const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');

test('compose provides an authenticated replica-set MongoDB connection to the backend', () => {
  const compose = readFileSync(path.join(__dirname, '../../docker-compose.yml'), 'utf8');
  assert.match(compose, /image:\s*mongo:7/);
  assert.match(compose, /--replSet rs0/);
  // Keyfile bắt buộc khi bật xác thực trên replica set.
  assert.match(compose, /--keyFile/);
  // Service mongo-init tạo replica set và user ứng dụng trước khi backend chạy.
  assert.match(compose, /mongo-init:/);
  assert.match(compose, /service_completed_successfully/);
  // Mật khẩu được đọc từ .env gốc (không viết cứng trong compose).
  assert.match(compose, /MONGO_APP_PASSWORD:\?/);
  assert.match(compose, /MONGO_ROOT_PASSWORD:\?/);
  assert.doesNotMatch(compose, /mongodb:\/\/[^\s$]*:[^\s$@]+@/);
});
