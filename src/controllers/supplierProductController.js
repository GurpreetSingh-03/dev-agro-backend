const asyncHandler = require('../helpers/asyncHandler');
const ApiResponse = require('../helpers/apiResponse');
const SupplierProduct = require('../models/SupplierProduct');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');

/**
 * GET /api/v1/supplier-products — List supplier product mappings (paginated)
 */
const listSupplierProducts = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const supplier_id = req.query.supplier_id ? parseInt(req.query.supplier_id, 10) : null;
  const search = req.query.search || '';

  const result = await SupplierProduct.getSupplierProducts({ page, limit, supplier_id, search });
  return ApiResponse.success(res, 'Supplier products retrieved successfully', result.items, 200, result.pagination);
});

/**
 * GET /api/v1/supplier-products/dropdown — Unpaginated dropdown list of mapped supplier products
 */
const supplierProductsDropdown = asyncHandler(async (req, res) => {
  const search = req.query.search || '';
  const limit = req.query.limit || 20;
  const supplier_id = req.query.supplier_id ? parseInt(req.query.supplier_id, 10) : null;

  const supplierProducts = await SupplierProduct.getSupplierProductsDropdown({ supplier_id, search, limit });
  return ApiResponse.success(res, 'Supplier products dropdown retrieved successfully', supplierProducts);
});

/**
 * POST /api/v1/supplier-products — Link a product to a supplier
 */
const createSupplierProduct = asyncHandler(async (req, res) => {
  const { supplier_id, product_id } = req.body;

  const supplier = await Supplier.findSupplierById(supplier_id);
  if (!supplier) {
    return ApiResponse.notFound(res, 'Supplier not found');
  }

  const product = await Product.findProductById(product_id);
  if (!product) {
    return ApiResponse.notFound(res, 'Product not found');
  }

  const mapping = await SupplierProduct.create({ supplier_id, product_id });
  return ApiResponse.created(res, 'Product linked to supplier successfully', mapping);
});

/**
 * GET /api/v1/supplier-products/:id — Get single supplier product mapping by ID
 */
const getSupplierProductById = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id) || id <= 0) {
    return ApiResponse.badRequest(res, 'Invalid mapping ID format');
  }

  const mapping = await SupplierProduct.findById(id);
  if (!mapping) {
    return ApiResponse.notFound(res, 'Supplier product mapping not found');
  }

  return ApiResponse.success(res, 'Supplier product mapping details retrieved successfully', mapping);
});

/**
 * DELETE /api/v1/supplier-products/:id — Delete supplier product mapping by ID
 */
const deleteSupplierProduct = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id) || id <= 0) {
    return ApiResponse.badRequest(res, 'Invalid mapping ID format');
  }

  const existing = await SupplierProduct.findById(id);
  if (!existing) {
    return ApiResponse.notFound(res, 'Supplier product mapping not found');
  }

  await SupplierProduct.delete(id);
  return ApiResponse.success(res, 'Product unlinked from supplier successfully');
});

module.exports = {
  listSupplierProducts,
  supplierProductsDropdown,
  createSupplierProduct,
  getSupplierProductById,
  deleteSupplierProduct,
};

