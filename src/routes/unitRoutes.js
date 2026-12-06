const express = require('express');
const unitController = require('../controllers/unitController');
const { authenticate } = require('../middlewares/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/dropdown', unitController.unitsDropdown);
router.get('/', unitController.listUnits);
router.post('/', unitController.createUnit);
router.get('/:id', unitController.getUnitById);
router.put('/:id', unitController.updateUnit);
router.patch('/:id', unitController.updateUnit);

module.exports = router;

