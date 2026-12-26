const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { TeacherService } = require('../src/services/teacher.service');

const admin = { id: 1, role: 'admin' };

// Chạy deleteTeacher với model giả; trả về các thao tác ghi và lỗi (nếu có).
async function run({ teacher = { id: 5, userId: 9 }, counts = {}, actor = admin } = {}) {
  const models = Object.fromEntries(['teacher', 'user', 'course', 'class', 'payment', 'registration', 'class-enrollment']
    .map(name => [name, require(`../src/models/${name}.model`)]));
  const originals = [];
  const stub = (target, method, fn) => { originals.push([target, method, target[method]]); target[method] = fn; };
  const session = { withTransaction: fn => fn(), endSession: async () => {} };
  const query = value => ({ session: async used => { assert.equal(used, session); return value; } });
  const writes = [];
  const record = name => async (...args) => { assert.equal(args.at(-1).session, session); writes.push([name, ...args.slice(0, -1)]); };

  stub(mongoose, 'startSession', async () => session);
  stub(models.teacher, 'findOne', () => query(teacher));
  for (const name of ['course', 'class', 'payment', 'registration', 'class-enrollment']) {
    stub(models[name], 'countDocuments', filter => {
      assert.deepEqual(filter, ['course', 'class'].includes(name) ? { teacherId: 5 } : { userId: 9 });
      return query(counts[name] || 0);
    });
  }
  stub(models.teacher, 'deleteOne', record('teacher.delete'));
  stub(models.user, 'deleteOne', record('user.delete'));
  stub(models.user, 'updateOne', record('user.update'));
  let error;
  try { await TeacherService.deleteTeacher(5, actor); } catch (caught) { error = caught; }
  finally { for (const [target, method, original] of originals) target[method] = original; }
  return { writes, error };
}

test('teacher removal requires an admin', async () => {
  const { writes, error } = await run({ actor: { id: 2, role: 'teacher' } });
  assert.equal(error.status, 403);
  assert.deepEqual(writes, []);
});

test('teacher removal returns 404 for an unknown teacher', async () => {
  const { writes, error } = await run({ teacher: null });
  assert.equal(error.status, 404);
  assert.deepEqual(writes, []);
});

for (const name of ['course', 'class']) {
  test(`teacher removal is blocked by a linked ${name} and writes nothing`, async () => {
    const { writes, error } = await run({ counts: { [name]: 2 } });
    assert.equal(error.status, 409);
    assert.match(error.message, /còn 2/);
    assert.deepEqual(writes, []);
  });
}

test('teacher removal also deletes a login account without history', async () => {
  const { writes, error } = await run();
  assert.equal(error, undefined);
  assert.deepEqual(writes, [['user.delete', { id: 9, role: 'teacher' }], ['teacher.delete', { id: 5 }]]);
});

for (const name of ['payment', 'registration', 'class-enrollment']) {
  test(`teacher removal keeps an account with ${name} history as a student`, async () => {
    const { writes, error } = await run({ counts: { [name]: 1 } });
    assert.equal(error, undefined);
    assert.deepEqual(writes, [
      ['user.update', { id: 9, role: 'teacher' }, { $set: { role: 'student' } }],
      ['teacher.delete', { id: 5 }],
    ]);
  });
}

test('teacher removal works when the profile has no login account', async () => {
  const { writes } = await run({ teacher: { id: 5 } });
  assert.deepEqual(writes, [['teacher.delete', { id: 5 }]]);
});
