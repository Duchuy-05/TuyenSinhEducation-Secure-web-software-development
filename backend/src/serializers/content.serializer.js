const { serialize } = require('./index');

function serializePost(post) {
  if (post == null) return null;
  return serialize(post, ['id', 'title', 'slug', 'thumbnailUrl', 'shortDesc', 'content', 'authorName', 'status', 'createdAt', 'updatedAt']);
}

module.exports = { serializePost };
