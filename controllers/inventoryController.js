const asyncHandler = require('../helpers/asyncHandler');
const ApiResponse = require('../helpers/apiResponse');
const Inventory = require('../models/Inventory');

/**
 * GET /api/v1/inventory — List inventory stock items (paginated, search, segment filter)
 */
const listInventory = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const search = req.query.search || '';
  const segment = req.query.segment || '';
  const low_stock = req.query.low_stock === 'true' || req.query.low_stock === true;

  const result = await Inventory.getInventory({ page, limit, search, segment, low_stock });
  return ApiResponse.success(res, 'Inventory stock list retrieved successfully', result.items, 200, result.pagination);
});

/**
 * PUT/POST /api/v1/inventory — Edit/Adjust inventory stock for a product
 */
const updateInventory = asyncHandler(async (req, res) => {
  const { product_id, supplier_id, quantity, movement_type, notes } = req.body;

  const updatedStock = await Inventory.updateStock({
    product_id,
    supplier_id: supplier_id || null,
    quantity,
    movement_type,
    notes,
    created_by: req.user.id,
  });

  return ApiResponse.success(res, 'Inventory stock updated successfully', updatedStock);
});

/**
 * GET /api/v1/inventory/:product_id — Get product stock details and recent movement logs
 */
const getInventoryByProductId = asyncHandler(async (req, res) => {
  const productId = parseInt(req.params.product_id, 10);
  if (isNaN(productId) || productId <= 0) {
    return ApiResponse.badRequest(res, 'Invalid product ID format');
  }

  const inventoryItem = await Inventory.getInventoryByProductId(productId);
  if (!inventoryItem) {
    return ApiResponse.notFound(res, 'Product inventory details not found');
  }

  return ApiResponse.success(res, 'Product inventory details retrieved successfully', inventoryItem);
});

/**
 * PUT/PATCH /api/v1/inventory/:product_id — Edit/Adjust stock for a specific product ID
 */
const updateInventoryByProductId = asyncHandler(async (req, res) => {
  const productId = parseInt(req.params.product_id, 10);
  if (isNaN(productId) || productId <= 0) {
    return ApiResponse.badRequest(res, 'Invalid product ID format');
  }

  const { quantity, movement_type, notes, supplier_id } = req.body || {};
  if (quantity === undefined || isNaN(quantity) || Number(quantity) < 0) {
    return ApiResponse.badRequest(res, 'Valid quantity (>= 0) is required');
  }

  const updatedStock = await Inventory.updateStock({
    product_id: productId,
    supplier_id: supplier_id || null,
    quantity,
    movement_type: movement_type || 'ADJUSTMENT_IN',
    notes,
    created_by: req.user.id,
  });

  return ApiResponse.success(res, 'Product inventory stock updated successfully', updatedStock);
});

/**
 * GET /api/v1/inventory/:product_id/suppliers — Get supplier-wise available stock (FIFO ordered)
 */
const getProductSuppliersStock = asyncHandler(async (req, res) => {
  const productId = parseInt(req.params.product_id, 10);
  if (isNaN(productId) || productId <= 0) {
    return ApiResponse.badRequest(res, 'Invalid product ID format');
  }

  const suppliersStock = await Inventory.getProductSupplierStock(productId);
  return ApiResponse.success(res, 'Product supplier-wise stock retrieved successfully', suppliersStock);
});

module.exports = {
  listInventory,
  updateInventory,
  getInventoryByProductId,
  updateInventoryByProductId,
  getProductSuppliersStock,
};

