const { serialize } = require('./index');
const { serializeTeacher } = require('./teacher.serializer');
const { serializeClass } = require('./learning.serializer');

function serializePost(post) {
  if (post == null) return null;
  return serialize(post, ['id', 'title', 'slug', 'thumbnailUrl', 'shortDesc', 'content', 'authorName', 'status', 'createdAt', 'updatedAt']);
}

function serializeAnnouncement(announcement) {
  if (announcement == null) return null;
  const result = serialize(announcement, ['id', 'classId', 'teacherId', 'title', 'content', 'type', 'isPinned', 'createdAt', 'updatedAt']);
  if (announcement.teacher !== undefined) result.teacher = serializeTeacher(announcement.teacher);
  if (announcement.class !== undefined) result.class = serializeClass(announcement.class);
  return result;
}

module.exports = { serializePost, serializeAnnouncement };
