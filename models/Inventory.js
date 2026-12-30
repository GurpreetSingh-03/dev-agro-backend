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
        p.uom AS uom_id,
        u.name AS uom_name,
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
        p.uom AS uom_id,
        u.name AS uom_name,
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

    // Fetch supplier-wise available stock (ordered FIFO by oldest received batch)
    inventoryItem.supplier_stock = await this.getProductSupplierStock(product_id);

    // Fetch last 10 movement logs
    const movementsQuery = `
      SELECT im.*, s.name AS supplier_name, u.name AS created_by_name
      FROM inventory_movements im
      LEFT JOIN suppliers s ON im.supplier_id = s.id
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
   * Get available stock grouped by supplier for a product (ordered FIFO: oldest batch first)
   */
  static async getProductSupplierStock(productId) {
    const [rows] = await pool.execute(
      `SELECT
         ib.supplier_id,
         COALESCE(s.name, 'Unassigned / Opening Stock') AS supplier_name,
         s.phone AS supplier_phone,
         ROUND(SUM(ib.remaining_quantity), 3) AS available_quantity,
         MIN(ib.received_at) AS oldest_received_at,
         MAX(ib.received_at) AS latest_received_at,
         COUNT(*) AS active_batches_count
       FROM inventory_batches ib
       LEFT JOIN suppliers s ON ib.supplier_id = s.id
       WHERE ib.product_id = ? AND ib.remaining_quantity > 0
       GROUP BY ib.supplier_id, s.name, s.phone
       ORDER BY oldest_received_at ASC`,
      [productId]
    );

    return rows.map((r) => ({
      supplier_id: r.supplier_id,
      supplier_name: r.supplier_name,
      supplier_phone: r.supplier_phone || null,
      available_quantity: Number(Number(r.available_quantity || 0).toFixed(3)),
      oldest_received_at: r.oldest_received_at,
      latest_received_at: r.latest_received_at,
      active_batches_count: Number(r.active_batches_count || 0),
    }));
  }

  /**
   * Update/Adjust inventory stock level for a product and log the movement
   */
  static async updateStock({
    product_id,
    supplier_id = null,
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
        'SELECT quantity FROM inventory WHERE product_id = ? FOR UPDATE',
        [product_id]
      );

      let currentQty = invRows.length > 0 ? parseFloat(invRows[0].quantity) : 0.0;
      let newQty = targetQty;
      let delta = newQty - currentQty;
      let qtyMoved = Math.abs(delta);
      let batchId = null;

      // 2. Insert or update inventory row
      await connection.execute(
        `INSERT INTO inventory (product_id, quantity) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE quantity = VALUES(quantity)`,
        [product_id, newQty]
      );

      // 3. Keep inventory_batches in sync with manual adjustments
      if (delta > 0) {
        const [bRes] = await connection.execute(
          `INSERT INTO inventory_batches (
            product_id, supplier_id, purchase_id, initial_quantity, remaining_quantity, received_at
          ) VALUES (?, ?, NULL, ?, ?, NOW())`,
          [product_id, supplier_id || null, delta, delta]
        );
        batchId = bRes.insertId;
      } else if (delta < 0) {
        let toDeduct = Math.abs(delta);
        const batchWhere = supplier_id
          ? `product_id = ? AND supplier_id = ? AND remaining_quantity > 0`
          : `product_id = ? AND remaining_quantity > 0`;
        const batchParams = supplier_id ? [product_id, supplier_id] : [product_id];
        const [batches] = await connection.execute(
          `SELECT id, remaining_quantity FROM inventory_batches WHERE ${batchWhere} ORDER BY received_at ASC, id ASC FOR UPDATE`,
          batchParams
        );
        for (const b of batches) {
          if (toDeduct <= 0) break;
          const avail = parseFloat(b.remaining_quantity);
          const take = Math.min(avail, toDeduct);
          await connection.execute(
            `UPDATE inventory_batches SET remaining_quantity = remaining_quantity - ? WHERE id = ?`,
            [take, b.id]
          );
          toDeduct = Math.round((toDeduct - take) * 1000) / 1000;
        }
      }

      // 4. Log movement record
      await connection.execute(
        `INSERT INTO inventory_movements (
          product_id, supplier_id, batch_id, movement_type, quantity, reference_type, reference_id, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, 'MANUAL_ADJUSTMENT', NULL, ?, ?)`,
        [
          product_id,
          supplier_id || null,
          batchId,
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
