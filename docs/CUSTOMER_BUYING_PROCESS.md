# Customer Buying Process — Frontend Integration Guide

**Base URL:**
- **Live:** `http://189.72.153.159:8090/api/v1`
- **Local:** `http://localhost:5000/api/v1`

**Auth Header (all requests):**
```http
Authorization: Bearer <token>
Content-Type: application/json
```

**Permissions Required:**
- Customer list: `manage_customers` (`view`)
- Inventory list: `manage_inventory` (`view`) *(Products dropdown requires JWT only)*
- Create order / record payment: `manage_customer_orders` (`add`)
- Deliver / cancel order: `manage_customer_orders` (`edit`)
- View order / ledger: `manage_customer_orders` (`view`)
*(Automatically bypassed for `ADMIN` and `SUPER_ADMIN`.)*

---

## Step-by-Step Buying Flow

```text
1. Select Customer       -> GET /customers?status=ACTIVE
2. Check Previous Due    -> GET /customers/:id/ledger
3. Check Stock & Prices  -> GET /inventory  (or GET /products/dropdown)
4. Place Order / Buy     -> POST /customer-orders
5. Follow-up (optional):
   - Deliver PENDING     -> PATCH /customer-orders/:id/deliver
   - Pay remaining due   -> POST /customer-payments
   - Payment shifts log  -> GET /customers/:id/payments
   - Cancel & return     -> PATCH /customer-orders/:id/cancel
```

---

## Step 1 & 2: Select Customer & Check Pending Balance

1. Fetch active customers:
   ```http
   GET /customers?status=ACTIVE&page=1&limit=20
   ```
2. Fetch the selected customer's current balance (optional, recommended for showing old dues on the billing screen):
   ```http
   GET /customers/1/ledger
   ```
   Look at `data.summary`:
   ```json
   {
     "total_billed": "6000.00",
     "total_paid": "0.00",
     "pending_balance": "6000.00",
     "advance_credit": "0.00",
     "total_orders": 1,
     "total_payments": 0
   }
   ```

---

## Step 3: Load Products with Current Stock & Prices

```http
GET /inventory?page=1&limit=20&search=acto
```

Each item includes `product_id`, `product_name`, `sku`, `uom_name`, `super_cash_net_price`, `credit_net_price`, and `current_stock`.

*(Alternatively, `GET /products/dropdown?search=acto` returns active products without `current_stock`.)*

---

## Step 4: Create Customer Order (Buy Stock)

**`POST /customer-orders`**

> **Key Rules:**
> - `status: "DELIVERED"` (default) immediately verifies available stock, deducts `inventory`, and logs `CUSTOMER_ISSUE`. If stock is insufficient, the API rejects with **`400 Bad Request`**.
> - `status: "PENDING"` saves the order without deducting stock until `PATCH /customer-orders/:id/deliver` is called.
> - `items[].unit_price` is optional; if omitted, the backend uses `credit_net_price` (when `pricing_type: "CREDIT"`) or `super_cash_net_price` (when `pricing_type: "SUPER_CASH"`).
> - Backend computes `total_amount = quantity * unit_price`. `gst_percentage` is stored per item for record-keeping; compute any GST-inclusive grand total on the frontend.

### Scenario A: Full Payment on New Order

```json
{
  "customer_id": 1,
  "pricing_type": "SUPER_CASH",
  "status": "DELIVERED",
  "notes": "Full cash payment",
  "items": [
    {
      "product_id": 10,
      "quantity": 5,
      "unit_price": 864.94,
      "gst_percentage": 18
    }
  ],
  "payment": {
    "amount": 4324.70,
    "payment_mode": "CASH",
    "apply_to_current_order": true
  }
}
```

### Scenario B: Partial Payment / Full Credit (Udhaar)

*Omit `payment` for 100% credit, or pass a smaller `payment.amount` for partial payment:*

```json
{
  "customer_id": 1,
  "pricing_type": "CREDIT",
  "status": "DELIVERED",
  "notes": "Partial payment at counter",
  "items": [
    {
      "product_id": 10,
      "quantity": 10,
      "unit_price": 900.00,
      "gst_percentage": 18
    }
  ],
  "payment": {
    "amount": 3000,
    "payment_mode": "UPI",
    "reference_number": "UPI-991122"
  }
}
```

### Scenario C: Pay Previous Dues + Buy More Stock (Combined Visit)

*Example: Customer already owes `6000.00`. Today they pay `5000.00` cash and buy `8000.00` of new stock.*

Keep `apply_to_current_order: false` (or omit it—`false` is the default):

```json
{
  "customer_id": 1,
  "pricing_type": "CREDIT",
  "status": "DELIVERED",
  "notes": "Paid 5000 toward previous due + took new stock",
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
    "notes": "Partial payment of previous stock + new stock"
  }
}
```

**What happens automatically on the backend:**
1. New order (`8000.00`) is created and stock is deducted.
2. Payment (`5000.00`) is logged in `customer_payments`.
3. FIFO reconciliation settles the oldest unpaid order (`6000.00` → `5000.00` paid = `PARTIAL`, `1000.00` due).
4. `data.customer_ledger` in the response immediately returns `total_billed: "14000.00"`, `total_paid: "5000.00"`, `pending_balance: "9000.00"`.

### Success Response — `201 Created`

```json
{
  "success": true,
  "message": "Customer order created successfully",
  "data": {
    "id": 2,
    "customer_id": 1,
    "order_number": "SO-20261206-4821",
    "pricing_type": "CREDIT",
    "total_amount": "8000.00",
    "paid_amount": "0.00",
    "due_amount": "8000.00",
    "payment_status": "UNPAID",
    "status": "DELIVERED",
    "items": [
      {
        "id": 2,
        "order_id": 2,
        "product_id": 10,
        "product_name": "ACTO 100 GM",
        "quantity": "10.000",
        "unit_price": "800.00",
        "gst_percentage": "18.00",
        "total_amount": "8000.00"
      }
    ],
    "payment_recorded": {
      "id": 1,
      "customer_id": 1,
      "order_id": null,
      "amount": "5000.00",
      "payment_mode": "CASH"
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

## Step 5: Follow-Up Actions

1. **Deliver a `PENDING` order later (deducts stock):**
   ```http
   PATCH /customer-orders/:id/deliver
   ```
   *(No body required.)*

2. **Collect remaining payment later (without buying new stock):**
   ```http
   POST /customer-payments
   ```
   ```json
   {
     "customer_id": 1,
     "order_id": null,
     "amount": 4000,
     "payment_mode": "CASH",
     "notes": "Balance recovery"
   }
   ```
   *(Pass `order_id: null` or omit it for FIFO settlement, or pass a specific `order_id`.)*

3. **Cancel an order (restores stock if `DELIVERED` and reconciles payments):**
   ```http
   PATCH /customer-orders/:id/cancel
   ```
   *(No body required.)*

---

## Common Error Responses

```json
{
  "success": false,
  "message": "Error description",
  "errors": []
}
```

| Status | Meaning |
|---|---|
| 400 | Validation error / Insufficient stock (`Insufficient stock for '...'`) / Inactive customer / Already delivered or cancelled |
| 401 | Missing or expired Bearer token |
| 403 | Missing `manage_customer_orders` permission |
| 404 | Customer or order not found |
| 500 | Server error |

