const Joi = require('joi');

const PAYMENT_MODES = ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'OTHER'];

const createCustomerOrderSchema = {
  body: Joi.object({
    customer_id: Joi.number().integer().positive().required().messages({
      'any.required': 'Customer ID is required.',
      'number.base': 'Customer ID must be a valid number.',
    }),
    supplier_id: Joi.number().integer().positive().allow(null).optional(),
    order_date: Joi.date().optional().allow('', null),
    pricing_type: Joi.string().valid('SUPER_CASH', 'CREDIT').default('CREDIT'),
    status: Joi.string().valid('PENDING', 'DELIVERED').default('DELIVERED'),
    notes: Joi.string().trim().allow('', null).optional(),
    items: Joi.array()
      .items(
        Joi.object({
          product_id: Joi.number().integer().positive().required().messages({
            'any.required': 'Product ID is required for each order item.',
          }),
          supplier_id: Joi.number().integer().positive().allow(null).optional(),
          quantity: Joi.number().positive().required().messages({
            'any.required': 'Quantity is required for each order item.',
            'number.positive': 'Quantity must be greater than 0.',
          }),
          unit_price: Joi.number().min(0).optional().messages({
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
        'any.required': 'At least one order item is required.',
        'array.min': 'At least one order item is required.',
      }),
    payment: Joi.object({
      amount: Joi.number().positive().required().messages({
        'any.required': 'Payment amount is required when payment is provided.',
        'number.positive': 'Payment amount must be greater than 0.',
      }),
      payment_mode: Joi.string().valid(...PAYMENT_MODES).default('CASH'),
      payment_date: Joi.date().optional().allow('', null),
      reference_number: Joi.string().trim().max(100).allow('', null).optional(),
      notes: Joi.string().trim().allow('', null).optional(),
      apply_to_current_order: Joi.boolean().default(false),
    })
      .optional()
      .allow(null),
  }),
};

const customerOrderQuerySchema = {
  query: Joi.object({
    page: Joi.number().integer().min(1),
    limit: Joi.number().integer().min(1).max(100),
    search: Joi.string().trim().allow(''),
    customer_id: Joi.number().integer().positive().allow('', null),
    status: Joi.string().valid('PENDING', 'DELIVERED', 'CANCELLED').allow(''),
    payment_status: Joi.string().valid('UNPAID', 'PARTIAL', 'PAID').allow(''),
    start_date: Joi.date().optional().allow('', null),
    end_date: Joi.date().optional().allow('', null),
  }),
};

const createCustomerPaymentSchema = {
  body: Joi.object({
    customer_id: Joi.number().integer().positive().required().messages({
      'any.required': 'Customer ID is required.',
      'number.base': 'Customer ID must be a valid number.',
    }),
    order_id: Joi.number().integer().positive().allow(null).optional(),
    amount: Joi.number().positive().required().messages({
      'any.required': 'Payment amount is required.',
      'number.positive': 'Payment amount must be greater than 0.',
    }),
    payment_mode: Joi.string().valid(...PAYMENT_MODES).default('CASH'),
    payment_date: Joi.date().optional().allow('', null),
    reference_number: Joi.string().trim().max(100).allow('', null).optional(),
    notes: Joi.string().trim().allow('', null).optional(),
  }),
};

const customerPaymentQuerySchema = {
  query: Joi.object({
    page: Joi.number().integer().min(1),
    limit: Joi.number().integer().min(1).max(100),
    customer_id: Joi.number().integer().positive().allow('', null),
    order_id: Joi.number().integer().positive().allow('', null),
    payment_mode: Joi.string().valid(...PAYMENT_MODES).allow(''),
    search: Joi.string().trim().allow(''),
    start_date: Joi.date().optional().allow('', null),
    end_date: Joi.date().optional().allow('', null),
  }),
};

const customerPaymentsHistoryQuerySchema = {
  query: Joi.object({
    page: Joi.number().integer().min(1),
    limit: Joi.number().integer().min(1).max(100),
    order_id: Joi.number().integer().positive().allow('', null),
    payment_mode: Joi.string().valid(...PAYMENT_MODES).allow(''),
    search: Joi.string().trim().allow(''),
    start_date: Joi.date().optional().allow('', null),
    end_date: Joi.date().optional().allow('', null),
  }),
};

const customerOrdersListQuerySchema = {
  query: Joi.object({
    page: Joi.number().integer().min(1),
    limit: Joi.number().integer().min(1).max(100),
    search: Joi.string().trim().allow(''),
    status: Joi.string().valid('PENDING', 'DELIVERED', 'CANCELLED').allow(''),
    payment_status: Joi.string().valid('UNPAID', 'PARTIAL', 'PAID').allow(''),
    only_due: Joi.boolean().optional(),
    include_items: Joi.boolean().optional(),
    include_payments: Joi.boolean().optional(),
    start_date: Joi.date().optional().allow('', null),
    end_date: Joi.date().optional().allow('', null),
  }),
};

const settleCustomerSchema = {
  body: Joi.object({
    amount: Joi.number().min(0).optional(),
    discount_amount: Joi.number().min(0).default(0),
    settle_all: Joi.boolean().default(false),
    order_ids: Joi.array().items(Joi.number().integer().positive()).min(1).optional(),
    payment_mode: Joi.string().valid(...PAYMENT_MODES).default('CASH'),
    payment_date: Joi.date().optional().allow('', null),
    reference_number: Joi.string().trim().max(100).allow('', null).optional(),
    notes: Joi.string().trim().allow('', null).optional(),
  }),
};

const customersDueQuerySchema = {
  query: Joi.object({
    page: Joi.number().integer().min(1),
    limit: Joi.number().integer().min(1).max(100),
    search: Joi.string().trim().allow(''),
    status: Joi.string().valid('ACTIVE', 'INACTIVE').allow(''),
    min_due: Joi.number().min(0).optional(),
    sort_by: Joi.string().valid('highest_due', 'oldest_due', 'recent_order', 'name').default('highest_due'),
  }),
};

module.exports = {
  createCustomerOrderSchema,
  customerOrderQuerySchema,
  createCustomerPaymentSchema,
  customerPaymentQuerySchema,
  customerPaymentsHistoryQuerySchema,
  customerOrdersListQuerySchema,
  settleCustomerSchema,
  customersDueQuerySchema,
};

