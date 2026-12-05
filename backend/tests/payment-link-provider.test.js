const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

test('malformed provider link response is retained for reconciliation', async () => {
  const original = Module._load;
  let state;
  const Payment = {
    exists: async () => false,
    findOne: () => ({ sort: async () => null }),
    create: async data => ({ ...data, save: async () => {} }),
    updateOne: async (filter, update) => { state = update; },
  };
  let id = 0;
  Module._load = function (request, parent, ...args) {
    if (parent?.filename.endsWith('payment.service.js')) {
      if (request === '../models/payment.model') return Payment;
      if (request === '../models/user.model') return { findOne: async () => ({ id: 1 }) };
      if (request === '../models/course.model') return { findOne: async () => ({ id: 2, price: 10000 }) };
      if (request === './id.service') return { getNextId: async () => ++id };
    }
    return original.call(this, request, parent, ...args);
  };
  let service;
  try { service = require('../src/services/payment.service'); } finally { Module._load = original; }
  const payos = { paymentRequests: { create: async () => ({ checkoutUrl: 'https://test.invalid' }) } };
  await assert.rejects(service.createCoursePaymentLink(1, 2, { payos, frontendUrl: 'https://test.invalid' }), error => error.status === 503);
  // Đơn phải thành 'failed' và nhả activeKey để học viên thử lại; linkState 'unknown' giữ cho admin đối soát.
  assert.equal(state.$set.status, 'failed');
  assert.equal(state.$set.linkState, 'unknown');
  assert.equal(state.$unset.activeKey, 1);
});
