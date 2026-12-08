# Customer Previous Orders, Settlement & Due Customers API

**Base URL:**
- **Live:** `http://189.72.153.159:8090/api/v1`
- **Local:** `http://localhost:5000/api/v1`

**Headers (required):**
```http
Authorization: Bearer <token>
Content-Type: application/json
```

**Permission Module:** `manage_customer_orders` (`view` for GET endpoints, `add` for `POST /customers/:id/settle`)
*(Automatically bypassed for `ADMIN` and `SUPER_ADMIN`.)*

---

## Summary of New Features & Compatibility Notes

1. **New Endpoints Added:**
   - `GET /customers/:id/orders` — Customer's previous orders list with summary, `only_due`, and optional `include_items`.
   - `POST /customers/:id/settle` — Settle full/partial dues, specific `order_ids`, or apply a settlement `discount_amount` (round-off / waiver).
   - `GET /customers/due` — Paginated list of all customers whose `pending_balance > 0` plus `grand_total_pending`.
2. **Additive Schema Update (`customer_payments.payment_type`):**
   - Added `payment_type` (`'PAYMENT'` default, or `'DISCOUNT'` for settlement waivers) to `customer_payments` (auto-migrated on startup).
   - **Zero breaking changes:** All existing APIs (`POST /customer-orders`, `POST /customer-payments`, `GET /customers/:id/payments`, `GET /customers/:id/ledger`) stay 100% backward-compatible with their previous payloads and response keys.
   - `summary` objects now also include `total_discount`, and `pending_balance` equals `total_billed - total_paid - total_discount`.
   - In `GET /customers/:id/payments` and `GET /customers/:id/ledger`, any settlement waiver rows appear with `payment_type: "DISCOUNT"` (`entry_type: "DISCOUNT"` in ledger timeline; `installment_number: null` in payment history).

---

## 1. Customer Previous Orders List

**`GET /customers/:id/orders`** · Permission: `manage_customer_orders` → `view`

### Path Parameters

| Param | Type   | Required | Notes             |
|-------|--------|----------|-------------------|
| id    | number | ✅ Yes   | Valid Customer ID |

### Query Parameters (all optional)

| Param          | Type    | Required | Notes                                                         |
|----------------|---------|----------|---------------------------------------------------------------|
| page           | number  | ❌ No    | Default `1`                                                   |
| limit          | number  | ❌ No    | Default `10`, Max `100`                                       |
| search         | string  | ❌ No    | Searches `order_number` and `notes`                           |
| status         | string  | ❌ No    | `PENDING`, `DELIVERED`, or `CANCELLED`                        |
| payment_status | string  | ❌ No    | `UNPAID`, `PARTIAL`, or `PAID`                                |
| only_due       | boolean | ❌ No    | `true` to return only non-cancelled `UNPAID`/`PARTIAL` orders |
| include_items  | boolean | ❌ No    | `true` to include `items[]` inside each order object          |
| start_date     | string  | ❌ No    | ISO / YYYY-MM-DD (`order_date >= start_date`)                 |
| end_date       | string  | ❌ No    | ISO / YYYY-MM-DD (`order_date <= end_date`)                   |

**Examples:**
- `GET /customers/1/orders?page=1&limit=10&include_items=true`
- `GET /customers/1/orders?only_due=true`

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
        "pricing_type": "CREDIT",
        "total_amount": "8000.00",
        "paid_amount": "0.00",
        "due_amount": "8000.00",
        "payment_status": "UNPAID",
        "status": "DELIVERED",
        "created_by_name": "Dev Agro Admin",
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
            "quantity": "10.000",
            "unit_price": "800.00",
            "gst_percentage": "18.00",
            "total_amount": "8000.00"
          }
        ]
      }
    ]
  },
  "pagination": {
    "totalRecords": 2
  }
}
```

---

## 2. Customer Settlement (Full, Partial, Specific Orders, or With Discount)

**`POST /customers/:id/settle`** · Permission: `manage_customer_orders` → `add`

### Supported Settlement Cases

1. **Full settlement of all pending dues (no manual math needed):**
   ```json
   {
     "settle_all": true,
     "payment_mode": "CASH",
     "notes": "Cleared all pending dues"
   }
   ```
2. **Full settlement with round-off / waiver discount:**
   *(Example: Customer owes `9000.00`, settles full account with `8900.00` cash + `100.00` discount)*
   ```json
   {
     "settle_all": true,
     "discount_amount": 100,
     "payment_mode": "CASH",
     "reference_number": "STL-101",
     "notes": "Full settlement with 100 waiver"
   }
   ```
   *(Or pass explicit `"amount": 8900, "discount_amount": 100`.)*
3. **Settle specific selected orders only (`order_ids`):**
   ```json
   {
     "order_ids": [1, 3],
     "settle_all": true,
     "discount_amount": 50,
     "payment_mode": "UPI",
     "reference_number": "UPI-8811",
     "notes": "Settled selected invoices"
   }
   ```
4. **Partial settlement:** Pass `"amount": 4000` (and optional `"discount_amount"` or `"order_ids"`).

### Request Body Fields

| Field            | Type     | Required | Notes                                                                          |
|------------------|----------|----------|--------------------------------------------------------------------------------|
| amount           | number   | ❌ No    | Cash/UPI/Bank amount received (`>= 0`). Auto-calculated when `settle_all: true` and `amount` is omitted |
| discount_amount  | number   | ❌ No    | Settlement discount / round-off waiver (`>= 0`, default `0`)                   |
| settle_all       | boolean  | ❌ No    | `true` auto-calculates `amount = target_due - discount_amount`                 |
| order_ids        | number[] | ❌ No    | Specific unpaid Order IDs to settle in sequence; omit for FIFO across all dues |
| payment_mode     | string   | ❌ No    | `CASH` (default), `UPI`, `BANK_TRANSFER`, `CHEQUE`, `OTHER`                    |
| payment_date     | string   | ❌ No    | ISO date string (defaults to current timestamp)                                |
| reference_number | string   | ❌ No    | Receipt / UTR / reference number (max 100 chars)                               |
| notes            | string   | ❌ No    | Settlement notes                                                               |

### Success Response — `200 OK`

```json
{
  "success": true,
  "message": "Customer dues settled successfully",
  "data": {
    "customer": {
      "id": 1,
      "name": "Ali Ahmed",
      "phone": "03001234567",
      "status": "ACTIVE"
    },
    "settled_summary": {
      "amount_paid": "8900.00",
      "discount_applied": "100.00",
      "total_settled": "9000.00"
    },
    "settled_orders": [
      {
        "order_id": 1,
        "order_number": "SO-20261201-1023",
        "total_amount": "6000.00",
        "previous_paid": "5000.00",
        "previous_due": "1000.00",
        "previous_status": "PARTIAL",
        "new_paid": "6000.00",
        "new_due": "0.00",
        "new_status": "PAID"
      },
      {
        "order_id": 2,
        "order_number": "SO-20261205-4821",
        "total_amount": "8000.00",
        "previous_paid": "0.00",
        "previous_due": "8000.00",
        "previous_status": "UNPAID",
        "new_paid": "8000.00",
        "new_due": "0.00",
        "new_status": "PAID"
      }
    ],
    "payments_recorded": [
      {
        "id": 2,
        "customer_id": 1,
        "order_id": null,
        "amount": "8900.00",
        "payment_type": "PAYMENT",
        "payment_mode": "CASH",
        "reference_number": "STL-101"
      }
    ],
    "discounts_recorded": [
      {
        "id": 3,
        "customer_id": 1,
        "order_id": null,
        "amount": "100.00",
        "payment_type": "DISCOUNT",
        "notes": "Settlement Discount: Full settlement with 100 waiver"
      }
    ],
    "customer_ledger": {
      "total_billed": "14000.00",
      "total_paid": "13900.00",
      "total_discount": "100.00",
      "pending_balance": "0.00",
      "advance_credit": "0.00",
      "total_orders": 2,
      "total_payments": 2
    }
  }
}
```

---

## 3. List of Customers Whose Payment Is Due

**`GET /customers/due`** · Permission: `manage_customer_orders` → `view`

### Query Parameters (all optional)

| Param   | Type   | Required | Notes                                                                 |
|---------|--------|----------|-----------------------------------------------------------------------|
| page    | number | ❌ No    | Default `1`                                                           |
| limit   | number | ❌ No    | Default `10`, Max `100`                                               |
| search  | string | ❌ No    | Searches customer `name`, `phone`, `address`                          |
| status  | string | ❌ No    | Filter customer status (`ACTIVE` or `INACTIVE`)                       |
| min_due | number | ❌ No    | Filter customers owing `>= min_due` (e.g. `1000`)                     |
| sort_by | string | ❌ No    | `highest_due` (default), `oldest_due`, `recent_order`, or `name`      |

**Example:** `GET /customers/due?page=1&limit=10&sort_by=oldest_due&min_due=500`

### Success Response — `200 OK`

```json
{
  "success": true,
  "message": "Customers with pending dues retrieved successfully",
  "data": {
    "summary": {
      "total_due_customers": 12,
      "grand_total_pending": "145800.00"
    },
    "customers": [
      {
        "customer_id": 1,
        "name": "Ali Ahmed",
        "phone": "03001234567",
        "address": "Multan Road, Lahore",
        "status": "ACTIVE",
        "total_orders": 2,
        "unpaid_orders_count": 2,
        "total_billed": "14000.00",
        "total_paid": "5000.00",
        "total_discount": "0.00",
        "pending_balance": "9000.00",
        "oldest_due_order_date": "2026-12-01T10:00:00.000Z",
        "last_order_date": "2026-12-05T14:30:00.000Z",
        "last_payment_date": "2026-12-05T14:30:00.000Z"
      }
    ]
  },
  "pagination": {
    "totalRecords": 12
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

| Status | Meaning                                                                            |
|--------|------------------------------------------------------------------------------------|
| 400    | Validation error / No pending due / Invalid `order_ids` / Discount exceeds due     |
| 401    | Unauthorized / missing or expired Bearer token                                     |
| 403    | Forbidden / missing `manage_customer_orders` permission                            |
| 404    | Customer not found                                                                 |
| 500    | Internal server error                                                              |

