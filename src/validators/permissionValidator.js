const Joi = require('joi');

const createPermissionSchema = {
  body: Joi.object({
    name: Joi.string().trim().min(2).max(150).required().messages({
      'any.required': 'Permission name is required.',
      'string.empty': 'Permission name cannot be empty.',
    }),
    label: Joi.string().trim().min(2).max(150).optional(),
  }),
};

const createSubPermissionSchema = {
  body: Joi.object({
    name: Joi.string().trim().min(1).max(150).required().messages({
      'any.required': 'Sub-permission name is required.',
      'string.empty': 'Sub-permission name cannot be empty.',
    }),
    label: Joi.string().trim().min(1).max(150).optional(),
  }),
};

const assignUserPermissionsSchema = {
  body: Joi.object({
    permissions: Joi.array()
      .items(
        Joi.object({
          permission_id: Joi.number().integer().positive().required(),
          sub_permission_id: Joi.number().integer().positive().allow(null).optional(),
        })
      )
      .required(),
  }),
};

module.exports = {
  createPermissionSchema,
  createSubPermissionSchema,
  assignUserPermissionsSchema,
};
