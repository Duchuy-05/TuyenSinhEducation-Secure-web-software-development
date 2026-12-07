const { test } = require('node:test');
const assert = require('node:assert/strict');

test('enrollment rejects actors who do not own the class before writing', async () => {
  const Class = require('../src/models/class.model');
  const Teacher = require('../src/models/teacher.model');
  const Enrollment = require('../src/models/class-enrollment.model');
  const { create } = require('../src/services/class-enrollment.service');
  const originals = [Class.findOne, Teacher.findOne, Enrollment.create];
  Class.findOne = async () => ({ id: 1, teacherId: 10 });
  Teacher.findOne = async () => ({ id: 11, userId: 20 });
  Enrollment.create = () => { throw new Error('unexpected write'); };
  try { await assert.rejects(create({ classId: 1, userId: 2 }, { id: 20, role: 'teacher' }), error => error.status === 403); }
  finally { [Class.findOne, Teacher.findOne, Enrollment.create] = originals; }
});

test('enrollment maps a concurrent unique-index conflict to 409', async () => {
  const Class = require('../src/models/class.model');
  const User = require('../src/models/user.model');
  const Enrollment = require('../src/models/class-enrollment.model');
  const ids = require('../src/services/id.service');
  const { create } = require('../src/services/class-enrollment.service');
  const originals = [Class.findOne, User.exists, Enrollment.create, ids.getNextId];
  Class.findOne = async () => ({ id: 1, teacherId: 10 });
  User.exists = async () => ({ _id: 'user' });
  ids.getNextId = async () => 3;
  Enrollment.create = async () => { throw Object.assign(new Error('duplicate'), { code: 11000, keyPattern: { classId: 1, userId: 1 } }); };
  try { await assert.rejects(create({ classId: 1, userId: 2 }, { id: 5, role: 'admin' }), error => error.status === 409); }
  finally { [Class.findOne, User.exists, Enrollment.create, ids.getNextId] = originals; }
});

test('enrollment status updates authorize ownership and accept only supported states', async () => {
  const Class = require('../src/models/class.model');
  const Enrollment = require('../src/models/class-enrollment.model');
  const Teacher = require('../src/models/teacher.model');
  const { updateStatus } = require('../src/services/class-enrollment.service');
  const originals = [Class.findOne, Enrollment.findOne, Teacher.findOne];
  const record = { id: 3, classId: 1, status: 'active', save: async function () { return this; } };
  Enrollment.findOne = async () => record;
  Class.findOne = async () => ({ id: 1, teacherId: 10 });
  Teacher.findOne = async () => ({ id: 10, userId: 20 });
  try {
    await assert.rejects(updateStatus(3, 'other', { id: 20, role: 'teacher' }), error => error.status === 400);
    const updated = await updateStatus(3, 'completed', { id: 20, role: 'teacher' });
    assert.equal(updated.status, 'completed');
  } finally { [Class.findOne, Enrollment.findOne, Teacher.findOne] = originals; }
});

test('enrollment removal refuses a teacher outside the class', async () => {
  const Class = require('../src/models/class.model');
  const Enrollment = require('../src/models/class-enrollment.model');
  const Teacher = require('../src/models/teacher.model');
  const { remove } = require('../src/services/class-enrollment.service');
  const originals = [Class.findOne, Enrollment.findOne, Teacher.findOne];
  let deleted = false;
  Enrollment.findOne = async () => ({ id: 3, classId: 1, deleteOne: async () => { deleted = true; } });
  Class.findOne = async () => ({ id: 1, teacherId: 10 });
  Teacher.findOne = async () => ({ id: 11 });
  try {
    await assert.rejects(remove(3, { id: 20, role: 'teacher' }), error => error.status === 403);
    assert.equal(deleted, false);
  } finally { [Class.findOne, Enrollment.findOne, Teacher.findOne] = originals; }
});
