const { serialize } = require('./index');
const fields = ['id', 'fullName', 'email', 'phone', 'avatarUrl', 'role', 'isVerified', 'createdAt', 'updatedAt'];
function serializeUser(user, serializeRelations = value => value) {
  if (user == null) return null;
  const result = serialize(user, fields);
  for (const relation of ['registrations', 'enrollments']) {
    if (user[relation] !== undefined) result[relation] = serializeRelations(user[relation]);
  }
  return result;
}
function serializeProfile(user) { return user == null ? null : serialize(user, ['id', 'fullName', 'email', 'phone', 'avatarUrl', 'role']); }
function serializeLoginUser(user) { return user == null ? null : serialize(user, ['id', 'fullName', 'email', 'role', 'avatarUrl']); }
module.exports = { serializeUser, serializeProfile, serializeLoginUser };
