const express = require('express');
const customerOrderController = require('../controllers/customerOrderController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const {
  createCustomerPaymentSchema,
  customerPaymentQuerySchema,
} = require('../validators/customerOrderValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', checkPermission('manage_customer_orders', 'view'), validate(customerPaymentQuerySchema), customerOrderController.listPayments);
router.post('/', checkPermission('manage_customer_orders', 'add'), validate(createCustomerPaymentSchema), customerOrderController.recordPayment);

module.exports = router;

