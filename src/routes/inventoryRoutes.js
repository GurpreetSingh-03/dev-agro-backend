const express = require('express');
const inventoryController = require('../controllers/inventoryController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const { updateInventorySchema } = require('../validators/inventoryValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', checkPermission('manage_inventory', 'view'), inventoryController.listInventory);
router.put('/', checkPermission('manage_inventory', 'edit'), validate(updateInventorySchema), inventoryController.updateInventory);
router.post('/', checkPermission('manage_inventory', 'edit'), validate(updateInventorySchema), inventoryController.updateInventory);

router.get('/:product_id', checkPermission('manage_inventory', 'view'), inventoryController.getInventoryByProductId);
router.put('/:product_id', checkPermission('manage_inventory', 'edit'), inventoryController.updateInventoryByProductId);
router.patch('/:product_id', checkPermission('manage_inventory', 'edit'), inventoryController.updateInventoryByProductId);

module.exports = router;

