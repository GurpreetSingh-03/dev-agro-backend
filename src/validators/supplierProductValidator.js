const Joi = require('joi');

const createSupplierProductSchema = {
  body: Joi.object({
    supplier_id: Joi.number().integer().positive().required().messages({
      'any.required': 'Supplier ID is required.',
      'number.base': 'Supplier ID must be a valid number.',
    }),
    product_id: Joi.number().integer().positive().required().messages({
      'any.required': 'Product ID is required.',
      'number.base': 'Product ID must be a valid number.',
    }),
  }),
};

const supplierProductQuerySchema = {
  query: Joi.object({
    page: Joi.number().integer().min(1),
    limit: Joi.number().integer().min(1).max(100),
    supplier_id: Joi.number().integer().positive().allow('', null),
    search: Joi.string().trim().allow(''),
  }),
};

module.exports = {
  createSupplierProductSchema,
  supplierProductQuerySchema,
};
