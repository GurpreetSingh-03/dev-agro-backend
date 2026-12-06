const { pool, ensureDB } = require('../config/db');
const asyncHandler = require('../helpers/asyncHandler');

/**
 * GET /api/v1/health — Health check endpoint
 */
const getHealth = asyncHandler(async (req, res) => {
  await ensureDB();

  let dbStatus = 'DISCONNECTED';
  try {
    const connection = await pool.getConnection();
    await connection.ping();
    connection.release();
    dbStatus = 'CONNECTED';
  } catch (err) {
    dbStatus = 'ERROR';
  }

  const healthInfo = {
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    status: 'UP',
    database: dbStatus,
    environment: process.env.NODE_ENV || 'development',
  };

  return res.status(200).json({
    success: true,
    message: 'Server is running healthy',
    data: healthInfo,
  });
});

module.exports = {
  getHealth,
};

