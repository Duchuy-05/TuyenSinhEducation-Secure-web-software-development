'use strict';
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const axios = require('axios');
const { createHmac, randomInt } = require('node:crypto');
const User = require('../models/user.model');
const ids = require('./id.service');
const { EmailService } = require('./email.service');
const { AppError } = require('../utils/app-error');
const { getRequiredEnvValue, validateRequiredEnv } = require('../config/env');
const { normalizeEmail, validateLogin } = require('../validators/auth.validator');
function protectOtp(otp) {
  const secret = getRequiredEnvValue('ACCESS_TOKEN_SECRET');
  return createHmac('sha256', secret).update(otp).digest('hex');
}
function tokens(user) {
  const accessSecret = getRequiredEnvValue('ACCESS_TOKEN_SECRET');
  const refreshSecret = getRequiredEnvValue('REFRESH_TOKEN_SECRET');
  return {
    user,
    accessToken: jwt.sign({ id: user.id, role: user.role, fullName: user.fullName }, accessSecret, { expiresIn: '15m' }),
    refreshToken: jwt.sign({ id: user.id }, refreshSecret, { expiresIn: '7d' }),
  };
}
class AuthService {
  static async registerUser(name, email, password) {
    validateRequiredEnv(['EMAIL_USER', 'BREVO_API_KEY', 'ACCESS_TOKEN_SECRET']);
    email = normalizeEmail(email);
    if (typeof name !== 'string' || !name.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || typeof password !== 'string' || !/^(?=.*[A-Z])(?=.*[!@#%^&*(),.?":{}|<>]).{6,}$/.test(password)) throw new AppError(400, 'Invalid registration details');
    let user = await User.findOne({ email }).select('+passwordHash +otpHash +otpExpiresAt +otpAttempts');
    if (user?.isVerified) throw new AppError(400, 'Email already registered');
    const otp = String(randomInt(100000, 1000000));
    const [passwordHash, otpHash] = await Promise.all([bcrypt.hash(password, 10), bcrypt.hash(protectOtp(otp), 10)]);
    if (!user) user = new User({ id: await ids.getNextId('users'), email, role: 'student' });
    user.fullName = name.trim(); user.passwordHash = passwordHash; user.otpHash = otpHash;
    user.otp = undefined; user.otpExpiresAt = new Date(Date.now() + 5 * 60 * 1000); user.otpAttempts = 0;
    await user.save();
    await EmailService.sendOtpEmail(email, otp);
    return { message: 'Please check your email for the verification code' };
  }
  static async verifyOtp(email, otp) {
    email = normalizeEmail(email);
    if (!email || typeof otp !== 'string' || !/^\d{6}$/.test(otp)) throw new AppError(400, 'Invalid verification code');
    const protectedOtp = protectOtp(otp);
    const user = await User.findOneAndUpdate(
      { email, isVerified: false, otpExpiresAt: { $gt: new Date() }, otpAttempts: { $lt: 5 }, otpHash: { $exists: true } },
      { $inc: { otpAttempts: 1 } }, { new: true }
    ).select('+otpHash +otpExpiresAt +otpAttempts');
    if (!user || !await bcrypt.compare(protectedOtp, user.otpHash)) throw new AppError(400, 'Invalid or expired verification code');
    const verified = await User.findOneAndUpdate({ id: user.id, isVerified: false, otpHash: user.otpHash, otpExpiresAt: { $gt: new Date() } }, { $set: { isVerified: true }, $unset: { otp: 1, otpHash: 1, otpExpiresAt: 1, otpAttempts: 1 } }, { new: true });
    if (!verified) throw new AppError(400, 'Invalid or expired verification code');
    return { message: 'Account verified' };
  }
  static async loginUser(email, password) {
    ({ email, password } = validateLogin({ email, password }));
    validateRequiredEnv(['ACCESS_TOKEN_SECRET', 'REFRESH_TOKEN_SECRET']);
    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || typeof password !== 'string' || !user.passwordHash || !await bcrypt.compare(password, user.passwordHash)) throw new AppError(401, 'Invalid email or password');
    if (!user.isVerified) throw new AppError(403, 'Account has not been verified');
    return tokens(user);
  }
  static async verifyAndRefreshToken(token) {
    const refreshSecret = getRequiredEnvValue('REFRESH_TOKEN_SECRET');
    const accessSecret = getRequiredEnvValue('ACCESS_TOKEN_SECRET');
    let decoded;
    try { decoded = jwt.verify(token, refreshSecret); } catch { throw new AppError(403, 'Session expired'); }
    const user = await User.findOne({ id: decoded.id });
    if (!user) throw new AppError(403, 'Session expired');
    return jwt.sign({ id: user.id, role: user.role, fullName: user.fullName }, accessSecret, { expiresIn: '15m' });
  }
  static async loginWithGoogle(credential) {
    if (typeof credential !== 'string' || !credential) throw new AppError(400, 'Missing Google credential');
    validateRequiredEnv(['ACCESS_TOKEN_SECRET', 'REFRESH_TOKEN_SECRET']);
    let payload;
    try { ({ data: payload } = await axios.get('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${credential}` }, timeout: 10000 })); }
    catch { throw new AppError(401, 'Invalid Google token'); }
    if (!payload?.sub || !payload.email || payload.email_verified !== true) throw new AppError(401, 'Google email is not verified');
    const email = normalizeEmail(payload.email);
    let user = await User.findOne({ googleId: payload.sub });
    if (!user) {
      user = await User.findOne({ email });
      if (user && user.googleId && user.googleId !== payload.sub) throw new AppError(409, 'Email already linked to another Google identity');
      if (!user) user = new User({ id: await ids.getNextId('users'), email, fullName: payload.name || 'Google user', role: 'student' });
      user.googleId = payload.sub; user.isVerified = true;
      if (!user.avatarUrl && payload.picture) user.avatarUrl = payload.picture;
      await user.save();
    }
    return tokens(user);
  }
}
module.exports = { AuthService };
