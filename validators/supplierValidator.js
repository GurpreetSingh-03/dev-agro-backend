const Joi = require('joi');
const { STATUS } = require('../constants/appConstants');

const createSupplierSchema = {
  body: Joi.object({
    name: Joi.string().trim().min(2).max(150).required().messages({
      'any.required': 'Supplier name is required.',
      'string.empty': 'Supplier name cannot be empty.',
      'string.min': 'Supplier name must be at least 2 characters.',
      'string.max': 'Supplier name cannot exceed 150 characters.',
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

const updateSupplierSchema = {
  body: Joi.object({
    name: Joi.string().trim().min(2).max(150).optional().messages({
      'string.empty': 'Supplier name cannot be empty.',
      'string.min': 'Supplier name must be at least 2 characters.',
      'string.max': 'Supplier name cannot exceed 150 characters.',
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

const updateSupplierStatusSchema = {
  body: Joi.object({
    status: Joi.string().valid(STATUS.ACTIVE, STATUS.INACTIVE).required().messages({
      'any.required': 'Status is required.',
      'any.only': 'Status must be either ACTIVE or INACTIVE.',
    }),
  }),
};

const supplierQuerySchema = {
  query: Joi.object({
    page: Joi.number().integer().min(1),
    limit: Joi.number().integer().min(1).max(100),
    search: Joi.string().trim().allow(''),
    status: Joi.string().valid(STATUS.ACTIVE, STATUS.INACTIVE).allow(''),
  }),
};

module.exports = {
  createSupplierSchema,
  updateSupplierSchema,
  updateSupplierStatusSchema,
  supplierQuerySchema,
};
