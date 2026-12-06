const express = require('express');
const productSegmentController = require('../controllers/productSegmentController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const {
  createSegmentSchema,
  updateSegmentSchema,
} = require('../validators/productSegmentValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', productSegmentController.listSegments);
router.post('/', checkPermission('manage_products', 'add'), validate(createSegmentSchema), productSegmentController.createSegment);
router.get('/:id', productSegmentController.getSegmentById);
router.put('/:id', checkPermission('manage_products', 'edit'), validate(updateSegmentSchema), productSegmentController.updateSegment);

module.exports = router;

