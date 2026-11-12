const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

test('payment webhook does not acknowledge a failed processing attempt', async () => {
  const originalLoad = Module._load;
  Module._load = function (request, parent, ...args) {
    if (request === '../services/PaymentService') {
      return { PaymentService: { handlePayOSWebhook: async () => { throw new Error('database unavailable'); } } };
    }
    return originalLoad.call(this, request, parent, ...args);
  };
  let PaymentController;
  try { ({ PaymentController } = require('../src/controllers/PaymentController')); }
  finally { Module._load = originalLoad; }
  const response = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await PaymentController.handlePayOSWebhook({ body: {} }, response);
  assert.equal(response.code, 500);
  assert.doesNotMatch(JSON.stringify(response.body), /database unavailable/);
});

test('payment webhook rejects a verified event whose amount differs from the stored order', async () => {
  const originalLoad = Module._load;
  const repository = { findOne: async () => ({ orderCode: '12', amount: 100 }) };
  Module._load = function (request, parent, ...args) {
    if (request === '../models/DataSource') return { AppDataSource: { getRepository: () => repository } };
    return originalLoad.call(this, request, parent, ...args);
  };
  let PaymentService;
  try { ({ PaymentService } = require('../src/services/PaymentService')); }
  finally { Module._load = originalLoad; }
  const payos = Object.getOwnPropertyDescriptor(PaymentService, 'payos');
  const confirm = PaymentService.confirmPaymentAutomatically;
  let confirmed = false;
  Object.defineProperty(PaymentService, 'payos', { configurable: true, get: () => ({ webhooks: { verify: async () => ({ orderCode: 12, amount: 99, code: '00' }) } }) });
  PaymentService.confirmPaymentAutomatically = async () => { confirmed = true; };
  try {
    await assert.rejects(PaymentService.handlePayOSWebhook({}), /amount/i);
    assert.equal(confirmed, false);
  } finally {
    Object.defineProperty(PaymentService, 'payos', payos);
    PaymentService.confirmPaymentAutomatically = confirm;
  }
});

test('course prices must be positive safe integer VND amounts', () => {
  const { PaymentService } = require('../src/services/PaymentService');
  for (const amount of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, NaN]) {
    assert.throws(() => PaymentService.getCourseAmount({ price: amount }));
  }
  assert.equal(PaymentService.getCourseAmount({ price: 150000 }), 150000);
});
