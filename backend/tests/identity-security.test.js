const { test } = require('node:test');
const assert = require('node:assert/strict');
const UserController = require('../src/controllers/user.controller');
const TeacherController = require('../src/controllers/teacher.controller');
const authController = require('../src/controllers/auth.controller');
const { sendError } = require('../src/middlewares/error.middleware');
const { UserService } = require('../src/services/user.service');
const { TeacherService } = require('../src/services/teacher.service');
const { AuthService } = require('../src/services/auth.service');
const { successHandler } = require('../src/utils/response-handler');
function response() { return { code: 200, status(n) { this.code = n; return this; }, json(body) { this.body = body; return this; }, cookie() {}, clearCookie() {} }; }
const secretUser = { id: 1, fullName: 'A', email: 'a@example.test', role: 'student', passwordHash: 'hash-secret', otp: 'otp-secret', otpExpiresAt: new Date(), googleId: 'google-secret' };
const teacher = { id: 2, fullName: 'T', user: secretUser, courses: [] };
function checkSafe(value) { const text = JSON.stringify(value); for (const secret of ['hash-secret', 'otp-secret', 'google-secret', 'otpExpiresAt']) assert.equal(text.includes(secret), false, text); }
test('user and teacher responses omit identity secrets including create and nested user', async () => {
  const originals = [UserService.getAllUser, TeacherService.getAllTeachers, TeacherService.createTeacher];
  UserService.getAllUser = async () => [secretUser]; TeacherService.getAllTeachers = async () => [teacher]; TeacherService.createTeacher = async () => ({ teacher, generatedPassword: '123456' });
  try {
    let res = response(); await UserController.getAll({ user: { id: 1, role: 'admin' } }, res); checkSafe(res.body); assert.equal(res.body.data[0].fullName, 'A');
    res = response(); await TeacherController.getAll({}, res); checkSafe(res.body); assert.equal(res.body.data[0].user.fullName, 'A');
    res = response(); await TeacherController.create({ validated: { body: {} }, user: { id: 1, role: 'admin' } }, res); assert.equal(res.body.data.generatedPassword, '123456'); checkSafe(res.body.data.teacher);
  } finally { [UserService.getAllUser, TeacherService.getAllTeachers, TeacherService.createTeacher] = originals; }
});
test('nested identity relations are serialized on other success envelopes', () => {
  const data = successHandler(200, 'ok', { id: 3, user: secretUser, teacher });
  checkSafe(data); assert.equal(data.data.user.email, 'a@example.test'); assert.equal(data.data.teacher.user.id, 1);
});
test('auth and user controllers hide untrusted errors and return matching status', async () => {
  const oldLogin = AuthService.loginUser, oldUpdate = UserService.updateProfile;
  AuthService.loginUser = async () => { throw Object.assign(new Error('secret-internal'), {status: 422}); };
  UserService.updateProfile = async () => { throw Object.assign(new Error('secret-internal'), {status: 422}); };
  try {
    // Controller không còn try/catch: lỗi lạ được ném lên và middleware sendError mới ẩn chi tiết.
    let res = response();
    let thrown;
    try { await authController.login({ body: {} }, res); } catch (error) { thrown = error; }
    assert.ok(thrown, 'login phải ném lỗi cho middleware xử lý');
    sendError(thrown, {}, res, () => {});
    assert.equal(res.code, 500);
    assert.doesNotMatch(res.body.message, /secret-internal/);
    res = response(); await assert.rejects(UserController.updateProfile({ user: { id: 1, role: 'student' }, validated: { body: {} } }, res), /secret-internal/);
  } finally { AuthService.loginUser = oldLogin; UserService.updateProfile = oldUpdate; }
});
test('password change returns safe client errors with matching HTTP and envelope status', async () => {
  const old = UserService.changePassword;
  const { AppError } = require('../src/utils/app-error');
  UserService.changePassword = async () => { throw new AppError(400, 'Incorrect password'); };
  try {
    const res = response();
    await assert.rejects(UserController.changePassword({ user: { id: 1, role: 'student' }, validated: { body: { currentPassword: 'bad', newPassword: 'new' } } }, res), error => error.status === 400 && error.message === 'Incorrect password');
  } finally { UserService.changePassword = old; }
});
test('user model normalizes email, preserves password hash and has sparse Google identity uniqueness', async () => {
  const User = require('../src/models/user.model');
  const user = new User({ id: 1, fullName: 'A', email: '  A@EXAMPLE.TEST ', passwordHash: 'already-hashed' });
  await user.validate();
  assert.equal(user.email, 'a@example.test'); assert.equal(user.passwordHash, 'already-hashed'); assert.equal(user.googleId, undefined); assert.equal(user.role, 'student');
  const indexes = User.schema.indexes();
  assert.ok(indexes.some(([keys, opts]) => keys.email === 1 && opts.unique));
  assert.ok(indexes.some(([keys, opts]) => keys.googleId === 1 && opts.unique && opts.partialFilterExpression?.googleId?.$type === 'string'));
  assert.equal(User.collection.name, 'users');
});
test('teacher model preserves numeric identity and explicit user relation', async () => {
  const Teacher = require('../src/models/teacher.model');
  const teacher = new Teacher({ id: 2, fullName: 'T', userId: 1 }); await teacher.validate();
  assert.equal(teacher.id, 2); assert.equal(teacher.userId, 1); assert.equal(Teacher.collection.name, 'teachers');
});
test('registration stores a hashed OTP and password under normalized email with a numeric ID', async () => {
  const User = require('../src/models/user.model');
  const ids = require('../src/services/id.service');
  const { EmailService } = require('../src/services/email.service');
  const bcrypt = require('bcrypt');
  const oldUser = process.env.EMAIL_USER, oldPass = process.env.BREVO_API_KEY, oldSecret = process.env.ACCESS_TOKEN_SECRET;
  process.env.EMAIL_USER = 'test@example.test'; process.env.BREVO_API_KEY = 'test-only';
  process.env.ACCESS_TOKEN_SECRET = 'otp-test-key';
  const originals = [User.findOne, User.prototype.save, ids.getNextId, EmailService.sendOtpEmail];
  let saved, sent;
  User.findOne = () => ({ select: async () => null });
  User.prototype.save = async function () { saved = this; return this; };
  ids.getNextId = async name => { assert.equal(name, 'users'); return 9; };
  EmailService.sendOtpEmail = async (email, otp) => { sent = { email, otp }; };
  try {
    await AuthService.registerUser('User', '  A@EXAMPLE.TEST ', 'Pass!123');
    assert.equal(saved.id, 9); assert.equal(saved.email, 'a@example.test'); assert.equal(saved.role, 'student');
    const protectedOtp = require('node:crypto').createHmac('sha256', 'otp-test-key').update(sent.otp).digest('hex');
    assert.notEqual(saved.otpHash, sent.otp); assert.equal(await bcrypt.compare(protectedOtp, saved.otpHash), true);
    assert.equal(await bcrypt.compare('Pass!123', saved.passwordHash), true); assert.equal(saved.otp, undefined);
  } finally { [User.findOne, User.prototype.save, ids.getNextId, EmailService.sendOtpEmail] = originals; if (oldUser === undefined) delete process.env.EMAIL_USER; else process.env.EMAIL_USER = oldUser; if (oldPass === undefined) delete process.env.BREVO_API_KEY; else process.env.BREVO_API_KEY = oldPass; if (oldSecret === undefined) delete process.env.ACCESS_TOKEN_SECRET; else process.env.ACCESS_TOKEN_SECRET = oldSecret; }
});
test('OTP verification rejects expired and exhausted codes', async () => {
  const User = require('../src/models/user.model'); const bcrypt = require('bcrypt');
  const oldSecret = process.env.ACCESS_TOKEN_SECRET; process.env.ACCESS_TOKEN_SECRET = 'otp-test-key';
  const original = User.findOneAndUpdate; let saved = 0;
  const user = { isVerified: false, otpHash: await bcrypt.hash('123456', 4), otpExpiresAt: new Date(Date.now() - 1000), otpAttempts: 0, save: async () => { saved++; } };
  User.findOneAndUpdate = () => ({ select: async () => user.otpExpiresAt > new Date() && user.otpAttempts < 5 ? user : null });
  try {
    await assert.rejects(AuthService.verifyOtp('a@example.test', '123456'), e => e.status === 400);
    user.otpExpiresAt = new Date(Date.now() + 60000); user.otpAttempts = 5;
    await assert.rejects(AuthService.verifyOtp('a@example.test', '123456'), e => e.status === 400); assert.equal(user.isVerified, false); assert.equal(saved, 0);
  } finally { User.findOneAndUpdate = original; if (oldSecret === undefined) delete process.env.ACCESS_TOKEN_SECRET; else process.env.ACCESS_TOKEN_SECRET = oldSecret; }
});
test('user profile updates only allowed fields in Mongo while preserving role', async () => {
  const User = require('../src/models/user.model'); const original = User.findOne;
  const user = { id: 7, fullName: 'Old', email: 'x@example.test', role: 'student', save: async function () { return this; } };
  User.findOne = async filter => { assert.deepEqual(filter, { id: 7 }); return user; };
  try { const result = await UserService.updateProfile(7, { fullName: 'New', role: 'admin', passwordHash: 'attack' }, { id: 7, role: 'student' }); assert.equal(result.fullName, 'New'); assert.equal(user.role, 'student'); assert.equal(user.passwordHash, undefined); }
  finally { User.findOne = original; }
});
test('teacher update ignores caller supplied ownership and role fields', async () => {
  const Teacher = require('../src/models/teacher.model'); const original = Teacher.findOne;
  const teacher = { id: 3, userId: 7, fullName: 'Old', save: async function () { return this; } };
  Teacher.findOne = async filter => { assert.deepEqual(filter, { id: 3 }); return teacher; };
  try { await TeacherService.updateTeacher(3, { fullName: 'New', userId: 8, role: 'admin' }, { id: 1, role: 'admin' }); assert.equal(teacher.fullName, 'New'); assert.equal(teacher.userId, 7); assert.equal(teacher.role, undefined); }
  finally { Teacher.findOne = original; }
});
test('login rate limit bounds repeated failures', async () => {
  const express = require('express'); const app = express(); app.use(express.json());
  const old = AuthService.loginUser; AuthService.loginUser = async () => { throw new (require('../src/utils/app-error').AppError)(401, 'Invalid'); };
  app.use(require('../src/routers/auth.router')); const server = app.listen(0);
  try {
    const url = `http://127.0.0.1:${server.address().port}/login`; let res;
    for (let i = 0; i < 12; i++) res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'rate@example.test', password: 'bad' }) });
    assert.equal(res.status, 429);
  } finally { AuthService.loginUser = old; await new Promise(resolve => server.close(resolve)); }
});
test('cookie-authenticated mutations reject missing or forged origins', () => {
  const { requireCookieOrigin } = require('../src/middlewares/checkOrigin.middleware');
  const previous = process.env.FRONTEND_URL; process.env.FRONTEND_URL = 'https://example.test';
  try {
    for (const origin of [undefined, 'https://example.test.evil.test']) {
      let next = false; const res = response(); requireCookieOrigin({ method: 'PUT', cookies: { access_token: 'token' }, headers: { origin } }, res, () => { next = true; });
      assert.equal(next, false); assert.equal(res.code, 403);
    }
    let allowed = false; requireCookieOrigin({ method: 'PUT', cookies: { access_token: 'token' }, headers: { origin: 'https://example.test' } }, response(), () => { allowed = true; }); assert.equal(allowed, true);
  } finally { if (previous === undefined) delete process.env.FRONTEND_URL; else process.env.FRONTEND_URL = previous; }
});
test('startup connects only MongoDB and surfaces Mongo failures', async () => {
  const { connectDatabases } = require('../src/server'); let received = null;
  await connectDatabases({ mongo: async (uri) => { received = uri; }, uri: 'mongodb://example.invalid/test' });
  assert.equal(received, 'mongodb://example.invalid/test');
  await assert.rejects(connectDatabases({ mongo: async () => { throw new Error('mongo unavailable'); }, uri: 'mongodb://example.invalid/test' }), /mongo unavailable/);
});
test('server configuration requires Mongo URI before integration imports', () => {
  const { validateEnv, REQUIRED_ENV_KEYS } = require('../src/config/env');
  const env = Object.fromEntries(REQUIRED_ENV_KEYS.filter(key => key !== 'MONGODB_URI').map(key => [key, 'test']));
  assert.throws(() => validateEnv(env), /MONGODB_URI/);
});
test('email integration refuses missing credentials before sending', async () => {
  const { EmailService } = require('../src/services/email.service');
  const axios = require('axios');
  const user = process.env.EMAIL_USER, key = process.env.BREVO_API_KEY, original = axios.post;
  delete process.env.EMAIL_USER; delete process.env.BREVO_API_KEY; let sent = false;
  axios.post = async () => { sent = true; };
  try { await assert.rejects(EmailService.sendOtpEmail('x@example.test', '123456'), /EMAIL_USER/); assert.equal(sent, false); }
  finally { axios.post = original; if (user !== undefined) process.env.EMAIL_USER = user; if (key !== undefined) process.env.BREVO_API_KEY = key; }
});
test('email integration sends OTP through Brevo HTTPS API', async () => {
  const { EmailService } = require('../src/services/email.service');
  const axios = require('axios');
  const user = process.env.EMAIL_USER, key = process.env.BREVO_API_KEY, original = axios.post;
  process.env.EMAIL_USER = 'sender@example.test'; process.env.BREVO_API_KEY = 'k'; let call;
  axios.post = async (url, body, cfg) => { call = { url, body, cfg }; };
  try {
    await EmailService.sendOtpEmail('x@example.test', '123456');
    assert.equal(call.url, 'https://api.brevo.com/v3/smtp/email');
    assert.equal(call.body.sender.email, 'sender@example.test');
    assert.deepEqual(call.body.to, [{ email: 'x@example.test' }]);
    assert.equal(call.cfg.headers['api-key'], 'k');
  } finally { axios.post = original; if (user === undefined) delete process.env.EMAIL_USER; else process.env.EMAIL_USER = user; if (key === undefined) delete process.env.BREVO_API_KEY; else process.env.BREVO_API_KEY = key; }
});
test('OTP verification increments failures, blocks after five, and consumes valid code', async () => {
  const User = require('../src/models/user.model'); const bcrypt = require('bcrypt'); const original = User.findOneAndUpdate;
  const oldSecret = process.env.ACCESS_TOKEN_SECRET; process.env.ACCESS_TOKEN_SECRET = 'otp-test-key';
  const protectedOtp = require('node:crypto').createHmac('sha256', 'otp-test-key').update('123456').digest('hex');
  const user = { id: 8, isVerified: false, otpHash: await bcrypt.hash(protectedOtp, 4), otpExpiresAt: new Date(Date.now() + 60000), otpAttempts: 0 };
  User.findOneAndUpdate = (filter, update) => {
    if (update.$inc) return { select: async () => {
      if (user.isVerified || user.otpAttempts >= 5 || user.otpExpiresAt <= new Date()) return null;
      user.otpAttempts++; return { ...user };
    } };
    if (user.isVerified || filter.otpHash !== user.otpHash) return Promise.resolve(null);
    user.isVerified = true; delete user.otpHash; return Promise.resolve(user);
  };
  try {
    for (let i = 0; i < 5; i++) await assert.rejects(AuthService.verifyOtp('a@example.test', '654321'), e => e.status === 400);
    assert.equal(user.otpAttempts, 5); await assert.rejects(AuthService.verifyOtp('a@example.test', '123456'), e => e.status === 400); assert.equal(user.isVerified, false);
    user.otpAttempts = 0; await AuthService.verifyOtp('a@example.test', '123456'); assert.equal(user.isVerified, true); assert.equal(user.otpHash, undefined);
  } finally { User.findOneAndUpdate = original; if (oldSecret === undefined) delete process.env.ACCESS_TOKEN_SECRET; else process.env.ACCESS_TOKEN_SECRET = oldSecret; }
});
test('user and teacher services reject non-admin management actors', async () => {
  const User = require('../src/models/user.model'), Teacher = require('../src/models/teacher.model');
  const findUsers = User.find, findTeacher = Teacher.findOne;
  User.find = () => { throw new Error('database must not be reached'); };
  Teacher.findOne = () => { throw new Error('database must not be reached'); };
  try {
    await assert.rejects(UserService.getAllUser({ id: 4, role: 'student' }), e => e.status === 403);
    await assert.rejects(TeacherService.updateTeacher(1, { fullName: 'Bad' }, { id: 4, role: 'student' }), e => e.status === 403);
  } finally { User.find = findUsers; Teacher.findOne = findTeacher; }
});
test('identity validators reject malformed values and discard privileged fields', () => {
  const { validateProfile } = require('../src/validators/user.validator');
  const { validateTeacher } = require('../src/validators/teacher.validator');
  const { validateLogin } = require('../src/validators/auth.validator');
  assert.deepEqual(validateProfile({ fullName: ' A ', role: 'admin', id: 2 }), { fullName: 'A' });
  assert.deepEqual(validateTeacher({ fullName: ' T ', email: ' T@EXAMPLE.TEST ', userId: 8 }), { fullName: 'T', email: 't@example.test' });
  assert.throws(() => validateProfile({ phone: { $ne: '' } }), e => e.status === 400);
  assert.throws(() => validateLogin({ email: 'bad', password: 'x' }), e => e.status === 400);
});
test('Google login validates signing configuration before calling Google', async () => {
  const axios = require('axios'); const original = axios.get; const access = process.env.ACCESS_TOKEN_SECRET, refresh = process.env.REFRESH_TOKEN_SECRET;
  delete process.env.ACCESS_TOKEN_SECRET; delete process.env.REFRESH_TOKEN_SECRET; let called = false;
  axios.get = async () => { called = true; throw new Error('external call'); };
  try { await assert.rejects(AuthService.loginWithGoogle('token'), /ACCESS_TOKEN_SECRET/); assert.equal(called, false); }
  finally { axios.get = original; if (access !== undefined) process.env.ACCESS_TOKEN_SECRET = access; if (refresh !== undefined) process.env.REFRESH_TOKEN_SECRET = refresh; }
});
test('teacher upload path is passed as avatarUrl', async () => {
  const original = TeacherService.createTeacher; let captured;
  TeacherService.createTeacher = async data => { captured = data; return { teacher: { id: 1, fullName: 'T' }, generatedPassword: 'x' }; };
  try { const res = response(); await TeacherController.create({ validated: { body: { fullName: 'T' } }, file: { path: 'https://example.test/a.jpg' }, user: { id: 1, role: 'admin' } }, res); assert.equal(captured.avatarUrl, 'https://example.test/a.jpg'); }
  finally { TeacherService.createTeacher = original; }
});
test('login, refresh and logout preserve cookie names, options and lifetimes', async () => {
  const oldLogin = AuthService.loginUser, oldRefresh = AuthService.verifyAndRefreshToken;
  AuthService.loginUser = async () => ({ user: secretUser, accessToken: 'access', refreshToken: 'refresh' });
  AuthService.verifyAndRefreshToken = async token => { assert.equal(token, 'refresh'); return 'new-access'; };
  function cookieResponse() { const r = response(); r.setCookies = []; r.cleared = []; r.cookie = (name, value, options) => { r.setCookies.push({ name, value, options }); return r; }; r.clearCookie = (name, options) => { r.cleared.push({ name, options }); return r; }; return r; }
  try {
    let res = cookieResponse(); await authController.login({ body: {} }, res); assert.deepEqual(res.setCookies.map(c => c.name), ['access_token', 'refreshToken']);
    assert.equal(res.setCookies[0].options.httpOnly, true); assert.equal(res.setCookies[0].options.maxAge, 900000); assert.equal(res.setCookies[1].options.maxAge, 604800000); checkSafe(res.body);
    res = cookieResponse(); await authController.refreshToken({ cookies: { refreshToken: 'refresh' } }, res); assert.deepEqual(res.setCookies.map(c => c.name), ['access_token']); assert.equal(res.setCookies[0].value, 'new-access');
    res = cookieResponse(); await authController.logout({}, res); assert.deepEqual(res.cleared.map(c => c.name), ['access_token', 'refreshToken']);
  } finally { AuthService.loginUser = oldLogin; AuthService.verifyAndRefreshToken = oldRefresh; }
});
test('OTP and refresh routes rate limit repeated requests', async () => {
  const express = require('express'), cookieParser = require('cookie-parser'); const app = express(); app.use(express.json()); app.use(cookieParser());
  const old = AuthService.verifyOtp; AuthService.verifyOtp = async () => { throw new (require('../src/utils/app-error').AppError)(400, 'Invalid'); };
  app.use(require('../src/routers/auth.router')); const server = app.listen(0);
  try {
    const base = `http://127.0.0.1:${server.address().port}`; let res;
    for (let i = 0; i < 11; i++) res = await fetch(base + '/verify-otp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'a@example.test', otp: '123456' }) }); assert.equal(res.status, 429);
    for (let i = 0; i < 31; i++) res = await fetch(base + '/refresh'); assert.equal(res.status, 429);
  } finally { AuthService.verifyOtp = old; await new Promise(resolve => server.close(resolve)); }
});
test('login checks signing configuration before querying identity store', async () => {
  const User = require('../src/models/user.model'); const original = User.findOne; const access = process.env.ACCESS_TOKEN_SECRET, refresh = process.env.REFRESH_TOKEN_SECRET;
  delete process.env.ACCESS_TOKEN_SECRET; delete process.env.REFRESH_TOKEN_SECRET; let called = false;
  User.findOne = () => { called = true; throw new Error('unexpected query'); };
  try { await assert.rejects(AuthService.loginUser('x@example.test', 'password'), /ACCESS_TOKEN_SECRET/); assert.equal(called, false); }
  finally { User.findOne = original; if (access !== undefined) process.env.ACCESS_TOKEN_SECRET = access; if (refresh !== undefined) process.env.REFRESH_TOKEN_SECRET = refresh; }
});
test('Google login links only a verified Google email and preserves student role', async () => {
  const axios = require('axios'), User = require('../src/models/user.model'), ids = require('../src/services/id.service');
  const get = axios.get, find = User.findOne, save = User.prototype.save, nextId = ids.getNextId;
  const access = process.env.ACCESS_TOKEN_SECRET, refresh = process.env.REFRESH_TOKEN_SECRET; process.env.ACCESS_TOKEN_SECRET = 'test-access'; process.env.REFRESH_TOKEN_SECRET = 'test-refresh';
  let saved; axios.get = async () => ({ data: { sub: 'google-1', email: 'U@EXAMPLE.TEST', email_verified: true, name: 'User' } });
  User.findOne = async () => null; User.prototype.save = async function () { saved = this; return this; }; ids.getNextId = async () => 10;
  try {
    const result = await AuthService.loginWithGoogle('credential'); assert.equal(saved.email, 'u@example.test'); assert.equal(saved.googleId, 'google-1'); assert.equal(saved.role, 'student'); assert.equal(saved.isVerified, true); assert.ok(result.accessToken); assert.ok(result.refreshToken);
    axios.get = async () => ({ data: { sub: 'google-2', email: 'u@example.test', email_verified: false } });
    await assert.rejects(AuthService.loginWithGoogle('credential'), e => e.status === 401);
  } finally { axios.get = get; User.findOne = find; User.prototype.save = save; ids.getNextId = nextId; if (access === undefined) delete process.env.ACCESS_TOKEN_SECRET; else process.env.ACCESS_TOKEN_SECRET = access; if (refresh === undefined) delete process.env.REFRESH_TOKEN_SECRET; else process.env.REFRESH_TOKEN_SECRET = refresh; }
});
test('teacher creation uses numeric IDs and a generated password for the linked account', async () => {
  const mongoose = require('mongoose'), bcrypt = require('bcrypt'); const User = require('../src/models/user.model'), Teacher = require('../src/models/teacher.model'), ids = require('../src/services/id.service');
  const originals = [mongoose.startSession, User.findOne, User.create, Teacher.create, ids.getNextId];
  const session = { withTransaction: async fn => fn(), endSession: async () => {} }; let account, profile;
  mongoose.startSession = async () => session; User.findOne = () => ({ session: async () => null });
  ids.getNextId = async name => name === 'users' ? 11 : 22;
  User.create = async ([data]) => { account = data; return [data]; };
  Teacher.create = async ([data]) => { profile = data; return [{ toObject: () => data }]; };
  try {
    const result = await TeacherService.createTeacher({ fullName: 'Teacher', email: 'T@EXAMPLE.TEST', role: 'admin', userId: 999 }, { id: 1, role: 'admin' });
    assert.equal(account.id, 11); assert.equal(profile.id, 22); assert.equal(profile.userId, 11); assert.equal(account.role, 'teacher'); assert.equal(account.email, 't@example.test');
    assert.equal(await bcrypt.compare(result.generatedPassword, account.passwordHash), true); assert.notEqual(result.generatedPassword, '123456');
  } finally { [mongoose.startSession, User.findOne, User.create, Teacher.create, ids.getNextId] = originals; }
});
test('profile update response retains only the profile fields', async () => {
  const original = UserService.updateProfile;
  UserService.updateProfile = async () => ({ ...secretUser, phone: '123', isVerified: true, createdAt: new Date(), updatedAt: new Date() });
  try {
    const res = response(); await UserController.updateProfile({ user: { id: 1, role: 'student' }, validated: { body: {} } }, res);
    assert.deepEqual(Object.keys(res.body.data).sort(), ['avatarUrl', 'email', 'fullName', 'id', 'phone', 'role'].filter(key => key !== 'avatarUrl').sort());
  } finally { UserService.updateProfile = original; }
});
test('profile validation errors retain their safe status and message', async () => {
  const old = UserService.updateProfile; const { AppError } = require('../src/utils/app-error');
  UserService.updateProfile = async () => { throw new AppError(400, 'Invalid phone'); };
  try { await assert.rejects(UserController.updateProfile({ user: { id: 1, role: 'student' }, validated: { body: {} } }, response()), error => error.status === 400 && error.message === 'Invalid phone'); }
  finally { UserService.updateProfile = old; }
});
