const XLSX = require('xlsx');
const asyncHandler = require('../helpers/asyncHandler');
const ApiResponse = require('../helpers/apiResponse');
const ApiError = require('../helpers/apiError');
const Product = require('../models/Product');
const ProductSegment = require('../models/ProductSegment');
const Unit = require('../models/Unit');
const { SEGMENTS, UOM_UNITS, STATUS } = require('../constants/appConstants');

/**
 * GET /api/v1/products — List products with pagination, search, filters
 */
const listProducts = asyncHandler(async (req, res) => {
  const result = await Product.getProducts(req.query);
  return ApiResponse.success(res, 'Products retrieved successfully', result.items, 200, result.pagination);
});

/**
 * POST /api/v1/products — Create a new product
 */
const createProduct = asyncHandler(async (req, res) => {
  const product = await Product.createProduct(req.body);
  return ApiResponse.created(res, 'Product created successfully', product);
});

/**
 * GET /api/v1/products/dropdown — Unpaginated products dropdown list
 */
const productsDropdown = asyncHandler(async (req, res) => {
  const search = req.query.search || '';
  const limit = req.query.limit || 50;

  const products = await Product.getProductsDropdown({ search, limit });
  return ApiResponse.success(res, 'Products dropdown retrieved successfully', products);
});

/**
 * GET /api/v1/products/enums — Get all ENUM dropdown options
 */
const getProductEnums = asyncHandler(async (req, res) => {
  return ApiResponse.success(res, 'Product ENUM dropdown options retrieved successfully', {
    segments: SEGMENTS,
    uoms: UOM_UNITS,
    statuses: [STATUS.ACTIVE, STATUS.INACTIVE],
  });
});

/**
 * GET /api/v1/products/enums/segments — Get Segment dropdown list from product_segments table
 */
const getSegmentEnums = asyncHandler(async (req, res) => {
  const segments = await ProductSegment.getSegments({ status: 'ACTIVE' });
  return ApiResponse.success(res, 'Product segment options retrieved successfully', segments);
});

/**
 * GET /api/v1/products/enums/uoms — Get Units dropdown list from database
 */
const getUomEnums = asyncHandler(async (req, res) => {
  const units = await Unit.getAll({ limit: 100 });
  return ApiResponse.success(res, 'Units retrieved successfully', units);
});

/**
 * POST /api/v1/products/import — Import products from Excel/CSV file upload
 */
const importProductsFile = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw ApiError.badRequest('Please upload an Excel (.xlsx, .xls) or CSV (.csv) file in the "file" field');
  }

  const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw ApiError.badRequest('Uploaded sheet contains no readable worksheets');
  }

  const sheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: null });

  if (!rawRows || rawRows.length === 0) {
    throw ApiError.badRequest('Uploaded sheet contains no data rows');
  }

  // Strip BOM and invisible Unicode chars from Excel column headers
  const cleanedRows = rawRows.map((row) => {
    const cleanRow = {};
    for (const [key, value] of Object.entries(row)) {
      const cleanKey = key.replace(/[\uFEFF\u200B\u00A0]/g, '').trim();
      cleanRow[cleanKey] = value;
    }
    return cleanRow;
  });

  const detectedHeaders = cleanedRows.length > 0 ? Object.keys(cleanedRows[0]) : [];
  const result = await Product.importProductsBulk(cleanedRows);

  return ApiResponse.success(
    res,
    `Products import completed: ${result.inserted} inserted, ${result.failed} failed out of ${result.totalProcessed} total rows`,
    { ...result, detectedHeaders }
  );
});

/**
 * POST /api/v1/products/import-bulk — Import products from JSON array
 */
const importProductsBulk = asyncHandler(async (req, res) => {
  const body = req.body;
  const rawRows = Array.isArray(body) ? body : body?.products;

  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    throw ApiError.badRequest(
      'Payload must be a JSON array of product objects or contain a "products" array'
    );
  }

  const result = await Product.importProductsBulk(rawRows);
  return ApiResponse.success(
    res,
    `Products bulk import completed: ${result.inserted} inserted, ${result.failed} failed out of ${result.totalProcessed} total rows`,
    result
  );
});

/**
 * GET /api/v1/products/:id — Get product by ID
 */
const getProductById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const product = await Product.findProductById(id);
  if (!product) {
    throw ApiError.notFound('Product not found');
  }

  return ApiResponse.success(res, 'Product details retrieved successfully', product);
});

/**
 * PUT /api/v1/products/:id — Update product details
 */
const updateProduct = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const updatedProduct = await Product.updateProduct(id, req.body);
  if (!updatedProduct) {
    throw ApiError.notFound('Product not found');
  }

  return ApiResponse.success(res, 'Product details updated successfully', updatedProduct);
});

/**
 * DELETE /api/v1/products/:id — Delete product
 */
const deleteProduct = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const deleted = await Product.deleteProduct(id);
  if (!deleted) {
    throw ApiError.notFound('Product not found');
  }

  return ApiResponse.success(res, 'Product deleted successfully');
});

/**
 * PATCH /api/v1/products/:id/status — Update product status
 */
const updateProductStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  const product = await Product.findProductById(id);
  if (!product) {
    throw ApiError.notFound('Product not found');
  }

  const updatedProduct = await Product.updateProductStatus(id, status);
  return ApiResponse.success(res, `Product status updated to '${status}' successfully`, updatedProduct);
});

module.exports = {
  listProducts,
  createProduct,
  productsDropdown,
  getProductEnums,
  getSegmentEnums,
  getUomEnums,
  importProductsFile,
  importProductsBulk,
  getProductById,
  updateProduct,
  deleteProduct,
  updateProductStatus,
};

