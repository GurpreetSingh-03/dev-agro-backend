const express = require('express');
const productController = require('../controllers/productController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const { uploadSpreadsheet } = require('../middlewares/uploadMiddleware');
const { PERMISSIONS, SUB_PERMISSIONS } = require('../constants/appConstants');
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
  checkPermission(PERMISSIONS.MANAGE_PRODUCTS, SUB_PERMISSIONS.ADD),
  uploadSpreadsheet.single('file'),
  productController.importProductsFile
);
router.post('/import-bulk', checkPermission(PERMISSIONS.MANAGE_PRODUCTS, SUB_PERMISSIONS.ADD), productController.importProductsBulk);

router.get('/', checkPermission(PERMISSIONS.MANAGE_PRODUCTS, SUB_PERMISSIONS.VIEW), validate(productQuerySchema), productController.listProducts);
router.post('/', checkPermission(PERMISSIONS.MANAGE_PRODUCTS, SUB_PERMISSIONS.ADD), validate(createProductSchema), productController.createProduct);

router.patch('/:id/status', checkPermission(PERMISSIONS.MANAGE_PRODUCTS, SUB_PERMISSIONS.EDIT), validate(updateProductStatusSchema), productController.updateProductStatus);
router.get('/:id', checkPermission(PERMISSIONS.MANAGE_PRODUCTS, SUB_PERMISSIONS.VIEW), productController.getProductById);
router.put('/:id', checkPermission(PERMISSIONS.MANAGE_PRODUCTS, SUB_PERMISSIONS.EDIT), validate(updateProductSchema), productController.updateProduct);
router.delete('/:id', checkPermission(PERMISSIONS.MANAGE_PRODUCTS, SUB_PERMISSIONS.DELETE), productController.deleteProduct);

module.exports = router;

