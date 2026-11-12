const { test } = require('node:test');
const assert = require('node:assert/strict');

test('payment model enforces numeric identity, safe VND and a unique provider order code', async () => {
  const Payment = require('../src/models/payment.model');
  const payment = new Payment({ id: 1, orderCode: '123', userId: 2, courseId: 3, amount: 120000 });
  await payment.validate();
  assert.equal(Payment.collection.name, 'payments');
  assert.ok(Payment.schema.indexes().some(([keys, options]) => keys.orderCode === 1 && options.unique));
  payment.amount = 1.5;
  await assert.rejects(payment.validate());
});

test('registration model preserves guest registrations and uniquely identifies payment sources', async () => {
  const Registration = require('../src/models/registration.model');
  const registration = new Registration({ id: 1, courseId: 3, contactName: 'A', contactEmail: 'a@example.test', contactPhone: '0123' });
  await registration.validate();
  assert.equal(registration.userId, undefined);
  assert.equal(Registration.collection.name, 'registrations');
  assert.ok(Registration.schema.indexes().some(([keys, options]) => keys.paymentId === 1 && options.unique && options.partialFilterExpression));
  assert.ok(!Registration.schema.indexes().some(([keys, options]) => keys.userId === 1 && keys.courseId === 1 && options.unique));
});
