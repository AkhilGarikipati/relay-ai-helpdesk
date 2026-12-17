
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const pick = require('../utils/pick');
const { sendSuccess } = require('../utils/response');
const { ROLES } = require('../constants');
const { generateToken } = require('../services/token.service');

// Return only safe user information.
function publicUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    avatarUrl: user.avatarUrl,
    isActive: user.isActive,
  };
}

// POST /api/auth/register
const register = asyncHandler(async (req, res) => {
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
    throw new ApiError(400, 'Name, email and password are required');
  }

  if (
    password.length < 12 ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new ApiError(400, 'Use a password of at least 12 characters and at most 72 bytes');
  }

  const normalizedEmail = email.trim().toLowerCase();

  const existingUser = await User.findOne({
    email: normalizedEmail,
  });

  if (existingUser) {
    throw new ApiError(409, 'Email already registered');
  }

  // Public registration must never create an admin or agent.
  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash: password,
    role: ROLES.CUSTOMER,
  });

  res.set('Cache-Control', 'no-store');

  sendSuccess(res, {
    user: publicUser(user),
    token: generateToken(user),
  }, 201);
});

// POST /api/auth/login
const login = asyncHandler(async (req, res) => {
  const { email, password } = pick(req.body, [
    'email', 'password',
  ]);

  if (
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    !email.trim() ||
    !password ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new ApiError(400, 'Valid email and password are required');
  }

  const user = await User.findOne({
    email: email.trim().toLowerCase(),
  }).select('+passwordHash');

  if (!user || !user.isActive ||
      !(await user.comparePassword(password))) {
    throw new ApiError(401, 'Invalid email or password');
  }

  user.lastLoginAt = new Date();
  await user.save();

  res.set('Cache-Control', 'no-store');

  sendSuccess(res, {
    user: publicUser(user),
    token: generateToken(user),
  });
});

// GET /api/auth/me
const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);

  if (!user || !user.isActive) {
    throw new ApiError(401, 'Account unavailable');
  }

  res.set('Cache-Control', 'no-store');
  sendSuccess(res, publicUser(user));
});

module.exports = { register, login, getMe };
