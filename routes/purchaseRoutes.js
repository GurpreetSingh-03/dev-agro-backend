const express = require('express');
const purchaseController = require('../controllers/purchaseController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const { PERMISSIONS, SUB_PERMISSIONS } = require('../constants/appConstants');
const {
  createPurchaseSchema,
  purchaseQuerySchema,
  updatePurchaseStatusSchema,
} = require('../validators/purchaseValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', checkPermission(PERMISSIONS.MANAGE_PURCHASES, SUB_PERMISSIONS.VIEW), validate(purchaseQuerySchema), purchaseController.listPurchases);
router.post('/', checkPermission(PERMISSIONS.MANAGE_PURCHASES, SUB_PERMISSIONS.ADD), validate(createPurchaseSchema), purchaseController.createPurchase);

router.patch('/:id/deliver', checkPermission(PERMISSIONS.MANAGE_PURCHASES, SUB_PERMISSIONS.EDIT), purchaseController.deliverPurchase);
router.patch('/:id/status', checkPermission(PERMISSIONS.MANAGE_PURCHASES, SUB_PERMISSIONS.EDIT), validate(updatePurchaseStatusSchema), purchaseController.updatePurchaseStatus);
router.get('/:id', checkPermission(PERMISSIONS.MANAGE_PURCHASES, SUB_PERMISSIONS.VIEW), purchaseController.getPurchaseById);

module.exports = router;

