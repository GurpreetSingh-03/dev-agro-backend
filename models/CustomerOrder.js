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
      `SELECT COALESCE(SUM(amount), 0) AS total_paid,
              COUNT(*) AS total_payments
       FROM customer_payments
       WHERE customer_id = ?`,
      [customerId]
    );

    const totalBilled = roundMoney(billedRows[0]?.total_billed);
    const totalPaid = roundMoney(paidRows[0]?.total_paid);
    const pendingBalance = roundMoney(totalBilled - totalPaid);

    return {
      total_billed: totalBilled.toFixed(2),
      total_paid: totalPaid.toFixed(2),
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
   * Validate available inventory and deduct stock for delivered order items
   */
  static async processStockIssue(connection, { orderId, items, createdBy, notes }) {
    const qtyByProduct = new Map();
    for (const item of items) {
      const pid = Number(item.product_id);
      qtyByProduct.set(pid, (qtyByProduct.get(pid) || 0) + parseFloat(item.quantity));
    }

    for (const [productId, neededQty] of qtyByProduct.entries()) {
      const [prodRows] = await connection.execute(
        `SELECT id, product_name FROM products WHERE id = ? LIMIT 1`,
        [productId]
      );
      if (prodRows.length === 0) {
        throw ApiError.badRequest(`Product with ID ${productId} does not exist.`);
      }

      const [invRows] = await connection.execute(
        `SELECT quantity FROM inventory WHERE product_id = ? FOR UPDATE`,
        [productId]
      );
      const availableQty = invRows.length > 0 ? parseFloat(invRows[0].quantity) : 0;

      if (availableQty < neededQty) {
        throw ApiError.badRequest(
          `Insufficient stock for '${prodRows[0].product_name}'. Available: ${availableQty}, Requested: ${neededQty}.`
        );
      }

      await connection.execute(
        `UPDATE inventory SET quantity = quantity - ? WHERE product_id = ?`,
        [neededQty, productId]
      );
    }

    for (const item of items) {
      await connection.execute(
        `INSERT INTO inventory_movements (
          product_id, movement_type, quantity, reference_type, reference_id, notes, created_by
        ) VALUES (?, 'CUSTOMER_ISSUE', ?, 'CUSTOMER_ORDER', ?, ?, ?)`,
        [
          item.product_id,
          parseFloat(item.quantity),
          orderId,
          notes ? `Customer Order Issue: ${notes}` : `Customer Order Issue for Order #${orderId}`,
          createdBy || null,
        ]
      );
    }
  }

  /**
   * Restore inventory when a previously DELIVERED order is cancelled
   */
  static async processStockRestore(connection, { orderId, items, createdBy, notes }) {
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
          product_id, movement_type, quantity, reference_type, reference_id, notes, created_by
        ) VALUES (?, 'CUSTOMER_RETURN', ?, 'CUSTOMER_ORDER', ?, ?, ?)`,
        [
          item.product_id,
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
      `SELECT coi.*, pr.product_name, pr.sku, pr.uom, un.name AS uom_name, pr.per
       FROM customer_order_items coi
       JOIN products pr ON coi.product_id = pr.id
       LEFT JOIN units un ON pr.uom = un.id
       WHERE coi.order_id = ?
       ORDER BY coi.id ASC`,
      [id]
    );
    order.items = items;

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
            order_id, product_id, quantity, unit_price, gst_percentage
          ) VALUES (?, ?, ?, ?, ?)`,
          [orderId, rItem.product_id, rItem.quantity, rItem.unit_price, rItem.gst_percentage]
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
      conditions.push(`(co.order_number LIKE ? OR c.name LIKE ? OR c.phone LIKE ? OR co.notes LIKE ?)`);
      params.push(term, term, term, term);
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
   * Record a standalone customer payment (partial, full, or general account recovery)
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
      return { payment, customer_ledger: customerLedger };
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
        entry_type: 'PAYMENT',
        id: p.id,
        reference: p.order_number || p.reference_number || `PAY-${p.id}`,
        date: p.payment_date,
        debit: 0,
        credit: roundMoney(p.amount),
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
}

module.exports = CustomerOrder;

