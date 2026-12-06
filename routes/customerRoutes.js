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

const router = express.Router();

router.use(authenticate);

router.get('/', checkPermission('manage_customers', 'view'), validate(customerQuerySchema), customerController.listCustomers);
router.post('/', checkPermission('manage_customers', 'add'), validate(createCustomerSchema), customerController.createCustomer);

router.get('/:id/ledger', checkPermission('manage_customer_orders', 'view'), customerOrderController.getCustomerLedger);
router.patch('/:id/status', checkPermission('manage_customers', 'edit'), validate(updateCustomerStatusSchema), customerController.updateCustomerStatus);
router.get('/:id', checkPermission('manage_customers', 'view'), customerController.getCustomerById);
router.put('/:id', checkPermission('manage_customers', 'edit'), validate(updateCustomerSchema), customerController.updateCustomer);

module.exports = router;

