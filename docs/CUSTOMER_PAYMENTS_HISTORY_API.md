# Customer Payments History API

**Base URL:**
- **Live:** `http://189.72.153.159:8090/api/v1`
- **Local:** `http://localhost:5000/api/v1`

**Headers (required):**
```http
Authorization: Bearer <token>
Content-Type: application/json
```

**Permission Required:** `manage_customer_orders` → `view` *(Automatically bypassed for `ADMIN` and `SUPER_ADMIN`)*

---

## Changelog: New Feature Added & Existing Functionality Impact

### New Feature Added
* **New Endpoint (`GET /customers/:id/payments`):** Dedicated paginated payment shift / installment history endpoint for a specific customer.
* **Per-Shift Tracking Fields:**
  * `installment_number`: Chronological shift number (`1, 2, 3...`) ordered oldest-to-newest (`payment_date ASC, id ASC`), preserved even when paginated newest-first.
  * `cumulative_paid`: Running total paid by the customer up to that specific shift.
* **Customer Payment Summary:** Returns `total_billed`, `total_paid`, `pending_balance`, `advance_credit`, `total_installments`, and `last_payment_date` in the same response (plus `filtered_total_paid` when filters are active).

### Existing Functionality & Compatibility
* **No DB Schema Change:** Uses the existing `customer_payments` and `customer_orders` tables.
* **Existing Endpoints Unchanged:**
  * `GET /customer-payments` continues to work unchanged for global/cross-customer payment listing.
  * `POST /customer-payments` and `POST /customer-orders` continue to record new shifts and auto-settle orders via FIFO (or by `order_id`).
  * `GET /customers/:id/ledger` continues to return the full unpaginated customer ledger (`summary`, `orders`, `payments`, `timeline`).

---

## Get Customer Payment Shift / Installment History

**`GET /customers/:id/payments`**

### Path Parameters

| Param | Type   | Required | Notes             |
|-------|--------|----------|-------------------|
| id    | number | ✅ Yes   | Valid Customer ID |

### Query Parameters (all optional)

| Param        | Type   | Required | Notes                                                                |
|--------------|--------|----------|----------------------------------------------------------------------|
| page         | number | ❌ No    | Page number (default `1`)                                            |
| limit        | number | ❌ No    | Items per page (default `10`, max `100`)                             |
| order_id     | number | ❌ No    | Filter payments directly linked to a specific Order ID               |
| payment_mode | string | ❌ No    | `CASH`, `UPI`, `BANK_TRANSFER`, `CHEQUE`, or `OTHER`                 |
| search       | string | ❌ No    | Searches in `reference_number`, `notes`, and `order_number`          |
| start_date   | string | ❌ No    | Filter payments with `payment_date >= start_date` (ISO / YYYY-MM-DD) |
| end_date     | string | ❌ No    | Filter payments with `payment_date <= end_date` (ISO / YYYY-MM-DD)   |

**Examples:**
- `GET /customers/1/payments?page=1&limit=10`
- `GET /customers/1/payments?payment_mode=UPI`
- `GET /customers/1/payments?start_date=2026-12-01&end_date=2026-12-08`

### Success Response — `200 OK`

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
        "received_by_name": "Dev Agro Admin",
        "created_at": "2026-12-08T10:30:00.000Z",
        "updated_at": "2026-12-08T10:30:00.000Z"
      },
      {
        "id": 2,
        "installment_number": 2,
        "customer_id": 1,
        "order_id": null,
        "order_number": null,
        "amount": "4000.00",
        "cumulative_paid": "7000.00",
        "payment_mode": "UPI",
        "payment_date": "2026-12-05T10:00:00.000Z",
        "reference_number": "UPI-2211",
        "notes": "2nd shift payment",
        "received_by": 1,
        "received_by_name": "Dev Agro Admin",
        "created_at": "2026-12-05T10:00:00.000Z",
        "updated_at": "2026-12-05T10:00:00.000Z"
      },
      {
        "id": 1,
        "installment_number": 1,
        "customer_id": 1,
        "order_id": 1,
        "order_number": "SO-20261201-1023",
        "amount": "3000.00",
        "cumulative_paid": "3000.00",
        "payment_mode": "CASH",
        "payment_date": "2026-12-01T10:00:00.000Z",
        "reference_number": "RCPT-101",
        "notes": "1st shift payment",
        "received_by": 1,
        "received_by_name": "Dev Agro Admin",
        "created_at": "2026-12-01T10:00:00.000Z",
        "updated_at": "2026-12-01T10:00:00.000Z"
      }
    ]
  },
  "pagination": {
    "totalRecords": 3
  }
}
```

> **Filtered Response Note:** When `order_id`, `payment_mode`, `search`, `start_date`, or `end_date` is passed, `data.summary` also includes `filtered_total_paid` (e.g., `"6000.00"` when `payment_mode=UPI`), while keeping overall `total_paid` and `pending_balance` accurate for the customer.

---

## Frontend Fetch Example

```javascript
async function fetchCustomerPaymentHistory(customerId, token, params = {}) {
  const query = new URLSearchParams({ page: 1, limit: 10, ...params }).toString();
  const response = await fetch(
    `http://189.72.153.159:8090/api/v1/customers/${customerId}/payments?${query}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  const result = await response.json();
  if (!response.ok || !result.success) {
    throw new Error(result.errors?.join(', ') || result.message);
  }
  return result;
}
```

---

## Error Responses

```json
{
  "success": false,
  "message": "Error description",
  "errors": ["field-level error details (if any)"]
}
```

| Status | Meaning                                                  |
|--------|----------------------------------------------------------|
| 400    | Request validation failed (e.g., invalid `payment_mode`) |
| 401    | Unauthorized / missing or expired Bearer token           |
| 403    | Forbidden / missing `manage_customer_orders` (`view`)    |
| 404    | Customer not found                                       |
| 500    | Internal server error                                    |

