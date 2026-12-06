const { PAGINATION } = require('../constants/appConstants');

/**
 * Extracts and sanitizes page, limit, and offset parameters
 */
const getPaginationParams = (query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || PAGINATION.DEFAULT_PAGE);
  const limit = Math.min(
    PAGINATION.MAX_LIMIT,
    Math.max(1, parseInt(query.limit, 10) || PAGINATION.DEFAULT_LIMIT)
  );
  const offset = (page - 1) * limit;

  return { page, limit, offset };
};

/**
 * Formats minimal pagination response metadata with totalRecords
 */
const formatPaginationMeta = (totalItems) => {
  return {
    totalRecords: parseInt(totalItems, 10) || 0,
  };
};

/**
 * Executes count & select SQL queries with pagination parameters
 */
const paginateQuery = async ({ pool, countQuery, selectQuery, params = [], page = 1, limit = 10 }) => {
  const { page: pageNum, limit: limitNum, offset } = getPaginationParams({ page, limit });

  // 1. Fetch total count
  const [countRows] = await pool.execute(countQuery, params);
  const totalItems = countRows[0] ? countRows[0].total || countRows[0].count || 0 : 0;

  // 2. Fetch paginated record items
  const finalSelectQuery = `${selectQuery} LIMIT ${limitNum} OFFSET ${offset}`;
  const [items] = await pool.execute(finalSelectQuery, params);

  // 3. Build pagination metadata
  const pagination = formatPaginationMeta(totalItems, pageNum, limitNum);

  return { items, pagination };
};

module.exports = {
  getPaginationParams,
  formatPaginationMeta,
  paginateQuery,
};
