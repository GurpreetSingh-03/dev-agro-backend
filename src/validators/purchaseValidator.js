const Joi = require('joi');

const createPurchaseSchema = {
  body: Joi.object({
    supplier_id: Joi.number().integer().positive().allow(null).optional(),
    purchase_date: Joi.date().optional().allow('', null),
    status: Joi.string().valid('PENDING', 'DELIVERED').default('PENDING'),
    notes: Joi.string().trim().allow('', null).optional(),
    items: Joi.array()
      .items(
        Joi.object({
          product_id: Joi.number().integer().positive().required().messages({
            'any.required': 'Product ID is required for each purchase item.',
          }),
          quantity: Joi.number().positive().required().messages({
            'any.required': 'Quantity is required for each purchase item.',
            'number.positive': 'Quantity must be greater than 0.',
          }),
          unit_price: Joi.number().min(0).required().messages({
            'any.required': 'Unit price is required for each purchase item.',
            'number.min': 'Unit price cannot be negative.',
          }),
          gst_percentage: Joi.number().min(0).max(100).default(0).messages({
            'number.base': 'GST percentage must be a valid number.',
            'number.min': 'GST percentage cannot be negative.',
            'number.max': 'GST percentage cannot exceed 100.',
          }),
        })
      )
      .min(1)
      .required()
      .messages({
        'any.required': 'At least one purchase item is required.',
        'array.min': 'At least one purchase item is required.',
      }),
  }),
};

const purchaseQuerySchema = {
  query: Joi.object({
    page: Joi.number().integer().min(1),
    limit: Joi.number().integer().min(1).max(100),
    search: Joi.string().trim().allow(''),
    status: Joi.string().valid('PENDING', 'DELIVERED').allow(''),
    supplier_id: Joi.number().integer().positive().allow('', null),
    start_date: Joi.date().optional().allow('', null),
    end_date: Joi.date().optional().allow('', null),
  }),
};

const updatePurchaseStatusSchema = {
  body: Joi.object({
    status: Joi.string().valid('PENDING', 'DELIVERED').required().messages({
      'any.required': 'Status is required.',
      'any.only': 'Status must be DELIVERED.',
    }),
  }),
};

module.exports = {
  createPurchaseSchema,
  purchaseQuerySchema,
  updatePurchaseStatusSchema,
};
