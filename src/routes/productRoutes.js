const express = require('express');
const productController = require('../controllers/productController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const { uploadSpreadsheet } = require('../middlewares/uploadMiddleware');
const {
  createProductSchema,
  updateProductSchema,
  updateProductStatusSchema,
  productQuerySchema,
} = require('../validators/productValidator');

const router = express.Router();

router.use(authenticate);

// Static routes mounted before /:id
router.get('/dropdown', productController.productsDropdown);
router.get('/enums', productController.getProductEnums);
router.get('/enums/segments', productController.getSegmentEnums);
router.get('/enums/uoms', productController.getUomEnums);

router.post(
  '/import',
  checkPermission('manage_products', 'add'),
  uploadSpreadsheet.single('file'),
  productController.importProductsFile
);
router.post('/import-bulk', checkPermission('manage_products', 'add'), productController.importProductsBulk);

router.get('/', checkPermission('manage_products', 'view'), validate(productQuerySchema), productController.listProducts);
router.post('/', checkPermission('manage_products', 'add'), validate(createProductSchema), productController.createProduct);

router.patch('/:id/status', checkPermission('manage_products', 'edit'), validate(updateProductStatusSchema), productController.updateProductStatus);
router.get('/:id', checkPermission('manage_products', 'view'), productController.getProductById);
router.put('/:id', checkPermission('manage_products', 'edit'), validate(updateProductSchema), productController.updateProduct);
router.delete('/:id', checkPermission('manage_products', 'delete'), productController.deleteProduct);

module.exports = router;

