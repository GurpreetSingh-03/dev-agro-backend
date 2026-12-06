/**
 * Standardized API response helpers for Express.js controllers.
 * Preserves the exact JSON response envelope across all endpoints.
 */
class ApiResponse {
  static success(res, message, data = null, statusCode = 200, pagination = null) {
    const responseBody = {
      success: true,
      message,
      ...(data !== null && { data }),
      ...(pagination !== null && { pagination }),
    };
    return res.status(statusCode).json(responseBody);
  }

  static created(res, message, data = null) {
    return ApiResponse.success(res, message, data, 201);
  }

  static error(res, message, errors = [], statusCode = 500) {
    const responseBody = {
      success: false,
      message,
      ...(errors && errors.length > 0 && { errors }),
    };
    return res.status(statusCode).json(responseBody);
  }

  static badRequest(res, message, errors = []) {
    return ApiResponse.error(res, message, errors, 400);
  }

  static notFound(res, message = 'Resource not found') {
    return ApiResponse.error(res, message, [], 404);
  }

  static conflict(res, message = 'Conflict error', data = null) {
    const responseBody = {
      success: false,
      message,
      ...(data !== null && { data }),
    };
    return res.status(409).json(responseBody);
  }
}

module.exports = ApiResponse;

