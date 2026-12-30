const Joi = require('joi');
const { STATUS } = require('../constants/appConstants');

const createCustomerSchema = {
  body: Joi.object({
    name: Joi.string().trim().min(2).max(150).required().messages({
      'any.required': 'Customer name is required.',
      'string.empty': 'Customer name cannot be empty.',
      'string.min': 'Customer name must be at least 2 characters.',
      'string.max': 'Customer name cannot exceed 150 characters.',
    }),
    father_name: Joi.string().trim().max(150).allow('', null).optional().messages({
      'string.max': 'Father name cannot exceed 150 characters.',
    }),
    phone: Joi.string().trim().max(20).allow('', null).optional().messages({
      'string.max': 'Phone number cannot exceed 20 characters.',
    }),
    address: Joi.string().trim().allow('', null).optional(),
    status: Joi.string().valid(STATUS.ACTIVE, STATUS.INACTIVE).default(STATUS.ACTIVE).messages({
      'any.only': 'Status must be either ACTIVE or INACTIVE.',
    }),
  }),
};

const updateCustomerSchema = {
  body: Joi.object({
    name: Joi.string().trim().min(2).max(150).optional().messages({
      'string.empty': 'Customer name cannot be empty.',
      'string.min': 'Customer name must be at least 2 characters.',
      'string.max': 'Customer name cannot exceed 150 characters.',
    }),
    father_name: Joi.string().trim().max(150).allow('', null).optional().messages({
      'string.max': 'Father name cannot exceed 150 characters.',
    }),
    phone: Joi.string().trim().max(20).allow('', null).optional().messages({
      'string.max': 'Phone number cannot exceed 20 characters.',
    }),
    address: Joi.string().trim().allow('', null).optional(),
    status: Joi.string().valid(STATUS.ACTIVE, STATUS.INACTIVE).optional().messages({
      'any.only': 'Status must be either ACTIVE or INACTIVE.',
    }),
  }),
};

const updateCustomerStatusSchema = {
  body: Joi.object({
    status: Joi.string().valid(STATUS.ACTIVE, STATUS.INACTIVE).required().messages({
      'any.required': 'Status is required.',
      'any.only': 'Status must be either ACTIVE or INACTIVE.',
    }),
  }),
};

const customerQuerySchema = {
  query: Joi.object({
    page: Joi.number().integer().min(1),
    limit: Joi.number().integer().min(1).max(100),
    search: Joi.string().trim().allow(''),
    status: Joi.string().valid(STATUS.ACTIVE, STATUS.INACTIVE).allow(''),
  }),
};

module.exports = {
  createCustomerSchema,
  updateCustomerSchema,
  updateCustomerStatusSchema,
  customerQuerySchema,
};
