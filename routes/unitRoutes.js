const express = require('express');
const unitController = require('../controllers/unitController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const { PERMISSIONS, SUB_PERMISSIONS } = require('../constants/appConstants');

const router = express.Router();

router.use(authenticate);

router.get('/dropdown', unitController.unitsDropdown);
router.get('/', unitController.listUnits);
router.post('/', checkPermission(PERMISSIONS.MANAGE_PRODUCTS, SUB_PERMISSIONS.ADD), unitController.createUnit);
router.get('/:id', checkPermission(PERMISSIONS.MANAGE_PRODUCTS, SUB_PERMISSIONS.VIEW), unitController.getUnitById);
router.put('/:id', checkPermission(PERMISSIONS.MANAGE_PRODUCTS, SUB_PERMISSIONS.EDIT), unitController.updateUnit);
router.patch('/:id', checkPermission(PERMISSIONS.MANAGE_PRODUCTS, SUB_PERMISSIONS.EDIT), unitController.updateUnit);

module.exports = router;

