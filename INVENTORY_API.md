# Inventory API

**Base URL:** `http://192.168.1.68:5000/api/v1`

**Auth Header (all requests):**
```
Authorization: Bearer <token>
```

---

## 1. List Inventory Stock

**`GET /inventory`**

*(Lists all products with their current stock levels, unit names, prices, and last updated timestamps)*

**Query Params:**

| Param     | Type    | Required | Notes                                              |
|-----------|---------|----------|----------------------------------------------------|
| page      | number  | ❌ No    | Default `1`                                        |
| limit     | number  | ❌ No    | Default `10`, Max `100`                            |
| search    | string  | ❌ No    | Searches in product name, sku, molecule, segment   |
| segment   | string  | ❌ No    | Filter by segment ID or segment name               |
| low_stock | boolean | ❌ No    | `true` to list items with 0 or out of stock items  |

**Example:** `GET /inventory?page=1&limit=10&search=acto`

**Success Response — `200`**
```json
{
  "success": true,
  "message": "Inventory stock list retrieved successfully",
  "data": [
    {
      "product_id": 173,
      "product_name": "ACTO 100 GM",
      "sku": "ACTO-100",
      "molecule": "ACETAMIPRID 20% SP",
      "segment_id": 2,
      "segment_name": "Insecticide",
      "per": "1.00",
      "uom_id": 1,
      "uom_name": "KG",
      "qty_per_case": 5,
      "super_cash_net_price": "864.94",
      "credit_net_price": "908.60",
      "current_stock": "150.000",
      "last_updated_at": "2026-09-23T16:12:11.000Z"
    }
  ],
  "pagination": {
    "currentPage": 1,
    "totalPages": 1,
    "totalItems": 1,
    "limit": 10
  }
}
```

---

## 2. Get Product Inventory Stock Details & Movement Log

**`GET /inventory/:product_id`**

**Example:** `GET /inventory/173`

**Success Response — `200`**
```json
{
  "success": true,
  "message": "Product inventory details retrieved successfully",
  "data": {
    "product_id": 173,
    "product_name": "ACTO 100 GM",
    "sku": "ACTO-100",
    "molecule": "ACETAMIPRID 20% SP",
    "segment_id": 2,
    "segment_name": "Insecticide",
    "per": "1.00",
    "uom_id": 1,
    "uom_name": "KG",
    "qty_per_case": 5,
    "super_cash_net_price": "864.94",
    "credit_net_price": "908.60",
    "current_stock": "150.000",
    "last_updated_at": "2026-09-23T16:12:11.000Z",
    "recent_movements": [
      {
        "id": 2,
        "product_id": 173,
        "movement_type": "ADJUSTMENT_IN",
        "quantity": "150.000",
        "reference_type": "MANUAL_ADJUSTMENT",
        "reference_id": null,
        "notes": "Manual physical count audit",
        "created_by": 1,
        "created_by_name": "Admin",
        "created_at": "2026-09-23T16:12:11.000Z"
      }
    ]
  }
}
```

---

## 3. Edit / Adjust Inventory Stock

**`PUT /inventory`** or **`PUT /inventory/:product_id`**

**Example:** `PUT /inventory`

**Payload:**
```json
{
  "product_id": 173,
  "quantity": 200,
  "movement_type": "ADJUSTMENT_IN",
  "notes": "Physical inventory recount addition"
}
```

| Field         | Type   | Required | Notes                                                                      |
|---------------|--------|----------|----------------------------------------------------------------------------|
| product_id    | number | ✅ Yes   | Valid Product ID (optional in payload if passed in URL `/inventory/:product_id`) |
| quantity      | number | ✅ Yes   | New target stock level ($\ge 0$)                                           |
| movement_type | string | ❌ No    | Allowed: `ADJUSTMENT_IN` (default), `ADJUSTMENT_OUT`, `DAMAGE`, `CUSTOMER_RETURN` |
| notes         | string | ❌ No    | Reason or audit note for stock edit                                        |

**Success Response — `200`**
```json
{
  "success": true,
  "message": "Inventory stock updated successfully",
  "data": {
    "product_id": 173,
    "product_name": "ACTO 100 GM",
    "sku": "ACTO-100",
    "molecule": "ACETAMIPRID 20% SP",
    "segment_id": 2,
    "segment_name": "Insecticide",
    "per": "1.00",
    "uom_id": 1,
    "uom_name": "KG",
    "qty_per_case": 5,
    "super_cash_net_price": "864.94",
    "credit_net_price": "908.60",
    "current_stock": "200.000",
    "last_updated_at": "2026-09-23T16:15:00.000Z",
    "recent_movements": [
      {
        "id": 3,
        "product_id": 173,
        "movement_type": "ADJUSTMENT_IN",
        "quantity": "50.000",
        "reference_type": "MANUAL_ADJUSTMENT",
        "reference_id": null,
        "notes": "Physical inventory recount addition",
        "created_by": 1,
        "created_by_name": "Admin",
        "created_at": "2026-09-23T16:15:00.000Z"
      }
    ]
  }
}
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

| Status | Meaning                              |
|--------|--------------------------------------|
| 400    | Bad request / validation error        |
| 401    | Unauthorized / invalid token         |
| 403    | Forbidden / no permission            |
| 404    | Product not found                    |
| 500    | Server error                         |
