const express = require('express');
const supplierProductController = require('../controllers/supplierProductController');
const { authenticate } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const {
  createSupplierProductSchema,
  supplierProductQuerySchema,
} = require('../validators/supplierProductValidator');

const router = express.Router();

router.use(authenticate);

// Static route mounted before /:id
router.get('/dropdown', supplierProductController.supplierProductsDropdown);

router.get('/', validate(supplierProductQuerySchema), supplierProductController.listSupplierProducts);
router.post('/', validate(createSupplierProductSchema), supplierProductController.createSupplierProduct);

router.get('/:id', supplierProductController.getSupplierProductById);
router.delete('/:id', supplierProductController.deleteSupplierProduct);

module.exports = router;

