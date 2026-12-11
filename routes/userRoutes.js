const express = require('express');
const userController = require('../controllers/userController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const { PERMISSIONS, SUB_PERMISSIONS } = require('../constants/appConstants');
const {
  createStaffSchema,
  updateUserSchema,
  updateStatusSchema,
} = require('../validators/userValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', checkPermission(PERMISSIONS.MANAGE_USERS, SUB_PERMISSIONS.VIEW), userController.listUsers);
router.post('/', checkPermission(PERMISSIONS.MANAGE_USERS, SUB_PERMISSIONS.ADD), validate(createStaffSchema), userController.createUser);

router.patch('/:id/status', checkPermission(PERMISSIONS.MANAGE_USERS, SUB_PERMISSIONS.EDIT), validate(updateStatusSchema), userController.updateUserStatus);
router.get('/:id', checkPermission(PERMISSIONS.MANAGE_USERS, SUB_PERMISSIONS.VIEW), userController.getUserById);
router.put('/:id', checkPermission(PERMISSIONS.MANAGE_USERS, SUB_PERMISSIONS.EDIT), validate(updateUserSchema), userController.updateUser);
router.delete('/:id', checkPermission(PERMISSIONS.MANAGE_USERS, SUB_PERMISSIONS.DELETE), userController.deleteUser);

module.exports = router;

