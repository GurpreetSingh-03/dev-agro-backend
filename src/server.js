const app = require('./app');
const config = require('./config/config');
const { pool, ensureDB } = require('./config/db');
const logger = require('./helpers/logger');

let server;

const startServer = async () => {
  await ensureDB();

  server = app.listen(config.port, '0.0.0.0', () => {
    logger.info(`Khaad-Wala Express API running on http://localhost:${config.port} (env: ${config.env})`);
  });
};

const shutdown = async (signal) => {
  logger.info(`Received ${signal}. Shutting down gracefully...`);
  if (server) {
    server.close(async () => {
      try {
        await pool.end();
      } catch (err) {
        logger.error('Error closing MySQL pool:', err.message);
      }
      process.exit(0);
    });
  } else {
    process.exit(0);
  }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();

