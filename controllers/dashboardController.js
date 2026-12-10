const asyncHandler = require('../helpers/asyncHandler');
const ApiResponse = require('../helpers/apiResponse');
const Dashboard = require('../models/Dashboard');

/**
 * GET /api/v1/dashboard or GET /api/v1/dashboard/summary
 * Master KPI cards & business health summary
 */
const getSummary = asyncHandler(async (req, res) => {
  const data = await Dashboard.getSummary(req.query);
  return ApiResponse.success(res, 'Dashboard summary fetched successfully', data);
});

/**
 * GET /api/v1/dashboard/charts
 * Time-series trends & breakdowns (payment modes, segments, pricing types)
 */
const getCharts = asyncHandler(async (req, res) => {
  const data = await Dashboard.getCharts(req.query);
  return ApiResponse.success(res, 'Dashboard chart analytics fetched successfully', data);
});

/**
 * GET /api/v1/dashboard/top-performers
 * Top products, top customers, receivables aging, and top suppliers
 */
const getTopPerformers = asyncHandler(async (req, res) => {
  const data = await Dashboard.getTopPerformers(req.query);
  return ApiResponse.success(res, 'Dashboard top performers fetched successfully', data);
});

/**
 * GET /api/v1/dashboard/alerts
 * Out-of-stock, low-stock, pending deliveries, and overdue customer alerts
 */
const getAlerts = asyncHandler(async (req, res) => {
  const data = await Dashboard.getAlerts(req.query);
  return ApiResponse.success(res, 'Dashboard operational alerts fetched successfully', data);
});

/**
 * GET /api/v1/dashboard/recent-activity
 * Latest orders, payments, purchases, stock movements & unified activity feed
 */
const getRecentActivity = asyncHandler(async (req, res) => {
  const data = await Dashboard.getRecentActivity(req.query);
  return ApiResponse.success(res, 'Dashboard recent activity fetched successfully', data);
});

module.exports = {
  getSummary,
  getCharts,
  getTopPerformers,
  getAlerts,
  getRecentActivity,
};
