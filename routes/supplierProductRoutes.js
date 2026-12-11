const express = require('express');
const supplierProductController = require('../controllers/supplierProductController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const { PERMISSIONS, SUB_PERMISSIONS } = require('../constants/appConstants');
const {
  createSupplierProductSchema,
  supplierProductQuerySchema,
} = require('../validators/supplierProductValidator');

const router = express.Router();

router.use(authenticate);

// Static route mounted before /:id
router.get('/dropdown', supplierProductController.supplierProductsDropdown);

router.get('/', checkPermission(PERMISSIONS.MANAGE_SUPPLIERS, SUB_PERMISSIONS.VIEW), validate(supplierProductQuerySchema), supplierProductController.listSupplierProducts);
router.post('/', checkPermission(PERMISSIONS.MANAGE_SUPPLIERS, SUB_PERMISSIONS.ADD), validate(createSupplierProductSchema), supplierProductController.createSupplierProduct);

router.get('/:id', checkPermission(PERMISSIONS.MANAGE_SUPPLIERS, SUB_PERMISSIONS.VIEW), supplierProductController.getSupplierProductById);
router.delete('/:id', checkPermission(PERMISSIONS.MANAGE_SUPPLIERS, SUB_PERMISSIONS.DELETE), supplierProductController.deleteSupplierProduct);

module.exports = router;

