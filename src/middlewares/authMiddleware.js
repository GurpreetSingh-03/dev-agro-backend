const { verifyToken } = require('../helpers/jwtHelper');
const { ROLES } = require('../constants/appConstants');
const MESSAGES = require('../constants/messages');
const ApiResponse = require('../helpers/apiResponse');
const UserPermission = require('../models/UserPermission');

/**
 * Authenticate a request by extracting and verifying the JWT Bearer token.
 * Attaches decoded user payload to `req.user`.
 */
const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return ApiResponse.error(res, MESSAGES.AUTH.UNAUTHORIZED, [], 401);
  }

  const token = authHeader.split(' ')[1];
  const decoded = verifyToken(token);

  if (!decoded) {
    return ApiResponse.error(res, MESSAGES.AUTH.TOKEN_EXPIRED, [], 401);
  }

  req.user = decoded;
  return next();
};

/**
 * Express middleware to enforce role-based access control.
 * SUPER_ADMIN & ADMIN bypass role restrictions.
 */
const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return ApiResponse.error(res, MESSAGES.AUTH.UNAUTHORIZED, [], 401);
    }

    if (req.user.role === ROLES.SUPER_ADMIN || req.user.role === ROLES.ADMIN) {
      return next();
    }

    if (!allowedRoles.includes(req.user.role)) {
      return ApiResponse.error(res, MESSAGES.AUTH.FORBIDDEN, [], 403);
    }

    return next();
  };
};

/**
 * Express middleware to check granular permissions and sub-permissions.
 * Completely bypasses check for ADMIN & SUPER_ADMIN.
 */
const checkPermission = (permissionName, subPermissionName = null) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return ApiResponse.error(res, MESSAGES.AUTH.UNAUTHORIZED, [], 401);
      }

      if (req.user.role === ROLES.ADMIN || req.user.role === ROLES.SUPER_ADMIN) {
        return next();
      }

      const hasAccess = await UserPermission.hasPermission(
        req.user.id,
        permissionName,
        subPermissionName
      );

      if (!hasAccess) {
        const actionLabel = subPermissionName ? `'${subPermissionName}'` : 'access';
        return ApiResponse.error(
          res,
          `Access denied. You do not have '${permissionName}' (${actionLabel}) permission.`,
          [],
          403
        );
      }

      return next();
    } catch (error) {
      return next(error);
    }
  };
};

module.exports = {
  authenticate,
  authorize,
  checkPermission,
};

