const { serializeUser } = require('./user.serializer');
const { serializeTeacher } = require('./teacher.serializer');
function serializeRelations(value) {
  if (value == null || typeof value !== 'object' || value instanceof Date) return value;
  if (Array.isArray(value)) return value.map(serializeRelations);
  const result = {};
  for (const [key, child] of Object.entries(value)) {
    if (key === 'user') result[key] = serializeUser(child, serializeRelations);
    else if (key === 'teacher') result[key] = serializeTeacher(child, serializeRelations);
    else result[key] = serializeRelations(child);
  }
  return result;
}
module.exports = { serializeRelations };
