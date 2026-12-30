const { pool } = require('../config/db');
const ApiError = require('../helpers/apiError');

const roundMoney = (val) => Math.round((Number(val) || 0) * 100) / 100;

class CustomerOrder {
  /**
   * Generate a unique sales order number (SO-YYYYMMDD-XXXX)
   */
  static async generateOrderNumber(connection = pool) {
    const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const orderNumber = `SO-${todayStr}-${randomSuffix}`;

    const [rows] = await connection.execute(
      'SELECT id FROM customer_orders WHERE order_number = ? LIMIT 1',
      [orderNumber]
    );
    if (rows.length > 0) {
      return this.generateOrderNumber(connection);
    }
    return orderNumber;
  }

  /**
   * Compute customer's billed, paid, and pending balance summary
   */
  static async getCustomerSummary(customerId, connection = pool) {
    const [billedRows] = await connection.execute(
      `SELECT COALESCE(SUM(total_amount), 0) AS total_billed,
              COUNT(*) AS total_orders
       FROM customer_orders
       WHERE customer_id = ? AND status != 'CANCELLED'`,
      [customerId]
    );

    const [paidRows] = await connection.execute(
      `SELECT COALESCE(SUM(CASE WHEN payment_type = 'PAYMENT' THEN amount ELSE 0 END), 0) AS total_paid,
              COALESCE(SUM(CASE WHEN payment_type = 'DISCOUNT' THEN amount ELSE 0 END), 0) AS total_discount,
              COUNT(CASE WHEN payment_type = 'PAYMENT' THEN 1 END) AS total_payments
       FROM customer_payments
       WHERE customer_id = ?`,
      [customerId]
    );

    const totalBilled = roundMoney(billedRows[0]?.total_billed);
    const totalPaid = roundMoney(paidRows[0]?.total_paid);
    const totalDiscount = roundMoney(paidRows[0]?.total_discount);
    const pendingBalance = roundMoney(totalBilled - totalPaid - totalDiscount);

    return {
      total_billed: totalBilled.toFixed(2),
      total_paid: totalPaid.toFixed(2),
      total_discount: totalDiscount.toFixed(2),
      pending_balance: pendingBalance.toFixed(2),
      advance_credit: pendingBalance < 0 ? Math.abs(pendingBalance).toFixed(2) : '0.00',
      total_orders: Number(billedRows[0]?.total_orders || 0),
      total_payments: Number(paidRows[0]?.total_payments || 0),
    };
  }

  /**
   * Reconcile paid_amount and payment_status across all orders of a customer.
   * Payments tagged with an order_id apply to that order first; untagged payments
   * (and any surplus from tagged orders) settle remaining unpaid orders FIFO.
   */
  static async reconcileCustomerOrders(connection, customerId) {
    const [orders] = await connection.execute(
      `SELECT id, total_amount, status
       FROM customer_orders
       WHERE customer_id = ?
       ORDER BY order_date ASC, id ASC
       FOR UPDATE`,
      [customerId]
    );

    if (orders.length === 0) return;

    const [payments] = await connection.execute(
      `SELECT order_id, amount
       FROM customer_payments
       WHERE customer_id = ?`,
      [customerId]
    );

    const directByOrder = new Map();
    let generalPool = 0;

    for (const p of payments) {
      const amt = roundMoney(p.amount);
      if (p.order_id) {
        directByOrder.set(p.order_id, roundMoney((directByOrder.get(p.order_id) || 0) + amt));
      } else {
        generalPool = roundMoney(generalPool + amt);
      }
    }

    const activeOrders = orders.filter((o) => o.status !== 'CANCELLED');
    const cancelledOrders = orders.filter((o) => o.status === 'CANCELLED');

    for (const co of cancelledOrders) {
      const refundedDirect = directByOrder.get(co.id) || 0;
      if (refundedDirect > 0) {
        generalPool = roundMoney(generalPool + refundedDirect);
      }
      await connection.execute(
        `UPDATE customer_orders SET paid_amount = 0.00, payment_status = 'UNPAID' WHERE id = ?`,
        [co.id]
      );
    }

    // Pass 1: Apply order-specific payments first
    const allocations = new Map();
    for (const order of activeOrders) {
      const orderTotal = roundMoney(order.total_amount);
      const directAmt = directByOrder.get(order.id) || 0;
      const applied = roundMoney(Math.min(directAmt, orderTotal));
      allocations.set(order.id, applied);

      if (directAmt > orderTotal) {
        generalPool = roundMoney(generalPool + (directAmt - orderTotal));
      }
    }

    // Pass 2: Distribute remaining general pool FIFO (oldest unpaid orders first)
    for (const order of activeOrders) {
      if (generalPool <= 0) break;

      const orderTotal = roundMoney(order.total_amount);
      const alreadyApplied = allocations.get(order.id) || 0;
      const remainingDue = roundMoney(orderTotal - alreadyApplied);

      if (remainingDue > 0) {
        const extra = roundMoney(Math.min(generalPool, remainingDue));
        allocations.set(order.id, roundMoney(alreadyApplied + extra));
        generalPool = roundMoney(generalPool - extra);
      }
    }

    // Persist reconciled paid_amount & payment_status
    for (const order of activeOrders) {
      const orderTotal = roundMoney(order.total_amount);
      const paidAmt = allocations.get(order.id) || 0;
      let paymentStatus = 'UNPAID';
      if (paidAmt > 0 && paidAmt < orderTotal) {
        paymentStatus = 'PARTIAL';
      } else if (paidAmt >= orderTotal && orderTotal > 0) {
        paymentStatus = 'PAID';
      }

      await connection.execute(
        `UPDATE customer_orders SET paid_amount = ?, payment_status = ? WHERE id = ?`,
        [paidAmt, paymentStatus, order.id]
      );
    }
  }

  /**
   * Validate available inventory (supplier-specific or FIFO) and deduct stock for delivered order items
   */
  static async processStockIssue(connection, { orderId, items, createdBy, notes }) {
    for (const item of items) {
      const productId = Number(item.product_id);
      const neededQty = parseFloat(item.quantity);
      const targetSupplierId = item.supplier_id ? Number(item.supplier_id) : null;

      const [prodRows] = await connection.execute(
        `SELECT id, product_name FROM products WHERE id = ? LIMIT 1`,
        [productId]
      );
      if (prodRows.length === 0) {
        throw ApiError.badRequest(`Product with ID ${productId} does not exist.`);
      }
      const productName = prodRows[0].product_name;

      const [invRows] = await connection.execute(
        `SELECT quantity FROM inventory WHERE product_id = ? FOR UPDATE`,
        [productId]
      );
      const availableTotalQty = invRows.length > 0 ? parseFloat(invRows[0].quantity) : 0;

      if (targetSupplierId) {
        const [supRows] = await connection.execute(
          `SELECT id, name FROM suppliers WHERE id = ? LIMIT 1`,
          [targetSupplierId]
        );
        if (supRows.length === 0) {
          throw ApiError.badRequest(`Supplier with ID ${targetSupplierId} does not exist.`);
        }
        const supplierName = supRows[0].name;

        const [batches] = await connection.execute(
          `SELECT id, supplier_id, remaining_quantity
           FROM inventory_batches
           WHERE product_id = ? AND supplier_id = ? AND remaining_quantity > 0
           ORDER BY received_at ASC, id ASC
           FOR UPDATE`,
          [productId, targetSupplierId]
        );

        const supplierAvail = batches.reduce((acc, b) => acc + parseFloat(b.remaining_quantity), 0);
        if (supplierAvail + 1e-6 < neededQty) {
          throw ApiError.badRequest(
            `Insufficient stock for '${productName}' from supplier '${supplierName}'. Available: ${Number(supplierAvail.toFixed(3))}, Requested: ${neededQty}.`
          );
        }

        let rem = neededQty;
        for (const batch of batches) {
          if (rem <= 0) break;
          const bAvail = parseFloat(batch.remaining_quantity);
          const take = Math.round(Math.min(bAvail, rem) * 1000) / 1000;
          if (take <= 0) continue;

          await connection.execute(
            `UPDATE inventory_batches SET remaining_quantity = remaining_quantity - ? WHERE id = ?`,
            [take, batch.id]
          );
          await connection.execute(
            `INSERT INTO inventory_movements (
              product_id, supplier_id, batch_id, movement_type, quantity, reference_type, reference_id, notes, created_by
            ) VALUES (?, ?, ?, 'CUSTOMER_ISSUE', ?, 'CUSTOMER_ORDER', ?, ?, ?)`,
            [
              productId,
              targetSupplierId,
              batch.id,
              take,
              orderId,
              notes ? `Customer Order Issue (${supplierName}): ${notes}` : `Customer Order Issue (${supplierName}) for Order #${orderId}`,
              createdBy || null,
            ]
          );
          rem = Math.round((rem - take) * 1000) / 1000;
        }

        await connection.execute(
          `UPDATE inventory SET quantity = GREATEST(0, quantity - ?) WHERE product_id = ?`,
          [neededQty, productId]
        );
      } else {
        // FIFO across all available batches
        if (availableTotalQty + 1e-6 < neededQty) {
          throw ApiError.badRequest(
            `Insufficient stock for '${productName}'. Available: ${availableTotalQty}, Requested: ${neededQty}.`
          );
        }

        const [batches] = await connection.execute(
          `SELECT id, supplier_id, remaining_quantity
           FROM inventory_batches
           WHERE product_id = ? AND remaining_quantity > 0
           ORDER BY received_at ASC, id ASC
           FOR UPDATE`,
          [productId]
        );

        let rem = neededQty;
        for (const batch of batches) {
          if (rem <= 0) break;
          const bAvail = parseFloat(batch.remaining_quantity);
          const take = Math.round(Math.min(bAvail, rem) * 1000) / 1000;
          if (take <= 0) continue;

          await connection.execute(
            `UPDATE inventory_batches SET remaining_quantity = remaining_quantity - ? WHERE id = ?`,
            [take, batch.id]
          );
          await connection.execute(
            `INSERT INTO inventory_movements (
              product_id, supplier_id, batch_id, movement_type, quantity, reference_type, reference_id, notes, created_by
            ) VALUES (?, ?, ?, 'CUSTOMER_ISSUE', ?, 'CUSTOMER_ORDER', ?, ?, ?)`,
            [
              productId,
              batch.supplier_id || null,
              batch.id,
              take,
              orderId,
              notes ? `Customer Order Issue (FIFO): ${notes}` : `Customer Order Issue (FIFO) for Order #${orderId}`,
              createdBy || null,
            ]
          );
          rem = Math.round((rem - take) * 1000) / 1000;
        }

        if (rem > 0) {
          await connection.execute(
            `INSERT INTO inventory_movements (
              product_id, supplier_id, batch_id, movement_type, quantity, reference_type, reference_id, notes, created_by
            ) VALUES (?, NULL, NULL, 'CUSTOMER_ISSUE', ?, 'CUSTOMER_ORDER', ?, ?, ?)`,
            [
              productId,
              rem,
              orderId,
              notes ? `Customer Order Issue (FIFO): ${notes}` : `Customer Order Issue (FIFO) for Order #${orderId}`,
              createdBy || null,
            ]
          );
        }

        await connection.execute(
          `UPDATE inventory SET quantity = GREATEST(0, quantity - ?) WHERE product_id = ?`,
          [neededQty, productId]
        );
      }
    }
  }

  /**
   * Restore inventory (and exact supplier batches) when a previously DELIVERED order is cancelled
   */
  static async processStockRestore(connection, { orderId, items, createdBy, notes }) {
    const [issueMovements] = await connection.execute(
      `SELECT product_id, supplier_id, batch_id, quantity
       FROM inventory_movements
       WHERE reference_type = 'CUSTOMER_ORDER' AND reference_id = ? AND movement_type = 'CUSTOMER_ISSUE'
       ORDER BY id ASC`,
      [orderId]
    );

    if (issueMovements.length > 0) {
      for (const mov of issueMovements) {
        const qty = parseFloat(mov.quantity);
        await connection.execute(
          `INSERT IGNORE INTO inventory (product_id, quantity) VALUES (?, 0.000)`,
          [mov.product_id]
        );
        await connection.execute(
          `UPDATE inventory SET quantity = quantity + ? WHERE product_id = ?`,
          [qty, mov.product_id]
        );
        if (mov.batch_id) {
          await connection.execute(
            `UPDATE inventory_batches SET remaining_quantity = remaining_quantity + ? WHERE id = ?`,
            [qty, mov.batch_id]
          );
        } else {
          await connection.execute(
            `INSERT INTO inventory_batches (product_id, supplier_id, purchase_id, initial_quantity, remaining_quantity, received_at)
             VALUES (?, ?, NULL, ?, ?, NOW())`,
            [mov.product_id, mov.supplier_id || null, qty, qty]
          );
        }
        await connection.execute(
          `INSERT INTO inventory_movements (
            product_id, supplier_id, batch_id, movement_type, quantity, reference_type, reference_id, notes, created_by
          ) VALUES (?, ?, ?, 'CUSTOMER_RETURN', ?, 'CUSTOMER_ORDER', ?, ?, ?)`,
          [
            mov.product_id,
            mov.supplier_id || null,
            mov.batch_id || null,
            qty,
            orderId,
            notes ? `Order Cancelled: ${notes}` : `Stock restored on cancellation of Order #${orderId}`,
            createdBy || null,
          ]
        );
      }
      return;
    }

    // Legacy fallback if no CUSTOMER_ISSUE movement records exist
    for (const item of items) {
      const qty = parseFloat(item.quantity);
      await connection.execute(
        `INSERT IGNORE INTO inventory (product_id, quantity) VALUES (?, 0.000)`,
        [item.product_id]
      );
      await connection.execute(
        `UPDATE inventory SET quantity = quantity + ? WHERE product_id = ?`,
        [qty, item.product_id]
      );
      await connection.execute(
        `INSERT INTO inventory_movements (
          product_id, supplier_id, batch_id, movement_type, quantity, reference_type, reference_id, notes, created_by
        ) VALUES (?, ?, NULL, 'CUSTOMER_RETURN', ?, 'CUSTOMER_ORDER', ?, ?, ?)`,
        [
          item.product_id,
          item.supplier_id || null,
          qty,
          orderId,
          notes ? `Order Cancelled: ${notes}` : `Stock restored on cancellation of Order #${orderId}`,
          createdBy || null,
        ]
      );
    }
  }

  /**
   * Find single customer order by ID with items, linked payments, and customer summary
   */
  static async findOrderById(id) {
    const query = `
      SELECT co.*,
             c.name AS customer_name,
             c.father_name AS customer_father_name,
             c.phone AS customer_phone,
             c.address AS customer_address,
             u.name AS created_by_name
      FROM customer_orders co
      LEFT JOIN customers c ON co.customer_id = c.id
      LEFT JOIN users u ON co.created_by = u.id
      WHERE co.id = ?
      LIMIT 1
    `;
    const [rows] = await pool.execute(query, [id]);
    if (rows.length === 0) return null;

    const order = rows[0];
    order.due_amount = Math.max(
      0,
      roundMoney(Number(order.total_amount) - Number(order.paid_amount))
    ).toFixed(2);

    const [items] = await pool.execute(
      `SELECT coi.*, pr.product_name, pr.sku, pr.uom, un.name AS uom_name, sup.name AS supplier_name
       FROM customer_order_items coi
       JOIN products pr ON coi.product_id = pr.id
       LEFT JOIN units un ON pr.uom = un.id
       LEFT JOIN suppliers sup ON coi.supplier_id = sup.id
       WHERE coi.order_id = ?
       ORDER BY coi.id ASC`,
      [id]
    );
    order.items = items;

    const [allocations] = await pool.execute(
      `SELECT im.id, im.product_id, pr.product_name, im.supplier_id,
              COALESCE(s.name, 'Unassigned / Opening Stock') AS supplier_name,
              im.batch_id, im.quantity, im.created_at
       FROM inventory_movements im
       JOIN products pr ON im.product_id = pr.id
       LEFT JOIN suppliers s ON im.supplier_id = s.id
       WHERE im.reference_type = 'CUSTOMER_ORDER' AND im.reference_id = ? AND im.movement_type = 'CUSTOMER_ISSUE'
       ORDER BY im.id ASC`,
      [id]
    );
    order.stock_allocations = allocations;

    const [payments] = await pool.execute(
      `SELECT cp.*, u.name AS received_by_name
       FROM customer_payments cp
       LEFT JOIN users u ON cp.received_by = u.id
       WHERE cp.order_id = ?
       ORDER BY cp.id DESC`,
      [id]
    );
    order.payments = payments;
    order.customer_ledger = await this.getCustomerSummary(order.customer_id);

    return order;
  }

  /**
   * Create a new customer order with optional payment (full, partial, or combined with previous dues)
   */
  static async createOrder({
    customer_id,
    supplier_id = null,
    order_date = null,
    pricing_type = 'CREDIT',
    status = 'DELIVERED',
    notes = null,
    items = [],
    payment = null,
    created_by = null,
  }) {
    if (!Array.isArray(items) || items.length === 0) {
      throw ApiError.badRequest('At least one order item is required.');
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      // 1. Validate customer exists & is active
      const [customers] = await connection.execute(
        `SELECT id, status FROM customers WHERE id = ? LIMIT 1`,
        [customer_id]
      );
      if (customers.length === 0) {
        throw ApiError.badRequest(`Customer with ID ${customer_id} does not exist.`);
      }
      if (customers[0].status !== 'ACTIVE') {
        throw ApiError.badRequest('Cannot create an order for an inactive customer.');
      }

      // 2. Resolve products & unit prices
      const resolvedItems = [];
      let calculatedTotal = 0;

      for (const item of items) {
        const [prodRows] = await connection.execute(
          `SELECT id, product_name, super_cash_net_price, credit_net_price FROM products WHERE id = ? LIMIT 1`,
          [item.product_id]
        );
        if (prodRows.length === 0) {
          throw ApiError.badRequest(`Product with ID ${item.product_id} does not exist.`);
        }

        const product = prodRows[0];
        const qty = parseFloat(item.quantity);
        const unitPrice =
          item.unit_price !== undefined && item.unit_price !== null
            ? parseFloat(item.unit_price)
            : parseFloat(
                pricing_type === 'SUPER_CASH'
                  ? product.super_cash_net_price
                  : product.credit_net_price
              ) || 0;
        const gstPercentage = Number.isFinite(Number(item.gst_percentage))
          ? Number(item.gst_percentage)
          : 0;

        calculatedTotal = roundMoney(calculatedTotal + qty * unitPrice);
        resolvedItems.push({
          product_id: item.product_id,
          supplier_id: item.supplier_id || supplier_id || null,
          quantity: qty,
          unit_price: unitPrice,
          gst_percentage: gstPercentage,
        });
      }

      // 3. Insert order
      const orderNumber = await this.generateOrderNumber(connection);
      const oDate = order_date ? new Date(order_date) : new Date();

      const [orderRes] = await connection.execute(
        `INSERT INTO customer_orders (
          customer_id, order_number, order_date, pricing_type, total_amount,
          paid_amount, payment_status, status, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, 0.00, 'UNPAID', ?, ?, ?)`,
        [
          customer_id,
          orderNumber,
          oDate,
          pricing_type || 'CREDIT',
          calculatedTotal,
          status || 'DELIVERED',
          notes ? String(notes).trim() : null,
          created_by || null,
        ]
      );
      const orderId = orderRes.insertId;

      // 4. Insert order items
      for (const rItem of resolvedItems) {
        await connection.execute(
          `INSERT INTO customer_order_items (
            order_id, product_id, supplier_id, quantity, unit_price, gst_percentage
          ) VALUES (?, ?, ?, ?, ?, ?)`,
          [orderId, rItem.product_id, rItem.supplier_id || null, rItem.quantity, rItem.unit_price, rItem.gst_percentage]
        );
      }

      // 5. Deduct stock & log movement if DELIVERED
      if (status === 'DELIVERED') {
        await this.processStockIssue(connection, {
          orderId,
          items: resolvedItems,
          createdBy: created_by,
          notes,
        });
      }

      // 6. Record optional payment (tagged to this order if apply_to_current_order=true, else FIFO)
      let recordedPaymentId = null;
      if (payment && Number(payment.amount) > 0) {
        const payDate = payment.payment_date ? new Date(payment.payment_date) : new Date();
        const targetOrderId = payment.apply_to_current_order ? orderId : null;

        const [payRes] = await connection.execute(
          `INSERT INTO customer_payments (
            customer_id, order_id, amount, payment_mode, payment_date,
            reference_number, notes, received_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            customer_id,
            targetOrderId,
            roundMoney(payment.amount),
            payment.payment_mode || 'CASH',
            payDate,
            payment.reference_number ? String(payment.reference_number).trim() : null,
            payment.notes ? String(payment.notes).trim() : null,
            created_by || null,
          ]
        );
        recordedPaymentId = payRes.insertId;
      }

      // 7. Reconcile paid_amount & payment_status across customer's orders (handles advance credit + FIFO)
      await this.reconcileCustomerOrders(connection, customer_id);

      await connection.commit();

      const createdOrder = await this.findOrderById(orderId);
      if (recordedPaymentId) {
        createdOrder.payment_recorded = await this.findPaymentById(recordedPaymentId);
      }

      const [prevOrders] = await pool.execute(
        `SELECT co.*,
                GREATEST(0, co.total_amount - co.paid_amount) AS due_amount,
                u.name AS created_by_name,
                (SELECT COUNT(*) FROM customer_order_items coi WHERE coi.order_id = co.id) AS total_items
         FROM customer_orders co
         LEFT JOIN users u ON co.created_by = u.id
         WHERE co.customer_id = ? AND co.id != ? AND co.status != 'CANCELLED'
         ORDER BY co.order_date DESC, co.id DESC
         LIMIT 20`,
        [customer_id, orderId]
      );
      await this.attachOrderItems(prevOrders);
      createdOrder.previous_orders = prevOrders;

      return createdOrder;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * List customer orders with pagination, search, and filters
   */
  static async getOrders({
    page = 1,
    limit = 10,
    search = '',
    customer_id = '',
    status = '',
    payment_status = '',
    start_date = '',
    end_date = '',
  } = {}) {
    const { paginateQuery } = require('../helpers/paginationHelper');

    const conditions = [];
    const params = [];

    if (search && String(search).trim() !== '') {
      const term = `%${String(search).trim()}%`;
      conditions.push(`(co.order_number LIKE ? OR c.name LIKE ? OR c.father_name LIKE ? OR c.phone LIKE ? OR co.notes LIKE ?)`);
      params.push(term, term, term, term, term);
    }

    if (customer_id && !isNaN(customer_id)) {
      conditions.push(`co.customer_id = ?`);
      params.push(parseInt(customer_id, 10));
    }

    if (status && String(status).trim() !== '') {
      conditions.push(`co.status = ?`);
      params.push(String(status).trim().toUpperCase());
    }

    if (payment_status && String(payment_status).trim() !== '') {
      conditions.push(`co.payment_status = ?`);
      params.push(String(payment_status).trim().toUpperCase());
    }

    if (start_date && String(start_date).trim() !== '') {
      conditions.push(`co.order_date >= ?`);
      params.push(new Date(start_date));
    }

    if (end_date && String(end_date).trim() !== '') {
      conditions.push(`co.order_date <= ?`);
      params.push(new Date(end_date));
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countQuery = `
      SELECT COUNT(*) AS total
      FROM customer_orders co
      LEFT JOIN customers c ON co.customer_id = c.id
      ${whereClause}
    `;

    const selectQuery = `
      SELECT co.*,
             GREATEST(0, co.total_amount - co.paid_amount) AS due_amount,
             c.name AS customer_name,
             c.father_name AS customer_father_name,
             c.phone AS customer_phone,
             u.name AS created_by_name,
             (SELECT COUNT(*) FROM customer_order_items coi WHERE coi.order_id = co.id) AS total_items
      FROM customer_orders co
      LEFT JOIN customers c ON co.customer_id = c.id
      LEFT JOIN users u ON co.created_by = u.id
      ${whereClause}
      ORDER BY co.id DESC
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
   * Mark a PENDING customer order as DELIVERED and deduct inventory stock
   */
  static async markAsDelivered(id, userId = null) {
    const order = await this.findOrderById(id);
    if (!order) {
      throw ApiError.notFound('Customer order not found');
    }
    if (order.status === 'DELIVERED') {
      throw ApiError.badRequest('Customer order is already marked as DELIVERED.');
    }
    if (order.status === 'CANCELLED') {
      throw ApiError.badRequest('Cannot deliver a cancelled customer order.');
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      await connection.execute(
        `UPDATE customer_orders SET status = 'DELIVERED' WHERE id = ?`,
        [id]
      );

      await this.processStockIssue(connection, {
        orderId: id,
        items: order.items,
        createdBy: userId || order.created_by,
        notes: order.notes,
      });

      await connection.commit();
      return this.findOrderById(id);
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Cancel a customer order (restores stock if DELIVERED and reconciles customer payments)
   */
  static async cancelOrder(id, userId = null) {
    const order = await this.findOrderById(id);
    if (!order) {
      throw ApiError.notFound('Customer order not found');
    }
    if (order.status === 'CANCELLED') {
      throw ApiError.badRequest('Customer order is already cancelled.');
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      if (order.status === 'DELIVERED') {
        await this.processStockRestore(connection, {
          orderId: id,
          items: order.items,
          createdBy: userId || order.created_by,
          notes: order.notes,
        });
      }

      await connection.execute(
        `UPDATE customer_orders SET status = 'CANCELLED' WHERE id = ?`,
        [id]
      );

      await this.reconcileCustomerOrders(connection, order.customer_id);

      await connection.commit();
      return this.findOrderById(id);
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Find single payment record by ID
   */
  static async findPaymentById(id) {
    const [rows] = await pool.execute(
      `SELECT cp.*,
              c.name AS customer_name,
              c.phone AS customer_phone,
              co.order_number,
              u.name AS received_by_name
       FROM customer_payments cp
       LEFT JOIN customers c ON cp.customer_id = c.id
       LEFT JOIN customer_orders co ON cp.order_id = co.id
       LEFT JOIN users u ON cp.received_by = u.id
       WHERE cp.id = ?
       LIMIT 1`,
      [id]
    );
    return rows[0] || null;
  }

  /**
   * Batch-load and attach items[] onto an array of order rows
   */
  static async attachOrderItems(orders) {
    if (!Array.isArray(orders) || orders.length === 0) return orders;

    const orderIds = orders.map((o) => o.id);
    const placeholders = orderIds.map(() => '?').join(',');
    const [itemRows] = await pool.execute(
      `SELECT coi.*, pr.product_name, pr.sku, pr.uom, un.name AS uom_name, sup.name AS supplier_name
       FROM customer_order_items coi
       JOIN products pr ON coi.product_id = pr.id
       LEFT JOIN units un ON pr.uom = un.id
       LEFT JOIN suppliers sup ON coi.supplier_id = sup.id
       WHERE coi.order_id IN (${placeholders})
       ORDER BY coi.id ASC`,
      orderIds
    );

    const itemsByOrder = new Map();
    for (const item of itemRows) {
      if (!itemsByOrder.has(item.order_id)) itemsByOrder.set(item.order_id, []);
      itemsByOrder.get(item.order_id).push(item);
    }

    for (const order of orders) {
      order.items = itemsByOrder.get(order.id) || [];
    }
    return orders;
  }

  /**
   * Batch-load and attach order-tagged payments[] onto an array of order rows
   */
  static async attachOrderPayments(orders) {
    if (!Array.isArray(orders) || orders.length === 0) return orders;

    const orderIds = orders.map((o) => o.id);
    const placeholders = orderIds.map(() => '?').join(',');
    const [payRows] = await pool.execute(
      `SELECT cp.*, u.name AS received_by_name
       FROM customer_payments cp
       LEFT JOIN users u ON cp.received_by = u.id
       WHERE cp.order_id IN (${placeholders})
       ORDER BY cp.payment_date DESC, cp.id DESC`,
      orderIds
    );

    const paymentsByOrder = new Map();
    for (const p of payRows) {
      if (!paymentsByOrder.has(p.order_id)) paymentsByOrder.set(p.order_id, []);
      paymentsByOrder.get(p.order_id).push(p);
    }

    for (const order of orders) {
      order.payments = paymentsByOrder.get(order.id) || [];
    }
    return orders;
  }

  /**
   * Record a standalone customer payment (partial, full, or general account recovery)
   * and return order-wise settlement breakdown
   */
  static async recordPayment({
    customer_id,
    order_id = null,
    amount,
    payment_mode = 'CASH',
    payment_date = null,
    reference_number = null,
    notes = null,
    received_by = null,
  }) {
    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      const [customers] = await connection.execute(
        `SELECT id FROM customers WHERE id = ? LIMIT 1`,
        [customer_id]
      );
      if (customers.length === 0) {
        throw ApiError.badRequest(`Customer with ID ${customer_id} does not exist.`);
      }

      if (order_id) {
        const [orderRows] = await connection.execute(
          `SELECT id, customer_id, status FROM customer_orders WHERE id = ? LIMIT 1`,
          [order_id]
        );
        if (orderRows.length === 0) {
          throw ApiError.badRequest(`Customer order with ID ${order_id} does not exist.`);
        }
        if (Number(orderRows[0].customer_id) !== Number(customer_id)) {
          throw ApiError.badRequest('The specified order does not belong to this customer.');
        }
        if (orderRows[0].status === 'CANCELLED') {
          throw ApiError.badRequest('Cannot record a payment against a cancelled order.');
        }
      }

      // Snapshot pre-payment state of active orders for order-wise breakdown
      const [beforeOrders] = await connection.execute(
        `SELECT id, paid_amount, payment_status
         FROM customer_orders
         WHERE customer_id = ? AND status != 'CANCELLED'
         FOR UPDATE`,
        [customer_id]
      );
      const beforeMap = new Map(
        beforeOrders.map((o) => [
          o.id,
          {
            paid_amount: roundMoney(o.paid_amount),
            payment_status: o.payment_status,
          },
        ])
      );

      const pDate = payment_date ? new Date(payment_date) : new Date();
      const [payRes] = await connection.execute(
        `INSERT INTO customer_payments (
          customer_id, order_id, amount, payment_mode, payment_date,
          reference_number, notes, received_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          customer_id,
          order_id || null,
          roundMoney(amount),
          payment_mode || 'CASH',
          pDate,
          reference_number ? String(reference_number).trim() : null,
          notes ? String(notes).trim() : null,
          received_by || null,
        ]
      );

      await this.reconcileCustomerOrders(connection, customer_id);
      await connection.commit();

      const payment = await this.findPaymentById(payRes.insertId);
      const customerLedger = await this.getCustomerSummary(customer_id);

      const [afterOrders] = await pool.execute(
        `SELECT co.*,
                GREATEST(0, co.total_amount - co.paid_amount) AS due_amount,
                u.name AS created_by_name,
                (SELECT COUNT(*) FROM customer_order_items coi WHERE coi.order_id = co.id) AS total_items
         FROM customer_orders co
         LEFT JOIN users u ON co.created_by = u.id
         WHERE co.customer_id = ? AND co.status != 'CANCELLED'
         ORDER BY co.order_date DESC, co.id DESC`,
        [customer_id]
      );
      await this.attachOrderItems(afterOrders);

      const settledOrders = [];
      for (const ord of afterOrders) {
        const before = beforeMap.get(ord.id);
        const prevPaid = before ? before.paid_amount : 0;
        const newPaid = roundMoney(ord.paid_amount);
        const paidNow = roundMoney(newPaid - prevPaid);
        ord.paid_now = paidNow.toFixed(2);

        if (paidNow > 0) {
          settledOrders.push({
            order_id: ord.id,
            order_number: ord.order_number,
            order_date: ord.order_date,
            total_amount: roundMoney(ord.total_amount).toFixed(2),
            previous_paid: prevPaid.toFixed(2),
            paid_now: paidNow.toFixed(2),
            new_paid: newPaid.toFixed(2),
            due_amount: Math.max(0, roundMoney(Number(ord.total_amount) - newPaid)).toFixed(2),
            payment_status: ord.payment_status,
            status: ord.status,
          });
        }
      }

      return {
        payment,
        customer_ledger: customerLedger,
        settled_orders: settledOrders,
        orders: afterOrders,
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * List customer payments with pagination & filters
   */
  static async getPayments({
    page = 1,
    limit = 10,
    customer_id = '',
    order_id = '',
    payment_mode = '',
    search = '',
    start_date = '',
    end_date = '',
  } = {}) {
    const { paginateQuery } = require('../helpers/paginationHelper');

    const conditions = [];
    const params = [];

    if (customer_id && !isNaN(customer_id)) {
      conditions.push(`cp.customer_id = ?`);
      params.push(parseInt(customer_id, 10));
    }

    if (order_id && !isNaN(order_id)) {
      conditions.push(`cp.order_id = ?`);
      params.push(parseInt(order_id, 10));
    }

    if (payment_mode && String(payment_mode).trim() !== '') {
      conditions.push(`cp.payment_mode = ?`);
      params.push(String(payment_mode).trim().toUpperCase());
    }

    if (search && String(search).trim() !== '') {
      const term = `%${String(search).trim()}%`;
      conditions.push(`(c.name LIKE ? OR co.order_number LIKE ? OR cp.reference_number LIKE ? OR cp.notes LIKE ?)`);
      params.push(term, term, term, term);
    }

    if (start_date && String(start_date).trim() !== '') {
      conditions.push(`cp.payment_date >= ?`);
      params.push(new Date(start_date));
    }

    if (end_date && String(end_date).trim() !== '') {
      conditions.push(`cp.payment_date <= ?`);
      params.push(new Date(end_date));
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countQuery = `
      SELECT COUNT(*) AS total
      FROM customer_payments cp
      LEFT JOIN customers c ON cp.customer_id = c.id
      LEFT JOIN customer_orders co ON cp.order_id = co.id
      ${whereClause}
    `;

    const selectQuery = `
      SELECT cp.*,
             c.name AS customer_name,
             c.phone AS customer_phone,
             co.order_number,
             u.name AS received_by_name
      FROM customer_payments cp
      LEFT JOIN customers c ON cp.customer_id = c.id
      LEFT JOIN customer_orders co ON cp.order_id = co.id
      LEFT JOIN users u ON cp.received_by = u.id
      ${whereClause}
      ORDER BY cp.id DESC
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
   * Get complete customer accountability ledger (summary + orders + payments + chronological timeline)
   */
  static async getCustomerLedger(customerId) {
    const [custRows] = await pool.execute(
      `SELECT id, name, phone, address, status, created_at, updated_at
       FROM customers WHERE id = ? LIMIT 1`,
      [customerId]
    );
    if (custRows.length === 0) return null;

    const summary = await this.getCustomerSummary(customerId);

    const [orders] = await pool.execute(
      `SELECT co.*,
              GREATEST(0, co.total_amount - co.paid_amount) AS due_amount,
              u.name AS created_by_name,
              (SELECT COUNT(*) FROM customer_order_items coi WHERE coi.order_id = co.id) AS total_items
       FROM customer_orders co
       LEFT JOIN users u ON co.created_by = u.id
       WHERE co.customer_id = ?
       ORDER BY co.order_date DESC, co.id DESC`,
      [customerId]
    );

    const [payments] = await pool.execute(
      `SELECT cp.*, co.order_number, u.name AS received_by_name
       FROM customer_payments cp
       LEFT JOIN customer_orders co ON cp.order_id = co.id
       LEFT JOIN users u ON cp.received_by = u.id
       WHERE cp.customer_id = ?
       ORDER BY cp.payment_date DESC, cp.id DESC`,
      [customerId]
    );

    // Chronological running-balance timeline (oldest -> newest, then returned newest-first or chronological)
    const events = [
      ...orders
        .filter((o) => o.status !== 'CANCELLED')
        .map((o) => ({
          entry_type: 'ORDER',
          id: o.id,
          reference: o.order_number,
          date: o.order_date,
          debit: roundMoney(o.total_amount),
          credit: 0,
          status: o.status,
          payment_status: o.payment_status,
          notes: o.notes,
          actor_name: o.created_by_name,
        })),
      ...payments.map((p) => ({
        entry_type: p.payment_type === 'DISCOUNT' ? 'DISCOUNT' : 'PAYMENT',
        id: p.id,
        reference: p.order_number || p.reference_number || `PAY-${p.id}`,
        date: p.payment_date,
        debit: 0,
        credit: roundMoney(p.amount),
        payment_type: p.payment_type || 'PAYMENT',
        payment_mode: p.payment_mode,
        notes: p.notes,
        actor_name: p.received_by_name,
      })),
    ].sort((a, b) => new Date(a.date) - new Date(b.date) || a.id - b.id);

    let runningBalance = 0;
    const timeline = events.map((ev) => {
      runningBalance = roundMoney(runningBalance + ev.debit - ev.credit);
      return {
        ...ev,
        debit: ev.debit.toFixed(2),
        credit: ev.credit.toFixed(2),
        running_balance: runningBalance.toFixed(2),
      };
    });

    return {
      customer: custRows[0],
      summary,
      orders,
      payments,
      timeline,
    };
  }

  /**
   * Get paginated payment shift/installment history for a specific customer
   * with installment_number, cumulative_paid, and overall payment summary
   */
  static async getCustomerPaymentHistory(
    customerId,
    {
      page = 1,
      limit = 10,
      order_id = '',
      payment_mode = '',
      search = '',
      start_date = '',
      end_date = '',
    } = {}
  ) {
    const { getPaginationParams, formatPaginationMeta } = require('../helpers/paginationHelper');

    const [custRows] = await pool.execute(
      `SELECT id, name, phone, status FROM customers WHERE id = ? LIMIT 1`,
      [customerId]
    );
    if (custRows.length === 0) return null;

    const baseSummary = await this.getCustomerSummary(customerId);

    // Fetch all payment shifts for this customer chronologically to compute installment_number & cumulative_paid
    const [allRows] = await pool.execute(
      `SELECT cp.*,
              co.order_number,
              u.name AS received_by_name
       FROM customer_payments cp
       LEFT JOIN customer_orders co ON cp.order_id = co.id
       LEFT JOIN users u ON cp.received_by = u.id
       WHERE cp.customer_id = ?
       ORDER BY cp.payment_date ASC, cp.id ASC`,
      [customerId]
    );

    let runningPaid = 0;
    let installmentCounter = 0;
    const annotated = allRows.map((row) => {
      const isDiscount = row.payment_type === 'DISCOUNT';
      if (!isDiscount) {
        runningPaid = roundMoney(runningPaid + Number(row.amount));
        installmentCounter += 1;
      }
      return {
        id: row.id,
        installment_number: isDiscount ? null : installmentCounter,
        customer_id: row.customer_id,
        order_id: row.order_id,
        order_number: row.order_number || null,
        payment_type: row.payment_type || 'PAYMENT',
        amount: roundMoney(row.amount).toFixed(2),
        cumulative_paid: runningPaid.toFixed(2),
        payment_mode: row.payment_mode,
        payment_date: row.payment_date,
        reference_number: row.reference_number,
        notes: row.notes,
        received_by: row.received_by,
        received_by_name: row.received_by_name || null,
        created_at: row.created_at,
        updated_at: row.updated_at,
      };
    });

    const lastPaymentDate =
      annotated.length > 0 ? annotated[annotated.length - 1].payment_date : null;

    // Apply optional filters
    let hasFilter = false;
    let filtered = annotated;

    if (order_id && !isNaN(order_id)) {
      hasFilter = true;
      const targetOrderId = parseInt(order_id, 10);
      filtered = filtered.filter((p) => Number(p.order_id) === targetOrderId);
    }

    if (payment_mode && String(payment_mode).trim() !== '') {
      hasFilter = true;
      const targetMode = String(payment_mode).trim().toUpperCase();
      filtered = filtered.filter((p) => p.payment_mode === targetMode);
    }

    if (search && String(search).trim() !== '') {
      hasFilter = true;
      const term = String(search).trim().toLowerCase();
      filtered = filtered.filter(
        (p) =>
          (p.reference_number && p.reference_number.toLowerCase().includes(term)) ||
          (p.notes && p.notes.toLowerCase().includes(term)) ||
          (p.order_number && p.order_number.toLowerCase().includes(term))
      );
    }

    if (start_date && String(start_date).trim() !== '') {
      hasFilter = true;
      const startTime = new Date(start_date).getTime();
      filtered = filtered.filter((p) => new Date(p.payment_date).getTime() >= startTime);
    }

    if (end_date && String(end_date).trim() !== '') {
      hasFilter = true;
      const endTime = new Date(end_date).getTime();
      filtered = filtered.filter((p) => new Date(p.payment_date).getTime() <= endTime);
    }

    // Reverse to newest-first for pagination
    const newestFirst = [...filtered].reverse();
    const { limit: limitNum, offset } = getPaginationParams({ page, limit });
    const pagedPayments = newestFirst.slice(offset, offset + limitNum);

    const summary = {
      total_billed: baseSummary.total_billed,
      total_paid: baseSummary.total_paid,
      total_discount: baseSummary.total_discount,
      pending_balance: baseSummary.pending_balance,
      advance_credit: baseSummary.advance_credit,
      total_installments: baseSummary.total_payments,
      last_payment_date: lastPaymentDate,
    };

    if (hasFilter) {
      const filteredTotal = filtered
        .filter((p) => p.payment_type !== 'DISCOUNT')
        .reduce((acc, p) => roundMoney(acc + Number(p.amount)), 0);
      summary.filtered_total_paid = filteredTotal.toFixed(2);
    }

    return {
      data: {
        customer: custRows[0],
        summary,
        payments: pagedPayments,
      },
      pagination: formatPaginationMeta(newestFirst.length),
    };
  }

  /**
   * Get paginated previous orders list for a specific customer, with summary,
   * only_due filter, and optional batch-loaded items[]
   */
  static async getCustomerOrdersList(
    customerId,
    {
      page = 1,
      limit = 10,
      search = '',
      status = '',
      payment_status = '',
      only_due = false,
      include_items = false,
      include_payments = false,
      start_date = '',
      end_date = '',
    } = {}
  ) {
    const { getPaginationParams, formatPaginationMeta } = require('../helpers/paginationHelper');

    const [custRows] = await pool.execute(
      `SELECT id, name, father_name, phone, address, status FROM customers WHERE id = ? LIMIT 1`,
      [customerId]
    );
    if (custRows.length === 0) return null;

    const baseSummary = await this.getCustomerSummary(customerId);
    const [countsRows] = await pool.execute(
      `SELECT
         SUM(CASE WHEN status != 'CANCELLED' AND payment_status = 'UNPAID' THEN 1 ELSE 0 END) AS unpaid_orders_count,
         SUM(CASE WHEN status != 'CANCELLED' AND payment_status = 'PARTIAL' THEN 1 ELSE 0 END) AS partial_orders_count,
         SUM(CASE WHEN status != 'CANCELLED' AND payment_status = 'PAID' THEN 1 ELSE 0 END) AS paid_orders_count
       FROM customer_orders
       WHERE customer_id = ?`,
      [customerId]
    );

    const conditions = [`co.customer_id = ?`];
    const params = [customerId];

    if (search && String(search).trim() !== '') {
      const term = `%${String(search).trim()}%`;
      conditions.push(`(co.order_number LIKE ? OR co.notes LIKE ?)`);
      params.push(term, term);
    }

    if (status && String(status).trim() !== '') {
      conditions.push(`co.status = ?`);
      params.push(String(status).trim().toUpperCase());
    }

    if (payment_status && String(payment_status).trim() !== '') {
      conditions.push(`co.payment_status = ?`);
      params.push(String(payment_status).trim().toUpperCase());
    }

    if (only_due === true || only_due === 'true') {
      conditions.push(`co.status != 'CANCELLED' AND co.payment_status IN ('UNPAID', 'PARTIAL')`);
    }

    if (start_date && String(start_date).trim() !== '') {
      conditions.push(`co.order_date >= ?`);
      params.push(new Date(start_date));
    }

    if (end_date && String(end_date).trim() !== '') {
      conditions.push(`co.order_date <= ?`);
      params.push(new Date(end_date));
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const { limit: limitNum, offset } = getPaginationParams({ page, limit });

    const [countRows] = await pool.execute(
      `SELECT COUNT(*) AS total FROM customer_orders co ${whereClause}`,
      params
    );
    const totalItems = countRows[0] ? countRows[0].total : 0;

    const [orders] = await pool.execute(
      `SELECT co.*,
              GREATEST(0, co.total_amount - co.paid_amount) AS due_amount,
              u.name AS created_by_name,
              (SELECT COUNT(*) FROM customer_order_items coi WHERE coi.order_id = co.id) AS total_items
       FROM customer_orders co
       LEFT JOIN users u ON co.created_by = u.id
       ${whereClause}
       ORDER BY co.order_date DESC, co.id DESC
       LIMIT ${limitNum} OFFSET ${offset}`,
      params
    );

    // Batch-load items[] and/or payments[] if requested
    if (include_items === true || include_items === 'true') {
      await this.attachOrderItems(orders);
    }
    if (include_payments === true || include_payments === 'true') {
      await this.attachOrderPayments(orders);
    }

    return {
      data: {
        customer: custRows[0],
        summary: {
          ...baseSummary,
          unpaid_orders_count: Number(countsRows[0]?.unpaid_orders_count || 0),
          partial_orders_count: Number(countsRows[0]?.partial_orders_count || 0),
          paid_orders_count: Number(countsRows[0]?.paid_orders_count || 0),
        },
        orders,
      },
      pagination: formatPaginationMeta(totalItems),
    };
  }

  /**
   * Settle customer pending dues (full, partial, specific order_ids, or with settlement discount)
   */
  static async settleCustomerDues(
    customerId,
    {
      amount,
      discount_amount = 0,
      settle_all = false,
      order_ids = null,
      payment_mode = 'CASH',
      payment_date = null,
      reference_number = null,
      notes = null,
    },
    receivedBy = null
  ) {
    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      const [custRows] = await connection.execute(
        `SELECT id, name, phone, status FROM customers WHERE id = ? LIMIT 1`,
        [customerId]
      );
      if (custRows.length === 0) {
        throw ApiError.notFound('Customer not found');
      }

      // Lock all customer orders for accurate settlement
      const [allOrders] = await connection.execute(
        `SELECT id, order_number, order_date, total_amount, paid_amount, payment_status, status
         FROM customer_orders
         WHERE customer_id = ?
         ORDER BY order_date ASC, id ASC
         FOR UPDATE`,
        [customerId]
      );

      const activeUnpaid = allOrders.filter(
        (o) => o.status !== 'CANCELLED' && roundMoney(Number(o.total_amount) - Number(o.paid_amount)) > 0
      );

      let targetOrders = activeUnpaid;

      if (Array.isArray(order_ids) && order_ids.length > 0) {
        const orderMap = new Map(allOrders.map((o) => [Number(o.id), o]));
        targetOrders = [];

        for (const oid of order_ids) {
          const ord = orderMap.get(Number(oid));
          if (!ord) {
            throw ApiError.badRequest(`Order ID ${oid} does not belong to this customer.`);
          }
          if (ord.status === 'CANCELLED') {
            throw ApiError.badRequest(`Order #${ord.order_number} is cancelled and cannot be settled.`);
          }
          const due = roundMoney(Number(ord.total_amount) - Number(ord.paid_amount));
          if (due <= 0) {
            throw ApiError.badRequest(`Order #${ord.order_number} is already fully paid.`);
          }
          if (!targetOrders.some((t) => Number(t.id) === Number(ord.id))) {
            targetOrders.push(ord);
          }
        }
      }

      const targetDueTotal = targetOrders.reduce(
        (acc, o) => roundMoney(acc + (Number(o.total_amount) - Number(o.paid_amount))),
        0
      );

      if (targetDueTotal <= 0) {
        throw ApiError.badRequest('Customer has no pending due amount to settle.');
      }

      const discountAmt = roundMoney(discount_amount || 0);
      let cashAmt = amount !== undefined && amount !== null ? roundMoney(amount) : null;

      if (settle_all && cashAmt === null) {
        if (discountAmt > targetDueTotal) {
          throw ApiError.badRequest(
            `Discount amount (${discountAmt.toFixed(2)}) cannot exceed due total (${targetDueTotal.toFixed(2)}).`
          );
        }
        cashAmt = roundMoney(targetDueTotal - discountAmt);
      } else if (cashAmt === null) {
        cashAmt = 0;
      }

      if (roundMoney(cashAmt + discountAmt) <= 0) {
        throw ApiError.badRequest('Payment amount or discount amount must be greater than 0.');
      }

      const pDate = payment_date ? new Date(payment_date) : new Date();
      const refNum = reference_number ? String(reference_number).trim() : null;
      const baseNote = notes ? String(notes).trim() : null;
      const createdPaymentIds = [];
      const createdDiscountIds = [];

      const beforeSnapshot = new Map(
        targetOrders.map((o) => [
          o.id,
          {
            paid_amount: roundMoney(o.paid_amount).toFixed(2),
            due_amount: roundMoney(Number(o.total_amount) - Number(o.paid_amount)).toFixed(2),
            payment_status: o.payment_status,
          },
        ])
      );

      if (Array.isArray(order_ids) && order_ids.length > 0) {
        // Allocate explicitly across the requested order_ids in sequence
        let remCash = cashAmt;
        let remDisc = discountAmt;

        for (const ord of targetOrders) {
          let ordDue = roundMoney(Number(ord.total_amount) - Number(ord.paid_amount));

          if (remCash > 0 && ordDue > 0) {
            const applyCash = roundMoney(Math.min(remCash, ordDue));
            const [resP] = await connection.execute(
              `INSERT INTO customer_payments (
                customer_id, order_id, amount, payment_type, payment_mode, payment_date,
                reference_number, notes, received_by
              ) VALUES (?, ?, ?, 'PAYMENT', ?, ?, ?, ?, ?)`,
              [customerId, ord.id, applyCash, payment_mode || 'CASH', pDate, refNum, baseNote, receivedBy || null]
            );
            createdPaymentIds.push(resP.insertId);
            remCash = roundMoney(remCash - applyCash);
            ordDue = roundMoney(ordDue - applyCash);
          }

          if (remDisc > 0 && ordDue > 0) {
            const applyDisc = roundMoney(Math.min(remDisc, ordDue));
            const discNote = baseNote ? `Settlement Discount: ${baseNote}` : `Settlement discount on ${ord.order_number}`;
            const [resD] = await connection.execute(
              `INSERT INTO customer_payments (
                customer_id, order_id, amount, payment_type, payment_mode, payment_date,
                reference_number, notes, received_by
              ) VALUES (?, ?, ?, 'DISCOUNT', ?, ?, ?, ?, ?)`,
              [customerId, ord.id, applyDisc, payment_mode || 'CASH', pDate, refNum, discNote, receivedBy || null]
            );
            createdDiscountIds.push(resD.insertId);
            remDisc = roundMoney(remDisc - applyDisc);
          }
        }

        // Any surplus cash above selected orders becomes general account payment
        if (remCash > 0) {
          const [resExtra] = await connection.execute(
            `INSERT INTO customer_payments (
              customer_id, order_id, amount, payment_type, payment_mode, payment_date,
              reference_number, notes, received_by
            ) VALUES (?, NULL, ?, 'PAYMENT', ?, ?, ?, ?, ?)`,
            [customerId, remCash, payment_mode || 'CASH', pDate, refNum, baseNote, receivedBy || null]
          );
          createdPaymentIds.push(resExtra.insertId);
        }
      } else {
        // General FIFO settlement across oldest unpaid orders
        if (cashAmt > 0) {
          const [resP] = await connection.execute(
            `INSERT INTO customer_payments (
              customer_id, order_id, amount, payment_type, payment_mode, payment_date,
              reference_number, notes, received_by
            ) VALUES (?, NULL, ?, 'PAYMENT', ?, ?, ?, ?, ?)`,
            [customerId, cashAmt, payment_mode || 'CASH', pDate, refNum, baseNote, receivedBy || null]
          );
          createdPaymentIds.push(resP.insertId);
        }

        if (discountAmt > 0) {
          const discNote = baseNote ? `Settlement Discount: ${baseNote}` : 'Account settlement discount';
          const [resD] = await connection.execute(
            `INSERT INTO customer_payments (
              customer_id, order_id, amount, payment_type, payment_mode, payment_date,
              reference_number, notes, received_by
            ) VALUES (?, NULL, ?, 'DISCOUNT', ?, ?, ?, ?, ?)`,
            [customerId, discountAmt, payment_mode || 'CASH', pDate, refNum, discNote, receivedBy || null]
          );
          createdDiscountIds.push(resD.insertId);
        }
      }

      await this.reconcileCustomerOrders(connection, customerId);

      // Fetch post-settlement state of affected orders
      const targetIds = targetOrders.map((o) => o.id);
      const placeholders = targetIds.map(() => '?').join(',');
      const [afterOrders] = await connection.execute(
        `SELECT id, order_number, total_amount, paid_amount, payment_status, status
         FROM customer_orders
         WHERE id IN (${placeholders})
         ORDER BY order_date ASC, id ASC`,
        targetIds
      );

      await connection.commit();

      const settledOrders = afterOrders.map((o) => {
        const before = beforeSnapshot.get(o.id);
        return {
          order_id: o.id,
          order_number: o.order_number,
          total_amount: roundMoney(o.total_amount).toFixed(2),
          previous_paid: before.paid_amount,
          previous_due: before.due_amount,
          previous_status: before.payment_status,
          new_paid: roundMoney(o.paid_amount).toFixed(2),
          new_due: Math.max(0, roundMoney(Number(o.total_amount) - Number(o.paid_amount))).toFixed(2),
          new_status: o.payment_status,
        };
      });

      const paymentsRecorded = [];
      for (const pid of createdPaymentIds) {
        const p = await this.findPaymentById(pid);
        if (p) paymentsRecorded.push(p);
      }

      const discountsRecorded = [];
      for (const did of createdDiscountIds) {
        const d = await this.findPaymentById(did);
        if (d) discountsRecorded.push(d);
      }

      const customerLedger = await this.getCustomerSummary(customerId);

      return {
        customer: custRows[0],
        settled_summary: {
          amount_paid: cashAmt.toFixed(2),
          discount_applied: discountAmt.toFixed(2),
          total_settled: roundMoney(cashAmt + discountAmt).toFixed(2),
        },
        settled_orders: settledOrders,
        payments_recorded: paymentsRecorded,
        discounts_recorded: discountsRecorded,
        customer_ledger: customerLedger,
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * List all customers who currently have pending dues (pending_balance > 0)
   */
  static async getCustomersWithDue({
    page = 1,
    limit = 10,
    search = '',
    status = '',
    min_due = null,
    sort_by = 'highest_due',
  } = {}) {
    const { getPaginationParams, formatPaginationMeta } = require('../helpers/paginationHelper');
    const { limit: limitNum, offset } = getPaginationParams({ page, limit });

    const whereConditions = [];
    const params = [];

    if (search && String(search).trim() !== '') {
      const term = `%${String(search).trim()}%`;
      whereConditions.push(`(c.name LIKE ? OR c.phone LIKE ? OR c.address LIKE ?)`);
      params.push(term, term, term);
    }

    if (status && String(status).trim() !== '') {
      whereConditions.push(`c.status = ?`);
      params.push(String(status).trim().toUpperCase());
    }

    const whereClause = whereConditions.length ? `WHERE ${whereConditions.join(' AND ')}` : '';
    const minDueThreshold = min_due !== null && min_due !== undefined && min_due !== '' ? Math.max(0, Number(min_due)) : 0;

    const orderMap = {
      highest_due: 'pending_balance DESC, customer_id DESC',
      oldest_due: 'oldest_due_order_date ASC, pending_balance DESC',
      recent_order: 'last_order_date DESC, pending_balance DESC',
      name: 'name ASC',
    };
    const orderByClause = orderMap[sort_by] || orderMap.highest_due;

    const havingClause =
      min_due !== null && min_due !== undefined && min_due !== ''
        ? 'HAVING pending_balance > 0 AND pending_balance >= ?'
        : 'HAVING pending_balance > 0';

    const baseSubquery = `
      SELECT
        c.id AS customer_id,
        c.name,
        c.father_name,
        c.phone,
        c.address,
        c.status,
        COALESCE(o.total_orders, 0) AS total_orders,
        COALESCE(o.unpaid_orders_count, 0) AS unpaid_orders_count,
        ROUND(COALESCE(o.total_billed, 0), 2) AS total_billed,
        ROUND(COALESCE(p.total_paid, 0), 2) AS total_paid,
        ROUND(COALESCE(p.total_discount, 0), 2) AS total_discount,
        ROUND(COALESCE(o.total_billed, 0) - COALESCE(p.total_paid, 0) - COALESCE(p.total_discount, 0), 2) AS pending_balance,
        o.oldest_due_order_date,
        o.last_order_date,
        p.last_payment_date
      FROM customers c
      LEFT JOIN (
        SELECT
          customer_id,
          COUNT(*) AS total_orders,
          SUM(CASE WHEN payment_status IN ('UNPAID', 'PARTIAL') THEN 1 ELSE 0 END) AS unpaid_orders_count,
          SUM(total_amount) AS total_billed,
          MIN(CASE WHEN payment_status IN ('UNPAID', 'PARTIAL') THEN order_date ELSE NULL END) AS oldest_due_order_date,
          MAX(order_date) AS last_order_date
        FROM customer_orders
        WHERE status != 'CANCELLED'
        GROUP BY customer_id
      ) o ON c.id = o.customer_id
      LEFT JOIN (
        SELECT
          customer_id,
          SUM(CASE WHEN payment_type = 'PAYMENT' THEN amount ELSE 0 END) AS total_paid,
          SUM(CASE WHEN payment_type = 'DISCOUNT' THEN amount ELSE 0 END) AS total_discount,
          MAX(CASE WHEN payment_type = 'PAYMENT' THEN payment_date ELSE NULL END) AS last_payment_date
        FROM customer_payments
        GROUP BY customer_id
      ) p ON c.id = p.customer_id
      ${whereClause}
      ${havingClause}
    `;

    const queryParams =
      min_due !== null && min_due !== undefined && min_due !== ''
        ? [...params, Math.max(0, Number(min_due))]
        : params;

    const [summaryRows] = await pool.execute(
      `SELECT COUNT(*) AS total_due_customers,
              COALESCE(SUM(pending_balance), 0) AS grand_total_pending
       FROM (${baseSubquery}) AS due_summary`,
      queryParams
    );

    const totalDueCustomers = Number(summaryRows[0]?.total_due_customers || 0);
    const grandTotalPending = roundMoney(summaryRows[0]?.grand_total_pending).toFixed(2);

    const [customers] = await pool.execute(
      `SELECT * FROM (${baseSubquery}) AS due_list
       ORDER BY ${orderByClause}
       LIMIT ${limitNum} OFFSET ${offset}`,
      queryParams
    );

    const formattedCustomers = customers.map((c) => ({
      ...c,
      total_orders: Number(c.total_orders || 0),
      unpaid_orders_count: Number(c.unpaid_orders_count || 0),
    }));

    return {
      data: {
        summary: {
          total_due_customers: totalDueCustomers,
          grand_total_pending: grandTotalPending,
        },
        customers: formattedCustomers,
      },
      pagination: formatPaginationMeta(totalDueCustomers),
    };
  }
}

module.exports = CustomerOrder;

