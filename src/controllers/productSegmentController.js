const asyncHandler = require('../helpers/asyncHandler');
const ApiResponse = require('../helpers/apiResponse');
const ApiError = require('../helpers/apiError');
const ProductSegment = require('../models/ProductSegment');

/**
 * GET /api/v1/product-segments — List all product segments
 */
const listSegments = asyncHandler(async (req, res) => {
  const search = req.query.search || '';
  const status = req.query.status || '';

  const segments = await ProductSegment.getSegments({ search, status });
  return ApiResponse.success(res, 'Product segments retrieved successfully', segments);
});

/**
 * POST /api/v1/product-segments — Create a new product segment
 */
const createSegment = asyncHandler(async (req, res) => {
  const { name } = req.body;
  const existing = await ProductSegment.findSegmentByName(name);
  if (existing) {
    throw ApiError.conflict('A product segment with this name already exists.');
  }

  const segment = await ProductSegment.createSegment(req.body);
  return ApiResponse.created(res, 'Product segment created successfully', segment);
});

/**
 * GET /api/v1/product-segments/:id — Get product segment by ID
 */
const getSegmentById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const segment = await ProductSegment.findSegmentById(id);
  if (!segment) {
    throw ApiError.notFound('Product segment not found');
  }

  return ApiResponse.success(res, 'Product segment retrieved successfully', segment);
});

/**
 * PUT /api/v1/product-segments/:id — Update product segment
 */
const updateSegment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name } = req.body;

  if (name) {
    const existing = await ProductSegment.findSegmentByName(name);
    if (existing && existing.id !== parseInt(id, 10)) {
      throw ApiError.conflict('Another product segment with this name already exists.');
    }
  }

  const updatedSegment = await ProductSegment.updateSegment(id, req.body);
  if (!updatedSegment) {
    throw ApiError.notFound('Product segment not found');
  }

  return ApiResponse.success(res, 'Product segment updated successfully', updatedSegment);
});

module.exports = {
  listSegments,
  createSegment,
  getSegmentById,
  updateSegment,
};

