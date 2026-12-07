const forbidden = /^(?:_id|__v|password(?:hash)?|otp.*|.*token.*|__proto__|prototype|constructor)$/i;
function serialize(source, fields) {
  if (source == null) return null;
  const result = {};
  for (const field of fields) {
    if (forbidden.test(field)) throw new TypeError('Unsafe serializer field');
    const value = source[field];
    if (value !== undefined) {
      if (value !== null && typeof value === 'object' && !(value instanceof Date)) throw new TypeError('Nested objects require an explicit serializer');
      result[field] = value;
    }
  }
  return result;
}
module.exports = { serialize };
