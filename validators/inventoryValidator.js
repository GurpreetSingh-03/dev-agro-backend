const Joi = require('joi');

const updateInventorySchema = {
  body: Joi.object({
    product_id: Joi.number().integer().positive().required().messages({
      'any.required': 'Product ID is required.',
      'number.base': 'Product ID must be a valid number.',
    }),
    supplier_id: Joi.number().integer().positive().allow(null).optional(),
    quantity: Joi.number().min(0).required().messages({
      'any.required': 'Quantity is required.',
      'number.min': 'Quantity cannot be negative.',
    }),
    movement_type: Joi.string()
      .valid('PURCHASE', 'CUSTOMER_ISSUE', 'CUSTOMER_RETURN', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'DAMAGE')
      .default('ADJUSTMENT_IN'),
    notes: Joi.string().trim().allow('', null).optional(),
  }),
};

const inventoryQuerySchema = {
  query: Joi.object({
    page: Joi.number().integer().min(1),
    limit: Joi.number().integer().min(1).max(100),
    search: Joi.string().trim().allow(''),
    segment: Joi.string().trim().allow(''),
    low_stock: Joi.boolean().optional(),
  }),
};

module.exports = {
  updateInventorySchema,
  inventoryQuerySchema,
};
