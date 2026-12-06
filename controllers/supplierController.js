const asyncHandler = require('../helpers/asyncHandler');
const ApiResponse = require('../helpers/apiResponse');
const ApiError = require('../helpers/apiError');
const Supplier = require('../models/Supplier');

/**
 * GET /api/v1/suppliers — List suppliers with pagination, search, and status filter
 */
const listSuppliers = asyncHandler(async (req, res) => {
  const result = await Supplier.getSuppliers(req.query);
  return ApiResponse.success(res, 'Suppliers retrieved successfully', result.items, 200, result.pagination);
});

/**
 * GET /api/v1/suppliers/dropdown — Unpaginated suppliers dropdown list
 */
const suppliersDropdown = asyncHandler(async (req, res) => {
  const search = req.query.search || '';
  const limit = req.query.limit || 20;

  const suppliers = await Supplier.getSuppliersDropdown({ search, limit });
  return ApiResponse.success(res, 'Suppliers dropdown retrieved successfully', suppliers);
});

/**
 * POST /api/v1/suppliers — Add a new supplier
 */
const createSupplier = asyncHandler(async (req, res) => {
  const supplier = await Supplier.createSupplier(req.body);
  return ApiResponse.created(res, 'Supplier added successfully', supplier);
});

/**
 * GET /api/v1/suppliers/:id — Get supplier by ID
 */
const getSupplierById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const supplier = await Supplier.findSupplierById(id);
  if (!supplier) {
    throw ApiError.notFound('Supplier not found');
  }

  return ApiResponse.success(res, 'Supplier details retrieved successfully', supplier);
});

/**
 * PUT /api/v1/suppliers/:id — Update supplier details
 */
const updateSupplier = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const updatedSupplier = await Supplier.updateSupplier(id, req.body);
  if (!updatedSupplier) {
    throw ApiError.notFound('Supplier not found');
  }

  return ApiResponse.success(res, 'Supplier details updated successfully', updatedSupplier);
});

/**
 * PATCH /api/v1/suppliers/:id/status — Update supplier status (ACTIVE | INACTIVE)
 */
const updateSupplierStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  const updatedSupplier = await Supplier.updateSupplierStatus(id, status);
  if (!updatedSupplier) {
    throw ApiError.notFound('Supplier not found');
  }

  return ApiResponse.success(res, `Supplier status updated to '${status}' successfully`, updatedSupplier);
});

module.exports = {
  listSuppliers,
  suppliersDropdown,
  createSupplier,
  getSupplierById,
  updateSupplier,
  updateSupplierStatus,
};

