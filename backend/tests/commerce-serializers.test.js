const { test } = require('node:test');
const assert = require('node:assert/strict');

test('commerce serializers allow only public order, registration and nested identity fields', () => {
  const { serializePayment, serializeRegistration } = require('../src/serializers/commerce.serializer');
  const user = { id: 1, fullName: 'A', email: 'a@test.invalid', passwordHash: 'secret' };
  const payment = serializePayment({ id: 2, orderCode: '3', amount: 100, _id: 'private', activeKey: 'private', user });
  const registration = serializeRegistration({ id: 4, userId: 1, courseId: 5, _id: 'private', user });
  for (const value of [payment, registration]) {
    const json = JSON.stringify(value);
    assert.doesNotMatch(json, /secret|private|passwordHash|_id|activeKey/);
    assert.equal(value.user.id, 1);
  }
});
