const multer = require('multer');
const ApiError = require('../helpers/apiError');
const config = require('../config/config');

/**
 * Global Express error handling middleware.
 * Catches ApiError instances, Multer upload errors, malformed JSON, JWT errors, and MySQL errors.
 */
const errorHandler = (err, req, res, next) => {
  let error = err;

  // Handle malformed JSON body from express.json()
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    error = ApiError.badRequest('Invalid JSON payload');
  } else if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      error = ApiError.badRequest('File size exceeds 10MB limit.');
    } else {
      error = ApiError.badRequest(err.message);
    }
  } else if (!(error instanceof ApiError)) {
    const statusCode = error.statusCode || error.status || 500;
    const message = error.message || 'Internal Server Error';
    error = new ApiError(statusCode, message, [], err.stack);
  }

  // Handle MySQL database specific errors
  if (err.code === 'ER_DUP_ENTRY' || err.errno === 1062) {
    error = ApiError.conflict('Duplicate database entry already exists.');
  } else if (err.code === 'ER_NO_REFERENCED_ROW' || err.errno === 1452) {
    error = ApiError.badRequest('Referenced record does not exist in database.');
  } else if (err.code === 'ER_ROW_IS_REFERENCED' || err.errno === 1451) {
    error = ApiError.badRequest('Cannot delete record because it is referenced elsewhere.');
  } else if (err.name === 'JsonWebTokenError') {
    error = ApiError.unauthorized('Invalid authorization token.');
  } else if (err.name === 'TokenExpiredError') {
    error = ApiError.unauthorized('Authorization token has expired.');
  }

  const response = {
    success: false,
    message: error.message,
    ...(error.errors && error.errors.length > 0 && { errors: error.errors }),
    ...(config.isDevelopment && { stack: error.stack }),
  };

  return res.status(error.statusCode).json(response);
};

module.exports = errorHandler;

