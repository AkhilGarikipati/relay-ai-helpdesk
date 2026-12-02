// Authentication + authorization middleware.
//
//   requireAuth          -> request must come from a signed-in user (sets req.user)
//   requireRole(...)     -> req.user.role must be one of the listed roles
//
// Usage in a route file:
//   router.use(requireAuth);
//   router.delete('/:id', requireRole(ROLES.ADMIN), deleteThing);
//
// ---------------------------------------------------------------------------
// TEMPORARY MOCK (owner: Ziang, replace on feature/user-authentication)
// Until real login exists, requireAuth reads the role from the `x-mock-role`
// header so everyone can build and test protected routes today.
// When replacing: keep the exported names and keep req.user = { id, role }.
// Then nobody else has to change their code.
// ---------------------------------------------------------------------------
const ApiError = require('../utils/ApiError');
const { ROLES, MOCK_USER_IDS } = require('../constants');

const VALID_ROLES = Object.values(ROLES);

function requireAuth(req, res, next) {
  if (process.env.USE_MOCK_AUTH !== 'true') {
    return next(new ApiError(501, 'Real authentication is not implemented yet'));
  }

  const role = req.header('x-mock-role');
  if (!role || !VALID_ROLES.includes(role)) {
    return next(
      new ApiError(401, 'Not signed in. Mock auth: send header x-mock-role: customer | agent | admin'),
    );
  }

  req.user = { id: req.header('x-mock-user-id') || MOCK_USER_IDS[role], role };
  return next();
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) return next(new ApiError(401, 'Not signed in'));
    if (!allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, `This action requires role: ${allowedRoles.join(' or ')}`));
    }
    return next();
  };
}

module.exports = { requireAuth, requireRole };
