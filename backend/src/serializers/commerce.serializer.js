const { serialize } = require('./index');
const { serializeUser } = require('./user.serializer');
const { serializeCourse } = require('./learning.serializer');

function withRelations(result, value) {
  if (value.user !== undefined) result.user = serializeUser(value.user);
  if (value.course !== undefined) result.course = serializeCourse(value.course);
  return result;
}

function serializePayment(value) {
  if (value == null) return null;
  return withRelations(serialize(value, ['id', 'orderCode', 'userId', 'courseId', 'amount', 'status', 'paymentMethod', 'checkoutUrl', 'qrCodeUrl', 'paymentLinkExpiresAt', 'createdAt', 'updatedAt']), value);
}

function serializeRegistration(value) {
  if (value == null) return null;
  return withRelations(serialize(value, ['id', 'userId', 'courseId', 'contactName', 'contactEmail', 'contactPhone', 'note', 'status', 'handledBy', 'registeredAt', 'contactedAt']), value);
}

module.exports = { serializePayment, serializeRegistration };
