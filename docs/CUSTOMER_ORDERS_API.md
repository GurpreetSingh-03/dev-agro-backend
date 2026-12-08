# Customer Orders, Payments & Ledger API

**Base URL:**
- **LAN:** `http://192.168.1.123:5000/api/v1`
- **Localhost:** `http://localhost:5000/api/v1`

**Auth Header (all requests):**
```http
Authorization: Bearer <token>
Content-Type: application/json
```

**Permission Module:** `manage_customer_orders` (`view`, `add`, `edit`)
*(Automatically bypassed for `ADMIN` and `SUPER_ADMIN`. Seeded automatically on startup.)*

---

## Overview: What Was Added & How It Works

### New Feature Added
1. **3 New Tables (`db.js`):**
   - `customer_orders`: Tracks each customer stock order (`order_number` like `SO-YYYYMMDD-XXXX`, `pricing_type`, `total_amount`, `paid_amount`, `payment_status` `UNPAID | PARTIAL | PAID`, `status` `PENDING | DELIVERED | CANCELLED`, `created_by`).
   - `customer_order_items`: Line items (`product_id`, `quantity`, `unit_price`, `gst_percentage`, generated `total_amount`).
   - `customer_payments`: Immutable payment log (`customer_id`, optional `order_id`, `amount`, `payment_mode`, `payment_date`, `reference_number`, `notes`, `received_by`).
2. **8 New Endpoints:** Create/list/view/deliver/cancel customer orders, record/list customer payments, and view the full customer khata/ledger.

### Existing Functionality & Integration
1. **Inventory Integration:**
   - When an order is created with `status: "DELIVERED"` (default) or moved to `DELIVERED` via `PATCH /customer-orders/:id/deliver`, the backend locks inventory rows (`FOR UPDATE`), **blocks with `400`** if stock is insufficient, deducts `inventory.quantity`, and logs `CUSTOMER_ISSUE` in `inventory_movements`.
   - Cancelling a `DELIVERED` order via `PATCH /customer-orders/:id/cancel` automatically restores `inventory.quantity` and logs `CUSTOMER_RETURN` in `inventory_movements`.
2. **FIFO Payment & Combined Visit Support (Partial Previous + More Stock):**
   - If a customer owes money from older orders and comes in to pay cash + take more stock, pass `payment` inside `POST /customer-orders` (with `apply_to_current_order: false`, the default).
   - The backend records the payment in `customer_payments` and automatically settles the **oldest unpaid orders first (FIFO)**—any surplus rolls onto newer orders (or remains as `advance_credit`).
   - Standalone payments without new stock use `POST /customer-payments`.
3. **Totals & GST:** Same as `purchases`—`total_amount` equals `quantity * unit_price`. `gst_percentage` is recorded on `customer_order_items`; calculate any GST-inclusive grand total on the frontend.

---

## 1. Create Customer Order (Full, Partial, or Combined Payment)

**`POST /customer-orders`** · Permission: `manage_customer_orders` → `add`

### Payload

```json
{
  "customer_id": 1,
  "order_date": "2026-12-05T14:30:00.000Z",
  "pricing_type": "CREDIT",
  "status": "DELIVERED",
  "notes": "Paid 5000 toward previous due + taking new stock",
  "items": [
    {
      "product_id": 10,
      "quantity": 10,
      "unit_price": 800.00,
      "gst_percentage": 18
    }
  ],
  "payment": {
    "amount": 5000,
    "payment_mode": "CASH",
    "reference_number": "RCPT-102",
    "notes": "Cash received at counter",
    "apply_to_current_order": false
  }
}
```

| Field | Type | Required | Notes |
|---|---|---|---|
| customer_id | number | ✅ Yes | Active customer ID |
| order_date | string | ❌ No | ISO date string (defaults to current time) |
| pricing_type | string | ❌ No | `CREDIT` (default) or `SUPER_CASH` |
| status | string | ❌ No | `DELIVERED` (default — deducts stock immediately) or `PENDING` |
| notes | string | ❌ No | Order notes |
| items | array | ✅ Yes | Min 1 item required |
| items[].product_id | number | ✅ Yes | Valid Product ID |
| items[].quantity | number | ✅ Yes | Must be `> 0` |
| items[].unit_price | number | ❌ No | Optional (`>= 0`). If omitted, uses product's `credit_net_price` or `super_cash_net_price` based on `pricing_type` |
| items[].gst_percentage | number | ❌ No | `0`–`100` (default `0`) |
| payment | object \| null | ❌ No | Optional payment collected at the same time |
| payment.amount | number | ✅ If `payment` sent | Must be `> 0` |
| payment.payment_mode | string | ❌ No | `CASH` (default), `UPI`, `BANK_TRANSFER`, `CHEQUE`, `OTHER` |
| payment.payment_date | string | ❌ No | ISO date string (defaults to current time) |
| payment.reference_number | string | ❌ No | Max 100 chars |
| payment.notes | string | ❌ No | Payment notes |
| payment.apply_to_current_order | boolean | ❌ No | `false` (default): settles oldest unpaid orders first (FIFO). `true`: tags payment directly to this new order |

### Success Response — `201 Created`

```json
{
  "success": true,
  "message": "Customer order created successfully",
  "data": {
    "id": 2,
    "customer_id": 1,
    "order_number": "SO-20261205-4821",
    "order_date": "2026-12-05T14:30:00.000Z",
    "pricing_type": "CREDIT",
    "total_amount": "8000.00",
    "paid_amount": "0.00",
    "due_amount": "8000.00",
    "payment_status": "UNPAID",
    "status": "DELIVERED",
    "notes": "Paid 5000 toward previous due + taking new stock",
    "created_by": 1,
    "customer_name": "Ali Ahmed",
    "customer_phone": "03001234567",
    "customer_address": "Multan Road, Lahore",
    "created_by_name": "Dev Agro Admin",
    "items": [
      {
        "id": 2,
        "order_id": 2,
        "product_id": 10,
        "product_name": "ACTO 100 GM",
        "sku": "ACTO-100",
        "uom": 1,
        "uom_name": "KG",
        "per": "1.00",
        "quantity": "10.000",
        "unit_price": "800.00",
        "gst_percentage": "18.00",
        "total_amount": "8000.00"
      }
    ],
    "payments": [],
    "payment_recorded": {
      "id": 1,
      "customer_id": 1,
      "order_id": null,
      "amount": "5000.00",
      "payment_mode": "CASH",
      "received_by": 1,
      "received_by_name": "Dev Agro Admin"
    },
    "customer_ledger": {
      "total_billed": "14000.00",
      "total_paid": "5000.00",
      "pending_balance": "9000.00",
      "advance_credit": "0.00",
      "total_orders": 2,
      "total_payments": 1
    }
  }
}
```

---

## 2. List Customer Orders

**`GET /customer-orders`** · Permission: `manage_customer_orders` → `view`

**Query Params:** `page` (default `1`), `limit` (default `10`, max `100`), `search` (order number, customer name/phone, notes), `customer_id`, `status` (`PENDING | DELIVERED | CANCELLED`), `payment_status` (`UNPAID | PARTIAL | PAID`), `start_date`, `end_date`.

**Example:** `GET /customer-orders?customer_id=1&payment_status=PARTIAL`

**Success Response — `200`**
```json
{
  "success": true,
  "message": "Customer orders retrieved successfully",
  "data": [
    {
      "id": 1,
      "customer_id": 1,
      "order_number": "SO-20261201-1023",
      "order_date": "2026-12-01T10:00:00.000Z",
      "pricing_type": "CREDIT",
      "total_amount": "6000.00",
      "paid_amount": "5000.00",
      "due_amount": "1000.00",
      "payment_status": "PARTIAL",
      "status": "DELIVERED",
      "customer_name": "Ali Ahmed",
      "customer_phone": "03001234567",
      "created_by_name": "Dev Agro Admin",
      "total_items": 1
    }
  ],
  "pagination": {
    "totalRecords": 1
  }
}
```

---

## 3. Get Single Customer Order

**`GET /customer-orders/:id`** · Permission: `manage_customer_orders` → `view`

Returns full order details, `items[]`, directly linked `payments[]`, and current `customer_ledger`.

---

## 4. Deliver Pending Order

**`PATCH /customer-orders/:id/deliver`** · Permission: `manage_customer_orders` → `edit`

*(No body required.)* Marks a `PENDING` order as `DELIVERED`, validates available inventory, deducts stock, and logs `CUSTOMER_ISSUE` in `inventory_movements`.

---

## 5. Cancel Customer Order

**`PATCH /customer-orders/:id/cancel`** · Permission: `manage_customer_orders` → `edit`

*(No body required.)* Marks an order as `CANCELLED`. If it was `DELIVERED`, restores item quantities back to `inventory` (`CUSTOMER_RETURN`) and automatically reconciles any customer payments onto remaining unpaid orders (or `advance_credit`).

---

## 6. Record Standalone Customer Payment

**`POST /customer-payments`** · Permission: `manage_customer_orders` → `add`

Use this when a customer pays full or partial money toward previous dues **without** placing a new order.

### Payload

```json
{
  "customer_id": 1,
  "order_id": null,
  "amount": 4000,
  "payment_mode": "UPI",
  "reference_number": "UPI-8839201",
  "notes": "Partial recovery"
}
```

| Field | Type | Required | Notes |
|---|---|---|---|
| customer_id | number | ✅ Yes | Valid Customer ID |
| order_id | number \| null | ❌ No | Omit or `null` for FIFO settlement across oldest unpaid orders; or pass specific Order ID |
| amount | number | ✅ Yes | Must be `> 0` |
| payment_mode | string | ❌ No | `CASH` (default), `UPI`, `BANK_TRANSFER`, `CHEQUE`, `OTHER` |
| payment_date | string | ❌ No | ISO date string (defaults to current time) |
| reference_number | string | ❌ No | Receipt / UTR / cheque number |
| notes | string | ❌ No | Notes |

### Success Response — `201 Created`

```json
{
  "success": true,
  "message": "Customer payment recorded successfully",
  "data": {
    "payment": {
      "id": 2,
      "customer_id": 1,
      "order_id": null,
      "amount": "4000.00",
      "payment_mode": "UPI",
      "reference_number": "UPI-8839201",
      "customer_name": "Ali Ahmed",
      "received_by": 1,
      "received_by_name": "Dev Agro Admin"
    },
    "customer_ledger": {
      "total_billed": "14000.00",
      "total_paid": "9000.00",
      "pending_balance": "5000.00",
      "advance_credit": "0.00",
      "total_orders": 2,
      "total_payments": 2
    }
  }
}
```

---

## 7. List Customer Payments

**`GET /customer-payments`** · Permission: `manage_customer_orders` → `view`

**Query Params:** `page`, `limit`, `customer_id`, `order_id`, `payment_mode`, `search` (customer name, order number, reference number, notes), `start_date`, `end_date`.

---

## 7B. Customer Payment Shift / Installment History

**`GET /customers/:id/payments`** · Permission: `manage_customer_orders` → `view`

*(Best for a customer's Payments History tab when payments arrive in multiple shifts/installments—returns customer totals, `installment_number`, and `cumulative_paid` per shift.)*

**Query Params (all optional):** `page` (default `1`), `limit` (default `10`, max `100`), `order_id`, `payment_mode` (`CASH | UPI | BANK_TRANSFER | CHEQUE | OTHER`), `search` (reference number, notes, order number), `start_date`, `end_date`.

**Example:** `GET /customers/1/payments?page=1&limit=10`

**Success Response — `200 OK`**
```json
{
  "success": true,
  "message": "Customer payment history retrieved successfully",
  "data": {
    "customer": {
      "id": 1,
      "name": "Ali Ahmed",
      "phone": "03001234567",
      "status": "ACTIVE"
    },
    "summary": {
      "total_billed": "14000.00",
      "total_paid": "9000.00",
      "pending_balance": "5000.00",
      "advance_credit": "0.00",
      "total_installments": 3,
      "last_payment_date": "2026-12-08T10:30:00.000Z"
    },
    "payments": [
      {
        "id": 3,
        "installment_number": 3,
        "customer_id": 1,
        "order_id": null,
        "order_number": null,
        "amount": "2000.00",
        "cumulative_paid": "9000.00",
        "payment_mode": "UPI",
        "payment_date": "2026-12-08T10:30:00.000Z",
        "reference_number": "UPI-3344",
        "notes": "3rd shift payment",
        "received_by": 1,
        "received_by_name": "Dev Agro Admin"
      }
    ]
  },
  "pagination": {
    "totalRecords": 3
  }
}
```
*(When `payment_mode`, `order_id`, `search`, or date filters are active, `summary.filtered_total_paid` is also included.)*

---

## 8. Customer Ledger (Full Accountability View)

**`GET /customers/:id/ledger`** · Permission: `manage_customer_orders` → `view`

Returns complete financial accountability for one customer:
- `customer`: customer profile
- `summary`: `{ total_billed, total_paid, pending_balance, advance_credit, total_orders, total_payments }`
- `orders`: all orders with `paid_amount`, `due_amount`, `payment_status`, `status`
- `payments`: all payment receipts with `payment_mode` and `received_by_name`
- `timeline`: chronological ledger entries (`ORDER` debits and `PAYMENT` credits) with `running_balance` after every event.

**Example Response — `200 OK`**
```json
{
  "success": true,
  "message": "Customer ledger retrieved successfully",
  "data": {
    "customer": { "id": 1, "name": "Ali Ahmed", "phone": "03001234567", "status": "ACTIVE" },
    "summary": {
      "total_billed": "14000.00",
      "total_paid": "9000.00",
      "pending_balance": "5000.00",
      "advance_credit": "0.00",
      "total_orders": 2,
      "total_payments": 2
    },
    "orders": [ "...orders list..." ],
    "payments": [ "...payments list..." ],
    "timeline": [
      {
        "entry_type": "ORDER",
        "id": 1,
        "reference": "SO-20261201-1023",
        "date": "2026-12-01T10:00:00.000Z",
        "debit": "6000.00",
        "credit": "0.00",
        "running_balance": "6000.00"
      },
      {
        "entry_type": "ORDER",
        "id": 2,
        "reference": "SO-20261205-4821",
        "date": "2026-12-05T14:30:00.000Z",
        "debit": "8000.00",
        "credit": "0.00",
        "running_balance": "14000.00"
      },
      {
        "entry_type": "PAYMENT",
        "id": 1,
        "reference": "RCPT-102",
        "date": "2026-12-05T14:30:00.000Z",
        "debit": "0.00",
        "credit": "5000.00",
        "payment_mode": "CASH",
        "running_balance": "9000.00"
      },
      {
        "entry_type": "PAYMENT",
        "id": 2,
        "reference": "UPI-8839201",
        "date": "2026-12-06T11:00:00.000Z",
        "debit": "0.00",
        "credit": "4000.00",
        "payment_mode": "UPI",
        "running_balance": "5000.00"
      }
    ]
  }
}
```

---

## Error Responses

```json
{
  "success": false,
  "message": "Error description",
  "errors": []
}
```

| Status | Meaning |
|---|---|
| 400 | Validation error / Insufficient inventory stock / Order already delivered or cancelled / Inactive customer |
| 401 | Unauthorized / missing or expired Bearer token |
| 403 | Forbidden / missing `manage_customer_orders` permission |
| 404 | Customer or Customer Order not found |
| 500 | Internal server error |

