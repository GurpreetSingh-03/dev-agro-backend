# Order-Wise Collect Payment & Previous Order Details API

**Base URL:**
- **Live:** `http://189.72.153.159:8090/api/v1`
- **Local:** `http://localhost:5000/api/v1`

**Headers (all requests):**
```http
Authorization: Bearer <token>
Content-Type: application/json
```

**Permission Required:** `manage_customer_orders` (`view` for GET, `add` for POST)
*(Automatically bypassed for `ADMIN` and `SUPER_ADMIN`.)*

---

## What Was Added (100% Backward-Compatible)

All existing request/response fields remain unchanged:

1. **Order-Wise View Before Collecting Payment / Creating New Order (`GET /customers/:id/orders`):**
   - Added optional `include_payments=true` query param (alongside existing `include_items=true` and `only_due=true`).
   - Returns customer's `summary` (`pending_balance`, `total_billed`, `total_paid`, `total_discount`) and each order with its `items[]` and directly tagged `payments[]`.
2. **Previous Order Details in Create Order (`POST /customer-orders`):**
   - Response `data` now includes `previous_orders[]` (up to last 20 non-cancelled previous orders with `items[]`, updated `paid_amount`, `due_amount`, and `payment_status` after FIFO settlement).
3. **Order-Wise View in Collect Payment (`POST /customer-payments`):**
   - Response `data` keeps `payment` and `customer_ledger`, and now also returns:
     - `settled_orders[]`: only the orders updated by this payment (`previous_paid`, `paid_now`, `new_paid`, `due_amount`, `payment_status`).
     - `orders[]`: full order-wise list of all active orders for that customer (`items[]`, `paid_amount`, `due_amount`, `payment_status`, `paid_now`).

---

## 1. Load Previous Order Details (Before Creating Order or Collecting Payment)

**`GET /customers/:id/orders?only_due=true&include_items=true&include_payments=true`**

*(Omit `only_due=true` if you also want `PAID` previous orders.)*

### Success Response — `200 OK`

```json
{
  "success": true,
  "message": "Customer orders retrieved successfully",
  "data": {
    "customer": {
      "id": 1,
      "name": "Ali Ahmed",
      "phone": "03001234567",
      "address": "Multan Road, Lahore",
      "status": "ACTIVE"
    },
    "summary": {
      "total_billed": "14000.00",
      "total_paid": "5000.00",
      "total_discount": "0.00",
      "pending_balance": "9000.00",
      "advance_credit": "0.00",
      "total_orders": 2,
      "total_payments": 1,
      "unpaid_orders_count": 1,
      "partial_orders_count": 1,
      "paid_orders_count": 0
    },
    "orders": [
      {
        "id": 2,
        "customer_id": 1,
        "order_number": "SO-20261205-4821",
        "order_date": "2026-12-05T14:30:00.000Z",
        "total_amount": "8000.00",
        "paid_amount": "0.00",
        "due_amount": "8000.00",
        "payment_status": "UNPAID",
        "status": "DELIVERED",
        "total_items": 1,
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
            "quantity": "8.000",
            "unit_price": "1000.00",
            "gst_percentage": "12.00",
            "total_amount": "8000.00"
          }
        ],
        "payments": []
      }
    ]
  },
  "pagination": {
    "totalRecords": 2
  }
}
```

---

## 2. Create New Order (Now Also Returns `previous_orders[]`)

**`POST /customer-orders`**

*(Payload is unchanged; see `CUSTOMER_ORDERS_API.md` / `CUSTOMER_BUYING_PROCESS.md`.)*

### Response Additions — `201 Created`

```json
{
  "success": true,
  "message": "Customer order created successfully",
  "data": {
    "id": 3,
    "order_number": "SO-20261208-9142",
    "total_amount": "4000.00",
    "paid_amount": "0.00",
    "due_amount": "4000.00",
    "payment_status": "UNPAID",
    "items": [ "...new order items..." ],
    "payment_recorded": { "...if payment sent..." },
    "customer_ledger": {
      "total_billed": "18000.00",
      "total_paid": "7000.00",
      "total_discount": "0.00",
      "pending_balance": "11000.00",
      "advance_credit": "0.00",
      "total_orders": 3,
      "total_payments": 2
    },
    "previous_orders": [
      {
        "id": 2,
        "order_number": "SO-20261205-4821",
        "order_date": "2026-12-05T14:30:00.000Z",
        "total_amount": "8000.00",
        "paid_amount": "1000.00",
        "due_amount": "7000.00",
        "payment_status": "PARTIAL",
        "status": "DELIVERED",
        "items": [ "...order 2 items..." ]
      },
      {
        "id": 1,
        "order_number": "SO-20261201-1023",
        "order_date": "2026-12-01T10:00:00.000Z",
        "total_amount": "6000.00",
        "paid_amount": "6000.00",
        "due_amount": "0.00",
        "payment_status": "PAID",
        "status": "DELIVERED",
        "items": [ "...order 1 items..." ]
      }
    ]
  }
}
```

---

## 3. Collect Payment (Returns Order-Wise Breakdown)

**`POST /customer-payments`**

### Request Body (unchanged)

```json
{
  "customer_id": 1,
  "order_id": null,
  "amount": 2500,
  "payment_mode": "UPI",
  "reference_number": "UPI-8839201",
  "notes": "Collected partial payment"
}
```
*(Pass `order_id` to pay a specific order first, or `null` / omit for FIFO across oldest unpaid orders.)*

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
      "amount": "2500.00",
      "payment_type": "PAYMENT",
      "payment_mode": "UPI",
      "reference_number": "UPI-8839201",
      "customer_name": "Ali Ahmed",
      "received_by": 1,
      "received_by_name": "Dev Agro Admin"
    },
    "customer_ledger": {
      "total_billed": "14000.00",
      "total_paid": "7500.00",
      "total_discount": "0.00",
      "pending_balance": "6500.00",
      "advance_credit": "0.00",
      "total_orders": 2,
      "total_payments": 2
    },
    "settled_orders": [
      {
        "order_id": 2,
        "order_number": "SO-20261205-4821",
        "order_date": "2026-12-05T14:30:00.000Z",
        "total_amount": "8000.00",
        "previous_paid": "0.00",
        "paid_now": "1500.00",
        "new_paid": "1500.00",
        "due_amount": "6500.00",
        "payment_status": "PARTIAL",
        "status": "DELIVERED"
      },
      {
        "order_id": 1,
        "order_number": "SO-20261201-1023",
        "order_date": "2026-12-01T10:00:00.000Z",
        "total_amount": "6000.00",
        "previous_paid": "5000.00",
        "paid_now": "1000.00",
        "new_paid": "6000.00",
        "due_amount": "0.00",
        "payment_status": "PAID",
        "status": "DELIVERED"
      }
    ],
    "orders": [
      {
        "id": 2,
        "order_number": "SO-20261205-4821",
        "order_date": "2026-12-05T14:30:00.000Z",
        "total_amount": "8000.00",
        "paid_amount": "1500.00",
        "due_amount": "6500.00",
        "paid_now": "1500.00",
        "payment_status": "PARTIAL",
        "status": "DELIVERED",
        "total_items": 1,
        "items": [ "...order 2 items..." ]
      },
      {
        "id": 1,
        "order_number": "SO-20261201-1023",
        "order_date": "2026-12-01T10:00:00.000Z",
        "total_amount": "6000.00",
        "paid_amount": "6000.00",
        "due_amount": "0.00",
        "paid_now": "1000.00",
        "payment_status": "PAID",
        "status": "DELIVERED",
        "total_items": 1,
        "items": [ "...order 1 items..." ]
      }
    ]
  }
}
```

