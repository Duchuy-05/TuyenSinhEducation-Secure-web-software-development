'use strict';
function rateLimit(max, windowMs = 15 * 60 * 1000) {
  const buckets = new Map();
  return (req, res, next) => {
    const now = Date.now();
    if (buckets.size > 10000) for (const [key, bucket] of buckets) if (bucket.until <= now) buckets.delete(key);
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    let bucket = buckets.get(key);
    if (!bucket || bucket.until <= now) { bucket = { count: 0, until: now + windowMs }; buckets.set(key, bucket); }
    if (++bucket.count > max) { res.set('Retry-After', String(Math.ceil((bucket.until - now) / 1000))); return res.status(429).json({ message: 'Too many requests' }); }
    return next();
  };
}
module.exports = { rateLimit };
