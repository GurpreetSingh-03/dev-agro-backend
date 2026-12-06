const asyncHandler = require('../helpers/asyncHandler');
const ApiResponse = require('../helpers/apiResponse');
const ApiError = require('../helpers/apiError');
const Purchase = require('../models/Purchase');

/**
 * GET /api/v1/purchases — List purchase orders with pagination & filters
 */
const listPurchases = asyncHandler(async (req, res) => {
  const result = await Purchase.getPurchases(req.query);
  return ApiResponse.success(res, 'Purchases retrieved successfully', result.items, 200, result.pagination);
});

/**
 * POST /api/v1/purchases — Create a new purchase order
 */
const createPurchase = asyncHandler(async (req, res) => {
  const payload = {
    ...req.body,
    created_by: req.user.id,
  };

  const purchase = await Purchase.createPurchase(payload);
  return ApiResponse.created(res, 'Purchase order created successfully', purchase);
});

/**
 * GET /api/v1/purchases/:id — Get purchase order details by ID
 */
const getPurchaseById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const purchase = await Purchase.findPurchaseById(id);
  if (!purchase) {
    throw ApiError.notFound('Purchase order not found');
  }

  return ApiResponse.success(res, 'Purchase order details retrieved successfully', purchase);
});

/**
 * PATCH /api/v1/purchases/:id/deliver — Mark purchase order as DELIVERED
 */
const deliverPurchase = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const updatedPurchase = await Purchase.markAsDelivered(id, req.user.id);
  return ApiResponse.success(
    res,
    `Purchase order #${id} has been marked as DELIVERED and stock moved to inventory successfully`,
    updatedPurchase
  );
});

/**
 * PATCH /api/v1/purchases/:id/status — Update purchase order status
 */
const updatePurchaseStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (status === 'DELIVERED') {
    const updatedPurchase = await Purchase.markAsDelivered(id, req.user.id);
    return ApiResponse.success(
      res,
      `Purchase order #${id} has been marked as DELIVERED and stock moved to inventory successfully`,
      updatedPurchase
    );
  }

  throw ApiError.badRequest('Cannot revert a purchase order status to PENDING once created.');
});

module.exports = {
  listPurchases,
  createPurchase,
  getPurchaseById,
  deliverPurchase,
  updatePurchaseStatus,
};

