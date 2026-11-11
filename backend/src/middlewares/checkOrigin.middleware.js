'use strict';
function allowedOrigin(req) {
  const allowed = [process.env.FRONTEND_URL];
  if (process.env.NODE_ENV !== 'production') allowed.push('http://localhost:5173', 'http://127.0.0.1:5173');
  const candidate = req.headers.origin || req.headers.referer;
  if (typeof candidate !== 'string') return false;
  try {
    const url = new URL(candidate);
    if (req.headers.origin && candidate !== url.origin) return false;
    return allowed.filter(Boolean).some(origin => { try { return new URL(origin).origin === url.origin; } catch { return false; } });
  } catch { return false; }
}
function checkOrigin(req, res, next) {
  if (!allowedOrigin(req)) return res.status(403).json({ status: 403, message: 'Invalid request origin' });
  return next();
}
function requireCookieOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || !(req.cookies?.access_token || req.cookies?.refreshToken)) return next();
  return checkOrigin(req, res, next);
}
module.exports = { checkOrigin, requireCookieOrigin };
