const express = require('express');
const customerOrderController = require('../controllers/customerOrderController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const { PERMISSIONS, SUB_PERMISSIONS } = require('../constants/appConstants');
const {
  createCustomerOrderSchema,
  customerOrderQuerySchema,
} = require('../validators/customerOrderValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', checkPermission(PERMISSIONS.MANAGE_CUSTOMER_ORDERS, SUB_PERMISSIONS.VIEW), validate(customerOrderQuerySchema), customerOrderController.listOrders);
router.post('/', checkPermission(PERMISSIONS.MANAGE_CUSTOMER_ORDERS, SUB_PERMISSIONS.ADD), validate(createCustomerOrderSchema), customerOrderController.createOrder);

router.patch('/:id/deliver', checkPermission(PERMISSIONS.MANAGE_CUSTOMER_ORDERS, SUB_PERMISSIONS.EDIT), customerOrderController.deliverOrder);
router.patch('/:id/cancel', checkPermission(PERMISSIONS.MANAGE_CUSTOMER_ORDERS, SUB_PERMISSIONS.EDIT), customerOrderController.cancelOrder);
router.get('/:id', checkPermission(PERMISSIONS.MANAGE_CUSTOMER_ORDERS, SUB_PERMISSIONS.VIEW), customerOrderController.getOrderById);

module.exports = router;

