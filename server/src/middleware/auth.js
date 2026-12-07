
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const User = require('../models/User');
const { verifyToken } = require('../services/token.service');

// Authenticate the request using a JWT.
const requireAuth = asyncHandler(async (req, res, next) => {
  const authorization = req.header('Authorization') || '';

  const match = authorization.match(/^Bearer\s+(\S+)$/i);

  if (!match) {
    throw new ApiError(401, 'Not signed in');
  }

  const token = match[1];

  let decoded;

  try {
    decoded = verifyToken(token);
  } catch {
    throw new ApiError(401, 'Invalid or expired token');
  }

  if (typeof decoded.sub !== 'string' ||
      !/^[a-f0-9]{24}$/i.test(decoded.sub)) {
    throw new ApiError(401, 'Invalid token');
  }

  // Check the user's current account status and role.
  const user = await User.findById(decoded.sub);

  if (!user || !user.isActive) {
    throw new ApiError(401, 'Account unavailable');
  }

  // Keep the existing contract used by teammates.
  req.user = {
    id: user._id.toString(),
    role: user.role,
  };

  next();
});

// Restrict access to specific roles.
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Not signed in'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, 'Access denied'));
    }

    next();
  };
}

module.exports = { requireAuth, requireRole };
