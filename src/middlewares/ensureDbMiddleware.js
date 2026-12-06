const { ensureDB } = require('../config/db');
const asyncHandler = require('../helpers/asyncHandler');

/**
 * Ensures MySQL tables & default seeds are initialized before handling API requests.
 * Runs as a no-op once initialized.
 */
const ensureDbMiddleware = asyncHandler(async (req, res, next) => {
  await ensureDB();
  return next();
});

module.exports = ensureDbMiddleware;

