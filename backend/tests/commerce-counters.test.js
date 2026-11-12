const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setupCommerceCounters, requireDatabaseUri } = require('../scripts/init-commerce-counters');

function collection(rows) { return { async *find() { yield* rows; } }; }
function target() {
  const values = new Map([['payments', 100]]);
  return { values, async updateOne(filter, update) { values.set(filter._id, Math.max(values.get(filter._id) || 0, update.$max.sequence)); } };
}
test('commerce counters use existing maximums, default dry-run and never decrease', async () => {
  const payments = collection([{ id: 4, orderCode: '90' }, { id: 9, orderCode: '120' }]);
  const registrations = collection([{ id: 40 }]);
  const counters = target();
  const report = await setupCommerceCounters({ payments, registrations, counters });
  assert.deepEqual(report, { payments: 9, payment_order_codes: 120, registrations: 40 });
  assert.equal(counters.values.size, 1);
  await setupCommerceCounters({ payments, registrations, counters, dryRun: false });
  assert.equal(counters.values.get('payments'), 100);
  assert.equal(counters.values.get('payment_order_codes'), 120);
});
test('commerce counters refuse unsafe existing IDs and order codes without writing', async () => {
  const counters = target();
  await assert.rejects(setupCommerceCounters({ payments: collection([{ id: 1, orderCode: '9007199254740992' }]), registrations: collection([]), counters, dryRun: false }));
  assert.equal(counters.values.size, 1);
});
test('commerce counter setup requires an explicit database name in the URI', () => {
  assert.throws(() => requireDatabaseUri('mongodb://127.0.0.1:27017'));
  assert.throws(() => requireDatabaseUri('mongodb://127.0.0.1:27017/?replicaSet=rs0'));
  assert.equal(requireDatabaseUri('mongodb://127.0.0.1:27017/app?replicaSet=rs0'), 'mongodb://127.0.0.1:27017/app?replicaSet=rs0');
});

test('commerce counters initialize a fresh isolated MongoDB without lowering existing counters', { skip: process.env.COMMERCE_MONGODB_URI ? false : 'COMMERCE_MONGODB_URI is not configured' }, async () => {
  const { MongoClient } = require('mongoose').mongo;
  const { requireIsolatedDatabase } = require('./commerce-test-db');
  const client = new MongoClient(requireIsolatedDatabase(process.env.COMMERCE_MONGODB_URI));
  await client.connect();
  const db = client.db(`commerce_counters_${process.pid}_${Date.now()}_test`);
  const payments = db.collection('payments'), registrations = db.collection('registrations'), counters = db.collection('counters');
  try {
    await setupCommerceCounters({ payments, registrations, counters, dryRun: false });
    assert.equal((await counters.findOne({ _id: 'payment_order_codes' })).sequence, 0);
    await payments.insertOne({ id: 5, orderCode: '22' });
    await registrations.insertOne({ id: 9 });
    await setupCommerceCounters({ payments, registrations, counters, dryRun: false });
    await payments.deleteOne({ id: 5 });
    await setupCommerceCounters({ payments, registrations, counters, dryRun: false });
    assert.equal((await counters.findOne({ _id: 'payments' })).sequence, 5);
    assert.equal((await counters.findOne({ _id: 'payment_order_codes' })).sequence, 22);
    assert.equal((await counters.findOne({ _id: 'registrations' })).sequence, 9);
  } finally { await db.dropDatabase(); await client.close(); }
});
