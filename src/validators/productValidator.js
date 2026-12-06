const Joi = require('joi');
const { STATUS, UOM_UNITS } = require('../constants/appConstants');

const createProductSchema = {
  body: Joi.object({
    product_name: Joi.string().trim().min(2).max(255).required().messages({
      'any.required': 'Product name is required.',
      'string.empty': 'Product name cannot be empty.',
    }),
    segment_id: Joi.number().integer().positive().allow(null).optional(),
    segment: Joi.string().trim().allow('', null).optional(),
    sku: Joi.string().trim().max(100).allow('', null).optional().messages({
      'string.max': 'SKU code cannot exceed 100 characters.',
    }),
    molecule: Joi.string().trim().allow('', null).optional(),
    per: Joi.number().positive().default(1.0),
    uom: Joi.alternatives()
      .try(Joi.number().integer().positive(), Joi.string().trim())
      .required()
      .messages({
        'any.required': 'Unit of Measurement (uom) is required.',
      }),
    qty_per_case: Joi.number().integer().min(1).default(1),
    super_cash_net_price: Joi.number().min(0).required().messages({
      'any.required': 'Super Cash Net Price is required.',
    }),
    credit_net_price: Joi.number().min(0).required().messages({
      'any.required': 'Credit Net Price is required.',
    }),
    status: Joi.string().valid(STATUS.ACTIVE, STATUS.INACTIVE).default(STATUS.ACTIVE),
  }),
};

const updateProductStatusSchema = {
  body: Joi.object({
    status: Joi.string().valid(STATUS.ACTIVE, STATUS.INACTIVE).required().messages({
      'any.required': 'Status is required.',
      'any.only': 'Status must be either ACTIVE or INACTIVE.',
    }),
  }),
};

const updateProductSchema = {
  body: Joi.object({
    product_name: Joi.string().trim().min(2).max(255),
    segment_id: Joi.number().integer().positive().allow(null).optional(),
    segment: Joi.string().trim().allow('', null).optional(),
    sku: Joi.string().trim().max(100).allow('', null).optional(),
    molecule: Joi.string().trim().allow('', null),
    per: Joi.number().positive(),
    uom: Joi.alternatives().try(Joi.number().integer().positive(), Joi.string().trim()),
    qty_per_case: Joi.number().integer().min(1),
    super_cash_net_price: Joi.number().min(0),
    credit_net_price: Joi.number().min(0),
    status: Joi.string().valid(STATUS.ACTIVE, STATUS.INACTIVE),
  }),
};

const productQuerySchema = {
  query: Joi.object({
    page: Joi.number().integer().min(1),
    limit: Joi.number().integer().min(1).max(100),
    search: Joi.string().trim().allow(''),
    segment: Joi.string().trim().allow(''),
    segment_id: Joi.number().integer().positive().allow('', null).optional(),
    status: Joi.string().valid(STATUS.ACTIVE, STATUS.INACTIVE).allow(''),
  }),
};

module.exports = {
  createProductSchema,
  updateProductStatusSchema,
  updateProductSchema,
  productQuerySchema,
};
