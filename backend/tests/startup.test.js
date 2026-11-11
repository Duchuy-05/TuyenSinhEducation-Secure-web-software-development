const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

test('environment loading preserves injected values and validation detects missing integration keys', () => {
  const { loadEnv, validateEnv } = require('../src/config/env');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backend-env-'));
  const file = path.join(dir, '.env');
  fs.writeFileSync(file, 'TASK2_ENV_TEST=file\n');
  process.env.TASK2_ENV_TEST = 'injected';
  try {
    loadEnv({ envFilePath: file });
    assert.equal(process.env.TASK2_ENV_TEST, 'injected');
    assert.throws(() => validateEnv({}), /ACCESS_TOKEN_SECRET/);
    assert.throws(() => validateEnv({ ACCESS_TOKEN_SECRET: 'x', REFRESH_TOKEN_SECRET: 'x', PAYOS_CLIENT_ID: 'x', PAYOS_API_KEY: 'x', PAYOS_CHECKSUM_KEY: 'x' }), /CLOUDINARY/);
  } finally { delete process.env.TASK2_ENV_TEST; fs.rmSync(dir, { recursive: true, force: true }); }
});

test('startup awaits database before listen and shutdown closes both resources', async () => {
  const { startServer } = require('../src/server');
  const express = require('express');
  let resolveConnection;
  let disconnected = false;
  const ready = new Promise(resolve => { resolveConnection = resolve; });
  let settled = false;
  const pending = startServer({ app: express(), port: 0, connectDatabase: () => ready, disconnectDatabase: async () => { disconnected = true; } });
  pending.then(() => { settled = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(settled, false);
  resolveConnection();
  const { server, shutdown } = await pending;
  assert.equal(server.listening, true);
  await shutdown();
  assert.equal(server.listening, false);
  assert.equal(disconnected, true);
});

test('startup rejects a database failure without listening', async () => {
  const { startServer } = require('../src/server');
  let listened = false;
  await assert.rejects(startServer({ app: { listen() { listened = true; } }, port: 0, connectDatabase: async () => { throw new Error('database unavailable'); }, disconnectDatabase: async () => {} }), /database unavailable/);
  assert.equal(listened, false);
});

test('startup validates environment before importing application integrations', () => {
  const script = `require('dotenv').config = () => ({}); const Module = require('module'); const load = Module._load; Module._load = function(id, ...args) { if (id === './app') throw new Error('integration imported'); return load.call(this, id, ...args); }; require('./src/server').main().catch(e => { console.error(e.message); process.exitCode = 1; });`;
  const env = { ...process.env };
  for (const key of ['ACCESS_TOKEN_SECRET', 'REFRESH_TOKEN_SECRET', 'PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET', 'MYSQL_URL']) delete env[key];
  const child = spawnSync(process.execPath, ['-e', script], { cwd: path.join(__dirname, '..'), env, encoding: 'utf8', timeout: 3000 });
  assert.notEqual(child.status, 0);
  assert.match(child.stderr, /ACCESS_TOKEN_SECRET/);
  assert.doesNotMatch(child.stderr, /integration imported/);
});

test('environment loading runs once across startup and SQL configuration', () => {
  const script = `const fs = require('fs'); const exists = fs.existsSync; fs.existsSync = p => String(p).endsWith('.env') || exists(p); let calls = 0; require('dotenv').config = () => { calls++; return {}; }; process.env.MYSQL_URL = 'mysql://dummy:dummy@localhost/test'; require('./src/config/env').loadEnv(); require('./src/config/database').loadDatabaseUrl(); if (calls !== 1) { console.error('dotenv calls:', calls); process.exit(1); }`;
  const child = spawnSync(process.execPath, ['-e', script], { cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 3000 });
  assert.equal(child.status, 0, child.stderr);
});

test('importing application does not listen', () => {
  const script = `require('./tests/startup-contract-preload.cjs'); const express = require('express'); express.application.listen = () => { throw new Error('unexpected listen'); }; require('./src/app');`;
  const child = spawnSync(process.execPath, ['-e', script], { cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 3000 });
  assert.equal(child.status, 0, child.stderr);
});

test('Cloudinary config exports the SDK v2 instance used by upload storage', () => {
  const script = `process.env.CLOUDINARY_CLOUD_NAME='test'; process.env.CLOUDINARY_API_KEY='test'; process.env.CLOUDINARY_API_SECRET='test'; const sdk = require('cloudinary').v2; if (require('./src/config/cloudinary.config') !== sdk) process.exit(2); const { uploadAvatar } = require('./src/middlewares/upload.middleware'); if (!uploadAvatar || typeof uploadAvatar.single !== 'function') process.exit(3); process.exit(0);`;
  const child = spawnSync(process.execPath, ['-e', script], { cwd: path.join(__dirname, '..'), encoding: 'utf8', timeout: 3000 });
  assert.equal(child.status, 0, child.stderr);
});
