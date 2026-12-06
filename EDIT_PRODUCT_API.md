# Edit Product API

**Base URL:**
- **LAN:** `http://192.168.1.123:5000/api/v1`
- **Localhost:** `http://localhost:5000/api/v1`

**Headers (required):**
```http
Authorization: Bearer <token>
Content-Type: application/json
```

**Permission Required:** `manage_products` → `edit` *(Automatically bypassed for `ADMIN` and `SUPER_ADMIN`)*

---

## Edit / Update Product

**`PUT /products/:id`**

*(Partial updates are supported — send only the fields you want to change. Any omitted fields keep their existing values.)*

### Path Parameters

| Param | Type   | Required | Notes            |
|-------|--------|----------|------------------|
| id    | number | ✅ Yes   | Valid Product ID |

### Request Body

```json
{
  "product_name": "MANZIM 500 GM",
  "segment_id": 1,
  "segment": "Fungicide",
  "sku": "MAN-500",
  "molecule": "MANCOZEB 63% +CARBENDAZIM 12%",
  "per": 1.0,
  "uom": "KG",
  "qty_per_case": 10,
  "super_cash_net_price": 653.00,
  "credit_net_price": 684.00,
  "status": "ACTIVE"
}
```

| Field                | Type             | Required | Validation / Notes                                                               |
|----------------------|------------------|----------|----------------------------------------------------------------------------------|
| product_name         | string           | ❌ No    | Min `2`, Max `255` characters                                                    |
| segment_id           | number \| null   | ❌ No    | Positive integer segment ID (from `GET /products/enums/segments`)                |
| segment              | string \| null   | ❌ No    | Segment name (auto-resolved/created if `segment_id` is not provided)             |
| sku                  | string \| null   | ❌ No    | Max `100` characters (`""` clears it to `null`)                                  |
| molecule             | string \| null   | ❌ No    | Chemical composition (`""` clears it to `null`)                                  |
| per                  | number           | ❌ No    | Positive number (`> 0`)                                                          |
| uom                  | number \| string | ❌ No    | Unit ID (e.g. `1`) or unit name (e.g. `"KG"`, `"L"`, `"Unit"`) from `GET /units` |
| qty_per_case         | number           | ❌ No    | Integer (`>= 1`)                                                                 |
| super_cash_net_price | number           | ❌ No    | Number (`>= 0`)                                                                  |
| credit_net_price     | number           | ❌ No    | Number (`>= 0`)                                                                  |
| status               | string           | ❌ No    | `"ACTIVE"` or `"INACTIVE"`                                                       |

**Example Request:** `PUT http://192.168.1.123:5000/api/v1/products/1`

### Success Response — `200`

```json
{
  "success": true,
  "message": "Product details updated successfully",
  "data": {
    "id": 1,
    "product_name": "MANZIM 500 GM",
    "segment_id": 1,
    "sku": "MAN-500",
    "molecule": "MANCOZEB 63% +CARBENDAZIM 12%",
    "segment": "Fungicide",
    "per": "1.00",
    "uom": 1,
    "qty_per_case": 10,
    "super_cash_net_price": "653.00",
    "credit_net_price": "684.00",
    "status": "ACTIVE",
    "created_at": "2026-09-23T14:00:00.000Z",
    "updated_at": "2026-09-23T15:30:00.000Z",
    "segment_name": "Fungicide",
    "uom_name": "KG",
    "unit_name": "KG"
  }
}
```

---

## Frontend Fetch Example

```javascript
async function updateProduct(productId, payload, token) {
  const response = await fetch(`http://192.168.1.123:5000/api/v1/products/${productId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  const result = await response.json();
  if (!response.ok || !result.success) {
    throw new Error(result.errors?.join(', ') || result.message);
  }
  return result.data;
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

| Status | Meaning                                               |
|--------|-------------------------------------------------------|
| 400    | Request validation failed (invalid field value/type)  |
| 401    | Unauthorized / missing or expired Bearer token        |
| 403    | Forbidden (missing `manage_products` → `edit` access) |
| 404    | Product not found                                     |
| 500    | Internal server error                                 |

