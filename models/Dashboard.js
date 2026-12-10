const { pool } = require('../config/db');

const roundMoney = (val) => Math.round((Number(val) || 0) * 100) / 100;
const formatMoney = (val) => roundMoney(val).toFixed(2);
const calcGrowthPct = (current, previous) => {
  const cur = Number(current) || 0;
  const prev = Number(previous) || 0;
  if (prev === 0) return cur > 0 ? 100 : 0;
  return Number((((cur - prev) / prev) * 100).toFixed(2));
};

const formatDateOnly = (date) => {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const normalizeDateParts = (val) => {
  if (!val) return null;
  if (typeof val === 'string') {
    const match = val.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      return {
        year: Number(match[1]),
        month: Number(match[2]) - 1,
        day: Number(match[3]),
      };
    }
  }
  const d = new Date(val);
  if (isNaN(d.getTime())) return null;
  return {
    year: d.getFullYear(),
    month: d.getMonth(),
    day: d.getDate(),
  };
};

const normalizeStartDate = (val) => {
  const parts = normalizeDateParts(val);
  if (!parts) return null;
  return new Date(parts.year, parts.month, parts.day, 0, 0, 0);
};

const normalizeEndDate = (val) => {
  const parts = normalizeDateParts(val);
  if (!parts) return null;
  return new Date(parts.year, parts.month, parts.day, 23, 59, 59);
};

class Dashboard {
  /**
   * 1. Master Dashboard Overview / KPI Summary
   */
  static async getSummary({
    start_date = null,
    end_date = null,
    low_stock_threshold = 10,
  } = {}) {
    const threshold = Math.max(0, Number(low_stock_threshold) || 10);
    const hasCustomRange = Boolean(start_date || end_date);
    const rangeStart = normalizeStartDate(start_date);
    const rangeEnd = normalizeEndDate(end_date);

    // Date bounds for today, yesterday, this month, last month
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
    const yesterdayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0);
    const yesterdayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 59, 59);

    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
    const monthEnd = todayEnd;
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0);
    const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);

    // Run independent summary queries in parallel
    const [
      [salesPeriodRows],
      [salesBreakdownRows],
      [paymentPeriodRows],
      [receivableRows],
      [purchasePeriodRows],
      [inventoryRows],
      [entityRows],
    ] = await Promise.all([
      // 1A. Sales KPIs across Today / Yesterday / This Month / Last Month / Overall
      pool.execute(
        `SELECT
          SUM(CASE WHEN status != 'CANCELLED' AND order_date BETWEEN ? AND ? THEN total_amount ELSE 0 END) AS today_revenue,
          SUM(CASE WHEN status != 'CANCELLED' AND order_date BETWEEN ? AND ? THEN 1 ELSE 0 END) AS today_orders,
          SUM(CASE WHEN status != 'CANCELLED' AND order_date BETWEEN ? AND ? AND pricing_type = 'SUPER_CASH' THEN total_amount ELSE 0 END) AS today_super_cash,
          SUM(CASE WHEN status != 'CANCELLED' AND order_date BETWEEN ? AND ? AND pricing_type = 'CREDIT' THEN total_amount ELSE 0 END) AS today_credit,

          SUM(CASE WHEN status != 'CANCELLED' AND order_date BETWEEN ? AND ? THEN total_amount ELSE 0 END) AS yesterday_revenue,
          SUM(CASE WHEN status != 'CANCELLED' AND order_date BETWEEN ? AND ? THEN 1 ELSE 0 END) AS yesterday_orders,

          SUM(CASE WHEN status != 'CANCELLED' AND order_date BETWEEN ? AND ? THEN total_amount ELSE 0 END) AS month_revenue,
          SUM(CASE WHEN status != 'CANCELLED' AND order_date BETWEEN ? AND ? THEN 1 ELSE 0 END) AS month_orders,

          SUM(CASE WHEN status != 'CANCELLED' AND order_date BETWEEN ? AND ? THEN total_amount ELSE 0 END) AS last_month_revenue,
          SUM(CASE WHEN status != 'CANCELLED' AND order_date BETWEEN ? AND ? THEN 1 ELSE 0 END) AS last_month_orders,

          SUM(CASE WHEN status != 'CANCELLED' THEN total_amount ELSE 0 END) AS overall_revenue,
          SUM(CASE WHEN status != 'CANCELLED' THEN 1 ELSE 0 END) AS overall_active_orders,
          SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) AS pending_delivery_orders,
          SUM(CASE WHEN status = 'PENDING' THEN total_amount ELSE 0 END) AS pending_delivery_value,
          SUM(CASE WHEN status = 'DELIVERED' THEN 1 ELSE 0 END) AS delivered_orders,
          SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) AS cancelled_orders
        FROM customer_orders`,
        [
          todayStart, todayEnd,
          todayStart, todayEnd,
          todayStart, todayEnd,
          todayStart, todayEnd,
          yesterdayStart, yesterdayEnd,
          yesterdayStart, yesterdayEnd,
          monthStart, monthEnd,
          monthStart, monthEnd,
          lastMonthStart, lastMonthEnd,
          lastMonthStart, lastMonthEnd,
        ]
      ),

      // 1B. Active orders payment status & pricing type split
      pool.execute(
        `SELECT
          SUM(CASE WHEN payment_status = 'PAID' THEN 1 ELSE 0 END) AS paid_orders,
          SUM(CASE WHEN payment_status = 'PARTIAL' THEN 1 ELSE 0 END) AS partial_orders,
          SUM(CASE WHEN payment_status = 'UNPAID' THEN 1 ELSE 0 END) AS unpaid_orders,
          SUM(CASE WHEN pricing_type = 'SUPER_CASH' THEN 1 ELSE 0 END) AS super_cash_orders,
          SUM(CASE WHEN pricing_type = 'SUPER_CASH' THEN total_amount ELSE 0 END) AS super_cash_revenue,
          SUM(CASE WHEN pricing_type = 'CREDIT' THEN 1 ELSE 0 END) AS credit_orders,
          SUM(CASE WHEN pricing_type = 'CREDIT' THEN total_amount ELSE 0 END) AS credit_revenue
        FROM customer_orders
        WHERE status != 'CANCELLED'`
      ),

      // 1C. Customer collections & discounts across periods
      pool.execute(
        `SELECT
          SUM(CASE WHEN payment_type = 'PAYMENT' AND payment_date BETWEEN ? AND ? THEN amount ELSE 0 END) AS today_collected,
          SUM(CASE WHEN payment_type = 'PAYMENT' AND payment_date BETWEEN ? AND ? THEN 1 ELSE 0 END) AS today_payment_count,
          SUM(CASE WHEN payment_type = 'PAYMENT' AND payment_date BETWEEN ? AND ? THEN amount ELSE 0 END) AS yesterday_collected,
          SUM(CASE WHEN payment_type = 'PAYMENT' AND payment_date BETWEEN ? AND ? THEN amount ELSE 0 END) AS month_collected,
          SUM(CASE WHEN payment_type = 'PAYMENT' AND payment_date BETWEEN ? AND ? THEN amount ELSE 0 END) AS last_month_collected,
          SUM(CASE WHEN payment_type = 'PAYMENT' THEN amount ELSE 0 END) AS total_collected,
          SUM(CASE WHEN payment_type = 'DISCOUNT' THEN amount ELSE 0 END) AS total_discount,
          COUNT(CASE WHEN payment_type = 'PAYMENT' THEN 1 END) AS total_payment_count
        FROM customer_payments`,
        [
          todayStart, todayEnd,
          todayStart, todayEnd,
          yesterdayStart, yesterdayEnd,
          monthStart, monthEnd,
          lastMonthStart, lastMonthEnd,
        ]
      ),

      // 1D. True per-customer receivables & advance credit summary
      pool.execute(
        `SELECT
          COALESCE(SUM(CASE WHEN net_balance > 0 THEN net_balance ELSE 0 END), 0) AS total_market_due,
          COALESCE(SUM(CASE WHEN net_balance < 0 THEN ABS(net_balance) ELSE 0 END), 0) AS total_advance_credit,
          COUNT(CASE WHEN net_balance > 0 THEN 1 END) AS due_customers_count,
          MIN(CASE WHEN net_balance > 0 THEN oldest_due_order_date ELSE NULL END) AS oldest_due_date
        FROM (
          SELECT
            c.id,
            ROUND(COALESCE(o.billed, 0) - COALESCE(p.paid, 0) - COALESCE(p.discount, 0), 2) AS net_balance,
            o.oldest_due_order_date
          FROM customers c
          LEFT JOIN (
            SELECT
              customer_id,
              SUM(total_amount) AS billed,
              MIN(CASE WHEN payment_status IN ('UNPAID', 'PARTIAL') THEN order_date ELSE NULL END) AS oldest_due_order_date
            FROM customer_orders
            WHERE status != 'CANCELLED'
            GROUP BY customer_id
          ) o ON c.id = o.customer_id
          LEFT JOIN (
            SELECT
              customer_id,
              SUM(CASE WHEN payment_type = 'PAYMENT' THEN amount ELSE 0 END) AS paid,
              SUM(CASE WHEN payment_type = 'DISCOUNT' THEN amount ELSE 0 END) AS discount
            FROM customer_payments
            GROUP BY customer_id
          ) p ON c.id = p.customer_id
        ) AS cust_balances`
      ),

      // 1E. Purchases KPIs
      pool.execute(
        `SELECT
          SUM(CASE WHEN purchase_date BETWEEN ? AND ? THEN total_amount ELSE 0 END) AS today_purchased,
          SUM(CASE WHEN purchase_date BETWEEN ? AND ? THEN 1 ELSE 0 END) AS today_purchases,
          SUM(CASE WHEN purchase_date BETWEEN ? AND ? THEN total_amount ELSE 0 END) AS month_purchased,
          SUM(CASE WHEN purchase_date BETWEEN ? AND ? THEN 1 ELSE 0 END) AS month_purchases,
          SUM(CASE WHEN purchase_date BETWEEN ? AND ? THEN total_amount ELSE 0 END) AS last_month_purchased,
          COALESCE(SUM(total_amount), 0) AS overall_purchased,
          COUNT(*) AS overall_purchases,
          SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) AS pending_purchases,
          SUM(CASE WHEN status = 'PENDING' THEN total_amount ELSE 0 END) AS pending_purchases_value,
          SUM(CASE WHEN status = 'DELIVERED' THEN 1 ELSE 0 END) AS delivered_purchases
        FROM purchases`,
        [
          todayStart, todayEnd,
          todayStart, todayEnd,
          monthStart, monthEnd,
          monthStart, monthEnd,
          lastMonthStart, lastMonthEnd,
        ]
      ),

      // 1F. Inventory health & valuation
      pool.execute(
        `SELECT
          COUNT(*) AS total_active_products,
          SUM(CASE WHEN COALESCE(i.quantity, 0) > ? THEN 1 ELSE 0 END) AS healthy_stock_products,
          SUM(CASE WHEN COALESCE(i.quantity, 0) > 0 AND COALESCE(i.quantity, 0) <= ? THEN 1 ELSE 0 END) AS low_stock_products,
          SUM(CASE WHEN COALESCE(i.quantity, 0) <= 0 THEN 1 ELSE 0 END) AS out_of_stock_products,
          COALESCE(SUM(GREATEST(0, COALESCE(i.quantity, 0))), 0) AS total_units_in_stock,
          COALESCE(SUM(GREATEST(0, COALESCE(i.quantity, 0)) * p.super_cash_net_price), 0) AS stock_value_super_cash,
          COALESCE(SUM(GREATEST(0, COALESCE(i.quantity, 0)) * p.credit_net_price), 0) AS stock_value_credit
        FROM products p
        LEFT JOIN inventory i ON p.id = i.product_id
        WHERE p.status = 'ACTIVE'`,
        [threshold, threshold]
      ),

      // 1G. Master entity counts
      pool.execute(
        `SELECT
          (SELECT COUNT(*) FROM customers WHERE status = 'ACTIVE') AS active_customers,
          (SELECT COUNT(*) FROM customers WHERE status = 'INACTIVE') AS inactive_customers,
          (SELECT COUNT(*) FROM suppliers WHERE status = 'ACTIVE') AS active_suppliers,
          (SELECT COUNT(*) FROM suppliers WHERE status = 'INACTIVE') AS inactive_suppliers,
          (SELECT COUNT(*) FROM products WHERE status = 'ACTIVE') AS active_products,
          (SELECT COUNT(*) FROM products WHERE status = 'INACTIVE') AS inactive_products,
          (SELECT COUNT(*) FROM users WHERE role = 'STAFF' AND status = 'ACTIVE') AS active_staff`
      ),
    ]);

    const s = salesPeriodRows[0] || {};
    const sb = salesBreakdownRows[0] || {};
    const pay = paymentPeriodRows[0] || {};
    const rec = receivableRows[0] || {};
    const pur = purchasePeriodRows[0] || {};
    const inv = inventoryRows[0] || {};
    const ent = entityRows[0] || {};

    const overallActiveOrders = Number(s.overall_active_orders || 0);
    const overallRevenue = roundMoney(s.overall_revenue);
    const totalCollected = roundMoney(pay.total_collected);
    const totalDiscount = roundMoney(pay.total_discount);
    const collectionRatePct =
      overallRevenue > 0
        ? Number(Math.min(100, ((totalCollected + totalDiscount) / overallRevenue) * 100).toFixed(2))
        : 0;

    // Optional filtered date-range summary
    let filteredRange = null;
    if (hasCustomRange) {
      const orderConds = [`status != 'CANCELLED'`];
      const orderParams = [];
      const payConds = [];
      const payParams = [];
      const purConds = [];
      const purParams = [];

      if (rangeStart) {
        orderConds.push('order_date >= ?');
        orderParams.push(rangeStart);
        payConds.push('payment_date >= ?');
        payParams.push(rangeStart);
        purConds.push('purchase_date >= ?');
        purParams.push(rangeStart);
      }
      if (rangeEnd) {
        orderConds.push('order_date <= ?');
        orderParams.push(rangeEnd);
        payConds.push('payment_date <= ?');
        payParams.push(rangeEnd);
        purConds.push('purchase_date <= ?');
        purParams.push(rangeEnd);
      }

      const [
        [rSales],
        [rPay],
        [rPur],
      ] = await Promise.all([
        pool.execute(
          `SELECT COUNT(*) AS orders_count, COALESCE(SUM(total_amount), 0) AS revenue
           FROM customer_orders WHERE ${orderConds.join(' AND ')}`,
          orderParams
        ),
        pool.execute(
          `SELECT
             COALESCE(SUM(CASE WHEN payment_type = 'PAYMENT' THEN amount ELSE 0 END), 0) AS collected,
             COALESCE(SUM(CASE WHEN payment_type = 'DISCOUNT' THEN amount ELSE 0 END), 0) AS discount,
             COUNT(CASE WHEN payment_type = 'PAYMENT' THEN 1 END) AS payments_count
           FROM customer_payments ${payConds.length ? `WHERE ${payConds.join(' AND ')}` : ''}`,
          payParams
        ),
        pool.execute(
          `SELECT COUNT(*) AS purchases_count, COALESCE(SUM(total_amount), 0) AS purchased
           FROM purchases ${purConds.length ? `WHERE ${purConds.join(' AND ')}` : ''}`,
          purParams
        ),
      ]);

      const rangeRevenue = roundMoney(rSales[0]?.revenue);
      const rangeCollected = roundMoney(rPay[0]?.collected);
      const rangePurchased = roundMoney(rPur[0]?.purchased);

      filteredRange = {
        start_date: rangeStart ? formatDateOnly(rangeStart) : null,
        end_date: rangeEnd ? formatDateOnly(rangeEnd) : null,
        sales_revenue: formatMoney(rangeRevenue),
        sales_orders_count: Number(rSales[0]?.orders_count || 0),
        collected_amount: formatMoney(rangeCollected),
        discount_given: formatMoney(rPay[0]?.discount),
        payments_count: Number(rPay[0]?.payments_count || 0),
        purchase_amount: formatMoney(rangePurchased),
        purchases_count: Number(rPur[0]?.purchases_count || 0),
        net_cash_flow: formatMoney(rangeCollected - rangePurchased),
      };
    }

    return {
      sales: {
        today: {
          revenue: formatMoney(s.today_revenue),
          orders_count: Number(s.today_orders || 0),
          super_cash_revenue: formatMoney(s.today_super_cash),
          credit_revenue: formatMoney(s.today_credit),
          growth_vs_yesterday_pct: calcGrowthPct(s.today_revenue, s.yesterday_revenue),
        },
        this_month: {
          revenue: formatMoney(s.month_revenue),
          orders_count: Number(s.month_orders || 0),
          growth_vs_last_month_pct: calcGrowthPct(s.month_revenue, s.last_month_revenue),
        },
        overall: {
          total_revenue: formatMoney(overallRevenue),
          orders_count: overallActiveOrders,
          avg_order_value: formatMoney(overallActiveOrders > 0 ? overallRevenue / overallActiveOrders : 0),
          pending_delivery_orders: Number(s.pending_delivery_orders || 0),
          pending_delivery_value: formatMoney(s.pending_delivery_value),
          delivered_orders: Number(s.delivered_orders || 0),
          cancelled_orders: Number(s.cancelled_orders || 0),
        },
        payment_status_split: {
          paid_orders: Number(sb.paid_orders || 0),
          partial_orders: Number(sb.partial_orders || 0),
          unpaid_orders: Number(sb.unpaid_orders || 0),
        },
        pricing_type_split: {
          super_cash: {
            orders_count: Number(sb.super_cash_orders || 0),
            revenue: formatMoney(sb.super_cash_revenue),
          },
          credit: {
            orders_count: Number(sb.credit_orders || 0),
            revenue: formatMoney(sb.credit_revenue),
          },
        },
      },
      collections_and_receivables: {
        today_collected: formatMoney(pay.today_collected),
        today_payments_count: Number(pay.today_payment_count || 0),
        collection_growth_vs_yesterday_pct: calcGrowthPct(pay.today_collected, pay.yesterday_collected),
        this_month_collected: formatMoney(pay.month_collected),
        collection_growth_vs_last_month_pct: calcGrowthPct(pay.month_collected, pay.last_month_collected),
        total_collected: formatMoney(totalCollected),
        total_discount_given: formatMoney(totalDiscount),
        total_payments_count: Number(pay.total_payment_count || 0),
        total_market_due: formatMoney(rec.total_market_due),
        total_advance_credit: formatMoney(rec.total_advance_credit),
        customers_with_due_count: Number(rec.due_customers_count || 0),
        oldest_due_date: rec.oldest_due_date || null,
        collection_rate_pct: collectionRatePct,
      },
      purchases: {
        today_purchased: formatMoney(pur.today_purchased),
        today_orders_count: Number(pur.today_purchases || 0),
        this_month_purchased: formatMoney(pur.month_purchased),
        this_month_orders_count: Number(pur.month_purchases || 0),
        growth_vs_last_month_pct: calcGrowthPct(pur.month_purchased, pur.last_month_purchased),
        overall_purchased: formatMoney(pur.overall_purchased),
        overall_orders_count: Number(pur.overall_purchases || 0),
        pending_deliveries_count: Number(pur.pending_purchases || 0),
        pending_deliveries_value: formatMoney(pur.pending_purchases_value),
        delivered_count: Number(pur.delivered_purchases || 0),
      },
      cash_flow: {
        today_net: formatMoney(Number(pay.today_collected || 0) - Number(pur.today_purchased || 0)),
        this_month_net: formatMoney(Number(pay.month_collected || 0) - Number(pur.month_purchased || 0)),
        overall_net: formatMoney(totalCollected - Number(pur.overall_purchased || 0)),
      },
      inventory: {
        low_stock_threshold: threshold,
        total_active_products: Number(inv.total_active_products || 0),
        healthy_stock_products: Number(inv.healthy_stock_products || 0),
        low_stock_products: Number(inv.low_stock_products || 0),
        out_of_stock_products: Number(inv.out_of_stock_products || 0),
        total_units_in_stock: Number(Number(inv.total_units_in_stock || 0).toFixed(3)),
        stock_value_super_cash: formatMoney(inv.stock_value_super_cash),
        stock_value_credit: formatMoney(inv.stock_value_credit),
      },
      entities: {
        active_customers: Number(ent.active_customers || 0),
        inactive_customers: Number(ent.inactive_customers || 0),
        active_suppliers: Number(ent.active_suppliers || 0),
        inactive_suppliers: Number(ent.inactive_suppliers || 0),
        active_products: Number(ent.active_products || 0),
        inactive_products: Number(ent.inactive_products || 0),
        active_staff: Number(ent.active_staff || 0),
      },
      alerts_count: {
        out_of_stock_products: Number(inv.out_of_stock_products || 0),
        low_stock_products: Number(inv.low_stock_products || 0),
        pending_customer_orders: Number(s.pending_delivery_orders || 0),
        pending_purchases: Number(pur.pending_purchases || 0),
        customers_with_due: Number(rec.due_customers_count || 0),
      },
      filtered_range: filteredRange,
    };
  }

  /**
   * 2. Dashboard Charts & Breakdown Analytics
   */
  static async getCharts({
    period = 'day',
    start_date = null,
    end_date = null,
  } = {}) {
    const cleanPeriod = ['day', 'month', 'year'].includes(period) ? period : 'day';
    const now = new Date();

    let rangeStart = normalizeStartDate(start_date);
    let rangeEnd = normalizeEndDate(end_date) || new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

    if (!rangeStart) {
      if (cleanPeriod === 'day') {
        rangeStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29, 0, 0, 0);
      } else if (cleanPeriod === 'month') {
        rangeStart = new Date(now.getFullYear(), now.getMonth() - 11, 1, 0, 0, 0);
      } else {
        rangeStart = new Date(now.getFullYear() - 4, 0, 1, 0, 0, 0);
      }
    }

    const formatExprMap = {
      day: '%Y-%m-%d',
      month: '%Y-%m',
      year: '%Y',
    };
    const sqlFormat = formatExprMap[cleanPeriod];

    const [
      [salesSeries],
      [paymentSeries],
      [purchaseSeries],
      [paymentModeRows],
      [segmentRows],
      [pricingRows],
    ] = await Promise.all([
      pool.execute(
        `SELECT
           DATE_FORMAT(order_date, '${sqlFormat}') AS period_key,
           COUNT(*) AS orders_count,
           COALESCE(SUM(total_amount), 0) AS sales_amount
         FROM customer_orders
         WHERE status != 'CANCELLED' AND order_date BETWEEN ? AND ?
         GROUP BY period_key
         ORDER BY period_key ASC`,
        [rangeStart, rangeEnd]
      ),
      pool.execute(
        `SELECT
           DATE_FORMAT(payment_date, '${sqlFormat}') AS period_key,
           COUNT(CASE WHEN payment_type = 'PAYMENT' THEN 1 END) AS payments_count,
           COALESCE(SUM(CASE WHEN payment_type = 'PAYMENT' THEN amount ELSE 0 END), 0) AS collected_amount,
           COALESCE(SUM(CASE WHEN payment_type = 'DISCOUNT' THEN amount ELSE 0 END), 0) AS discount_amount
         FROM customer_payments
         WHERE payment_date BETWEEN ? AND ?
         GROUP BY period_key
         ORDER BY period_key ASC`,
        [rangeStart, rangeEnd]
      ),
      pool.execute(
        `SELECT
           DATE_FORMAT(purchase_date, '${sqlFormat}') AS period_key,
           COUNT(*) AS purchases_count,
           COALESCE(SUM(total_amount), 0) AS purchase_amount
         FROM purchases
         WHERE purchase_date BETWEEN ? AND ?
         GROUP BY period_key
         ORDER BY period_key ASC`,
        [rangeStart, rangeEnd]
      ),
      pool.execute(
        `SELECT
           payment_mode,
           COUNT(*) AS transactions_count,
           COALESCE(SUM(amount), 0) AS total_amount
         FROM customer_payments
         WHERE payment_type = 'PAYMENT' AND payment_date BETWEEN ? AND ?
         GROUP BY payment_mode
         ORDER BY total_amount DESC`,
        [rangeStart, rangeEnd]
      ),
      pool.execute(
        `SELECT
           COALESCE(ps.name, p.segment, 'Other') AS segment_name,
           COUNT(DISTINCT co.id) AS orders_count,
           COALESCE(SUM(coi.quantity), 0) AS total_quantity,
           COALESCE(SUM(coi.total_amount), 0) AS total_revenue
         FROM customer_order_items coi
         JOIN customer_orders co ON coi.order_id = co.id
         JOIN products p ON coi.product_id = p.id
         LEFT JOIN product_segments ps ON p.segment_id = ps.id
         WHERE co.status != 'CANCELLED' AND co.order_date BETWEEN ? AND ?
         GROUP BY segment_name
         ORDER BY total_revenue DESC`,
        [rangeStart, rangeEnd]
      ),
      pool.execute(
        `SELECT
           pricing_type,
           COUNT(*) AS orders_count,
           COALESCE(SUM(total_amount), 0) AS total_revenue
         FROM customer_orders
         WHERE status != 'CANCELLED' AND order_date BETWEEN ? AND ?
         GROUP BY pricing_type
         ORDER BY total_revenue DESC`,
        [rangeStart, rangeEnd]
      ),
    ]);

    // Build continuous period keys when practical (for day & month), plus merge any out-of-band keys
    const bucketMap = new Map();

    const ensureBucket = (key) => {
      if (!bucketMap.has(key)) {
        bucketMap.set(key, {
          period_key: key,
          sales_amount: '0.00',
          sales_count: 0,
          collected_amount: '0.00',
          discount_amount: '0.00',
          payments_count: 0,
          purchase_amount: '0.00',
          purchases_count: 0,
        });
      }
      return bucketMap.get(key);
    };

    if (cleanPeriod === 'day') {
      const diffDays = Math.ceil((rangeEnd - rangeStart) / (1000 * 60 * 60 * 24));
      if (diffDays <= 95) {
        const cursor = new Date(rangeStart);
        while (cursor <= rangeEnd) {
          ensureBucket(formatDateOnly(cursor));
          cursor.setDate(cursor.getDate() + 1);
        }
      }
    } else if (cleanPeriod === 'month') {
      const cursor = new Date(rangeStart.getFullYear(), rangeStart.getMonth(), 1);
      const endMonth = new Date(rangeEnd.getFullYear(), rangeEnd.getMonth(), 1);
      let guard = 0;
      while (cursor <= endMonth && guard < 36) {
        const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
        ensureBucket(key);
        cursor.setMonth(cursor.getMonth() + 1);
        guard++;
      }
    }

    for (const row of salesSeries) {
      const b = ensureBucket(row.period_key);
      b.sales_amount = formatMoney(row.sales_amount);
      b.sales_count = Number(row.orders_count || 0);
    }

    for (const row of paymentSeries) {
      const b = ensureBucket(row.period_key);
      b.collected_amount = formatMoney(row.collected_amount);
      b.discount_amount = formatMoney(row.discount_amount);
      b.payments_count = Number(row.payments_count || 0);
    }

    for (const row of purchaseSeries) {
      const b = ensureBucket(row.period_key);
      b.purchase_amount = formatMoney(row.purchase_amount);
      b.purchases_count = Number(row.purchases_count || 0);
    }

    const timeline = Array.from(bucketMap.values()).sort((a, b) =>
      a.period_key.localeCompare(b.period_key)
    );

    const totalCollectedInRange = paymentModeRows.reduce((acc, r) => acc + Number(r.total_amount || 0), 0);
    const paymentModesBreakdown = paymentModeRows.map((r) => {
      const amt = roundMoney(r.total_amount);
      return {
        payment_mode: r.payment_mode,
        transactions_count: Number(r.transactions_count || 0),
        total_amount: formatMoney(amt),
        percentage: totalCollectedInRange > 0 ? Number(((amt / totalCollectedInRange) * 100).toFixed(2)) : 0,
      };
    });

    const totalSegmentRevenue = segmentRows.reduce((acc, r) => acc + Number(r.total_revenue || 0), 0);
    const segmentWiseSales = segmentRows.map((r) => {
      const rev = roundMoney(r.total_revenue);
      return {
        segment_name: r.segment_name,
        orders_count: Number(r.orders_count || 0),
        total_quantity: Number(Number(r.total_quantity || 0).toFixed(3)),
        total_revenue: formatMoney(rev),
        percentage: totalSegmentRevenue > 0 ? Number(((rev / totalSegmentRevenue) * 100).toFixed(2)) : 0,
      };
    });

    const totalPricingRevenue = pricingRows.reduce((acc, r) => acc + Number(r.total_revenue || 0), 0);
    const pricingTypeBreakdown = pricingRows.map((r) => {
      const rev = roundMoney(r.total_revenue);
      return {
        pricing_type: r.pricing_type,
        orders_count: Number(r.orders_count || 0),
        total_revenue: formatMoney(rev),
        percentage: totalPricingRevenue > 0 ? Number(((rev / totalPricingRevenue) * 100).toFixed(2)) : 0,
      };
    });

    return {
      filters: {
        period: cleanPeriod,
        start_date: formatDateOnly(rangeStart),
        end_date: formatDateOnly(rangeEnd),
      },
      timeline,
      payment_modes_breakdown: paymentModesBreakdown,
      segment_wise_sales: segmentWiseSales,
      pricing_type_breakdown: pricingTypeBreakdown,
    };
  }

  /**
   * 3. Top Performers, Receivables Aging & Business Rankings
   */
  static async getTopPerformers({
    start_date = null,
    end_date = null,
    limit = 5,
  } = {}) {
    const cleanLimit = Math.min(50, Math.max(1, parseInt(limit, 10) || 5));
    const rangeStart = normalizeStartDate(start_date);
    const rangeEnd = normalizeEndDate(end_date);

    const orderDateConds = [`co.status != 'CANCELLED'`];
    const orderDateParams = [];
    const purDateConds = [];
    const purDateParams = [];

    if (rangeStart) {
      orderDateConds.push('co.order_date >= ?');
      orderDateParams.push(rangeStart);
      purDateConds.push('p.purchase_date >= ?');
      purDateParams.push(rangeStart);
    }
    if (rangeEnd) {
      orderDateConds.push('co.order_date <= ?');
      orderDateParams.push(rangeEnd);
      purDateConds.push('p.purchase_date <= ?');
      purDateParams.push(rangeEnd);
    }

    const orderWhere = `WHERE ${orderDateConds.join(' AND ')}`;
    const purWhere = purDateConds.length ? `WHERE ${purDateConds.join(' AND ')}` : '';

    const [
      [topProductsByRevenue],
      [topProductsByQty],
      [topCustomersByBusiness],
      [topDueCustomers],
      [agingRows],
      [topSuppliers],
    ] = await Promise.all([
      pool.execute(
        `SELECT
           pr.id AS product_id,
           pr.product_name,
           pr.sku,
           COALESCE(ps.name, pr.segment, 'Other') AS segment_name,
           un.name AS uom_name,
           COALESCE(i.quantity, 0.000) AS current_stock,
           COUNT(DISTINCT co.id) AS orders_count,
           SUM(coi.quantity) AS total_quantity_sold,
           SUM(coi.total_amount) AS total_revenue
         FROM customer_order_items coi
         JOIN customer_orders co ON coi.order_id = co.id
         JOIN products pr ON coi.product_id = pr.id
         LEFT JOIN product_segments ps ON pr.segment_id = ps.id
         LEFT JOIN units un ON pr.uom = un.id
         LEFT JOIN inventory i ON pr.id = i.product_id
         ${orderWhere}
         GROUP BY pr.id, pr.product_name, pr.sku, segment_name, un.name, i.quantity
         ORDER BY total_revenue DESC
         LIMIT ${cleanLimit}`,
        orderDateParams
      ),
      pool.execute(
        `SELECT
           pr.id AS product_id,
           pr.product_name,
           pr.sku,
           COALESCE(ps.name, pr.segment, 'Other') AS segment_name,
           un.name AS uom_name,
           COALESCE(i.quantity, 0.000) AS current_stock,
           COUNT(DISTINCT co.id) AS orders_count,
           SUM(coi.quantity) AS total_quantity_sold,
           SUM(coi.total_amount) AS total_revenue
         FROM customer_order_items coi
         JOIN customer_orders co ON coi.order_id = co.id
         JOIN products pr ON coi.product_id = pr.id
         LEFT JOIN product_segments ps ON pr.segment_id = ps.id
         LEFT JOIN units un ON pr.uom = un.id
         LEFT JOIN inventory i ON pr.id = i.product_id
         ${orderWhere}
         GROUP BY pr.id, pr.product_name, pr.sku, segment_name, un.name, i.quantity
         ORDER BY total_quantity_sold DESC
         LIMIT ${cleanLimit}`,
        orderDateParams
      ),
      pool.execute(
        `SELECT
           c.id AS customer_id,
           c.name AS customer_name,
           c.phone,
           c.address,
           COUNT(co.id) AS orders_count,
           COALESCE(SUM(co.total_amount), 0) AS total_billed,
           COALESCE(SUM(co.paid_amount), 0) AS total_paid_against_orders,
           GREATEST(0, COALESCE(SUM(co.total_amount), 0) - COALESCE(SUM(co.paid_amount), 0)) AS pending_balance,
           MAX(co.order_date) AS last_order_date
         FROM customer_orders co
         JOIN customers c ON co.customer_id = c.id
         ${orderWhere}
         GROUP BY c.id, c.name, c.phone, c.address
         ORDER BY total_billed DESC
         LIMIT ${cleanLimit}`,
        orderDateParams
      ),
      pool.execute(
        `SELECT * FROM (
           SELECT
             c.id AS customer_id,
             c.name AS customer_name,
             c.phone,
             c.address,
             COALESCE(o.unpaid_orders_count, 0) AS unpaid_orders_count,
             ROUND(COALESCE(o.total_billed, 0), 2) AS total_billed,
             ROUND(COALESCE(p.total_paid, 0), 2) AS total_paid,
             ROUND(COALESCE(o.total_billed, 0) - COALESCE(p.total_paid, 0) - COALESCE(p.total_discount, 0), 2) AS pending_balance,
             o.oldest_due_order_date,
             DATEDIFF(NOW(), o.oldest_due_order_date) AS days_overdue
           FROM customers c
           LEFT JOIN (
             SELECT
               customer_id,
               SUM(CASE WHEN payment_status IN ('UNPAID', 'PARTIAL') THEN 1 ELSE 0 END) AS unpaid_orders_count,
               SUM(total_amount) AS total_billed,
               MIN(CASE WHEN payment_status IN ('UNPAID', 'PARTIAL') THEN order_date ELSE NULL END) AS oldest_due_order_date
             FROM customer_orders
             WHERE status != 'CANCELLED'
             GROUP BY customer_id
           ) o ON c.id = o.customer_id
           LEFT JOIN (
             SELECT
               customer_id,
               SUM(CASE WHEN payment_type = 'PAYMENT' THEN amount ELSE 0 END) AS total_paid,
               SUM(CASE WHEN payment_type = 'DISCOUNT' THEN amount ELSE 0 END) AS total_discount
             FROM customer_payments
             GROUP BY customer_id
           ) p ON c.id = p.customer_id
         ) AS due_summary
         WHERE pending_balance > 0
         ORDER BY pending_balance DESC
         LIMIT ${cleanLimit}`
      ),
      pool.execute(
        `SELECT
           SUM(CASE WHEN DATEDIFF(NOW(), order_date) <= 7 THEN 1 ELSE 0 END) AS bucket_0_7_count,
           COALESCE(SUM(CASE WHEN DATEDIFF(NOW(), order_date) <= 7 THEN GREATEST(0, total_amount - paid_amount) ELSE 0 END), 0) AS bucket_0_7_amount,
           SUM(CASE WHEN DATEDIFF(NOW(), order_date) BETWEEN 8 AND 30 THEN 1 ELSE 0 END) AS bucket_8_30_count,
           COALESCE(SUM(CASE WHEN DATEDIFF(NOW(), order_date) BETWEEN 8 AND 30 THEN GREATEST(0, total_amount - paid_amount) ELSE 0 END), 0) AS bucket_8_30_amount,
           SUM(CASE WHEN DATEDIFF(NOW(), order_date) BETWEEN 31 AND 60 THEN 1 ELSE 0 END) AS bucket_31_60_count,
           COALESCE(SUM(CASE WHEN DATEDIFF(NOW(), order_date) BETWEEN 31 AND 60 THEN GREATEST(0, total_amount - paid_amount) ELSE 0 END), 0) AS bucket_31_60_amount,
           SUM(CASE WHEN DATEDIFF(NOW(), order_date) > 60 THEN 1 ELSE 0 END) AS bucket_60_plus_count,
           COALESCE(SUM(CASE WHEN DATEDIFF(NOW(), order_date) > 60 THEN GREATEST(0, total_amount - paid_amount) ELSE 0 END), 0) AS bucket_60_plus_amount
         FROM customer_orders
         WHERE status != 'CANCELLED'
           AND payment_status IN ('UNPAID', 'PARTIAL')
           AND (total_amount - paid_amount) > 0`
      ),
      pool.execute(
        `SELECT
           s.id AS supplier_id,
           s.name AS supplier_name,
           s.phone,
           COUNT(p.id) AS purchase_orders_count,
           SUM(CASE WHEN p.status = 'PENDING' THEN 1 ELSE 0 END) AS pending_orders_count,
           COALESCE(SUM(p.total_amount), 0) AS total_purchased,
           MAX(p.purchase_date) AS last_purchase_date
         FROM purchases p
         JOIN suppliers s ON p.supplier_id = s.id
         ${purWhere}
         GROUP BY s.id, s.name, s.phone
         ORDER BY total_purchased DESC
         LIMIT ${cleanLimit}`,
        purDateParams
      ),
    ]);

    const formatProductRow = (r) => ({
      product_id: r.product_id,
      product_name: r.product_name,
      sku: r.sku,
      segment_name: r.segment_name,
      uom_name: r.uom_name,
      current_stock: Number(Number(r.current_stock || 0).toFixed(3)),
      orders_count: Number(r.orders_count || 0),
      total_quantity_sold: Number(Number(r.total_quantity_sold || 0).toFixed(3)),
      total_revenue: formatMoney(r.total_revenue),
    });

    const a = agingRows[0] || {};

    return {
      filters: {
        start_date: rangeStart ? formatDateOnly(rangeStart) : null,
        end_date: rangeEnd ? formatDateOnly(rangeEnd) : null,
        limit: cleanLimit,
      },
      top_products_by_revenue: topProductsByRevenue.map(formatProductRow),
      top_products_by_quantity: topProductsByQty.map(formatProductRow),
      top_customers_by_business: topCustomersByBusiness.map((c) => ({
        customer_id: c.customer_id,
        customer_name: c.customer_name,
        phone: c.phone,
        address: c.address,
        orders_count: Number(c.orders_count || 0),
        total_billed: formatMoney(c.total_billed),
        total_paid: formatMoney(c.total_paid_against_orders),
        pending_balance: formatMoney(c.pending_balance),
        last_order_date: c.last_order_date,
      })),
      top_due_customers: topDueCustomers.map((c) => ({
        customer_id: c.customer_id,
        customer_name: c.customer_name,
        phone: c.phone,
        address: c.address,
        unpaid_orders_count: Number(c.unpaid_orders_count || 0),
        total_billed: formatMoney(c.total_billed),
        total_paid: formatMoney(c.total_paid),
        pending_balance: formatMoney(c.pending_balance),
        oldest_due_order_date: c.oldest_due_order_date,
        days_overdue: c.days_overdue !== null ? Math.max(0, Number(c.days_overdue)) : 0,
      })),
      receivables_aging: {
        days_0_7: {
          orders_count: Number(a.bucket_0_7_count || 0),
          due_amount: formatMoney(a.bucket_0_7_amount),
        },
        days_8_30: {
          orders_count: Number(a.bucket_8_30_count || 0),
          due_amount: formatMoney(a.bucket_8_30_amount),
        },
        days_31_60: {
          orders_count: Number(a.bucket_31_60_count || 0),
          due_amount: formatMoney(a.bucket_31_60_amount),
        },
        days_60_plus: {
          orders_count: Number(a.bucket_60_plus_count || 0),
          due_amount: formatMoney(a.bucket_60_plus_amount),
        },
      },
      top_suppliers: topSuppliers.map((sup) => ({
        supplier_id: sup.supplier_id,
        supplier_name: sup.supplier_name,
        phone: sup.phone,
        purchase_orders_count: Number(sup.purchase_orders_count || 0),
        pending_orders_count: Number(sup.pending_orders_count || 0),
        total_purchased: formatMoney(sup.total_purchased),
        last_purchase_date: sup.last_purchase_date,
      })),
    };
  }

  /**
   * 4. Actionable Operational Alerts
   */
  static async getAlerts({
    low_stock_threshold = 10,
    overdue_days = 15,
    limit = 10,
  } = {}) {
    const threshold = Math.max(0, Number(low_stock_threshold) || 10);
    const minOverdueDays = Math.max(1, parseInt(overdue_days, 10) || 15);
    const cleanLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));

    const [
      [outOfStockItems],
      [lowStockItems],
      [pendingCustomerOrders],
      [pendingPurchaseOrders],
      [overdueCustomers],
    ] = await Promise.all([
      pool.execute(
        `SELECT
           p.id AS product_id,
           p.product_name,
           p.sku,
           COALESCE(ps.name, p.segment, 'Other') AS segment_name,
           u.name AS uom_name,
           COALESCE(i.quantity, 0.000) AS current_stock,
           p.super_cash_net_price,
           p.credit_net_price
         FROM products p
         LEFT JOIN inventory i ON p.id = i.product_id
         LEFT JOIN product_segments ps ON p.segment_id = ps.id
         LEFT JOIN units u ON p.uom = u.id
         WHERE p.status = 'ACTIVE' AND COALESCE(i.quantity, 0) <= 0
         ORDER BY p.product_name ASC
         LIMIT ${cleanLimit}`
      ),
      pool.execute(
        `SELECT
           p.id AS product_id,
           p.product_name,
           p.sku,
           COALESCE(ps.name, p.segment, 'Other') AS segment_name,
           u.name AS uom_name,
           COALESCE(i.quantity, 0.000) AS current_stock,
           p.super_cash_net_price,
           p.credit_net_price
         FROM products p
         LEFT JOIN inventory i ON p.id = i.product_id
         LEFT JOIN product_segments ps ON p.segment_id = ps.id
         LEFT JOIN units u ON p.uom = u.id
         WHERE p.status = 'ACTIVE' AND COALESCE(i.quantity, 0) > 0 AND COALESCE(i.quantity, 0) <= ?
         ORDER BY current_stock ASC, p.product_name ASC
         LIMIT ${cleanLimit}`,
        [threshold]
      ),
      pool.execute(
        `SELECT
           co.id,
           co.order_number,
           co.order_date,
           co.customer_id,
           c.name AS customer_name,
           c.phone AS customer_phone,
           co.total_amount,
           co.paid_amount,
           co.payment_status,
           DATEDIFF(NOW(), co.order_date) AS days_pending
         FROM customer_orders co
         JOIN customers c ON co.customer_id = c.id
         WHERE co.status = 'PENDING'
         ORDER BY co.order_date ASC, co.id ASC
         LIMIT ${cleanLimit}`
      ),
      pool.execute(
        `SELECT
           p.id,
           p.purchase_number,
           p.purchase_date,
           p.supplier_id,
           s.name AS supplier_name,
           s.phone AS supplier_phone,
           p.total_amount,
           DATEDIFF(NOW(), p.purchase_date) AS days_pending
         FROM purchases p
         LEFT JOIN suppliers s ON p.supplier_id = s.id
         WHERE p.status = 'PENDING'
         ORDER BY p.purchase_date ASC, p.id ASC
         LIMIT ${cleanLimit}`
      ),
      pool.execute(
        `SELECT * FROM (
           SELECT
             c.id AS customer_id,
             c.name AS customer_name,
             c.phone,
             COALESCE(o.unpaid_orders_count, 0) AS unpaid_orders_count,
             ROUND(COALESCE(o.total_billed, 0) - COALESCE(p.total_paid, 0) - COALESCE(p.total_discount, 0), 2) AS pending_balance,
             o.oldest_due_order_date,
             DATEDIFF(NOW(), o.oldest_due_order_date) AS days_overdue
           FROM customers c
           LEFT JOIN (
             SELECT
               customer_id,
               SUM(CASE WHEN payment_status IN ('UNPAID', 'PARTIAL') THEN 1 ELSE 0 END) AS unpaid_orders_count,
               SUM(total_amount) AS total_billed,
               MIN(CASE WHEN payment_status IN ('UNPAID', 'PARTIAL') THEN order_date ELSE NULL END) AS oldest_due_order_date
             FROM customer_orders
             WHERE status != 'CANCELLED'
             GROUP BY customer_id
           ) o ON c.id = o.customer_id
           LEFT JOIN (
             SELECT
               customer_id,
               SUM(CASE WHEN payment_type = 'PAYMENT' THEN amount ELSE 0 END) AS total_paid,
               SUM(CASE WHEN payment_type = 'DISCOUNT' THEN amount ELSE 0 END) AS total_discount
             FROM customer_payments
             GROUP BY customer_id
           ) p ON c.id = p.customer_id
         ) AS cust_overdue
         WHERE pending_balance > 0 AND days_overdue >= ?
         ORDER BY days_overdue DESC, pending_balance DESC
         LIMIT ${cleanLimit}`,
        [minOverdueDays]
      ),
    ]);

    return {
      thresholds: {
        low_stock_threshold: threshold,
        overdue_days: minOverdueDays,
        limit: cleanLimit,
      },
      out_of_stock_items: outOfStockItems.map((r) => ({
        ...r,
        current_stock: Number(Number(r.current_stock || 0).toFixed(3)),
      })),
      low_stock_items: lowStockItems.map((r) => ({
        ...r,
        current_stock: Number(Number(r.current_stock || 0).toFixed(3)),
      })),
      pending_customer_orders: pendingCustomerOrders.map((r) => ({
        ...r,
        total_amount: formatMoney(r.total_amount),
        paid_amount: formatMoney(r.paid_amount),
        due_amount: formatMoney(Math.max(0, Number(r.total_amount) - Number(r.paid_amount))),
        days_pending: Math.max(0, Number(r.days_pending || 0)),
      })),
      pending_purchase_orders: pendingPurchaseOrders.map((r) => ({
        ...r,
        total_amount: formatMoney(r.total_amount),
        days_pending: Math.max(0, Number(r.days_pending || 0)),
      })),
      overdue_customers: overdueCustomers.map((r) => ({
        ...r,
        unpaid_orders_count: Number(r.unpaid_orders_count || 0),
        pending_balance: formatMoney(r.pending_balance),
        days_overdue: Math.max(0, Number(r.days_overdue || 0)),
      })),
    };
  }

  /**
   * 5. Recent Operational Activity Feed
   */
  static async getRecentActivity({ limit = 10 } = {}) {
    const cleanLimit = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));

    const [
      [recentOrders],
      [recentPayments],
      [recentPurchases],
      [recentMovements],
    ] = await Promise.all([
      pool.execute(
        `SELECT
           co.id,
           co.order_number,
           co.order_date,
           co.pricing_type,
           co.total_amount,
           co.paid_amount,
           co.payment_status,
           co.status,
           co.created_at,
           c.id AS customer_id,
           c.name AS customer_name,
           u.name AS created_by_name
         FROM customer_orders co
         LEFT JOIN customers c ON co.customer_id = c.id
         LEFT JOIN users u ON co.created_by = u.id
         ORDER BY co.created_at DESC, co.id DESC
         LIMIT ${cleanLimit}`
      ),
      pool.execute(
        `SELECT
           cp.id,
           cp.customer_id,
           c.name AS customer_name,
           cp.order_id,
           co.order_number,
           cp.amount,
           cp.payment_type,
           cp.payment_mode,
           cp.payment_date,
           cp.reference_number,
           cp.created_at,
           u.name AS received_by_name
         FROM customer_payments cp
         LEFT JOIN customers c ON cp.customer_id = c.id
         LEFT JOIN customer_orders co ON cp.order_id = co.id
         LEFT JOIN users u ON cp.received_by = u.id
         ORDER BY cp.created_at DESC, cp.id DESC
         LIMIT ${cleanLimit}`
      ),
      pool.execute(
        `SELECT
           p.id,
           p.purchase_number,
           p.purchase_date,
           p.total_amount,
           p.status,
           p.created_at,
           s.id AS supplier_id,
           s.name AS supplier_name,
           u.name AS created_by_name
         FROM purchases p
         LEFT JOIN suppliers s ON p.supplier_id = s.id
         LEFT JOIN users u ON p.created_by = u.id
         ORDER BY p.created_at DESC, p.id DESC
         LIMIT ${cleanLimit}`
      ),
      pool.execute(
        `SELECT
           im.id,
           im.product_id,
           pr.product_name,
           im.movement_type,
           im.quantity,
           im.reference_type,
           im.reference_id,
           im.notes,
           im.created_at,
           u.name AS created_by_name
         FROM inventory_movements im
         JOIN products pr ON im.product_id = pr.id
         LEFT JOIN users u ON im.created_by = u.id
         ORDER BY im.created_at DESC, im.id DESC
         LIMIT ${cleanLimit}`
      ),
    ]);

    const combinedFeed = [
      ...recentOrders.map((o) => ({
        activity_type: 'CUSTOMER_ORDER',
        reference_id: o.id,
        reference: o.order_number,
        title: `Order ${o.order_number} - ${o.customer_name || 'Customer'}`,
        amount: formatMoney(o.total_amount),
        status: o.status,
        payment_status: o.payment_status,
        actor_name: o.created_by_name || null,
        timestamp: o.created_at || o.order_date,
      })),
      ...recentPayments.map((p) => ({
        activity_type: p.payment_type === 'DISCOUNT' ? 'SETTLEMENT_DISCOUNT' : 'CUSTOMER_PAYMENT',
        reference_id: p.id,
        reference: p.order_number || p.reference_number || `PAY-${p.id}`,
        title: `${p.payment_type === 'DISCOUNT' ? 'Discount' : 'Payment'} (${p.payment_mode}) - ${p.customer_name || 'Customer'}`,
        amount: formatMoney(p.amount),
        status: p.payment_mode,
        actor_name: p.received_by_name || null,
        timestamp: p.created_at || p.payment_date,
      })),
      ...recentPurchases.map((pu) => ({
        activity_type: 'PURCHASE',
        reference_id: pu.id,
        reference: pu.purchase_number,
        title: `Purchase ${pu.purchase_number} - ${pu.supplier_name || 'Supplier'}`,
        amount: formatMoney(pu.total_amount),
        status: pu.status,
        actor_name: pu.created_by_name || null,
        timestamp: pu.created_at || pu.purchase_date,
      })),
      ...recentMovements.map((m) => ({
        activity_type: 'INVENTORY_MOVEMENT',
        reference_id: m.id,
        reference: m.reference_type ? `${m.reference_type}#${m.reference_id || m.id}` : `MOV-${m.id}`,
        title: `${m.movement_type}: ${m.product_name} (${Number(m.quantity)})`,
        amount: null,
        status: m.movement_type,
        actor_name: m.created_by_name || null,
        timestamp: m.created_at,
      })),
    ]
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, cleanLimit);

    return {
      recent_orders: recentOrders.map((o) => ({
        ...o,
        total_amount: formatMoney(o.total_amount),
        paid_amount: formatMoney(o.paid_amount),
      })),
      recent_payments: recentPayments.map((p) => ({
        ...p,
        amount: formatMoney(p.amount),
      })),
      recent_purchases: recentPurchases.map((p) => ({
        ...p,
        total_amount: formatMoney(p.total_amount),
      })),
      recent_inventory_movements: recentMovements.map((m) => ({
        ...m,
        quantity: Number(Number(m.quantity || 0).toFixed(3)),
      })),
      combined_feed: combinedFeed,
    };
  }
}

module.exports = Dashboard;
