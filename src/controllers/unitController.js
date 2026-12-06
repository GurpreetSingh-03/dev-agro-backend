const asyncHandler = require('../helpers/asyncHandler');
const ApiResponse = require('../helpers/apiResponse');
const Unit = require('../models/Unit');

/**
 * GET /api/v1/units — Get all units (unpaginated/dropdown list, default limit 20, search filter)
 */
const listUnits = asyncHandler(async (req, res) => {
  const search = req.query.search || '';
  const limit = req.query.limit || 20;

  const units = await Unit.getAll({ search, limit });
  return ApiResponse.success(res, 'Units retrieved successfully', units);
});

/**
 * GET /api/v1/units/dropdown — Get active units dropdown options
 */
const unitsDropdown = asyncHandler(async (req, res) => {
  const search = req.query.search || '';
  const limit = req.query.limit || 20;

  const units = await Unit.getAll({ search, limit });
  return ApiResponse.success(res, 'Units dropdown retrieved successfully', units);
});

/**
 * POST /api/v1/units — Create a new unit
 */
const createUnit = asyncHandler(async (req, res) => {
  const { name } = req.body || {};
  if (!name || String(name).trim() === '') {
    return ApiResponse.badRequest(res, 'Unit name is required');
  }

  const existing = await Unit.findByName(name);
  if (existing) {
    return ApiResponse.conflict(res, 'Unit with this name already exists', existing);
  }

  const newUnit = await Unit.create(name);
  return ApiResponse.created(res, 'Unit created successfully', newUnit);
});

/**
 * GET /api/v1/units/:id — Get unit details by ID
 */
const getUnitById = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id) || id <= 0) {
    return ApiResponse.badRequest(res, 'Invalid unit ID format');
  }

  const unit = await Unit.findById(id);
  if (!unit) {
    return ApiResponse.notFound(res, 'Unit not found');
  }

  return ApiResponse.success(res, 'Unit details retrieved successfully', unit);
});

/**
 * PUT/PATCH /api/v1/units/:id — Edit/update unit by ID
 */
const updateUnit = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id) || id <= 0) {
    return ApiResponse.badRequest(res, 'Invalid unit ID format');
  }

  const existing = await Unit.findById(id);
  if (!existing) {
    return ApiResponse.notFound(res, 'Unit not found');
  }

  const { name, status } = req.body || {};

  if (name && String(name).trim() !== '') {
    const duplicate = await Unit.findByName(name);
    if (duplicate && duplicate.id !== id) {
      return ApiResponse.conflict(res, 'Another unit with this name already exists');
    }
  }

  const updatedUnit = await Unit.update(id, { name, status });
  return ApiResponse.success(res, 'Unit updated successfully', updatedUnit);
});

module.exports = {
  listUnits,
  unitsDropdown,
  createUnit,
  getUnitById,
  updateUnit,
};

