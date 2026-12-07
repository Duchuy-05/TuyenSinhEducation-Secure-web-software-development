const { test } = require('node:test');
const assert = require('node:assert/strict');

test('post content is sanitized and serializer exposes only public fields', async () => {
  const Post = require('../src/models/post.model');
  const { sanitizePostHtml } = require('../src/services/post.service');
  const { serializePost } = require('../src/serializers/content.serializer');
  const content = sanitizePostHtml('<p onclick="bad()">Hello<script>alert(1)</script><a href="javascript:bad()">Link</a></p>');
  assert.doesNotMatch(content, /script|onclick|javascript:/i);
  const post = new Post({ id: 5, title: 'Title', slug: 'title', content, status: 'published' });
  await post.validate();
  const json = serializePost({ ...post.toObject(), privateKey: 'secret' });
  assert.equal(json.id, 5);
  assert.equal(json.privateKey, undefined);
  assert.equal(json._id, undefined);
  assert.equal(Post.collection.name, 'posts');
});

test('announcement numeric references and input fields are validated', async () => {
  const Announcement = require('../src/models/announcement.model');
  const { validateAnnouncement } = require('../src/validators/content.validator');
  const input = validateAnnouncement({ classId: 4, title: ' Notice ', content: 'Text', teacherId: 999, isPinned: true }, { creating: true });
  assert.equal(input.teacherId, undefined);
  assert.equal(input.title, 'Notice');
  const announcement = new Announcement({ ...input, id: 1, teacherId: 2 });
  await announcement.validate();
  assert.equal(Announcement.collection.name, 'announcements');
  assert.throws(() => validateAnnouncement({ classId: 'bad', title: 'T', content: 'X' }, { creating: true }));
});
