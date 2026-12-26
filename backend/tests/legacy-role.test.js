const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { verifyToken } = require('../src/middlewares/auth.middleware');

test('tokens of legacy "user" accounts act as students and other roles are untouched', () => {
  const previous = process.env.ACCESS_TOKEN_SECRET;
  process.env.ACCESS_TOKEN_SECRET = 'legacy-role-test';
  try {
    for (const [role, expected] of [['user', 'student'], ['student', 'student'], ['teacher', 'teacher'], ['admin', 'admin'], ['other', 'other']]) {
      const req = { cookies: { access_token: jwt.sign({ id: 1, role }, 'legacy-role-test') }, headers: {} };
      let passed = false;
      verifyToken(req, { status: () => ({ json: () => {} }) }, () => { passed = true; });
      assert.equal(passed, true);
      assert.equal(req.user.role, expected);
    }
  } finally {
    if (previous === undefined) delete process.env.ACCESS_TOKEN_SECRET; else process.env.ACCESS_TOKEN_SECRET = previous;
  }
});
