const ApiResponse = require('../helpers/apiResponse');

/**
 * 404 Not Found middleware for unmatched Express routes.
 */
const notFoundHandler = (req, res) => {
  return ApiResponse.error(res, `Route ${req.method} ${req.originalUrl} not found`, [], 404);
};

module.exports = notFoundHandler;

