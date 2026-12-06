const asyncHandler = require('../helpers/asyncHandler');
const ApiResponse = require('../helpers/apiResponse');
const ApiError = require('../helpers/apiError');
const Permission = require('../models/Permission');
const User = require('../models/User');
const UserPermission = require('../models/UserPermission');

/**
 * GET /api/v1/permissions — List all permissions with nested sub-permissions
 */
const listPermissions = asyncHandler(async (req, res) => {
  const permissions = await Permission.getAllPermissionsWithSubs();
  return ApiResponse.success(res, 'Permissions list retrieved successfully', permissions);
});

/**
 * POST /api/v1/permissions — Create a new main permission
 */
const createPermission = asyncHandler(async (req, res) => {
  const { name, label } = req.body;
  const permission = await Permission.createPermission(name, label);
  return ApiResponse.created(res, 'Permission created successfully', permission);
});

/**
 * DELETE /api/v1/permissions/:id — Delete main permission
 */
const deletePermission = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const deleted = await Permission.deletePermission(id);
  if (!deleted) {
    throw ApiError.notFound('Permission not found');
  }
  return ApiResponse.success(res, 'Permission deleted successfully');
});

/**
 * POST /api/v1/permissions/:id/sub-permissions — Create sub-permission
 */
const createSubPermission = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, label } = req.body;

  const parentPermission = await Permission.findPermissionById(id);
  if (!parentPermission) {
    throw ApiError.notFound('Parent permission not found');
  }

  const subPermission = await Permission.createSubPermission(name, label);
  return ApiResponse.created(res, 'Sub-permission created successfully', subPermission);
});

/**
 * DELETE /api/v1/permissions/sub-permissions/:id — Delete sub-permission
 */
const deleteSubPermission = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const deleted = await Permission.deleteSubPermission(id);
  if (!deleted) {
    throw ApiError.notFound('Sub-permission not found');
  }
  return ApiResponse.success(res, 'Sub-permission deleted successfully');
});

/**
 * GET /api/v1/permissions/user/:userId — Get permissions assigned to a user
 */
const getUserPermissions = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const user = await User.findById(userId);
  if (!user) {
    throw ApiError.notFound('User not found');
  }

  const permissions = await UserPermission.getUserPermissions(userId);
  return ApiResponse.success(res, 'User permissions retrieved successfully', permissions);
});

/**
 * POST /api/v1/permissions/user/:userId — Assign permissions to a user
 */
const assignUserPermissions = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { permissions } = req.body;

  const user = await User.findById(userId);
  if (!user) {
    throw ApiError.notFound('User not found');
  }

  const assigned = await UserPermission.assignPermissions(userId, permissions);
  return ApiResponse.success(res, 'User permissions assigned successfully', assigned);
});

module.exports = {
  listPermissions,
  createPermission,
  deletePermission,
  createSubPermission,
  deleteSubPermission,
  getUserPermissions,
  assignUserPermissions,
};

