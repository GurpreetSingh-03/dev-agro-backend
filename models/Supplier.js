const { pool } = require('../config/db');

class Supplier {
  /**
   * Find a supplier by ID
   * @param {number|string} id 
   * @returns {Promise<object|null>}
   */
  static async findSupplierById(id) {
    const [rows] = await pool.execute(
      `SELECT id, name, phone, address, status, created_at, updated_at 
       FROM suppliers 
       WHERE id = ?`,
      [id]
    );
    return rows[0] || null;
  }

  /**
   * Create a new supplier record
   * @param {object} supplierData
   * @param {string} supplierData.name
   * @param {string} [supplierData.phone]
   * @param {string} [supplierData.address]
   * @param {string} [supplierData.status]
   * @returns {Promise<object>}
   */
  static async createSupplier({ name, phone = null, address = null, status = 'ACTIVE' }) {
    const query = `
      INSERT INTO suppliers (name, phone, address, status)
      VALUES (?, ?, ?, ?)
    `;

    const [result] = await pool.execute(query, [
      name.trim(),
      phone && String(phone).trim() ? String(phone).trim() : null,
      address && String(address).trim() ? String(address).trim() : null,
      status || 'ACTIVE',
    ]);

    return this.findSupplierById(result.insertId);
  }

  /**
   * Update supplier details
   * @param {number|string} id 
   * @param {object} data 
   * @returns {Promise<object|null>}
   */
  static async updateSupplier(id, data) {
    const existing = await this.findSupplierById(id);
    if (!existing) return null;

    const updatedData = {
      name: data.name !== undefined ? data.name.trim() : existing.name,
      phone: data.phone !== undefined ? (data.phone && String(data.phone).trim() ? String(data.phone).trim() : null) : existing.phone,
      address: data.address !== undefined ? (data.address && String(data.address).trim() ? String(data.address).trim() : null) : existing.address,
      status: data.status !== undefined ? data.status : existing.status,
    };

    const query = `
      UPDATE suppliers 
      SET name = ?, phone = ?, address = ?, status = ?
      WHERE id = ?
    `;

    await pool.execute(query, [
      updatedData.name,
      updatedData.phone,
      updatedData.address,
      updatedData.status,
      id,
    ]);

    return this.findSupplierById(id);
  }

  /**
   * Update supplier status (ACTIVE | INACTIVE)
   * @param {number|string} id 
   * @param {string} status 
   * @returns {Promise<object|null>}
   */
  static async updateSupplierStatus(id, status) {
    const query = `UPDATE suppliers SET status = ? WHERE id = ?`;
    const [result] = await pool.execute(query, [status, id]);
    if (result.affectedRows === 0) return null;
    return this.findSupplierById(id);
  }

  /**
   * Get suppliers list with pagination, search (name, phone, address), and status filter
   * @param {object} params
   * @param {number|string} [params.page=1]
   * @param {number|string} [params.limit=10]
   * @param {string} [params.search='']
   * @param {string} [params.status='']
   * @returns {Promise<{ items: Array, pagination: object }>}
   */
  static async getSuppliers({ page = 1, limit = 10, search = '', status = '' }) {
    const { paginateQuery } = require('../helpers/paginationHelper');

    const conditions = [];
    const params = [];

    if (search && search.trim() !== '') {
      const searchTerm = `%${search.trim()}%`;
      conditions.push(`(name LIKE ? OR phone LIKE ? OR address LIKE ?)`);
      params.push(searchTerm, searchTerm, searchTerm);
    }

    if (status && status.trim() !== '') {
      conditions.push(`status = ?`);
      params.push(status.trim().toUpperCase());
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countQuery = `SELECT COUNT(*) AS total FROM suppliers ${whereClause}`;
    const selectQuery = `SELECT id, name, phone, address, status, created_at, updated_at FROM suppliers ${whereClause} ORDER BY id DESC`;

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
   * Get active suppliers dropdown options (no pagination, default 20 limit, search filter)
   * @param {object} options
   * @param {string} [options.search='']
   * @param {number|string} [options.limit=20]
   * @returns {Promise<Array>}
   */
  static async getSuppliersDropdown({ search = '', limit = 20 }) {
    const cleanLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const conditions = [`status = 'ACTIVE'`];
    const params = [];

    if (search && String(search).trim() !== '') {
      const searchTerm = `%${String(search).trim()}%`;
      conditions.push(`(name LIKE ? OR phone LIKE ?)`);
      params.push(searchTerm, searchTerm);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const query = `SELECT id, name, phone, address FROM suppliers ${whereClause} ORDER BY name ASC LIMIT ${cleanLimit}`;

    const [rows] = await pool.execute(query, params);
    return rows;
  }
}

module.exports = Supplier;
