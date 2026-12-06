const asyncHandler = require('../helpers/asyncHandler');
const ApiResponse = require('../helpers/apiResponse');
const ApiError = require('../helpers/apiError');
const User = require('../models/User');
const { generateToken } = require('../helpers/jwtHelper');
const MESSAGES = require('../constants/messages');

/**
 * POST /api/v1/auth/login — User Login
 */
const login = asyncHandler(async (req, res) => {
  const { name, email, identifier, password } = req.body;
  const loginInput = name || email || identifier;

  if (!loginInput) {
    throw ApiError.badRequest('Please provide email or name to log in.');
  }

  const user = await User.findByNameOrEmail(loginInput);
  if (!user) {
    throw ApiError.unauthorized(MESSAGES.AUTH.INVALID_CREDENTIALS);
  }

  if (user.status !== 'ACTIVE') {
    throw ApiError.forbidden('Your account is inactive. Please contact system admin.');
  }

  const isMatch = await User.verifyPassword(password, user.password);
  if (!isMatch) {
    throw ApiError.unauthorized(MESSAGES.AUTH.INVALID_CREDENTIALS);
  }

  const token = generateToken({
    id: user.id,
    name: user.name,
    role: user.role,
    email: user.email,
    phone: user.phone,
  });

  const userWithPermissions = await User.getUserWithPermissions(user.id);

  return ApiResponse.success(res, MESSAGES.AUTH.LOGIN_SUCCESS, {
    user: userWithPermissions,
    token,
  });
});

/**
 * GET /api/v1/auth/me — Get authenticated user profile
 */
const getMe = asyncHandler(async (req, res) => {
  const userWithPermissions = await User.getUserWithPermissions(req.user.id);
  if (!userWithPermissions) {
    throw ApiError.notFound(MESSAGES.AUTH.USER_NOT_FOUND);
  }

  return ApiResponse.success(res, 'User profile retrieved successfully', userWithPermissions);
});

module.exports = {
  login,
  getMe,
};

