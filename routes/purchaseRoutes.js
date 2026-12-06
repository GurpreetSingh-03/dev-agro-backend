const express = require('express');
const purchaseController = require('../controllers/purchaseController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const {
  createPurchaseSchema,
  purchaseQuerySchema,
  updatePurchaseStatusSchema,
} = require('../validators/purchaseValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', checkPermission('manage_purchases', 'view'), validate(purchaseQuerySchema), purchaseController.listPurchases);
router.post('/', checkPermission('manage_purchases', 'add'), validate(createPurchaseSchema), purchaseController.createPurchase);

router.patch('/:id/deliver', checkPermission('manage_purchases', 'edit'), purchaseController.deliverPurchase);
router.patch('/:id/status', checkPermission('manage_purchases', 'edit'), validate(updatePurchaseStatusSchema), purchaseController.updatePurchaseStatus);
router.get('/:id', checkPermission('manage_purchases', 'view'), purchaseController.getPurchaseById);

module.exports = router;

