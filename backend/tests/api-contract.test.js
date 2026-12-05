const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const Module = require('node:module');
const jwt = require('jsonwebtoken');

const envKeys = ['ACCESS_TOKEN_SECRET', 'REFRESH_TOKEN_SECRET', 'PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY'];
// Learning writes validate their body before the controller runs; returns a valid payload or null.
function learningBody(method, path) {
  if (method === 'POST' && path === '/api/classes') return { courseId: 1, className: 'Lớp A', startDate: '2027-01-01' };
  if (method === 'PUT' && path.startsWith('/api/classes/')) return { className: 'Lớp A' };
  if (method === 'POST' && path === '/api/syllabi') return { courseId: 1, title: 'Giáo trình' };
  if (method === 'PUT' && path.startsWith('/api/syllabi/')) return { title: 'Giáo trình' };
  return null;
}
const previousEnv = Object.fromEntries(envKeys.map(key => [key, process.env[key]]));
const dotenv = require('dotenv');
const previousConfig = dotenv.config;
const listeners = Object.fromEntries(['unhandledRejection', 'uncaughtException'].map(event => [event, process.listeners(event)]));
process.env.ACCESS_TOKEN_SECRET = 'contract-secret';
for (const key of ['REFRESH_TOKEN_SECRET', 'PAYOS_CLIENT_ID', 'PAYOS_API_KEY', 'PAYOS_CHECKSUM_KEY']) process.env[key] = 'contract-value';
dotenv.config = () => ({});
const originalLoad = Module._load;
Module._load = function(request, parent, ...rest) {
  if (request.endsWith('/user.controller') || request.endsWith('/teacher.controller')) {
    return new Proxy({}, { get: () => (req, res) => res.status(204).end() });
  }
  if (request.includes('/controllers/')) {
    // Each export is a callable handler (so routers can register it) that also supports nested access.
    const handler = name => new Proxy(function stubHandler(req, res) {
      if (name === 'login') throw new Error('private-contract-error');
      res.status(204).end();
    }, { get: (target, key) => (typeof key === 'symbol' || key in target || key === 'then' ? Reflect.get(target, key) : handler(key)) });
    return new Proxy({}, { get: (_, name) => handler(name) });
  }
  if (request.endsWith('/models/DataSource')) return { AppDataSource: { initialize: async () => {} } };
  if (request.endsWith('/upload.middleware')) return new Proxy({}, { get: () => ({ single: () => (req, res, next) => next() }) });
  return originalLoad.call(this, request, parent, ...rest);
};
let app, startupError;
try {
  try { app = require('../src/app.js').app; } catch (error) { startupError = error; }
} finally {
  Module._load = originalLoad;
  dotenv.config = previousConfig;
  for (const [key, value] of Object.entries(previousEnv)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  for (const [event, before] of Object.entries(listeners)) for (const listener of process.listeners(event)) if (!before.includes(listener)) process.removeListener(event, listener);
}

test('application startup contract', () => { if (startupError) throw startupError; });

test('mounted routers preserve endpoints and authentication boundaries', async () => {
  const previousSecret = process.env.ACCESS_TOKEN_SECRET;
  process.env.ACCESS_TOKEN_SECRET = 'contract-secret';
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const cases = [
      ['POST', '/api/auth/register', 204], ['GET', '/api/classes', 204],
      ['GET', '/api/schedules', 401], ['GET', '/api/class-enrollments/myclasses', 401],
      ['GET', '/api/announcements', 204], ['GET', '/api/posts/published', 204],
      ['GET', '/api/users', 401], ['GET', '/api/teachers', 204],
      ['GET', '/api/courses/lecturer', 401], ['GET', '/api/syllabi', 204],
      ['GET', '/api/registrations', 401], ['POST', '/api/payments/payos-webhook', 204],
      ['POST', '/api/upload/avatar', 401],
    ];
    for (const [method, path, status] of cases) assert.equal((await fetch(base + path, { method })).status, status, `${method} ${path}`);
    const token = jwt.sign({ role: 'student' }, 'contract-secret');
    assert.equal((await fetch(base + '/api/users', { headers: { cookie: `access_token=${token}` } })).status, 403);
    const teacher = jwt.sign({ role: 'teacher' }, 'contract-secret');
    const admin = jwt.sign({ role: 'admin' }, 'contract-secret');
    const studentCookie = { cookie: `access_token=${token}`, origin: 'http://localhost:5173' };
    const teacherCookie = { cookie: `access_token=${teacher}`, origin: 'http://localhost:5173' };
    const adminCookie = { cookie: `access_token=${admin}`, origin: 'http://localhost:5173' };
    for (const [method, path, headers, status] of [
      ['POST', '/api/classes', studentCookie, 403], ['POST', '/api/classes', teacherCookie, 204],
      ['POST', '/api/classes', adminCookie, 204], ['GET', '/api/users', teacherCookie, 403],
      ['GET', '/api/users', adminCookie, 204], ['POST', '/api/syllabi', teacherCookie, 403],
      ['POST', '/api/syllabi', adminCookie, 204], ['GET', '/api/classes/1', {}, 204],
      ['GET', '/api/classes/0', {}, 400], ['GET', '/api/classes/01', {}, 400],
      ['GET', '/api/classes/abc', {}, 400], ['POST', '/api/payments/courses/0/create-link', studentCookie, 400],
    ]) {
      // Learning create routes validate their body before the controller runs, so authorized requests need a valid payload.
      const init = { method, headers };
      const bodies = { '/api/classes': { courseId: 1, className: 'Lớp A', startDate: '2027-01-01' }, '/api/syllabi': { courseId: 1, title: 'Giáo trình' } };
      if (method === 'POST' && Object.hasOwn(bodies, path)) {
        init.headers = { ...headers, 'content-type': 'application/json' };
        init.body = JSON.stringify(bodies[path]);
      }
      assert.equal((await fetch(base + path, init)).status, status, `${method} ${path}`);
    }
    const missing = await fetch(base + '/api/no-such-route');
    assert.equal(missing.status, 404);
    assert.deepEqual(await missing.json(), { status: 404, message: 'Không tìm thấy đường dẫn yêu cầu' });
    const failure = await fetch(base + '/api/auth/login', { method: 'POST' });
    assert.equal(failure.status, 500);
    const body = await failure.json();
    assert.equal(body.status, 500);
    assert.equal(body.message, 'Đã có lỗi xảy ra, vui lòng thử lại sau');
    assert.ok(!JSON.stringify(body).includes('private-contract-error'));
    const allowed = await fetch(base + '/api/no-such-route', { headers: { origin: 'http://localhost:5173' } });
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    assert.equal(allowed.headers.get('access-control-allow-credentials'), 'true');
    assert.ok(allowed.headers.get('content-security-policy').includes("default-src 'self'"));
    const disallowed = await fetch(base + '/api/no-such-route', { headers: { origin: 'https://untrusted.example' } });
    assert.equal(disallowed.headers.get('access-control-allow-origin'), null);
    assert.equal((await fetch(base + '/api/classes/1%20OR%201=1')).status, 400);
    assert.equal((await fetch(base + '/api/teachers/pagination?page=1%20OR%201=1&limit=10')).status, 400);
    assert.equal((await fetch(base + '/api/classes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ courseId: '1; DROP TABLE courses' }),
    })).status, 400);
  } finally {
    if (previousSecret === undefined) delete process.env.ACCESS_TOKEN_SECRET; else process.env.ACCESS_TOKEN_SECRET = previousSecret;
    await new Promise(resolve => server.close(resolve));
  }
});

test('startup fails for each missing required environment key', () => {
  for (const missing of envKeys) {
    const env = { ...process.env, PORT: '0' };
    for (const key of envKeys) env[key] = 'present';
    delete env[missing];
    const child = spawnSync(process.execPath, ['-r', './tests/startup-contract-preload.cjs', './src/server.js'], {
      cwd: require('node:path').join(__dirname, '..'), encoding: 'utf8', env, timeout: 3000,
    });
    assert.equal(child.error, undefined, `${missing}: child must fail before timeout`);
    assert.notEqual(child.status, 0, missing);
    assert.match(child.stderr, new RegExp(missing));
  }
});

test('application mounts routers in the original prefix and order', () => {
  // The learning router (classes, enrollments, schedules, courses, syllabi) replaces the former SQL class,
  // schedule, classenrollment, course and syllabus routers at the same position under /api.
  const names = ['auth', 'learning', 'announcement', 'post', 'user', 'teacher', 'registration', 'payment', 'upload'];
  const routers = names.map(name => (name === 'learning'
    ? require('../src/routers/staging/learning')
    : require(`../src/routers/${name}.router.js`).default));
  const mounts = app.router.stack.filter(layer => routers.includes(layer.handle));
  assert.deepEqual(mounts.map(layer => routers.indexOf(layer.handle)), routers.map(router => routers.indexOf(router)));
  assert.deepEqual(mounts.map(layer => [layer.match('/api'), layer.match('/api/auth')]), names.map(name => name === 'auth' ? [false, true] : [true, true]));
});


// Inspect Express router stacks, including formatted or newly registered routes.
test('router stacks preserve methods, paths, order and parameter validators', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const expected = {
  "announcement.router.js": [
    "GET /announcements/my",
    "GET /announcements",
    "GET /announcements/:id",
    "POST /announcements",
    "PUT /announcements/:id",
    "DELETE /announcements/:id"
  ],
  "auth.router.js": [
    "POST /register",
    "POST /login",
    "GET /refresh",
    "POST /verify-otp",
    "POST /google",
    "POST /logout"
  ],
  "payment.router.js": [
    "POST /payments/payos-webhook",
    "POST /payments/courses/:courseId/create-link",
    "GET /payments/orders/:orderCode"
  ],
  "post.router.js": [
    "GET /posts",
    "GET /posts/published",
    "GET /posts/:slugOrId",
    "POST /posts",
    "PUT /posts/:id",
    "DELETE /posts/:id"
  ],
  "registration.router.js": [
    "GET /registrations",
    "GET /registrations/:id",
    "PATCH /registrations/:id/status",
    "POST /registrations",
    "PUT /registrations/:id",
    "DELETE /registrations/:id"
  ],
  "teacher.router.js": [
    "GET /teachers",
    "GET /teachers/pagination",
    "GET /teachers/:id",
    "POST /teachers",
    "DELETE /teachers/:id",
    "PUT /teachers/:id",
    "POST /upload"
  ],
  "upload.router.js": [
    "POST /upload/avatar",
    "POST /upload/course-image"
  ],
  "user.router.js": [
    "GET /users",
    "GET /users/:id",
    "DELETE /users/:id",
    "PUT /users/me",
    "PUT /users/me/password"
  ]
};
  const parameters = {
  "announcement.router.js": [
    "id"
  ],
  "auth.router.js": [],
  "payment.router.js": [
    "courseId"
  ],
  "post.router.js": [
    "id"
  ],
  "registration.router.js": [
    "id"
  ],
  "teacher.router.js": [
    "id"
  ],
  "upload.router.js": [],
  "user.router.js": [
    "id"
  ]
};
  const routerDir = path.join(__dirname, '../src/routers');
  assert.deepEqual(fs.readdirSync(routerDir).filter(file => file.endsWith('.router.js')).sort(), Object.keys(expected).sort());
  for (const [file, routes] of Object.entries(expected)) {
    const router = require(path.join(routerDir, file)).default;
    const actual = router.stack.filter(layer => layer.route).flatMap(layer => Object.keys(layer.route.methods).map(method => `${method.toUpperCase()} ${layer.route.path}`));
    assert.deepEqual(actual, routes, file);
    assert.deepEqual(Object.keys(router.params).sort(), parameters[file].sort(), `${file} params`);
    for (const name of parameters[file]) assert.ok(['validatePositiveIntegerParam', 'validateId'].includes(router.params[name][0].name), `${file} ${name}`);
  }
});

test('all registered routes enforce their declared authentication and roles', async () => {
  const cases = [
  [
    "GET",
    "/api/announcements/my",
    "auth"
  ],
  [
    "GET",
    "/api/announcements",
    "public"
  ],
  [
    "GET",
    "/api/announcements/1",
    "public"
  ],
  [
    "POST",
    "/api/announcements",
    "staff"
  ],
  [
    "PUT",
    "/api/announcements/1",
    "staff"
  ],
  [
    "DELETE",
    "/api/announcements/1",
    "staff"
  ],
  [
    "POST",
    "/api/auth/register",
    "public"
  ],
  [
    "POST",
    "/api/auth/login",
    "public"
  ],
  [
    "GET",
    "/api/auth/refresh",
    "public"
  ],
  [
    "POST",
    "/api/auth/verify-otp",
    "public"
  ],
  [
    "POST",
    "/api/auth/google",
    "public"
  ],
  [
    "POST",
    "/api/auth/logout",
    "public"
  ],
  [
    "GET",
    "/api/classes",
    "public"
  ],
  [
    "GET",
    "/api/classes/1",
    "public"
  ],
  [
    "POST",
    "/api/classes",
    "staff"
  ],
  [
    "PUT",
    "/api/classes/1",
    "staff"
  ],
  [
    "GET",
    "/api/class-enrollments/myclasses",
    "auth"
  ],
  [
    "GET",
    "/api/class-enrollments",
    "staff"
  ],
  [
    "POST",
    "/api/class-enrollments",
    "staff"
  ],
  [
    "POST",
    "/api/class-enrollments/bulk",
    "staff"
  ],
  [
    "PUT",
    "/api/class-enrollments/1",
    "staff"
  ],
  [
    "DELETE",
    "/api/class-enrollments/1",
    "staff"
  ],
  [
    "GET",
    "/api/courses/lecturer",
    "auth"
  ],
  [
    "POST",
    "/api/courses/draft",
    "auth"
  ],
  [
    "GET",
    "/api/courses/draft/1",
    "auth"
  ],
  [
    "PUT",
    "/api/courses/draft/1",
    "auth"
  ],
  [
    "POST",
    "/api/courses/1/publish",
    "auth"
  ],
  [
    "PATCH",
    "/api/courses/draft/1/unpublish",
    "auth"
  ],
  [
    "GET",
    "/api/courses",
    "public"
  ],
  [
    "GET",
    "/api/courses/pagination",
    "public"
  ],
  [
    "GET",
    "/api/courses/1",
    "public"
  ],
  [
    "POST",
    "/api/courses",
    "admin"
  ],
  [
    "PUT",
    "/api/courses/1",
    "admin"
  ],
  [
    "DELETE",
    "/api/courses/1",
    "admin"
  ],
  [
    "POST",
    "/api/payments/payos-webhook",
    "public"
  ],
  [
    "POST",
    "/api/payments/courses/1/create-link",
    "auth"
  ],
  [
    "GET",
    "/api/payments/orders/1",
    "auth"
  ],
  [
    "GET",
    "/api/posts",
    "admin"
  ],
  [
    "GET",
    "/api/posts/published",
    "public"
  ],
  [
    "GET",
    "/api/posts/1",
    "public"
  ],
  [
    "POST",
    "/api/posts",
    "admin"
  ],
  [
    "PUT",
    "/api/posts/1",
    "admin"
  ],
  [
    "DELETE",
    "/api/posts/1",
    "admin"
  ],
  [
    "GET",
    "/api/registrations",
    "admin"
  ],
  [
    "GET",
    "/api/registrations/1",
    "admin"
  ],
  [
    "PATCH",
    "/api/registrations/1/status",
    "admin"
  ],
  [
    "POST",
    "/api/registrations",
    "public"
  ],
  [
    "PUT",
    "/api/registrations/1",
    "admin"
  ],
  [
    "DELETE",
    "/api/registrations/1",
    "admin"
  ],
  [
    "GET",
    "/api/schedules/my-upcoming",
    "auth"
  ],
  [
    "GET",
    "/api/schedules",
    "auth"
  ],
  [
    "GET",
    "/api/schedules/1",
    "auth"
  ],
  [
    "POST",
    "/api/schedules",
    "staff"
  ],
  [
    "POST",
    "/api/schedules/bulk",
    "staff"
  ],
  [
    "PUT",
    "/api/schedules/1",
    "staff"
  ],
  [
    "DELETE",
    "/api/schedules/1",
    "staff"
  ],
  [
    "GET",
    "/api/syllabi",
    "public"
  ],
  [
    "GET",
    "/api/syllabi/1",
    "public"
  ],
  [
    "GET",
    "/api/courses/1/syllabi",
    "public"
  ],
  [
    "POST",
    "/api/syllabi",
    "admin"
  ],
  [
    "PUT",
    "/api/syllabi/1",
    "admin"
  ],
  [
    "POST",
    "/api/courses/1/syllabi/bulk",
    "admin"
  ],
  [
    "PUT",
    "/api/courses/1/syllabus",
    "admin"
  ],
  [
    "DELETE",
    "/api/syllabi/1",
    "admin"
  ],
  [
    "GET",
    "/api/teachers",
    "public"
  ],
  [
    "GET",
    "/api/teachers/pagination",
    "public"
  ],
  [
    "GET",
    "/api/teachers/1",
    "public"
  ],
  [
    "POST",
    "/api/teachers",
    "admin"
  ],
  [
    "DELETE",
    "/api/teachers/1",
    "admin"
  ],
  [
    "PUT",
    "/api/teachers/1",
    "admin"
  ],
  [
    "POST",
    "/api/upload",
    "admin"
  ],
  [
    "POST",
    "/api/upload/avatar",
    "auth"
  ],
  [
    "POST",
    "/api/upload/course-image",
    "auth"
  ],
  [
    "GET",
    "/api/users",
    "admin"
  ],
  [
    "GET",
    "/api/users/1",
    "admin"
  ],
  [
    "DELETE",
    "/api/users/1",
    "admin"
  ],
  [
    "PUT",
    "/api/users/me",
    "auth"
  ],
  [
    "PUT",
    "/api/users/me/password",
    "auth"
  ]
];
  const previous = process.env.ACCESS_TOKEN_SECRET;
  const previousFrontend = process.env.FRONTEND_URL;
  process.env.FRONTEND_URL = 'http://localhost:5173';
  process.env.ACCESS_TOKEN_SECRET = 'contract-secret';
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const cookies = Object.fromEntries(['student', 'teacher', 'admin'].map(role => [role, `access_token=${jwt.sign({role}, 'contract-secret')}`]));
  try {
    for (const [method, path, boundary] of cases) {
      const identityWrite = ['POST', 'PUT'].includes(method) && (path.startsWith('/api/teachers') || path.startsWith('/api/users/'));
      // Learning create routes validate their body before the controller, so they need a valid payload.
      const learningPayload = learningBody(method, path);
      const jsonWrite = identityWrite || learningPayload !== null;
      const payload = learningPayload ?? { fullName: 'Teacher', email: 't@example.test', currentPassword: 'old', newPassword: 'newpass' };
      // Class-scoped reads require a classId query (validated before the controller).
      const classScoped = method === 'GET' && ['/api/class-enrollments', '/api/schedules'].includes(path);
      const call = cookie => fetch(base + path + (classScoped ? '?classId=1' : ''), {
        method,
        headers: { origin: 'http://localhost:5173', ...(cookie ? { cookie } : {}), ...(jsonWrite ? { 'content-type': 'application/json' } : {}) },
        ...(jsonWrite ? { body: JSON.stringify(payload) } : {}),
      });
      const expectedPublic = path === '/api/auth/login' ? 500 : 204;
      assert.equal((await call()).status, boundary === 'public' ? expectedPublic : 401, `${method} ${path} anonymous`);
      if (boundary !== 'public') {
        // Denied callers must get 403. Allowed callers must pass authentication and role checks (not 401/403);
        // their request may then stop at body validation (400), which runs after authorization.
        const expectDenied = (res, label) => assert.equal(res.status, 403, label);
        const expectAllowed = (res, label) => assert.ok(res.status !== 401 && res.status !== 403, `${label} got ${res.status}`);
        const studentRes = await call(cookies.student);
        if (boundary === 'admin' || boundary === 'staff') expectDenied(studentRes, `${method} ${path} student`);
        else expectAllowed(studentRes, `${method} ${path} student`);
        const teacherRes = await call(cookies.teacher);
        if (boundary === 'admin') expectDenied(teacherRes, `${method} ${path} teacher`);
        else expectAllowed(teacherRes, `${method} ${path} teacher`);
        expectAllowed(await call(cookies.admin), `${method} ${path} admin`);
      }
    }
  } finally {
    if (previous === undefined) delete process.env.ACCESS_TOKEN_SECRET; else process.env.ACCESS_TOKEN_SECRET = previous;
    if (previousFrontend === undefined) delete process.env.FRONTEND_URL; else process.env.FRONTEND_URL = previousFrontend;
    await new Promise(resolve => server.close(resolve));
  }
});

test('each registered numeric parameter rejects noncanonical IDs', async () => {
  const cases = [
  [
    "GET",
    "/api/announcements/:id",
    "id"
  ],
  [
    "GET",
    "/api/classes/:id",
    "id"
  ],
  [
    "PUT",
    "/api/class-enrollments/:id",
    "id"
  ],
  [
    "GET",
    "/api/courses/:id",
    "id"
  ],
  [
    "POST",
    "/api/payments/courses/:courseId/create-link",
    "courseId"
  ],
  [
    "PUT",
    "/api/posts/:id",
    "id"
  ],
  [
    "GET",
    "/api/registrations/:id",
    "id"
  ],
  [
    "GET",
    "/api/schedules/:id",
    "id"
  ],
  [
    "GET",
    "/api/syllabi/:id",
    "id"
  ],
  [
    "GET",
    "/api/teachers/:id",
    "id"
  ],
  [
    "GET",
    "/api/users/:id",
    "id"
  ]
];
  const previous = process.env.ACCESS_TOKEN_SECRET;
  process.env.ACCESS_TOKEN_SECRET = 'contract-secret';
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const cookie = `access_token=${jwt.sign({ role: 'admin' }, 'contract-secret')}`;
  try {
    for (const [method, template, parameter] of cases) {
      for (const id of ['0', '01', 'abc']) {
        const path = template.replace(`:${parameter}`, id);
        assert.equal((await fetch(base + path, {method, headers: {cookie, origin: 'http://localhost:5173'}})).status, 400, `${method} ${path}`);
      }
    }
  } finally {
    if (previous === undefined) delete process.env.ACCESS_TOKEN_SECRET; else process.env.ACCESS_TOKEN_SECRET = previous;
    await new Promise(resolve => server.close(resolve));
  }
});

test('auth controller contract sets cookies and returns a public user', async () => {
  const original = Module._load;
  Module._load = function(request, parent, ...rest) {
    if (request === '../services/AuthService') return { AuthService: { loginUser: async () => ({ user: { id: 7, fullName: 'A', email: 'a@example.test', role: 'student', avatarUrl: null }, accessToken: 'access', refreshToken: 'refresh' }) } };
    return original.call(this, request, parent, ...rest);
  };
  let controller;
  try { controller = require('../src/controllers/AuthControllers').AuthController; } finally { Module._load = original; }
  const cookies = [];
  const res = { cookie: (...args) => cookies.push(args), status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await controller.login({ body: { email: 'a@example.test', password: 'test' } }, res);
  assert.equal(res.code, 200);
  assert.deepEqual(res.body.user, { id: 7, fullName: 'A', email: 'a@example.test', role: 'student', avatarUrl: null });
  assert.deepEqual(cookies.map(([name, value]) => [name, value]), [['access_token', 'access'], ['refreshToken', 'refresh']]);
  assert.deepEqual(cookies.map(([, , options]) => [options.httpOnly, options.maxAge]), [[true, 900000], [true, 604800000]]);
});

test('payment controller contract returns the payment fields and webhook acknowledgement', async () => {
  const original = Module._load;
  Module._load = function(request, parent, ...rest) {
    if (request === '../services/PaymentService') return { PaymentService: { createCoursePaymentLink: async () => ({ id: 3, orderCode: '123', amount: 100, status: 'pending', checkoutUrl: 'checkout', qrCodeUrl: 'qr', paymentLinkExpiresAt: null }), handlePayOSWebhook: async () => {} } };
    return original.call(this, request, parent, ...rest);
  };
  let controller;
  try { controller = require('../src/controllers/PaymentController').PaymentController; } finally { Module._load = original; }
  const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await controller.createCoursePaymentLink({ user: { id: 7 }, params: { courseId: '2' } }, res);
  assert.equal(res.code, 201);
  assert.deepEqual(res.body.data, { id: 3, orderCode: '123', amount: 100, status: 'pending', checkoutUrl: 'checkout', qrCode: 'qr', paymentLinkExpiresAt: null });
  await controller.handlePayOSWebhook({ body: {} }, res);
  assert.equal(res.code, 200);
  assert.deepEqual(res.body, { error: 0, message: 'ok', data: null });
});

test('teacher controller propagates a not-found error', async () => {
  const original = Module._load;
  Module._load = function(request, parent, ...rest) {
    if (request === '../services/teacher.service') return { TeacherService: { getTeacherById: async () => null } };
    return original.call(this, request, parent, ...rest);
  };
  let controller;
  try { controller = require('../src/controllers/teacher.controller'); } finally { Module._load = original; }
  const res = { code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await assert.rejects(controller.getOne({ validated: { id: 1 } }, res), error => error.status === 404);
});

test('syllabus course IDs convert numeric strings but preserve other strings', () => {
  const original = Module._load;
  Module._load = function(request, parent, ...rest) {
    if (request === '../services/CourseSyllabusService') return { CourseSyllabusService: {} };
    return original.call(this, request, parent, ...rest);
  };
  let controller;
  try { controller = require('../src/controllers/CourseSyllabusController').CourseSyllabusController; } finally { Module._load = original; }
  assert.equal(controller.parseCourseId('42'), 42);
  assert.equal(controller.parseCourseId('group-42'), 'group-42');
  assert.equal(controller.parseCourseId(' '), ' ');
});

test('password change returns matching HTTP status for success and validation errors', async () => {
  const original = Module._load;
  Module._load = function(request, parent, ...rest) {
    if (request === '../services/user.service') return { UserService: { changePassword: async () => ({ message: 'changed' }) } };
    return original.call(this, request, parent, ...rest);
  };
  let controller;
  try { controller = require('../src/controllers/user.controller'); } finally { Module._load = original; }
  const res = { code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await controller.changePassword({ user: { id: 7 }, validated: { body: { currentPassword: 'old', newPassword: 'new' } } }, res);
  assert.equal(res.code, 200);
  assert.deepEqual(res.body, { status: 200, message: 'changed', data: null });
  const { validatePassword } = require('../src/middlewares/identity-validation.middleware');
  assert.throws(() => validatePassword({}), error => error.status === 400);
});

test('draft update passes the input and returns the saved course envelope', async () => {
  const original = Module._load;
  let received;
  Module._load = function(request, parent, ...rest) {
    if (request === '../services/CourseService') return { CourseService: {} };
    if (request === '../services/CourseServiceGV') return { CourseServiceGV: {
      getOrCreateTeacherProfile: async () => ({ id: 4 }),
      updateDraft: async (...args) => { received = args; return { id: 2, courseGroupId: 'group', title: 'Updated', courseData: [{ title: 'Unit', items: [] }], blocks: {} }; },
    } };
    return original.call(this, request, parent, ...rest);
  };
  let controller;
  try { controller = require('../src/controllers/CourseController').CourseController; } finally { Module._load = original; }
  const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  const input = { title: 'Updated', courseData: [{ title: 'Unit', items: [] }], blocks: {} };
  await controller.updateDraft({ user: { id: 7, fullName: 'A', role: 'teacher' }, params: { courseGroupId: 'group' }, body: input }, res);
  assert.deepEqual(received, ['group', 4, input]);
  assert.equal(res.code, 200);
  assert.equal(res.body.status, 200);
  assert.deepEqual(res.body.data, { id: 2, courseGroupId: 'group', ...input });
});

test('draft service saves the supported fields and ignores frontend-only fields', async () => {
  const original = Module._load;
  const repository = { save: async value => value };
  Module._load = function(request, parent, ...rest) {
    if (request === '../models/DataSource') return { AppDataSource: { getRepository: () => repository } };
    return original.call(this, request, parent, ...rest);
  };
  let service;
  try { service = require('../src/services/CourseServiceGV').CourseServiceGV; } finally { Module._load = original; }
  const oldGetDraft = service.getDraft;
  service.getDraft = async () => ({ id: 2, title: 'Before', price: 10, discountPrice: 4, status: 'DRAFT', courseData: [], blocks: {} });
  try {
    const saved = await service.updateDraft('group', 4, { title: 'After', price: 25, discountPrice: 1, status: 'PUBLISHED', courseData: [{ title: 'Unit' }], blocks: { one: [] } });
    assert.equal(saved.title, 'After');
    assert.equal(saved.price, 25);
    assert.equal(saved.discountPrice, 4);
    assert.equal(saved.status, 'DRAFT');
    assert.deepEqual(saved.courseData, [{ title: 'Unit' }]);
    assert.deepEqual(saved.blocks, { one: [] });
  } finally { service.getDraft = oldGetDraft; }
});
