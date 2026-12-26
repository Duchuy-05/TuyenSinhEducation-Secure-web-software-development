const { test } = require('node:test');
const assert = require('node:assert/strict');
const Course = require('../src/models/course.model');
const service = require('../src/services/course.service');

const admin = { id: 1, role: 'admin' };

test('admin course list is refused for other roles', async t => {
  const aggregate = t.mock.method(Course, 'aggregate', async () => []);
  for (const actor of [undefined, { id: 2, role: 'teacher' }, { id: 3, role: 'student' }]) {
    await assert.rejects(service.findAdminPage(1, 10, actor), error => error.status === 403);
  }
  assert.equal(aggregate.mock.callCount(), 0);
});

test('admin course list reports zero totals when there are no courses', async t => {
  t.mock.method(Course, 'aggregate', async () => [{ data: [], count: [] }]);
  t.mock.method(require('../src/models/teacher.model'), 'find', () => ({ lean: async () => [] }));
  assert.deepEqual(await service.findAdminPage(1, 10, admin), {
    data: [], total: 0, publishedTotal: 0, draftTotal: 0, page: 1, limit: 10, totalPages: 0,
  });
});

const uri = process.env.LEARNING_MONGODB_URI;
test('admin course list counts teacher drafts once per course', { skip: uri ? false : 'LEARNING_MONGODB_URI is not configured' }, async () => {
  const mongoose = require('mongoose');
  const base = Date.now();
  const group = name => `admin-${base}-${name}`;
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000 });
  try {
    const before = await service.findAdminPage(1, 100, admin);
    await Course.create([
      // Đã xuất bản, có bản cũ lưu trữ và bản nháp đang sửa: chỉ tính một khóa học, đại diện là bản đang hiển thị.
      { id: base, courseGroupId: group('live'), title: 'Old', status: 'archived', createdAt: new Date('2090-01-01') },
      { id: base + 1, courseGroupId: group('live'), title: 'Live', status: 'published', createdAt: new Date('2090-01-02') },
      { id: base + 2, courseGroupId: group('live'), title: 'Editing', status: 'draft', createdAt: new Date('2090-01-03') },
      // Giảng viên tạo nhưng chưa xuất bản.
      { id: base + 3, courseGroupId: group('draft'), title: 'Teacher draft', status: 'draft', createdAt: new Date('2090-01-04'), courseData: [{ title: 'Unit' }] },
      // Chỉ còn bản lưu trữ: không phải khóa học hiện có.
      { id: base + 4, courseGroupId: group('gone'), title: 'Gone', status: 'archived' },
      // Dữ liệu cũ không có courseGroupId: mỗi bản ghi là một khóa học.
      { id: base + 5, title: 'Legacy A', status: 'published', createdAt: new Date('2090-01-05') },
      { id: base + 6, title: 'Legacy B', status: 'published', createdAt: new Date('2090-01-06') },
    ]);
    const after = await service.findAdminPage(1, 100, admin);
    assert.equal(after.total - before.total, 4);
    assert.equal(after.publishedTotal - before.publishedTotal, 3);
    assert.equal(after.draftTotal - before.draftTotal, 1);
    const added = after.data.filter(course => course.id >= base && course.id < base + 10);
    assert.deepEqual(added.map(course => course.title), ['Legacy B', 'Legacy A', 'Teacher draft', 'Live']);
    assert.equal(added[2].courseData, undefined);

    const secondPage = await service.findAdminPage(2, 1, admin);
    assert.equal(secondPage.data[0].title, 'Legacy A');
    assert.equal(secondPage.total, after.total);
  } finally {
    await Course.deleteMany({ id: { $gte: base, $lt: base + 10 } });
    await mongoose.disconnect();
  }
});
