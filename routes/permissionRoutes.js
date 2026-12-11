const express = require('express');
const permissionController = require('../controllers/permissionController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const { PERMISSIONS, SUB_PERMISSIONS } = require('../constants/appConstants');
const {
  createPermissionSchema,
  createSubPermissionSchema,
  assignUserPermissionsSchema,
} = require('../validators/permissionValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', checkPermission(PERMISSIONS.MANAGE_USERS, SUB_PERMISSIONS.VIEW), permissionController.listPermissions);
router.post('/', checkPermission(PERMISSIONS.MANAGE_USERS, SUB_PERMISSIONS.ADD), validate(createPermissionSchema), permissionController.createPermission);

// Static sub-routes mounted before /:id
router.delete('/sub-permissions/:id', checkPermission(PERMISSIONS.MANAGE_USERS, SUB_PERMISSIONS.DELETE), permissionController.deleteSubPermission);
router.get('/user/:userId', checkPermission(PERMISSIONS.MANAGE_USERS, SUB_PERMISSIONS.VIEW), permissionController.getUserPermissions);
router.post('/user/:userId', checkPermission(PERMISSIONS.MANAGE_USERS, SUB_PERMISSIONS.EDIT), validate(assignUserPermissionsSchema), permissionController.assignUserPermissions);

router.post('/:id/sub-permissions', checkPermission(PERMISSIONS.MANAGE_USERS, SUB_PERMISSIONS.ADD), validate(createSubPermissionSchema), permissionController.createSubPermission);
router.delete('/:id', checkPermission(PERMISSIONS.MANAGE_USERS, SUB_PERMISSIONS.DELETE), permissionController.deletePermission);

module.exports = router;

