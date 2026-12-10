const Joi = require('joi');

const dashboardSummaryQuerySchema = {
  query: Joi.object({
    start_date: Joi.date().optional().allow('', null),
    end_date: Joi.date().optional().allow('', null),
    low_stock_threshold: Joi.number().min(0).max(100000).default(10),
  }),
};

const dashboardChartsQuerySchema = {
  query: Joi.object({
    period: Joi.string().valid('day', 'month', 'year').default('day'),
    start_date: Joi.date().optional().allow('', null),
    end_date: Joi.date().optional().allow('', null),
  }),
};

const dashboardTopPerformersQuerySchema = {
  query: Joi.object({
    start_date: Joi.date().optional().allow('', null),
    end_date: Joi.date().optional().allow('', null),
    limit: Joi.number().integer().min(1).max(50).default(5),
  }),
};

const dashboardAlertsQuerySchema = {
  query: Joi.object({
    low_stock_threshold: Joi.number().min(0).max(100000).default(10),
    overdue_days: Joi.number().integer().min(1).max(3650).default(15),
    limit: Joi.number().integer().min(1).max(100).default(10),
  }),
};

const dashboardActivityQuerySchema = {
  query: Joi.object({
    limit: Joi.number().integer().min(1).max(50).default(10),
  }),
};

module.exports = {
  dashboardSummaryQuerySchema,
  dashboardChartsQuerySchema,
  dashboardTopPerformersQuerySchema,
  dashboardAlertsQuerySchema,
  dashboardActivityQuerySchema,
};
