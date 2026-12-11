const express = require('express');
const customerOrderController = require('../controllers/customerOrderController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const { PERMISSIONS, SUB_PERMISSIONS } = require('../constants/appConstants');
const {
  createCustomerPaymentSchema,
  customerPaymentQuerySchema,
} = require('../validators/customerOrderValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', checkPermission(PERMISSIONS.MANAGE_CUSTOMER_ORDERS, SUB_PERMISSIONS.VIEW), validate(customerPaymentQuerySchema), customerOrderController.listPayments);
router.post('/', checkPermission(PERMISSIONS.MANAGE_CUSTOMER_ORDERS, SUB_PERMISSIONS.ADD), validate(createCustomerPaymentSchema), customerOrderController.recordPayment);

module.exports = router;

