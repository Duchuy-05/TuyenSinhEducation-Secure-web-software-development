const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  COUNTED_COLLECTIONS, setupCounters, findMaximums, setupCollectionsAndIndexes, loadModels, requireDatabaseUri,
} = require('../scripts/setup-database');

function fakeCollections(data = {}) {
  return Object.fromEntries(COUNTED_COLLECTIONS.map(name => [name, { async *find() { yield* (data[name] || []); } }]));
}
function fakeCounters(initial = {}) {
  const values = new Map(Object.entries(initial));
  return { values, async updateOne(filter, update) { values.set(filter._id, Math.max(values.get(filter._id) || 0, update.$max.sequence)); } };
}

test('database setup initializes a counter for every collection that allocates IDs, even when empty', async () => {
  const counters = fakeCounters();
  await setupCounters({ collections: fakeCollections(), counters, dryRun: false });
  assert.deepEqual([...counters.values.keys()].sort(), [...COUNTED_COLLECTIONS, 'payment_order_codes'].sort());
  assert.ok([...counters.values.values()].every(value => value === 0));
});

test('database setup uses existing maximums, defaults to dry-run and never lowers a counter', async () => {
  const collections = fakeCollections({
    users: [{ id: 1 }, { id: 7 }],
    payments: [{ id: 3, orderCode: '90' }, { id: 5, orderCode: '120' }],
  });
  const counters = fakeCounters({ users: 50 });
  const report = await setupCounters({ collections, counters });
  assert.equal(report.users, 7);
  assert.equal(report.payments, 5);
  assert.equal(report.payment_order_codes, 120);
  assert.equal(counters.values.size, 1);
  await setupCounters({ collections, counters, dryRun: false });
  assert.equal(counters.values.get('users'), 50);
  assert.equal(counters.values.get('payments'), 5);
  assert.equal(counters.values.get('payment_order_codes'), 120);
});

test('database setup refuses invalid IDs and order codes without writing', async () => {
  const counters = fakeCounters();
  await assert.rejects(setupCounters({ collections: fakeCollections({ users: [{ id: 0 }] }), counters, dryRun: false }));
  await assert.rejects(findMaximums(fakeCollections({ payments: [{ id: 1, orderCode: '9007199254740992' }] })));
  assert.equal(counters.values.size, 0);
});

test('every model with a numeric id has a counter and all 11 collections are covered', () => {
  const names = loadModels().map(model => model.collection.collectionName).sort();
  assert.equal(names.length, 11);
  assert.deepEqual(names.filter(name => !['counters', 'course_progress'].includes(name)), [...COUNTED_COLLECTIONS].sort());
});

test('database setup dry-run does not create collections or indexes', async () => {
  const calls = [];
  const model = { collection: { collectionName: 'x' }, async createCollection() { calls.push('c'); }, async createIndexes() { calls.push('i'); } };
  assert.deepEqual(await setupCollectionsAndIndexes([model]), ['x']);
  assert.deepEqual(calls, []);
  await setupCollectionsAndIndexes([model], { dryRun: false });
  assert.deepEqual(calls, ['c', 'i']);
});

test('database setup requires an explicit database name in the URI', () => {
  assert.throws(() => requireDatabaseUri('mongodb://127.0.0.1:27017'));
  assert.equal(requireDatabaseUri('mongodb://127.0.0.1:27017/app'), 'mongodb://127.0.0.1:27017/app');
});
