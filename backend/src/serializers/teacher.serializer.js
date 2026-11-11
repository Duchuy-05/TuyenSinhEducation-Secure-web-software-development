const { serialize } = require('./index');
const { serializeUser } = require('./user.serializer');
const fields = ['id', 'fullName', 'email', 'phone', 'title', 'experience', 'company', 'specialization', 'bio', 'avatarUrl', 'createdAt', 'updatedAt'];
function serializeTeacher(teacher, serializeRelations = value => value) {
  if (teacher == null) return null;
  const result = serialize(teacher, fields);
  if (teacher.user !== undefined) result.user = serializeUser(teacher.user, serializeRelations);
  for (const relation of ['courses', 'classes', 'announcements']) {
    if (teacher[relation] !== undefined) result[relation] = serializeRelations(teacher[relation]);
  }
  return result;
}
module.exports = { serializeTeacher };
