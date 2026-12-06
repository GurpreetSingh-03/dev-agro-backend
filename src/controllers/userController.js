const asyncHandler = require('../helpers/asyncHandler');
const ApiResponse = require('../helpers/apiResponse');
const ApiError = require('../helpers/apiError');
const User = require('../models/User');

/**
 * GET /api/v1/users — List staff users with pagination, search, status filter
 */
const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, search = '', status = '' } = req.query;
  const result = await User.findVisibleUsers({ page, limit, search, status });
  return ApiResponse.success(res, 'Users retrieved successfully', result.items, 200, result.pagination);
});

/**
 * POST /api/v1/users — Create staff user with permissions
 */
const createUser = asyncHandler(async (req, res) => {
  const { name, email, phone, password, role, permissions } = req.body;

  const existing = await User.checkExisting({ email, phone });
  if (existing) {
    if (email && existing.email === email.toLowerCase().trim()) {
      throw ApiError.conflict('A user with this email address already exists.');
    }
    if (phone && existing.phone === phone.trim()) {
      throw ApiError.conflict('A user with this phone number already exists.');
    }
  }

  const user = await User.createUserWithPermissions({
    name,
    email,
    phone,
    password,
    role: role || 'STAFF',
    status: 'ACTIVE',
    permissions: permissions || [],
  });

  return ApiResponse.created(res, 'Staff account created and permissions assigned successfully', user);
});

/**
 * GET /api/v1/users/:id — Get user by ID with permissions
 */
const getUserById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const user = await User.getUserWithPermissions(id);
  if (!user || user.role === 'SUPER_ADMIN') {
    throw ApiError.notFound('User not found');
  }

  return ApiResponse.success(res, 'User profile retrieved successfully', user);
});

/**
 * PUT /api/v1/users/:id — Update user details & permissions
 */
const updateUser = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, email, phone, role, status, permissions } = req.body;

  const targetUser = await User.findById(id);
  if (!targetUser || targetUser.role === 'SUPER_ADMIN') {
    throw ApiError.notFound('User not found');
  }

  const existing = await User.checkExistingExcludeSelf({ id, email, phone });
  if (existing) {
    if (email && existing.email === email.toLowerCase().trim()) {
      throw ApiError.conflict('Another user with this email address already exists.');
    }
    if (phone && existing.phone === phone.trim()) {
      throw ApiError.conflict('Another user with this phone number already exists.');
    }
  }

  const updatedUser = await User.updateUserWithPermissions(id, {
    name,
    email,
    phone,
    role,
    status,
    permissions,
  });

  return ApiResponse.success(res, 'User profile updated successfully', updatedUser);
});

/**
 * DELETE /api/v1/users/:id — Delete user
 */
const deleteUser = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const user = await User.findById(id);
  if (!user || user.role === 'SUPER_ADMIN') {
    throw ApiError.notFound('User not found');
  }

  await User.deleteUser(id);
  return ApiResponse.success(res, 'User deleted successfully');
});

/**
 * PATCH /api/v1/users/:id/status — Update user account status
 */
const updateUserStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  const targetUser = await User.findById(id);
  if (!targetUser || targetUser.role === 'SUPER_ADMIN') {
    throw ApiError.notFound('User not found');
  }

  const updatedUser = await User.updateUserStatus(id, status);
  return ApiResponse.success(res, `User status updated to '${status}' successfully`, updatedUser);
});

module.exports = {
  listUsers,
  createUser,
  getUserById,
  updateUser,
  deleteUser,
  updateUserStatus,
};

