const { pool } = require('../config/db');

class Customer {
  /**
   * Find a customer by ID
   * @param {number|string} id 
   * @returns {Promise<object|null>}
   */
  static async findCustomerById(id) {
    const [rows] = await pool.execute(
      `SELECT id, name, father_name, phone, address, status, created_at, updated_at 
       FROM customers 
       WHERE id = ?`,
      [id]
    );
    return rows[0] || null;
  }

  /**
   * Create a new customer record
   * @param {object} customerData
   * @param {string} customerData.name
   * @param {string} [customerData.phone]
   * @param {string} [customerData.address]
   * @param {string} [customerData.status]
   * @returns {Promise<object>}
   */
  static async createCustomer({ name, father_name = null, phone = null, address = null, status = 'ACTIVE' }) {
    const query = `
      INSERT INTO customers (name, father_name, phone, address, status)
      VALUES (?, ?, ?, ?, ?)
    `;

    const [result] = await pool.execute(query, [
      name.trim(),
      father_name && String(father_name).trim() ? String(father_name).trim() : null,
      phone && String(phone).trim() ? String(phone).trim() : null,
      address && String(address).trim() ? String(address).trim() : null,
      status || 'ACTIVE',
    ]);

    return this.findCustomerById(result.insertId);
  }

  /**
   * Update customer details
   * @param {number|string} id 
   * @param {object} data 
   * @returns {Promise<object|null>}
   */
  static async updateCustomer(id, data) {
    const existing = await this.findCustomerById(id);
    if (!existing) return null;

    const updatedData = {
      name: data.name !== undefined ? data.name.trim() : existing.name,
      father_name: data.father_name !== undefined ? (data.father_name && String(data.father_name).trim() ? String(data.father_name).trim() : null) : existing.father_name,
      phone: data.phone !== undefined ? (data.phone && String(data.phone).trim() ? String(data.phone).trim() : null) : existing.phone,
      address: data.address !== undefined ? (data.address && String(data.address).trim() ? String(data.address).trim() : null) : existing.address,
      status: data.status !== undefined ? data.status : existing.status,
    };

    const query = `
      UPDATE customers 
      SET name = ?, father_name = ?, phone = ?, address = ?, status = ?
      WHERE id = ?
    `;

    await pool.execute(query, [
      updatedData.name,
      updatedData.father_name,
      updatedData.phone,
      updatedData.address,
      updatedData.status,
      id,
    ]);

    return this.findCustomerById(id);
  }

  /**
   * Update customer status (ACTIVE | INACTIVE)
   * @param {number|string} id 
   * @param {string} status 
   * @returns {Promise<object|null>}
   */
  static async updateCustomerStatus(id, status) {
    const query = `UPDATE customers SET status = ? WHERE id = ?`;
    const [result] = await pool.execute(query, [status, id]);
    if (result.affectedRows === 0) return null;
    return this.findCustomerById(id);
  }

  /**
   * Get customers list with pagination, search (name, phone, address), and status filter
   * @param {object} params
   * @param {number|string} [params.page=1]
   * @param {number|string} [params.limit=10]
   * @param {string} [params.search='']
   * @param {string} [params.status='']
   * @returns {Promise<{ items: Array, pagination: object }>}
   */
  static async getCustomers({ page = 1, limit = 10, search = '', status = '' }) {
    const { paginateQuery } = require('../helpers/paginationHelper');

    const conditions = [];
    const params = [];

    if (search && search.trim() !== '') {
      const searchTerm = `%${search.trim()}%`;
      conditions.push(`(name LIKE ? OR father_name LIKE ? OR phone LIKE ? OR address LIKE ?)`);
      params.push(searchTerm, searchTerm, searchTerm, searchTerm);
    }

    if (status && status.trim() !== '') {
      conditions.push(`status = ?`);
      params.push(status.trim().toUpperCase());
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countQuery = `SELECT COUNT(*) AS total FROM customers ${whereClause}`;
    const selectQuery = `SELECT id, name, father_name, phone, address, status, created_at, updated_at FROM customers ${whereClause} ORDER BY id DESC`;

    return paginateQuery({
      pool,
      countQuery,
      selectQuery,
      params,
      page,
      limit,
    });
  }
}

module.exports = Customer;
