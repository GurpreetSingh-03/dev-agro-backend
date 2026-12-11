const express = require('express');
const customerController = require('../controllers/customerController');
const customerOrderController = require('../controllers/customerOrderController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const { PERMISSIONS, SUB_PERMISSIONS } = require('../constants/appConstants');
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
  checkPermission(PERMISSIONS.MANAGE_CUSTOMER_ORDERS, SUB_PERMISSIONS.VIEW),
  validate(customersDueQuerySchema),
  customerOrderController.listCustomersWithDue
);

router.get('/', checkPermission(PERMISSIONS.MANAGE_CUSTOMERS, SUB_PERMISSIONS.VIEW), validate(customerQuerySchema), customerController.listCustomers);
router.post('/', checkPermission(PERMISSIONS.MANAGE_CUSTOMERS, SUB_PERMISSIONS.ADD), validate(createCustomerSchema), customerController.createCustomer);

router.get('/:id/ledger', checkPermission(PERMISSIONS.MANAGE_CUSTOMER_ORDERS, SUB_PERMISSIONS.VIEW), customerOrderController.getCustomerLedger);
router.get(
  '/:id/payments',
  checkPermission(PERMISSIONS.MANAGE_CUSTOMER_ORDERS, SUB_PERMISSIONS.VIEW),
  validate(customerPaymentsHistoryQuerySchema),
  customerOrderController.getCustomerPaymentHistory
);
router.get(
  '/:id/orders',
  checkPermission(PERMISSIONS.MANAGE_CUSTOMER_ORDERS, SUB_PERMISSIONS.VIEW),
  validate(customerOrdersListQuerySchema),
  customerOrderController.getCustomerOrders
);
router.post(
  '/:id/settle',
  checkPermission(PERMISSIONS.MANAGE_CUSTOMER_ORDERS, SUB_PERMISSIONS.ADD),
  validate(settleCustomerSchema),
  customerOrderController.settleCustomerDues
);
router.patch('/:id/status', checkPermission(PERMISSIONS.MANAGE_CUSTOMERS, SUB_PERMISSIONS.EDIT), validate(updateCustomerStatusSchema), customerController.updateCustomerStatus);
router.get('/:id', checkPermission(PERMISSIONS.MANAGE_CUSTOMERS, SUB_PERMISSIONS.VIEW), customerController.getCustomerById);
router.put('/:id', checkPermission(PERMISSIONS.MANAGE_CUSTOMERS, SUB_PERMISSIONS.EDIT), validate(updateCustomerSchema), customerController.updateCustomer);

module.exports = router;

