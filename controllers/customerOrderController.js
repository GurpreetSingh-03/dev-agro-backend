const asyncHandler = require('../helpers/asyncHandler');
const ApiResponse = require('../helpers/apiResponse');
const ApiError = require('../helpers/apiError');
const CustomerOrder = require('../models/CustomerOrder');

/**
 * GET /api/v1/customer-orders — List customer orders with pagination & filters
 */
const listOrders = asyncHandler(async (req, res) => {
  const result = await CustomerOrder.getOrders(req.query);
  return ApiResponse.success(res, 'Customer orders retrieved successfully', result.items, 200, result.pagination);
});

/**
 * POST /api/v1/customer-orders — Create customer order (supports optional payment)
 */
const createOrder = asyncHandler(async (req, res) => {
  const payload = {
    ...req.body,
    created_by: req.user.id,
  };

  const order = await CustomerOrder.createOrder(payload);
  return ApiResponse.created(res, 'Customer order created successfully', order);
});

/**
 * GET /api/v1/customer-orders/:id — Get customer order details with items, payments & ledger
 */
const getOrderById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const order = await CustomerOrder.findOrderById(id);
  if (!order) {
    throw ApiError.notFound('Customer order not found');
  }

  return ApiResponse.success(res, 'Customer order details retrieved successfully', order);
});

/**
 * PATCH /api/v1/customer-orders/:id/deliver — Mark PENDING order as DELIVERED
 */
const deliverOrder = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const updatedOrder = await CustomerOrder.markAsDelivered(id, req.user.id);
  return ApiResponse.success(
    res,
    `Customer order #${id} has been marked as DELIVERED and stock deducted from inventory`,
    updatedOrder
  );
});

/**
 * PATCH /api/v1/customer-orders/:id/cancel — Cancel order, restore stock if delivered, reconcile payments
 */
const cancelOrder = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const cancelledOrder = await CustomerOrder.cancelOrder(id, req.user.id);
  return ApiResponse.success(
    res,
    `Customer order #${id} has been cancelled and customer ledger reconciled`,
    cancelledOrder
  );
});

/**
 * GET /api/v1/customer-payments — List customer payments with pagination & filters
 */
const listPayments = asyncHandler(async (req, res) => {
  const result = await CustomerOrder.getPayments(req.query);
  return ApiResponse.success(res, 'Customer payments retrieved successfully', result.items, 200, result.pagination);
});

/**
 * POST /api/v1/customer-payments — Record a standalone customer payment
 */
const recordPayment = asyncHandler(async (req, res) => {
  const payload = {
    ...req.body,
    received_by: req.user.id,
  };

  const result = await CustomerOrder.recordPayment(payload);
  return ApiResponse.created(res, 'Customer payment recorded successfully', result);
});

/**
 * GET /api/v1/customers/:id/ledger — Full customer accountability ledger
 */
const getCustomerLedger = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const ledger = await CustomerOrder.getCustomerLedger(id);
  if (!ledger) {
    throw ApiError.notFound('Customer not found');
  }

  return ApiResponse.success(res, 'Customer ledger retrieved successfully', ledger);
});

module.exports = {
  listOrders,
  createOrder,
  getOrderById,
  deliverOrder,
  cancelOrder,
  listPayments,
  recordPayment,
  getCustomerLedger,
};

