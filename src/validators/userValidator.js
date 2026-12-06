const Joi = require('joi');
const { ROLES, STATUS } = require('../constants/appConstants');

const createStaffSchema = {
  body: Joi.object({
    name: Joi.string().trim().min(2).max(150).required().messages({
      'any.required': 'Staff name is required.',
      'string.empty': 'Staff name cannot be empty.',
    }),
    email: Joi.string().trim().email().allow('', null).optional(),
    phone: Joi.string().trim().max(20).allow('', null).optional(),
    password: Joi.string().min(4).required().messages({
      'any.required': 'Account password is required.',
      'string.empty': 'Password cannot be empty.',
    }),
    role: Joi.string().valid(ROLES.STAFF, ROLES.ADMIN).default(ROLES.STAFF),
    permissions: Joi.array()
      .items(
        Joi.object({
          permission_id: Joi.number().integer().positive().required(),
          sub_permission_id: Joi.number().integer().positive().allow(null).optional(),
        })
      )
      .optional()
      .default([]),
  }).or('email', 'phone').messages({
    'object.missing': 'Please provide email or phone number for the staff account.',
  }),
};

const updateUserSchema = {
  body: Joi.object({
    name: Joi.string().trim().min(2).max(150).optional(),
    email: Joi.string().trim().email().allow('', null).optional(),
    phone: Joi.string().trim().max(20).allow('', null).optional(),
    role: Joi.string().valid(ROLES.STAFF, ROLES.ADMIN).optional(),
    status: Joi.string().valid(STATUS.ACTIVE, STATUS.INACTIVE).optional(),
    permissions: Joi.array()
      .items(
        Joi.object({
          permission_id: Joi.number().integer().positive().required(),
          sub_permission_id: Joi.number().integer().positive().allow(null).optional(),
        })
      )
      .optional(),
  }),
};

const updateStatusSchema = {
  body: Joi.object({
    status: Joi.string().valid(STATUS.ACTIVE, STATUS.INACTIVE).required().messages({
      'any.required': 'Status is required.',
      'any.only': 'Status must be either ACTIVE or INACTIVE.',
    }),
  }),
};

module.exports = {
  createStaffSchema,
  updateUserSchema,
  updateStatusSchema,
};
