const asyncHandler = require('../helpers/asyncHandler');
const ApiResponse = require('../helpers/apiResponse');
const ApiError = require('../helpers/apiError');
const Customer = require('../models/Customer');

/**
 * GET /api/v1/customers — List customers with pagination, search, and status filter
 */
const listCustomers = asyncHandler(async (req, res) => {
  const result = await Customer.getCustomers(req.query);
  return ApiResponse.success(res, 'Customers retrieved successfully', result.items, 200, result.pagination);
});

/**
 * POST /api/v1/customers — Add a new customer
 */
const createCustomer = asyncHandler(async (req, res) => {
  const customer = await Customer.createCustomer(req.body);
  return ApiResponse.created(res, 'Customer added successfully', customer);
});

/**
 * GET /api/v1/customers/:id — Get customer by ID
 */
const getCustomerById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const customer = await Customer.findCustomerById(id);
  if (!customer) {
    throw ApiError.notFound('Customer not found');
  }

  return ApiResponse.success(res, 'Customer details retrieved successfully', customer);
});

/**
 * PUT /api/v1/customers/:id — Update customer details
 */
const updateCustomer = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const updatedCustomer = await Customer.updateCustomer(id, req.body);
  if (!updatedCustomer) {
    throw ApiError.notFound('Customer not found');
  }

  return ApiResponse.success(res, 'Customer details updated successfully', updatedCustomer);
});

/**
 * PATCH /api/v1/customers/:id/status — Update customer status (ACTIVE | INACTIVE)
 */
const updateCustomerStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  const updatedCustomer = await Customer.updateCustomerStatus(id, status);
  if (!updatedCustomer) {
    throw ApiError.notFound('Customer not found');
  }

  return ApiResponse.success(res, `Customer status updated to '${status}' successfully`, updatedCustomer);
});

module.exports = {
  listCustomers,
  createCustomer,
  getCustomerById,
  updateCustomer,
  updateCustomerStatus,
};

