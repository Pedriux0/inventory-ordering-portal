const jwt = require('jsonwebtoken');
const auditLogModel = require('../models/auditLogModel');
const userModel = require('../models/userModel');

// checks that the request has a valid JWT (req 2.1.1)
// on success it attaches req.user = { userId, role } so later code can trust it
// the JWT only proves WHO is asking. The role and whether the account is active are read from the
// database on every request, so a deactivated user (req 2.3.4) or a changed role (req 2.5.7) takes
// effect at once instead of when the token expires hours later
// this must run before requireRole, since requireRole reads req.user
async function authenticate(req, res, next) {
  const header = req.headers.authorization; // expected: "Bearer <token>"
  const token = header && header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    // covers both a bad signature and an expired token
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  // a database error here goes to errorHandler (500), the request is never let through
  const account = await userModel.findAccess(payload.userId);
  if (!account || !account.is_active) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  req.user = { userId: payload.userId, role: account.role };
  next();
}

// req 2.2.3: only lets the request continue if req.user.role is one of the allowed roles
// req 3.2.3: every denied attempt is logged with the user, role and the action they tried
// usage: requireRole('Admin') or requireRole('Admin', 'Manager')
function requireRole(...allowedRoles) {
  return async (req, res, next) => {
    if (allowedRoles.includes(req.user.role)) {
      return next();
    }

    await auditLogModel.logEvent({
      userId: req.user.userId,
      action: 'ACCESS_DENIED',
      details: `role ${req.user.role} tried ${req.method} ${req.originalUrl}`,
      ipAddress: req.ip,
    });
    res.status(403).json({ error: 'You do not have permission to perform this action' });
  };
}

module.exports = { authenticate, requireRole };
