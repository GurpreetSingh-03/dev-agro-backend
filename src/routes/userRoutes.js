const express = require('express');
const userController = require('../controllers/userController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const {
  createStaffSchema,
  updateUserSchema,
  updateStatusSchema,
} = require('../validators/userValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', checkPermission('manage_users', 'view'), userController.listUsers);
router.post('/', checkPermission('manage_users', 'add'), validate(createStaffSchema), userController.createUser);

router.patch('/:id/status', checkPermission('manage_users', 'edit'), validate(updateStatusSchema), userController.updateUserStatus);
router.get('/:id', checkPermission('manage_users', 'view'), userController.getUserById);
router.put('/:id', checkPermission('manage_users', 'edit'), validate(updateUserSchema), userController.updateUser);
router.delete('/:id', checkPermission('manage_users', 'delete'), userController.deleteUser);

module.exports = router;

