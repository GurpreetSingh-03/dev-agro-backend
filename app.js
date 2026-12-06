const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const config = require('./config/config');
const apiV1Routes = require('./routes');
const notFoundHandler = require('./middlewares/notFoundHandler');
const errorHandler = require('./middlewares/errorHandler');

const app = express();

// Security & CORS headers (matching previous next.config.js rules)
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(
  cors({
    origin: config.cors.origin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  })
);

// Body parsers (10MB limit)
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Root info endpoint
app.get('/', (req, res) => {
  return res.status(200).json({
    success: true,
    message: 'Khaad-Wala Backend API',
    data: {
      version: '2.0.0',
      runtime: 'Express.js',
      apiBase: '/api/v1',
      health: '/api/v1/health',
    },
  });
});

// Mount API v1 routes
app.use('/api/v1', apiV1Routes);

// 404 & global error handler
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;

