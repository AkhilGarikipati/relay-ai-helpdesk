
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const pick = require('../utils/pick');
const { sendSuccess } = require('../utils/response');
const { ROLES } = require('../constants');

// Return safe user information without passwords.
function publicUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

// GET /api/users
const listUsers = asyncHandler(async (req, res) => {
  const search = String(req.query.search || '').trim();

  const page = Math.max(
    parseInt(req.query.page, 10) || 1, 1
  );

  const limit = Math.min(
    Math.max(parseInt(req.query.limit, 10) || 10, 1),
    50
  );

  const filter = {};

  if (search.length > 100) {
    throw new ApiError(400, 'Search is too long');
  }

  // Escape special characters before searching.
  if (search) {
    const escaped = search.replace(
      /[.*+?^${}()|[\]\\]/g, '\\$&'
    );

    filter.$or = [
      { name: { $regex: escaped, $options: 'i' } },
      { email: { $regex: escaped, $options: 'i' } },
    ];
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(filter),
  ]);

  sendSuccess(res, users.map(publicUser), 200, {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  });
});

// POST /api/users
const createAgent = asyncHandler(async (req, res) => {
  const { name, email, password } = pick(req.body, [
    'name', 'email', 'password',
  ]);

  if (
    typeof name !== 'string' ||
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    !name.trim() ||
    !email.trim()
  ) {
    throw new ApiError(400, 'All fields are required');
  }

  if (
    password.length < 12 ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new ApiError(400, 'Invalid password length');
  }

  const user = await User.create({
    name: name.trim(),
    email: email.trim().toLowerCase(),
    passwordHash: password,
    role: ROLES.AGENT,
  });

  sendSuccess(res, publicUser(user), 201);
});

// PATCH /api/users/:id
const updateUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);

  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  // Protect administrator accounts from accidental lockout.
  if (
    user._id.toString() === req.user.id ||
    user.role === ROLES.ADMIN
  ) {
    throw new ApiError(
      403, 'Administrator accounts cannot be modified here'
    );
  }

  const updates = pick(req.body, [
    'role', 'isActive',
  ]);

  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, 'No changes provided');
  }

  if (
    updates.role !== undefined &&
    ![ROLES.CUSTOMER, ROLES.AGENT].includes(updates.role)
  ) {
    throw new ApiError(400, 'Invalid role');
  }

  if (
    updates.isActive !== undefined &&
    typeof updates.isActive !== 'boolean'
  ) {
    throw new ApiError(400, 'Invalid account status');
  }

  Object.assign(user, updates);

  await user.save();

  sendSuccess(res, publicUser(user));
});

module.exports = {
  listUsers,
  createAgent,
  updateUser,
};
