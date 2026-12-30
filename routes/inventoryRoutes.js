const express = require('express');
const inventoryController = require('../controllers/inventoryController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const { PERMISSIONS, SUB_PERMISSIONS } = require('../constants/appConstants');
const { updateInventorySchema } = require('../validators/inventoryValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', checkPermission(PERMISSIONS.MANAGE_INVENTORY, SUB_PERMISSIONS.VIEW), inventoryController.listInventory);
router.put('/', checkPermission(PERMISSIONS.MANAGE_INVENTORY, SUB_PERMISSIONS.EDIT), validate(updateInventorySchema), inventoryController.updateInventory);
router.post('/', checkPermission(PERMISSIONS.MANAGE_INVENTORY, SUB_PERMISSIONS.EDIT), validate(updateInventorySchema), inventoryController.updateInventory);

router.get('/:product_id/suppliers', checkPermission(PERMISSIONS.MANAGE_INVENTORY, SUB_PERMISSIONS.VIEW), inventoryController.getProductSuppliersStock);
router.get('/:product_id', checkPermission(PERMISSIONS.MANAGE_INVENTORY, SUB_PERMISSIONS.VIEW), inventoryController.getInventoryByProductId);
router.put('/:product_id', checkPermission(PERMISSIONS.MANAGE_INVENTORY, SUB_PERMISSIONS.EDIT), inventoryController.updateInventoryByProductId);
router.patch('/:product_id', checkPermission(PERMISSIONS.MANAGE_INVENTORY, SUB_PERMISSIONS.EDIT), inventoryController.updateInventoryByProductId);

module.exports = router;

