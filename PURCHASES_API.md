# Purchases API

**Base URL:**
- **LAN:** `http://192.168.1.123:5000/api/v1`
- **Localhost:** `http://localhost:5000/api/v1`

**Auth Header (all requests):**
```http
Authorization: Bearer <token>
```

**Permissions Required:**
- `GET /purchases`, `GET /purchases/:id` → `manage_purchases` (`view`)
- `POST /purchases` → `manage_purchases` (`add`)
- `PATCH /purchases/:id/deliver`, `PATCH /purchases/:id/status` → `manage_purchases` (`edit`)
*(Automatically bypassed for `ADMIN` and `SUPER_ADMIN`)*

---

## Changelog: New Feature Added & Existing Functionality Impact

### New Feature Added (`gst_percentage` on `purchase_items`)
1. **Database Column & Auto-Migration:** Added `gst_percentage decimal(5,2) NOT NULL DEFAULT 0.00` to the `purchase_items` table (placed after `unit_price`, with an automatic `ALTER TABLE` migration on startup for existing databases).
2. **Create Purchase Payload (`POST /purchases`):** Each object inside `items[]` now accepts an optional `gst_percentage` field (`number`, range `0` to `100`, defaults to `0`).
3. **API Responses (`data.items[]`):** `gst_percentage` is now stored per purchase item and returned inside every item in `data.items[]` on:
   - `POST /purchases`
   - `GET /purchases/:id`
   - `PATCH /purchases/:id/deliver`
   - `PATCH /purchases/:id/status`

### Existing Functionality Changes & Compatibility
1. **`total_amount` Calculation Unchanged (No Backend GST Calculation):**
   - `purchase_items.total_amount` remains `quantity * unit_price`.
   - `purchases.total_amount` remains the sum of `quantity * unit_price` across items.
   - `gst_percentage` is stored strictly to record what GST percentage applied to each item; any GST amount or GST-inclusive grand total must be calculated on the **frontend**.
2. **Backward Compatibility for Existing Callers & Rows:**
   - Existing `POST /purchases` payloads that omit `gst_percentage` continue to work without breaking (defaulting to `0.00`).
   - Previously created rows in `purchase_items` automatically receive `0.00` for `gst_percentage`.
3. **Unchanged Endpoints & Behavior:**
   - `GET /purchases` (list view) remains unchanged—it returns `total_items` (item count) per purchase rather than the full `items[]` array.
   - `PATCH /purchases/:id/deliver` and `PATCH /purchases/:id/status` keep the same inventory delivery flow (incrementing `inventory` and logging `PURCHASE` in `inventory_movements`), and their response `data.items[]` now includes `gst_percentage`.
   - Supplier auto-linking (`supplier_products`) during `POST /purchases` remains unchanged.

---

## 1. Create Purchase Order

**`POST /purchases`**

**Payload:**
```json
{
  "supplier_id": 1,
  "purchase_date": "2026-09-23T15:00:00.000Z",
  "status": "PENDING",
  "notes": "Urgent stock order",
  "items": [
    {
      "product_id": 10,
      "quantity": 50,
      "unit_price": 850.00,
      "gst_percentage": 18
    },
    {
      "product_id": 15,
      "quantity": 20,
      "unit_price": 1200.00,
      "gst_percentage": 12
    }
  ]
}
```

| Field                    | Type   | Required | Notes                                                                                               |
|--------------------------|--------|----------|-----------------------------------------------------------------------------------------------------|
| supplier_id              | number | ❌ No    | Valid Supplier ID                                                                                   |
| purchase_date            | string | ❌ No    | ISO Date string (defaults to current time)                                                          |
| status                   | string | ❌ No    | `PENDING` (default) / `DELIVERED`                                                                   |
| notes                    | string | ❌ No    | Additional notes                                                                                    |
| items                    | array  | ✅ Yes   | Array of purchase items (min 1 required)                                                            |
| items[].product_id       | number | ✅ Yes   | Valid Product ID                                                                                    |
| items[].quantity         | number | ✅ Yes   | Quantity (`> 0`)                                                                                    |
| items[].unit_price       | number | ✅ Yes   | Unit Price (`>= 0`)                                                                                 |
| items[].gst_percentage   | number | ❌ No    | **NEW:** GST percentage applied (`0`–`100`, default `0`). Recorded only; not added to `total_amount`. |

> **Note:** If `status` is set to `DELIVERED` during creation, stock inventory is automatically incremented and stock movement logged immediately.

**Success Response — `201`**
```json
{
  "success": true,
  "message": "Purchase order created successfully",
  "data": {
    "id": 1,
    "supplier_id": 1,
    "supplier_name": "Agro Chemicals Ltd",
    "supplier_phone": "03001234567",
    "purchase_number": "PO-20260923-1001",
    "purchase_date": "2026-09-23T15:00:00.000Z",
    "total_amount": "66500.00",
    "status": "PENDING",
    "notes": "Urgent stock order",
    "created_by": 1,
    "created_by_name": "Admin",
    "created_at": "2026-09-23T15:00:00.000Z",
    "updated_at": "2026-09-23T15:00:00.000Z",
    "items": [
      {
        "id": 1,
        "purchase_id": 1,
        "product_id": 10,
        "product_name": "ACTO 100 GM",
        "sku": "ACTO-100",
        "uom": 1,
        "per": "1.00",
        "quantity": "50.000",
        "unit_price": "850.00",
        "gst_percentage": "18.00",
        "total_amount": "42500.00"
      },
      {
        "id": 2,
        "purchase_id": 1,
        "product_id": 15,
        "product_name": "ATTRACT 01 KG",
        "sku": "ATT-01",
        "uom": 1,
        "per": "1.00",
        "quantity": "20.000",
        "unit_price": "1200.00",
        "gst_percentage": "12.00",
        "total_amount": "24000.00"
      }
    ]
  }
}
```

---

## 2. List Purchases

**`GET /purchases`**

**Query Params:**

| Param       | Type   | Required | Notes                                    |
|-------------|--------|----------|------------------------------------------|
| page        | number | ❌ No    | Default `1`                              |
| limit       | number | ❌ No    | Default `10`, Max `100`                  |
| search      | string | ❌ No    | Searches PO number, supplier name, notes |
| status      | string | ❌ No    | `PENDING` / `DELIVERED`                  |
| supplier_id | number | ❌ No    | Filter by supplier ID                    |
| start_date  | string | ❌ No    | YYYY-MM-DD or ISO date filter            |
| end_date    | string | ❌ No    | YYYY-MM-DD or ISO date filter            |

**Example:** `GET /purchases?page=1&limit=10&status=PENDING`

**Success Response — `200`**
```json
{
  "success": true,
  "message": "Purchases retrieved successfully",
  "data": [
    {
      "id": 1,
      "supplier_id": 1,
      "supplier_name": "Agro Chemicals Ltd",
      "supplier_phone": "03001234567",
      "purchase_number": "PO-20260923-1001",
      "purchase_date": "2026-09-23T15:00:00.000Z",
      "total_amount": "66500.00",
      "status": "PENDING",
      "notes": "Urgent stock order",
      "created_by": 1,
      "created_by_name": "Admin",
      "total_items": 2,
      "created_at": "2026-09-23T15:00:00.000Z",
      "updated_at": "2026-09-23T15:00:00.000Z"
    }
  ],
  "pagination": {
    "totalRecords": 1
  }
}
```

---

## 3. Get Purchase by ID

**`GET /purchases/:id`**

**Example:** `GET /purchases/1`

**Success Response — `200`**
```json
{
  "success": true,
  "message": "Purchase order details retrieved successfully",
  "data": {
    "id": 1,
    "supplier_id": 1,
    "supplier_name": "Agro Chemicals Ltd",
    "supplier_phone": "03001234567",
    "purchase_number": "PO-20260923-1001",
    "purchase_date": "2026-09-23T15:00:00.000Z",
    "total_amount": "66500.00",
    "status": "PENDING",
    "notes": "Urgent stock order",
    "created_by": 1,
    "created_by_name": "Admin",
    "created_at": "2026-09-23T15:00:00.000Z",
    "updated_at": "2026-09-23T15:00:00.000Z",
    "items": [
      {
        "id": 1,
        "purchase_id": 1,
        "product_id": 10,
        "product_name": "ACTO 100 GM",
        "sku": "ACTO-100",
        "uom": 1,
        "per": "1.00",
        "quantity": "50.000",
        "unit_price": "850.00",
        "gst_percentage": "18.00",
        "total_amount": "42500.00"
      }
    ]
  }
}
```

---

## 4. Mark Purchase as Delivered

**`PATCH /purchases/:id/deliver`**

**Example:** `PATCH /purchases/1/deliver`

*(No payload required)*

> **What happens when delivered?**
> 1. Purchase status changes from `PENDING` to `DELIVERED`.
> 2. Product stock quantities in `inventory` table are automatically increased by the item quantities.
> 3. Stock movement entries (`PURCHASE`) are logged in `inventory_movements` for audit history.

**Success Response — `200`**
```json
{
  "success": true,
  "message": "Purchase order #1 has been marked as DELIVERED and stock moved to inventory successfully",
  "data": {
    "id": 1,
    "supplier_id": 1,
    "supplier_name": "Agro Chemicals Ltd",
    "supplier_phone": "03001234567",
    "purchase_number": "PO-20260923-1001",
    "purchase_date": "2026-09-23T15:00:00.000Z",
    "total_amount": "66500.00",
    "status": "DELIVERED",
    "notes": "Urgent stock order",
    "created_by": 1,
    "created_by_name": "Admin",
    "created_at": "2026-09-23T15:00:00.000Z",
    "updated_at": "2026-09-23T15:30:00.000Z",
    "items": [
      {
        "id": 1,
        "purchase_id": 1,
        "product_id": 10,
        "product_name": "ACTO 100 GM",
        "sku": "ACTO-100",
        "uom": 1,
        "per": "1.00",
        "quantity": "50.000",
        "unit_price": "850.00",
        "gst_percentage": "18.00",
        "total_amount": "42500.00"
      }
    ]
  }
}
```

---

## 5. Update Purchase Status

**`PATCH /purchases/:id/status`**

**Payload:**
```json
{
  "status": "DELIVERED"
}
```

> **Note:** Accepts `DELIVERED` (performs the same delivery + inventory update as `PATCH /purchases/:id/deliver` and returns `data.items[]` with `gst_percentage`). Reverting a purchase order to `PENDING` is rejected with `400 Bad Request`.

---

## Frontend GST Calculation Example

Since the backend stores `gst_percentage` without adding GST into `total_amount`, compute GST on the frontend as needed:

```javascript
const baseAmount = Number(item.quantity) * Number(item.unit_price);
const gstAmount = baseAmount * (Number(item.gst_percentage || 0) / 100);
const totalWithGst = baseAmount + gstAmount;
```

---

## Error Response (all APIs)

```json
{
  "success": false,
  "message": "Error description",
  "errors": []
}
```

| Status | Meaning                                                             |
|--------|---------------------------------------------------------------------|
| 400    | Validation error (e.g. `gst_percentage` `< 0` or `> 100`) / Already delivered |
| 401    | Unauthorized / invalid token                                        |
| 403    | Forbidden / no permission                                           |
| 404    | Purchase order or product not found                                 |
| 409    | Duplicate purchase number                                           |
| 500    | Server error                                                        |
