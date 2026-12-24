const { rateLimit } = require('express-rate-limit');

// limits how many requests one client ip can send, so nobody can guess passwords all day or flood
// the api. NGINX has its own limits in front of this (deploy/nginx.conf), these also work without it.
// The counters live in memory: one PM2 process (deploy/ecosystem.config.js), and a restart clears them.
// req.ip is the real client ip because app.js trusts exactly one proxy, NGINX.
//
// The limits can be raised with environment variables, only meant for the browser, ZAP and Artillery
// tests, which send thousands of requests from one computer (see docs/TESTS.md)
const limitFrom = (name, fallback) => Number(process.env[name]) || fallback;

const tooMany = (req, res) => {
  res.status(429).json({ error: 'Too many requests. Please wait a few minutes and try again.' });
};

const common = { standardHeaders: 'draft-7', legacyHeaders: false, handler: tooMany };

// every /api call: far more than a person clicking around needs
const createApiLimiter = () =>
  rateLimit({ ...common, windowMs: 60 * 1000, limit: limitFrom('RATE_LIMIT_API_MAX', 300) });

// login: 10 failed attempts in 15 minutes. Successful logins do not count, so people who share
// one ip (an office, a classroom) do not lock each other out
const createLoginLimiter = () =>
  rateLimit({
    ...common,
    windowMs: 15 * 60 * 1000,
    limit: limitFrom('RATE_LIMIT_LOGIN_MAX', 10),
    skipSuccessfulRequests: true,
  });

// password reset always answers 200 (it must not reveal which emails exist), so every call counts
const createResetLimiter = () =>
  rateLimit({ ...common, windowMs: 15 * 60 * 1000, limit: limitFrom('RATE_LIMIT_LOGIN_MAX', 10) });

module.exports = { createApiLimiter, createLoginLimiter, createResetLimiter };
