const express = require('express');
const dashboardController = require('../controllers/dashboardController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const { PERMISSIONS, SUB_PERMISSIONS } = require('../constants/appConstants');
const {
  dashboardSummaryQuerySchema,
  dashboardChartsQuerySchema,
  dashboardTopPerformersQuerySchema,
  dashboardAlertsQuerySchema,
  dashboardActivityQuerySchema,
} = require('../validators/dashboardValidator');

const router = express.Router();

router.use(authenticate);
router.use(checkPermission(PERMISSIONS.MANAGE_DASHBOARD, SUB_PERMISSIONS.VIEW));

router.get('/', validate(dashboardSummaryQuerySchema), dashboardController.getSummary);
router.get('/summary', validate(dashboardSummaryQuerySchema), dashboardController.getSummary);
router.get('/charts', validate(dashboardChartsQuerySchema), dashboardController.getCharts);
router.get('/top-performers', validate(dashboardTopPerformersQuerySchema), dashboardController.getTopPerformers);
router.get('/alerts', validate(dashboardAlertsQuerySchema), dashboardController.getAlerts);
router.get('/recent-activity', validate(dashboardActivityQuerySchema), dashboardController.getRecentActivity);

module.exports = router;
