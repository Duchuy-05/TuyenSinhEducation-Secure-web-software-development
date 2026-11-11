const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { getMissingEnvKeys, validateEnv, getRequiredEnvValue, loadEnv } = require('./env');

test('getMissingEnvKeys báo thiếu biến chưa khai báo hoặc chỉ gồm khoảng trắng', () => {
  const backup = {
    defined: process.env.TEST_ENV_DEFINED,
    blank: process.env.TEST_ENV_BLANK,
    missing: process.env.TEST_ENV_MISSING,
  };
  process.env.TEST_ENV_DEFINED = 'ready';
  process.env.TEST_ENV_BLANK = '   ';
  delete process.env.TEST_ENV_MISSING;

  try {
    const missing = getMissingEnvKeys(['TEST_ENV_DEFINED', 'TEST_ENV_BLANK', 'TEST_ENV_MISSING']);
    assert.deepEqual(missing, ['TEST_ENV_BLANK', 'TEST_ENV_MISSING']);
  } finally {
    for (const [key, value] of Object.entries(backup)) {
      const name = `TEST_ENV_${key.toUpperCase()}`;
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test('validateEnv liệt kê tên biến thiếu và không in giá trị', () => {
  const env = { A: 'secret-value', B: '  ' };
  assert.throws(
    () => validateEnv(env, ['A', 'B', 'C']),
    (error) => error.message.includes('B, C') && !error.message.includes('secret-value'),
  );
  assert.equal(validateEnv({ A: 'x' }, ['A']).A, 'x');
});

test('getRequiredEnvValue cắt khoảng trắng và ném lỗi khi thiếu', () => {
  process.env.TEST_REQUIRED_VALUE = '  abc  ';
  assert.equal(getRequiredEnvValue('TEST_REQUIRED_VALUE'), 'abc');
  delete process.env.TEST_REQUIRED_VALUE;
  assert.throws(() => getRequiredEnvValue('TEST_REQUIRED_VALUE'), /TEST_REQUIRED_VALUE/);
});

test('loadEnv không ghi đè biến đã có và bỏ qua file .env không tồn tại', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'env-test-'));
  const envFilePath = path.join(dir, '.env');
  fs.writeFileSync(envFilePath, 'TEST_LOAD_KEEP=from-file\nTEST_LOAD_NEW=from-file\n');
  process.env.TEST_LOAD_KEEP = 'from-process';
  delete process.env.TEST_LOAD_NEW;

  try {
    loadEnv({ envFilePath });
    assert.equal(process.env.TEST_LOAD_KEEP, 'from-process');
    assert.equal(process.env.TEST_LOAD_NEW, 'from-file');
    assert.doesNotThrow(() => loadEnv({ envFilePath: path.join(dir, 'khong-co.env') }));
  } finally {
    delete process.env.TEST_LOAD_KEEP;
    delete process.env.TEST_LOAD_NEW;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
