const { AppError } = require('../utils/errors');

/**
 * In-memory sliding-window rate limiter keyed by authenticated user id (or IP).
 */
function createRateLimiter({ windowMs = 60 * 1000, maxRequests = 30, message = 'Too many AI requests. Please wait a moment and try again.' } = {}) {
  const hits = new Map();

  // Periodic cleanup to prevent unbounded memory growth
  setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of hits.entries()) {
      const fresh = timestamps.filter((t) => now - t < windowMs);
      if (fresh.length === 0) hits.delete(key);
      else hits.set(key, fresh);
    }
  }, windowMs).unref?.();

  return (req, res, next) => {
    const key = req.user?._id ? `user:${req.user._id}` : `ip:${req.ip}`;
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);

    if (recent.length >= maxRequests) {
      res.setHeader('Retry-After', Math.ceil(windowMs / 1000));
      return next(new AppError(message, 429));
    }

    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

module.exports = { createRateLimiter };
