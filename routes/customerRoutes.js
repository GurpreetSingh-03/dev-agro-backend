const express = require('express');
const customerController = require('../controllers/customerController');
const customerOrderController = require('../controllers/customerOrderController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const {
  createCustomerSchema,
  updateCustomerSchema,
  updateCustomerStatusSchema,
  customerQuerySchema,
} = require('../validators/customerValidator');
const {
  customerPaymentsHistoryQuerySchema,
  customerOrdersListQuerySchema,
  settleCustomerSchema,
  customersDueQuerySchema,
} = require('../validators/customerOrderValidator');

const router = express.Router();

router.use(authenticate);

// Static route mounted before /:id
router.get(
  '/due',
  checkPermission('manage_customer_orders', 'view'),
  validate(customersDueQuerySchema),
  customerOrderController.listCustomersWithDue
);

router.get('/', checkPermission('manage_customers', 'view'), validate(customerQuerySchema), customerController.listCustomers);
router.post('/', checkPermission('manage_customers', 'add'), validate(createCustomerSchema), customerController.createCustomer);

router.get('/:id/ledger', checkPermission('manage_customer_orders', 'view'), customerOrderController.getCustomerLedger);
router.get(
  '/:id/payments',
  checkPermission('manage_customer_orders', 'view'),
  validate(customerPaymentsHistoryQuerySchema),
  customerOrderController.getCustomerPaymentHistory
);
router.get(
  '/:id/orders',
  checkPermission('manage_customer_orders', 'view'),
  validate(customerOrdersListQuerySchema),
  customerOrderController.getCustomerOrders
);
router.post(
  '/:id/settle',
  checkPermission('manage_customer_orders', 'add'),
  validate(settleCustomerSchema),
  customerOrderController.settleCustomerDues
);
router.patch('/:id/status', checkPermission('manage_customers', 'edit'), validate(updateCustomerStatusSchema), customerController.updateCustomerStatus);
router.get('/:id', checkPermission('manage_customers', 'view'), customerController.getCustomerById);
router.put('/:id', checkPermission('manage_customers', 'edit'), validate(updateCustomerSchema), customerController.updateCustomer);

module.exports = router;

