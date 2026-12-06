const { pool } = require('../config/db');

class Inventory {
  /**
   * Get inventory stock list for all active products with pagination, search, and segment filtering
   */
  static async getInventory({ page = 1, limit = 10, search = '', segment = '', low_stock = false }) {
    const { paginateQuery } = require('../helpers/paginationHelper');

    const conditions = [`p.status = 'ACTIVE'`];
    const params = [];

    if (search && String(search).trim() !== '') {
      const searchTerm = `%${String(search).trim()}%`;
      conditions.push(`(p.product_name LIKE ? OR p.sku LIKE ? OR p.molecule LIKE ? OR ps.name LIKE ?)`);
      params.push(searchTerm, searchTerm, searchTerm, searchTerm);
    }

    if (segment && String(segment).trim() !== '') {
      if (!isNaN(segment) && Number.isInteger(Number(segment))) {
        conditions.push(`p.segment_id = ?`);
        params.push(parseInt(segment, 10));
      } else {
        conditions.push(`(ps.name = ? OR p.segment = ?)`);
        params.push(String(segment).trim(), String(segment).trim());
      }
    }

    if (low_stock) {
      conditions.push(`COALESCE(i.quantity, 0) <= 0`);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const countQuery = `
      SELECT COUNT(*) AS total 
      FROM products p 
      LEFT JOIN inventory i ON p.id = i.product_id 
      LEFT JOIN product_segments ps ON p.segment_id = ps.id 
      ${whereClause}
    `;

    const selectQuery = `
      SELECT 
        p.id AS product_id,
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
        COALESCE(i.quantity, 0.000) AS current_stock,
        i.updated_at AS last_updated_at
      FROM products p
      LEFT JOIN inventory i ON p.id = i.product_id
      LEFT JOIN product_segments ps ON p.segment_id = ps.id
      LEFT JOIN units u ON p.uom = u.id
      ${whereClause}
      ORDER BY p.product_name ASC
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
   * Get single product inventory details along with recent movement history
   */
  static async getInventoryByProductId(product_id) {
    const query = `
      SELECT 
        p.id AS product_id,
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
        COALESCE(i.quantity, 0.000) AS current_stock,
        i.updated_at AS last_updated_at
      FROM products p
      LEFT JOIN inventory i ON p.id = i.product_id
      LEFT JOIN product_segments ps ON p.segment_id = ps.id
      LEFT JOIN units u ON p.uom = u.id
      WHERE p.id = ?
      LIMIT 1
    `;

    const [rows] = await pool.execute(query, [product_id]);
    if (rows.length === 0) return null;

    const inventoryItem = rows[0];

    // Fetch last 10 movement logs
    const movementsQuery = `
      SELECT im.*, u.name AS created_by_name
      FROM inventory_movements im
      LEFT JOIN users u ON im.created_by = u.id
      WHERE im.product_id = ?
      ORDER BY im.id DESC
      LIMIT 10
    `;
    const [movements] = await pool.execute(movementsQuery, [product_id]);
    inventoryItem.recent_movements = movements;

    return inventoryItem;
  }

  /**
   * Update/Adjust inventory stock level for a product and log the movement
   */
  static async updateStock({
    product_id,
    quantity,
    movement_type = 'ADJUSTMENT_IN',
    notes = null,
    created_by = null,
  }) {
    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      // 1. Verify product exists
      const [prods] = await connection.execute('SELECT id FROM products WHERE id = ? LIMIT 1', [product_id]);
      if (prods.length === 0) {
        throw new Error(`Product with ID ${product_id} does not exist`);
      }

      const targetQty = parseFloat(quantity) || 0.0;
      const type = String(movement_type).toUpperCase();

      // Get current stock
      const [invRows] = await connection.execute(
        'SELECT quantity FROM inventory WHERE product_id = ? LIMIT 1',
        [product_id]
      );

      let currentQty = invRows.length > 0 ? parseFloat(invRows[0].quantity) : 0.0;
      let newQty = targetQty;
      let qtyMoved = Math.abs(targetQty - currentQty);

      // 2. Insert or update inventory row
      await connection.execute(
        `INSERT INTO inventory (product_id, quantity) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE quantity = VALUES(quantity)`,
        [product_id, newQty]
      );

      // 3. Log movement record
      await connection.execute(
        `INSERT INTO inventory_movements (
          product_id, movement_type, quantity, reference_type, reference_id, notes, created_by
        ) VALUES (?, ?, ?, 'MANUAL_ADJUSTMENT', NULL, ?, ?)`,
        [
          product_id,
          type,
          qtyMoved,
          notes ? String(notes).trim() : 'Manual stock adjustment',
          created_by || null,
        ]
      );

      await connection.commit();
      connection.release();

      return this.getInventoryByProductId(product_id);
    } catch (error) {
      await connection.rollback();
      connection.release();
      throw error;
    }
  }
}

module.exports = Inventory;
