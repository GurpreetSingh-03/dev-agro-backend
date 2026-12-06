const { pool } = require('../config/db');

class SupplierProduct {
  /**
   * Find single supplier product mapping by ID
   */
  static async findById(id) {
    const query = `
      SELECT 
        sp.id,
        sp.supplier_id,
        s.name AS supplier_name,
        sp.product_id,
        p.product_name,
        p.sku,
        p.molecule,
        p.segment_id,
        ps.name AS segment_name,
        p.per,
        p.uom AS uom_id,
        u.name AS uom_name,
        p.qty_per_case,
        p.super_cash_net_price,
        p.credit_net_price,
        sp.created_at,
        sp.updated_at
      FROM supplier_products sp
      INNER JOIN suppliers s ON sp.supplier_id = s.id
      INNER JOIN products p ON sp.product_id = p.id
      LEFT JOIN product_segments ps ON p.segment_id = ps.id
      LEFT JOIN units u ON p.uom = u.id
      WHERE sp.id = ?
      LIMIT 1
    `;
    const [rows] = await pool.execute(query, [id]);
    return rows[0] || null;
  }

  /**
   * Check if mapping exists by supplier_id and product_id
   */
  static async findBySupplierAndProduct(supplier_id, product_id) {
    const query = `
      SELECT id, supplier_id, product_id, created_at 
      FROM supplier_products 
      WHERE supplier_id = ? AND product_id = ? 
      LIMIT 1
    `;
    const [rows] = await pool.execute(query, [supplier_id, product_id]);
    return rows[0] || null;
  }

  /**
   * Link a product to a supplier (Create mapping)
   */
  static async create({ supplier_id, product_id }) {
    const existing = await this.findBySupplierAndProduct(supplier_id, product_id);
    if (existing) {
      return this.findById(existing.id);
    }

    const query = `INSERT INTO supplier_products (supplier_id, product_id) VALUES (?, ?)`;
    const [result] = await pool.execute(query, [supplier_id, product_id]);
    return this.findById(result.insertId);
  }

  /**
   * Get supplier products mapping list with pagination, search & filtering by supplier_id
   */
  static async getSupplierProducts({ page = 1, limit = 10, supplier_id = null, search = '' }) {
    const { paginateQuery } = require('../helpers/paginationHelper');

    const conditions = [];
    const params = [];

    if (supplier_id && !isNaN(supplier_id)) {
      conditions.push(`sp.supplier_id = ?`);
      params.push(parseInt(supplier_id, 10));
    }

    if (search && search.trim() !== '') {
      const searchTerm = `%${search.trim()}%`;
      conditions.push(`(p.product_name LIKE ? OR p.sku LIKE ? OR p.molecule LIKE ? OR s.name LIKE ? OR ps.name LIKE ?)`);
      params.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countQuery = `
      SELECT COUNT(*) AS total 
      FROM supplier_products sp 
      INNER JOIN suppliers s ON sp.supplier_id = s.id 
      INNER JOIN products p ON sp.product_id = p.id 
      LEFT JOIN product_segments ps ON p.segment_id = ps.id 
      ${whereClause}
    `;

    const selectQuery = `
      SELECT 
        sp.id,
        sp.supplier_id,
        s.name AS supplier_name,
        sp.product_id,
        p.product_name,
        p.sku,
        p.molecule,
        p.segment_id,
        ps.name AS segment_name,
        p.per,
        p.uom AS uom_id,
        u.name AS uom_name,
        p.qty_per_case,
        p.super_cash_net_price,
        p.credit_net_price,
        sp.created_at,
        sp.updated_at
      FROM supplier_products sp
      INNER JOIN suppliers s ON sp.supplier_id = s.id
      INNER JOIN products p ON sp.product_id = p.id
      LEFT JOIN product_segments ps ON p.segment_id = ps.id
      LEFT JOIN units u ON p.uom = u.id
      ${whereClause}
      ORDER BY sp.id DESC
    `;

    return paginateQuery({
      pool,
      countQuery,
      selectQuery,
      params,
      page,
      limit,
    });
  }

  /**
   * Get active supplier products dropdown options (no pagination, default limit 20, optional supplier_id & search filter)
   */
  static async getSupplierProductsDropdown({ supplier_id = null, search = '', limit = 20 }) {
    const cleanLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const conditions = [];
    const params = [];

    if (supplier_id && !isNaN(supplier_id)) {
      conditions.push(`sp.supplier_id = ?`);
      params.push(parseInt(supplier_id, 10));
    }

    if (search && String(search).trim() !== '') {
      const searchTerm = `%${String(search).trim()}%`;
      conditions.push(`(p.product_name LIKE ? OR p.sku LIKE ? OR p.molecule LIKE ?)`);
      params.push(searchTerm, searchTerm, searchTerm);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const query = `
      SELECT 
        sp.id AS mapping_id,
        sp.supplier_id,
        s.name AS supplier_name,
        p.id AS product_id,
        p.product_name,
        p.sku,
        p.molecule,
        p.uom AS uom_id,
        u.name AS uom_name,
        p.per,
        p.qty_per_case,
        p.super_cash_net_price,
        p.credit_net_price,
        ps.name AS segment_name
      FROM supplier_products sp
      INNER JOIN suppliers s ON sp.supplier_id = s.id
      INNER JOIN products p ON sp.product_id = p.id
      LEFT JOIN product_segments ps ON p.segment_id = ps.id
      LEFT JOIN units u ON p.uom = u.id
      ${whereClause}
      ORDER BY p.product_name ASC
      LIMIT ${cleanLimit}
    `;

    const [rows] = await pool.execute(query, params);
    return rows;
  }

  /**
   * Delete supplier product mapping by ID
   */
  static async delete(id) {
    const [result] = await pool.execute(`DELETE FROM supplier_products WHERE id = ?`, [id]);
    return result.affectedRows > 0;
  }
}

module.exports = SupplierProduct;
