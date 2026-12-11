const express = require('express');
const productSegmentController = require('../controllers/productSegmentController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const { PERMISSIONS, SUB_PERMISSIONS } = require('../constants/appConstants');
const {
  createSegmentSchema,
  updateSegmentSchema,
} = require('../validators/productSegmentValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', productSegmentController.listSegments);
router.post('/', checkPermission(PERMISSIONS.MANAGE_PRODUCTS, SUB_PERMISSIONS.ADD), validate(createSegmentSchema), productSegmentController.createSegment);
router.get('/:id', checkPermission(PERMISSIONS.MANAGE_PRODUCTS, SUB_PERMISSIONS.VIEW), productSegmentController.getSegmentById);
router.put('/:id', checkPermission(PERMISSIONS.MANAGE_PRODUCTS, SUB_PERMISSIONS.EDIT), validate(updateSegmentSchema), productSegmentController.updateSegment);

module.exports = router;

