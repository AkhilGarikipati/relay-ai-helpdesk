// Simple in-memory rate limiter, counted per signed-in user. Owner: Akhil.
// Use it after requireAuth so req.user is set:
//
//   router.post('/', rateLimit({ max: 20, windowMs: 10 * 60 * 1000, message: 'Slow down' }), handler);
//
// Every request counts, valid or not. Over the limit it responds 429 with a Retry-After header.
// Counts live in this server process only: they reset on restart and are not shared between
// several server instances. That is enough for this project.
const ApiError = require('../utils/ApiError');

function rateLimit({ max, windowMs, message }) {
  const hits = new Map(); // user id -> request times (ms), oldest first

  // Forget users who have been quiet for a whole window
  const sweep = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, times] of hits) {
      if (times[times.length - 1] <= cutoff) hits.delete(key);
    }
  }, windowMs);
  sweep.unref(); // never keeps the process alive

  return (req, res, next) => {
    const key = req.user?.id || req.ip;
    const now = Date.now();
    const times = (hits.get(key) || []).filter((time) => time > now - windowMs);

    if (times.length >= max) {
      hits.set(key, times);
      res.set('Retry-After', String(Math.max(1, Math.ceil((times[0] + windowMs - now) / 1000))));
      return next(new ApiError(429, message));
    }

    times.push(now);
    hits.set(key, times);
    return next();
  };
}

module.exports = rateLimit;
