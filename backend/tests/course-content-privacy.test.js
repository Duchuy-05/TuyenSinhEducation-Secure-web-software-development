const { test } = require('node:test');
const assert = require('node:assert/strict');
const serializers = require('../src/serializers/learning.serializer');
const { serializePayment } = require('../src/serializers/commerce.serializer');

const lesson = { id: 'l1', title: 'Bài 1', isPreview: false, type: 'video', duration: '5m', url: 'SECRET', blocks: [{ data: 'SECRET' }] };
const course = {
  id: 1, title: 'A', status: 'published',
  courseData: [{ id: 'u1', title: 'Chương 1', items: [lesson], note: 'SECRET' }],
  blocks: { l1: [{ type: 'quiz', data: { question: 'SECRET', correctIndex: 1 } }] },
};
const syllabus = { id: 2, courseId: 1, orderIndex: 1, title: 'Chương 1', description: JSON.stringify([lesson]) };

test('responses for students and visitors keep the outline but no lesson content or quiz answers', () => {
  const { serializeCourse, serializeClass, serializeSyllabus, serializeSchedule, serializeEnrollment } = serializers;
  const outputs = [
    serializeCourse(course), serializeCourse({ ...course, syllabus: [] }), serializeCourse({ ...course, syllabus: [syllabus] }),
    serializeSyllabus({ ...syllabus, course }), serializeSyllabus({ ...syllabus, description: [lesson] }),
    serializeClass({ id: 3, course }), serializeSchedule({ id: 4, class: { id: 3, course } }), serializeEnrollment({ id: 5, class: { id: 3, course } }),
    serializePayment({ id: 6, course }),
  ];
  for (const output of outputs) assert.doesNotMatch(JSON.stringify(output), /SECRET|correctIndex|blocks/);
  const outline = [{ id: 'l1', title: 'Bài 1', isPreview: false, type: 'video', duration: '5m' }];
  assert.deepEqual(outputs[0].courseData, [{ id: 'u1', title: 'Chương 1', items: outline }]);
  assert.deepEqual(outputs[1].syllabus[0].lessons, outline);
  assert.deepEqual(outputs[2].syllabus[0].lessons, outline);
  assert.deepEqual(JSON.parse(outputs[2].syllabus[0].description), outline);
  assert.equal(serializeSyllabus({ ...syllabus, description: 'Mô tả thường' }).description, 'Mô tả thường');
});

test('the course editor still receives the full content', () => {
  const output = serializers.serializeCourseContent(course);
  assert.deepEqual(output.courseData, course.courseData);
  assert.deepEqual(output.blocks, course.blocks);
});

test('only the draft and admin edit endpoints return full content', async t => {
  const service = require('../src/services/course.service');
  const controller = require('../src/controllers/course.controller');
  const req = { user: { id: 7, role: 'teacher' }, validated: { id: 1, courseGroupId: 'g', body: { title: 'A' } } };
  for (const [handler, method] of [['getDraft', 'getDraft'], ['updateDraft', 'updateDraft'], ['update', 'update']]) {
    t.mock.method(service, method, async () => course);
    let body;
    await controller[handler](req, { status() { return this; }, json(value) { body = value; } });
    assert.deepEqual(body.data.blocks, course.blocks, handler);
  }
});
