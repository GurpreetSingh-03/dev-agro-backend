const express = require('express');
const supplierController = require('../controllers/supplierController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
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

router.get('/', checkPermission('manage_suppliers', 'view'), validate(supplierQuerySchema), supplierController.listSuppliers);
router.post('/', checkPermission('manage_suppliers', 'add'), validate(createSupplierSchema), supplierController.createSupplier);

router.patch('/:id/status', checkPermission('manage_suppliers', 'edit'), validate(updateSupplierStatusSchema), supplierController.updateSupplierStatus);
router.get('/:id', checkPermission('manage_suppliers', 'view'), supplierController.getSupplierById);
router.put('/:id', checkPermission('manage_suppliers', 'edit'), validate(updateSupplierSchema), supplierController.updateSupplier);

module.exports = router;

