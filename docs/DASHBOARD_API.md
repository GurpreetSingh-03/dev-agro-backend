# Dashboard Stats APIs Documentation

> **Note:** No existing API documentation files were modified. All new Dashboard Stats endpoints live under `/api/v1/dashboard` and require a valid JWT `Authorization: Bearer <token>` header.

---

## Overview of Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/v1/dashboard` | Alias for `/api/v1/dashboard/summary` |
| `GET` | `/api/v1/dashboard/summary` | Master KPI cards (Today/Month/Overall sales, collections, receivables, purchases, cashflow, inventory valuation, entity counts, alert badges) |
| `GET` | `/api/v1/dashboard/charts` | Time-series trends (`day` / `month` / `year`) + Payment Mode, Segment & Pricing-Type breakdowns |
| `GET` | `/api/v1/dashboard/top-performers` | Top products (by revenue & qty), top customers, highest due customers, receivables aging buckets, top suppliers |
| `GET` | `/api/v1/dashboard/alerts` | Actionable lists: Out-of-stock items, Low-stock items, Pending customer orders, Pending supplier purchases, Overdue customers |
| `GET` | `/api/v1/dashboard/recent-activity` | Latest orders, payments, purchases, inventory movements, and unified chronological `combined_feed` |

---

## 1. Master Dashboard Summary
`GET /api/v1/dashboard/summary` (also `GET /api/v1/dashboard`)

### Query Parameters
| Param | Type | Default | Description |
|---|---|---|---|
| `start_date` | Date (`YYYY-MM-DD`) | `null` | Optional start date to populate `filtered_range` metrics |
| `end_date` | Date (`YYYY-MM-DD`) | `null` | Optional end date to populate `filtered_range` metrics |
| `low_stock_threshold` | Number (`0`–`100000`) | `10` | Threshold below/equal to which in-stock products are counted as low stock |

### Response (`200 OK`)
```json
{
  "success": true,
  "message": "Dashboard summary fetched successfully",
  "data": {
    "sales": {
      "today": {
        "revenue": "12500.00",
        "orders_count": 3,
        "super_cash_revenue": "4500.00",
        "credit_revenue": "8000.00",
        "growth_vs_yesterday_pct": 25
      },
      "this_month": {
        "revenue": "148000.00",
        "orders_count": 32,
        "growth_vs_last_month_pct": 12.5
      },
      "overall": {
        "total_revenue": "520000.00",
        "orders_count": 115,
        "avg_order_value": "4521.74",
        "pending_delivery_orders": 2,
        "pending_delivery_value": "9400.00",
        "delivered_orders": 113,
        "cancelled_orders": 4
      },
      "payment_status_split": {
        "paid_orders": 90,
        "partial_orders": 15,
        "unpaid_orders": 10
      },
      "pricing_type_split": {
        "super_cash": { "orders_count": 40, "revenue": "180000.00" },
        "credit": { "orders_count": 75, "revenue": "340000.00" }
      }
    },
    "collections_and_receivables": {
      "today_collected": "9500.00",
      "today_payments_count": 4,
      "collection_growth_vs_yesterday_pct": 10,
      "this_month_collected": "110000.00",
      "collection_growth_vs_last_month_pct": 8.2,
      "total_collected": "415000.00",
      "total_discount_given": "2500.00",
      "total_payments_count": 140,
      "total_market_due": "102500.00",
      "total_advance_credit": "0.00",
      "customers_with_due_count": 18,
      "oldest_due_date": "2026-10-14T08:15:00.000Z",
      "collection_rate_pct": 80.29
    },
    "purchases": {
      "today_purchased": "0.00",
      "today_orders_count": 0,
      "this_month_purchased": "59895.25",
      "this_month_orders_count": 8,
      "growth_vs_last_month_pct": -15.4,
      "overall_purchased": "310000.00",
      "overall_orders_count": 42,
      "pending_deliveries_count": 1,
      "pending_deliveries_value": "12000.00",
      "delivered_count": 41
    },
    "cash_flow": {
      "today_net": "9500.00",
      "this_month_net": "50104.75",
      "overall_net": "105000.00"
    },
    "inventory": {
      "low_stock_threshold": 10,
      "total_active_products": 65,
      "healthy_stock_products": 48,
      "low_stock_products": 9,
      "out_of_stock_products": 8,
      "total_units_in_stock": 1420,
      "stock_value_super_cash": "485000.00",
      "stock_value_credit": "525000.00"
    },
    "entities": {
      "active_customers": 45,
      "inactive_customers": 2,
      "active_suppliers": 12,
      "inactive_suppliers": 0,
      "active_products": 65,
      "inactive_products": 3,
      "active_staff": 4
    },
    "alerts_count": {
      "out_of_stock_products": 8,
      "low_stock_products": 9,
      "pending_customer_orders": 2,
      "pending_purchases": 1,
      "customers_with_due": 18
    },
    "filtered_range": null
  }
}
```
> When `start_date` and/or `end_date` are provided, `filtered_range` contains `{ start_date, end_date, sales_revenue, sales_orders_count, collected_amount, discount_given, payments_count, purchase_amount, purchases_count, net_cash_flow }`.

---

## 2. Dashboard Charts & Breakdowns
`GET /api/v1/dashboard/charts`

### Query Parameters
| Param | Type | Default | Description |
|---|---|---|---|
| `period` | `'day' \| 'month' \| 'year'` | `'day'` | Time bucket granularity (`day`: last 30 days, `month`: last 12 months, `year`: last 5 years by default) |
| `start_date` | Date (`YYYY-MM-DD`) | auto | Custom start date |
| `end_date` | Date (`YYYY-MM-DD`) | today | Custom end date |

### Response (`200 OK`)
- `filters`: `{ period, start_date, end_date }`
- `timeline`: Sorted array of `{ period_key, sales_amount, sales_count, collected_amount, discount_amount, payments_count, purchase_amount, purchases_count }` (continuous zero-filled dates/months for `day` and `month`).
- `payment_modes_breakdown`: Array of `{ payment_mode, transactions_count, total_amount, percentage }`.
- `segment_wise_sales`: Array of `{ segment_name, orders_count, total_quantity, total_revenue, percentage }`.
- `pricing_type_breakdown`: Array of `{ pricing_type, orders_count, total_revenue, percentage }`.

---

## 3. Top Performers & Receivables Aging
`GET /api/v1/dashboard/top-performers`

### Query Parameters
| Param | Type | Default | Description |
|---|---|---|---|
| `start_date` | Date (`YYYY-MM-DD`) | `null` | Optional filter for top products, top customers, top suppliers |
| `end_date` | Date (`YYYY-MM-DD`) | `null` | Optional end filter |
| `limit` | Integer (`1`–`50`) | `5` | Number of records per leaderboard |

### Response (`200 OK`)
- `top_products_by_revenue`: Ranked by `total_revenue DESC`
- `top_products_by_quantity`: Ranked by `total_quantity_sold DESC`
- `top_customers_by_business`: Ranked by `total_billed DESC`
- `top_due_customers`: Ranked by customer `pending_balance DESC` (includes `days_overdue`, `oldest_due_order_date`)
- `receivables_aging`: `{ days_0_7, days_8_30, days_31_60, days_60_plus }` each with `{ orders_count, due_amount }`
- `top_suppliers`: Ranked by `total_purchased DESC`

---

## 4. Operational Alerts
`GET /api/v1/dashboard/alerts`

### Query Parameters
| Param | Type | Default | Description |
|---|---|---|---|
| `low_stock_threshold` | Number (`0`–`100000`) | `10` | Low-stock cutoff (`0 < current_stock <= low_stock_threshold`) |
| `overdue_days` | Integer (`1`–`3650`) | `15` | Minimum days since oldest unpaid/partial order for `overdue_customers` |
| `limit` | Integer (`1`–`100`) | `10` | Max items per alert section |

### Response (`200 OK`)
- `out_of_stock_items`: Active products with `current_stock <= 0`
- `low_stock_items`: Active products with `0 < current_stock <= low_stock_threshold`
- `pending_customer_orders`: `PENDING` sales orders awaiting delivery (`days_pending`, `due_amount`)
- `pending_purchase_orders`: `PENDING` supplier purchases awaiting stock receipt (`days_pending`)
- `overdue_customers`: Customers with `pending_balance > 0` and `days_overdue >= overdue_days`

---

## 5. Recent Activity Feed
`GET /api/v1/dashboard/recent-activity`

### Query Parameters
| Param | Type | Default | Description |
|---|---|---|---|
| `limit` | Integer (`1`–`50`) | `10` | Max rows per category and in `combined_feed` |

### Response (`200 OK`)
- `recent_orders`: Latest customer orders
- `recent_payments`: Latest customer payments & discounts
- `recent_purchases`: Latest supplier purchases
- `recent_inventory_movements`: Latest stock movements
- `combined_feed`: Merged reverse-chronological feed of `{ activity_type, reference_id, reference, title, amount, status, actor_name, timestamp }`
