const { pool } = require('../config/db');
const ApiError = require('../helpers/apiError');

class Purchase {
  /**
   * Helper to generate a unique purchase order number if not provided
   */
  static async generatePurchaseNumber() {
    const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const purchaseNumber = `PO-${todayStr}-${randomSuffix}`;

    const [rows] = await pool.execute('SELECT id FROM purchases WHERE purchase_number = ?', [purchaseNumber]);
    if (rows.length > 0) {
      return this.generatePurchaseNumber(); // retry if collision
    }
    return purchaseNumber;
  }

  /**
   * Find single purchase order by ID with supplier and items details
   * @param {number|string} id 
   * @returns {Promise<object|null>}
   */
  static async findPurchaseById(id) {
    const query = `
      SELECT p.*, s.name AS supplier_name, s.phone AS supplier_phone, u.name AS created_by_name
      FROM purchases p
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      LEFT JOIN users u ON p.created_by = u.id
      WHERE p.id = ?
      LIMIT 1
    `;

    const [purchases] = await pool.execute(query, [id]);
    if (purchases.length === 0) return null;

    const purchase = purchases[0];

    // Fetch items with product details
    const itemsQuery = `
      SELECT pi.*, pr.product_name, pr.sku, pr.uom
      FROM purchase_items pi
      JOIN products pr ON pi.product_id = pr.id
      WHERE pi.purchase_id = ?
      ORDER BY pi.id ASC
    `;

    const [items] = await pool.execute(itemsQuery, [id]);
    purchase.items = items;

    return purchase;
  }

  /**
   * Internal helper: process inventory delivery & stock movements when a purchase is DELIVERED
   */
  static async processInventoryDelivery(connection, { purchaseId, supplierId = null, purchaseDate = null, items, createdBy, notes }) {
    const receivedAt = purchaseDate ? new Date(purchaseDate) : new Date();

    for (const item of items) {
      const { product_id, quantity } = item;

      // 1. Ensure product exists in inventory table
      await connection.execute(
        `INSERT IGNORE INTO inventory (product_id, quantity) VALUES (?, 0.000)`,
        [product_id]
      );

      // 2. Create supplier-wise FIFO batch lot
      const [batchRes] = await connection.execute(
        `INSERT INTO inventory_batches (
          product_id, supplier_id, purchase_id, initial_quantity, remaining_quantity, received_at
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        [product_id, supplierId || null, purchaseId, quantity, quantity, receivedAt]
      );

      // 3. Log stock movement in inventory_movements table
      await connection.execute(
        `INSERT INTO inventory_movements (
          product_id, supplier_id, batch_id, movement_type, quantity, reference_type, reference_id, notes, created_by
        ) VALUES (?, ?, ?, 'PURCHASE', ?, 'PURCHASE', ?, ?, ?)`,
        [
          product_id,
          supplierId || null,
          batchRes.insertId,
          quantity,
          purchaseId,
          notes ? `Purchase Delivery: ${notes}` : `Purchase Delivery for PO #${purchaseId}`,
          createdBy || null,
        ]
      );

      // 4. Increment stock quantity in inventory table
      await connection.execute(
        `UPDATE inventory SET quantity = quantity + ? WHERE product_id = ?`,
        [quantity, product_id]
      );
    }
  }

  /**
   * Create a new purchase order with items in a MySQL transaction
   */
  static async createPurchase({
    supplier_id = null,
    purchase_number = null,
    purchase_date = null,
    status = 'PENDING',
    notes = null,
    items = [],
    created_by = null,
  }) {
    if (!Array.isArray(items) || items.length === 0) {
      throw ApiError.badRequest('At least one purchase item is required.');
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      // 1. Validate supplier_id if provided
      if (supplier_id) {
        const [suppliers] = await connection.execute(
          'SELECT id FROM suppliers WHERE id = ? LIMIT 1',
          [supplier_id]
        );
        if (suppliers.length === 0) {
          throw ApiError.badRequest(`Supplier with ID ${supplier_id} does not exist.`);
        }
      }

      // 2. Validate all product_ids exist
      for (const item of items) {
        const [products] = await connection.execute(
          'SELECT id FROM products WHERE id = ? LIMIT 1',
          [item.product_id]
        );
        if (products.length === 0) {
          throw ApiError.badRequest(`Product with ID ${item.product_id} does not exist.`);
        }
      }

      // 3. Always auto-generate unique purchase_number on backend
      const finalPurchaseNumber = await this.generatePurchaseNumber();

      // 4. Calculate total_amount
      let calculatedTotal = 0;
      for (const item of items) {
        const qty = parseFloat(item.quantity) || 0;
        const price = parseFloat(item.unit_price) || 0;
        calculatedTotal += qty * price;
      }

      // 5. Insert into purchases table
      const insertPurchaseQuery = `
        INSERT INTO purchases (
          supplier_id, purchase_number, purchase_date, total_amount, status, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `;

      const pDate = purchase_date ? new Date(purchase_date) : new Date();

      const [pResult] = await connection.execute(insertPurchaseQuery, [
        supplier_id || null,
        finalPurchaseNumber,
        pDate,
        calculatedTotal,
        status || 'PENDING',
        notes ? String(notes).trim() : null,
        created_by || null,
      ]);

      const purchaseId = pResult.insertId;

      // 6. Insert items into purchase_items table and auto-link product to supplier
      const insertItemQuery = `
        INSERT INTO purchase_items (purchase_id, product_id, quantity, unit_price, gst_percentage)
        VALUES (?, ?, ?, ?, ?)
      `;

      for (const item of items) {
        await connection.execute(insertItemQuery, [
          purchaseId,
          item.product_id,
          parseFloat(item.quantity),
          parseFloat(item.unit_price),
          Number.isFinite(Number(item.gst_percentage)) ? Number(item.gst_percentage) : 0,
        ]);

        if (supplier_id) {
          await connection.execute(
            `INSERT IGNORE INTO supplier_products (supplier_id, product_id) VALUES (?, ?)`,
            [supplier_id, item.product_id]
          );
        }
      }

      // 7. If status is DELIVERED, update inventory stock & log movements
      if (status === 'DELIVERED') {
        await this.processInventoryDelivery(connection, {
          purchaseId,
          supplierId: supplier_id || null,
          purchaseDate: pDate,
          items,
          createdBy: created_by,
          notes,
        });
      }

      await connection.commit();
      connection.release();

      return this.findPurchaseById(purchaseId);
    } catch (error) {
      await connection.rollback();
      connection.release();
      throw error;
    }
  }

  /**
   * Get purchases list with pagination, multi-field search, and filtering
   * @param {object} params
   * @param {number|string} [params.page=1]
   * @param {number|string} [params.limit=10]
   * @param {string} [params.search='']
   * @param {string} [params.status='']
   * @param {number|string} [params.supplier_id='']
   * @param {string} [params.start_date='']
   * @param {string} [params.end_date='']
   * @returns {Promise<{ items: Array, pagination: object }>}
   */
  static async getPurchases({ page = 1, limit = 10, search = '', status = '', supplier_id = '', start_date = '', end_date = '' } = {}) {
    const { paginateQuery } = require('../helpers/paginationHelper');

    const conditions = [];
    const params = [];

    if (search && String(search).trim() !== '') {
      const searchTerm = `%${String(search).trim()}%`;
      conditions.push(`(p.purchase_number LIKE ? OR s.name LIKE ? OR p.notes LIKE ?)`);
      params.push(searchTerm, searchTerm, searchTerm);
    }

    if (status && String(status).trim() !== '') {
      conditions.push(`p.status = ?`);
      params.push(String(status).trim().toUpperCase());
    }

    if (supplier_id && !isNaN(supplier_id)) {
      conditions.push(`p.supplier_id = ?`);
      params.push(parseInt(supplier_id, 10));
    }

    if (start_date && String(start_date).trim() !== '') {
      conditions.push(`p.purchase_date >= ?`);
      params.push(new Date(start_date));
    }

    if (end_date && String(end_date).trim() !== '') {
      conditions.push(`p.purchase_date <= ?`);
      params.push(new Date(end_date));
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countQuery = `
      SELECT COUNT(*) AS total 
      FROM purchases p 
      LEFT JOIN suppliers s ON p.supplier_id = s.id 
      ${whereClause}
    `;

    const selectQuery = `
      SELECT p.*, s.name AS supplier_name, s.phone AS supplier_phone, u.name AS created_by_name,
             (SELECT COUNT(*) FROM purchase_items pi WHERE pi.purchase_id = p.id) AS total_items
      FROM purchases p
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      LEFT JOIN users u ON p.created_by = u.id
      ${whereClause}
      ORDER BY p.id DESC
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
   * Mark a pending purchase order as DELIVERED and shift items into inventory & stock movements
   * @param {number|string} id 
   * @param {number|string} [userId]
   * @returns {Promise<object>}
   */
  static async markAsDelivered(id, userId = null) {
    const purchase = await this.findPurchaseById(id);
    if (!purchase) {
      throw ApiError.notFound('Purchase order not found');
    }

    if (purchase.status === 'DELIVERED') {
      throw ApiError.badRequest('Purchase order is already marked as DELIVERED.');
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      // 1. Update purchase status to DELIVERED
      await connection.execute(
        `UPDATE purchases SET status = 'DELIVERED' WHERE id = ?`,
        [id]
      );

      // 2. Process stock movements and inventory increment for all items
      await this.processInventoryDelivery(connection, {
        purchaseId: id,
        supplierId: purchase.supplier_id || null,
        purchaseDate: purchase.purchase_date || new Date(),
        items: purchase.items,
        createdBy: userId || purchase.created_by,
        notes: purchase.notes,
      });

      await connection.commit();
      connection.release();

      return this.findPurchaseById(id);
    } catch (error) {
      await connection.rollback();
      connection.release();
      throw error;
    }
  }
}

module.exports = Purchase;


