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
