const express = require('express');
const supplierController = require('../controllers/supplierController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const { PERMISSIONS, SUB_PERMISSIONS } = require('../constants/appConstants');
const {
  createSupplierSchema,
  updateSupplierSchema,
  updateSupplierStatusSchema,
  supplierQuerySchema,
} = require('../validators/supplierValidator');

const router = express.Router();

router.use(authenticate);

// Static route mounted before /:id
router.get('/dropdown', supplierController.suppliersDropdown);

router.get('/', checkPermission(PERMISSIONS.MANAGE_SUPPLIERS, SUB_PERMISSIONS.VIEW), validate(supplierQuerySchema), supplierController.listSuppliers);
router.post('/', checkPermission(PERMISSIONS.MANAGE_SUPPLIERS, SUB_PERMISSIONS.ADD), validate(createSupplierSchema), supplierController.createSupplier);

router.patch('/:id/status', checkPermission(PERMISSIONS.MANAGE_SUPPLIERS, SUB_PERMISSIONS.EDIT), validate(updateSupplierStatusSchema), supplierController.updateSupplierStatus);
router.get('/:id', checkPermission(PERMISSIONS.MANAGE_SUPPLIERS, SUB_PERMISSIONS.VIEW), supplierController.getSupplierById);
router.put('/:id', checkPermission(PERMISSIONS.MANAGE_SUPPLIERS, SUB_PERMISSIONS.EDIT), validate(updateSupplierSchema), supplierController.updateSupplier);

module.exports = router;

