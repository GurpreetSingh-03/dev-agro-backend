const express = require('express');
const permissionController = require('../controllers/permissionController');
const { authenticate, checkPermission } = require('../middlewares/authMiddleware');
const validate = require('../middlewares/validateMiddleware');
const {
  createPermissionSchema,
  createSubPermissionSchema,
  assignUserPermissionsSchema,
} = require('../validators/permissionValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', checkPermission('manage_users', 'view'), permissionController.listPermissions);
router.post('/', checkPermission('manage_users', 'add'), validate(createPermissionSchema), permissionController.createPermission);

// Static sub-routes mounted before /:id
router.delete('/sub-permissions/:id', checkPermission('manage_users', 'delete'), permissionController.deleteSubPermission);
router.get('/user/:userId', checkPermission('manage_users', 'view'), permissionController.getUserPermissions);
router.post('/user/:userId', checkPermission('manage_users', 'edit'), validate(assignUserPermissionsSchema), permissionController.assignUserPermissions);

router.post('/:id/sub-permissions', checkPermission('manage_users', 'add'), validate(createSubPermissionSchema), permissionController.createSubPermission);
router.delete('/:id', checkPermission('manage_users', 'delete'), permissionController.deletePermission);

module.exports = router;

