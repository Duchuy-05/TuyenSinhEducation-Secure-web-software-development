const { test } = require('node:test');
const assert = require('node:assert/strict');
const { migrate } = require('../scripts/migration/importer');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

function fixtures() {
  return {
    users: [{ id: 3, full_name: 'User', email: 'User@Example.test', password_hash: '$2b$hash', role: 'student', isVerified: 1, otp: '123456', otpExpiresAt: new Date('2020-01-01T00:05:00Z'), created_at: new Date('2020-01-01T00:00:00Z') }],
    teachers: [], courses: [{ id: 7, title: 'Course', price: '120000', status: 'published' }],
    classes: [], class_enrollments: [], course_syllabus: [], schedules: [], announcements: [], posts: [],
    registrations: [{ id: 9, user_id: null, course_id: 7, contact_name: 'Guest', contact_email: 'guest@example.test', contact_phone: '123', status: 'pending' }],
    orders: [{ id: 12, order_code: '123', user_id: 3, course_id: 7, amount: 120000, status: 'paid' }],
  };
}
function source(rows) {
  return { async *batches(table) { yield rows[table] || []; } };
}
function target() {
  const data = new Map(), counters = new Map();
  return {
    data, counters,
    async upsertBatch(collection, rows) { const values = data.get(collection) || new Map(); for (const row of rows) values.set(row.id, structuredClone(row)); data.set(collection, values); },
    async readBatch(collection, ids) { return ids.map(id => data.get(collection)?.get(id)).filter(Boolean); },
    async count(collection) { return data.get(collection)?.size || 0; },
    async setCounter(collection, id) { counters.set(collection, Math.max(counters.get(collection) || 0, id)); },
  };
}
test('mysql import dry run preserves identity and relationships without writing', async () => {
  const db = target();
  const report = await migrate({ source: source(fixtures()), target: db });
  assert.equal(report.ok, true);
  assert.equal(report.collections.users.count, 1);
  assert.equal(report.collections.payments.totalAmount, 120000);
  assert.equal(db.data.size, 0);
  assert.equal(db.counters.size, 0);
});
test('legacy data import is repeatable and retains hashes, dates, IDs and totals', async () => {
  const db = target(), rows = fixtures();
  for (let i = 0; i < 2; i++) assert.equal((await migrate({ source: source(rows), target: db, dryRun: false })).ok, true);
  assert.equal(db.data.get('users').size, 1);
  const user = db.data.get('users').get(3);
  assert.equal(user.passwordHash, '$2b$hash');
  assert.equal(user.otp, undefined);
  assert.equal(user.otpExpiresAt, undefined);
  assert.equal(user.email, 'user@example.test');
  assert.equal(user.createdAt.toISOString(), '2020-01-01T00:00:00.000Z');
  assert.equal(db.data.get('registrations').get(9).courseId, 7);
  assert.equal(db.data.get('payments').get(12).amount, 120000);
  assert.equal(db.data.get('payments').get(12).legacyImported, true);
  assert.equal(db.counters.get('payments'), 12);
  assert.equal(db.counters.get('payment_order_codes'), 123);
});
test('mysql import rejects unsafe legacy payment order codes before writing', async () => {
  const rows = fixtures(), db = target();
  rows.orders[0].order_code = '9007199254740992';
  const report = await migrate({ source: source(rows), target: db, dryRun: false });
  assert.equal(report.ok, false);
  assert.equal(db.data.size, 0);
  assert.equal(db.counters.size, 0);
});
test('mysql import rejects orphan and duplicate normalized identity before writing', async () => {
  const rows = fixtures(), db = target();
  rows.users.push({ id: 4, full_name: 'Other', email: 'USER@example.test' });
  rows.orders[0].course_id = 8;
  const report = await migrate({ source: source(rows), target: db, dryRun: false });
  assert.equal(report.ok, false);
  assert.ok(report.errors.some(error => error.code === 'duplicate'));
  assert.ok(report.errors.some(error => error.code === 'orphan'));
  assert.equal(db.data.size, 0);
});
test('mysql import reports a mismatch and does not initialize counters', async () => {
  const db = target();
  db.readBatch = async () => [];
  const report = await migrate({ source: source(fixtures()), target: db, dryRun: false });
  assert.equal(report.ok, false);
  assert.ok(report.errors.some(error => error.code === 'mismatch'));
  assert.equal(db.counters.size, 0);
});
test('mysql import rejects extra target records before initializing counters', async () => {
  const db = target();
  db.data.set('users', new Map([[99, { id: 99 }]]));
  const report = await migrate({ source: source(fixtures()), target: db, dryRun: false });
  assert.equal(report.ok, false);
  assert.ok(report.errors.some(error => error.code === 'count-mismatch' && error.table === 'users'));
  assert.equal(db.counters.size, 0);
});
test('mysql import CLI requires explicit connection configuration and rejects unsafe write targets before connecting', () => {
  const cli = path.join(__dirname, '../scripts/migrate-mysql-to-mongo.js');
  const env = { ...process.env };
  delete env.MIGRATION_MYSQL_URL;
  delete env.MIGRATION_MONGODB_URI;
  const missing = spawnSync(process.execPath, [cli], { env, encoding: 'utf8' });
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /MIGRATION_MYSQL_URL/);
  const unsafe = spawnSync(process.execPath, [cli, '--execute'], { env: { ...env, MIGRATION_MYSQL_URL: 'mysql://user:secret@localhost/source', MIGRATION_MONGODB_URI: 'mongodb://remote.example/production' }, encoding: 'utf8' });
  assert.notEqual(unsafe.status, 0);
  assert.match(unsafe.stderr, /target/i);
  assert.doesNotMatch(unsafe.stderr, /secret/);
});
test('mysql import repeats safely against a real isolated MongoDB', { skip: !process.env.MIGRATION_TEST_MONGODB_URI && 'MIGRATION_TEST_MONGODB_URI is not configured' }, async () => {
  const { MongoClient } = require('mongoose').mongo;
  const { mongoTarget } = require('../scripts/migrate-mysql-to-mongo');
  const uri = new URL(process.env.MIGRATION_TEST_MONGODB_URI);
  if (uri.protocol !== 'mongodb:' || !['localhost', '127.0.0.1', '[::1]'].includes(uri.hostname)) throw new Error('Mongo integration test requires localhost');
  const name = `codex_import_${process.pid}_${Date.now()}_migration`;
  const client = new MongoClient(process.env.MIGRATION_TEST_MONGODB_URI);
  await client.connect();
  const db = client.db(name);
  try {
    for (let i = 0; i < 2; i++) {
      const result = await migrate({ source: source(fixtures()), target: mongoTarget(db), dryRun: false });
      assert.equal(result.ok, true, JSON.stringify(result.errors));
    }
    assert.equal(await db.collection('payments').countDocuments(), 1);
    assert.equal((await db.collection('counters').findOne({ _id: 'payments' })).sequence, 12);
  } finally {
    await db.dropDatabase();
    await client.close();
  }
});
test('mysql import CLI reads a real SQL snapshot and repeats into isolated MongoDB', { skip: (!process.env.MIGRATION_TEST_MYSQL_URL || !process.env.MIGRATION_TEST_MONGODB_URI) && 'MySQL and MongoDB test URIs are required' }, async () => {
  const mysql = require('mysql2/promise');
  const { MongoClient } = require('mongoose').mongo;
  const { InitialSchema1793750400000 } = require('../src/models/migrations/1793750400000-InitialSchema');
  const sourceUri = new URL(process.env.MIGRATION_TEST_MYSQL_URL);
  const targetUri = new URL(process.env.MIGRATION_TEST_MONGODB_URI);
  if (sourceUri.protocol !== 'mysql:' || !['127.0.0.1', 'localhost', '[::1]'].includes(sourceUri.hostname) || targetUri.protocol !== 'mongodb:' || !['127.0.0.1', 'localhost', '[::1]'].includes(targetUri.hostname)) throw new Error('Integration test requires localhost databases');
  const suffix = `${process.pid}_${Date.now()}`;
  const sourceName = `codex_import_${suffix}`;
  const targetName = `codex_import_${suffix}_migration`;
  const sql = await mysql.createConnection({ host: sourceUri.hostname, port: Number(sourceUri.port || 3306), user: decodeURIComponent(sourceUri.username), password: decodeURIComponent(sourceUri.password) });
  const mongo = new MongoClient(process.env.MIGRATION_TEST_MONGODB_URI);
  await mongo.connect();
  try {
    await sql.query(`CREATE DATABASE \`${sourceName}\``);
    await sql.query(`USE \`${sourceName}\``);
    await new InitialSchema1793750400000().up({ query: statement => sql.query(statement) });
    await sql.execute("INSERT INTO users (id, full_name, email, password_hash, role, isVerified) VALUES (?, ?, ?, ?, ?, ?)", [3, 'User', 'User@Example.test', '$2b$hash', 'student', 1]);
    await sql.execute("INSERT INTO courses (id, title, price, status) VALUES (?, ?, ?, ?)", [7, 'Course', 120000, 'published']);
    await sql.execute("INSERT INTO orders (id, order_code, user_id, course_id, amount, status) VALUES (?, ?, ?, ?, ?, ?)", [12, '123', 3, 7, 120000, 'paid']);
    sourceUri.pathname = `/${sourceName}`;
    targetUri.pathname = `/${targetName}`;
    const env = { ...process.env, MIGRATION_MYSQL_URL: sourceUri.toString(), MIGRATION_MONGODB_URI: targetUri.toString() };
    const cli = path.join(__dirname, '../scripts/migrate-mysql-to-mongo.js');
    for (const args of [[], ['--execute'], ['--execute']]) {
      const run = spawnSync(process.execPath, [cli, ...args], { env, encoding: 'utf8', timeout: 30000 });
      assert.equal(run.status, 0, run.stderr || run.stdout);
      const report = JSON.parse(run.stdout);
      assert.equal(report.ok, true);
      assert.equal(report.collections.payments.totalAmount, 120000);
      if (!args.length) assert.equal(await mongo.db(targetName).collection('users').countDocuments(), 0);
    }
    assert.equal((await mongo.db(targetName).collection('users').findOne({ id: 3 })).passwordHash, '$2b$hash');
    assert.equal(await mongo.db(targetName).collection('payments').countDocuments(), 1);
  } finally {
    await mongo.db(targetName).dropDatabase();
    await mongo.close();
    await sql.query(`DROP DATABASE IF EXISTS \`${sourceName}\``);
    await sql.end();
  }
});
