const express = require('express');
const customerOrderController = require('../controllers/customerOrderController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const {
  createCustomerOrderSchema,
  customerOrderQuerySchema,
} = require('../validators/customerOrderValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', checkPermission('manage_customer_orders', 'view'), validate(customerOrderQuerySchema), customerOrderController.listOrders);
router.post('/', checkPermission('manage_customer_orders', 'add'), validate(createCustomerOrderSchema), customerOrderController.createOrder);

router.patch('/:id/deliver', checkPermission('manage_customer_orders', 'edit'), customerOrderController.deliverOrder);
router.patch('/:id/cancel', checkPermission('manage_customer_orders', 'edit'), customerOrderController.cancelOrder);
router.get('/:id', checkPermission('manage_customer_orders', 'view'), customerOrderController.getOrderById);

module.exports = router;

