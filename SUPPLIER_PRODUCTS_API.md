# Supplier Products API

**Base URL:** `http://192.168.1.68:5000/api/v1`

**Auth Header (all requests):**
```
Authorization: Bearer <token>
```

---

## 1. Link Product to Supplier (Add Supplier Product)

**`POST /supplier-products`**

**Payload:**
```json
{
  "supplier_id": 1,
  "product_id": 10
}
```

| Field       | Type   | Required | Notes                     |
|-------------|--------|----------|---------------------------|
| supplier_id | number | ✅ Yes   | Valid ID of the supplier  |
| product_id  | number | ✅ Yes   | Valid ID of the product   |

**Success Response — `201`**
```json
{
  "success": true,
  "message": "Product linked to supplier successfully",
  "data": {
    "id": 1,
    "supplier_id": 1,
    "supplier_name": "Agro Chemical Co.",
    "product_id": 10,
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
    "created_at": "2026-09-23T15:00:00.000Z",
    "updated_at": "2026-09-23T15:00:00.000Z"
  }
}
```

---

## 2. List Supplier Products

**`GET /supplier-products`**

**Query Params:**

| Param       | Type   | Required | Notes                                    |
|-------------|--------|----------|------------------------------------------|
| page        | number | ❌ No    | Default `1`                              |
| limit       | number | ❌ No    | Default `10`, Max `100`                  |
| supplier_id | number | ❌ No    | Filter products linked to specific supplier |
| search      | string | ❌ No    | Searches product name, sku, molecule, supplier name |

**Example:** `GET /supplier-products?supplier_id=1&page=1&limit=10`

**Success Response — `200`**
```json
{
  "success": true,
  "message": "Supplier products retrieved successfully",
  "data": [
    {
      "id": 1,
      "supplier_id": 1,
      "supplier_name": "Agro Chemical Co.",
      "product_id": 10,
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
      "created_at": "2026-09-23T15:00:00.000Z",
      "updated_at": "2026-09-23T15:00:00.000Z"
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

## 3. Supplier Products Dropdown

**`GET /supplier-products/dropdown`**

*(Unpaginated dropdown list of products linked to a supplier)*

**Query Params:**

| Param       | Type   | Required | Notes                                    |
|-------------|--------|----------|------------------------------------------|
| supplier_id | number | ❌ No    | Filter products by supplier ID           |
| search      | string | ❌ No    | Search by product name, sku, molecule    |
| limit       | number | ❌ No    | Default `20`, Max `100`                  |

**Example:** `GET /supplier-products/dropdown?supplier_id=1`

**Success Response — `200`**
```json
{
  "success": true,
  "message": "Supplier products dropdown retrieved successfully",
  "data": [
    {
      "mapping_id": 1,
      "supplier_id": 1,
      "supplier_name": "Agro Chemical Co.",
      "product_id": 10,
      "product_name": "ACTO 100 GM",
      "sku": "ACTO-100",
      "molecule": "ACETAMIPRID 20% SP",
      "uom_id": 1,
      "uom_name": "KG",
      "per": "1.00",
      "qty_per_case": 5,
      "super_cash_net_price": "864.94",
      "credit_net_price": "908.60",
      "segment_name": "Insecticide"
    }
  ]
}
```

---

## 4. Get Supplier Product Mapping by ID

**`GET /supplier-products/:id`**

**Example:** `GET /supplier-products/1`

**Success Response — `200`**
```json
{
  "success": true,
  "message": "Supplier product mapping details retrieved successfully",
  "data": {
    "id": 1,
    "supplier_id": 1,
    "supplier_name": "Agro Chemical Co.",
    "product_id": 10,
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
    "created_at": "2026-09-23T15:00:00.000Z",
    "updated_at": "2026-09-23T15:00:00.000Z"
  }
}
```

---

## 5. Unlink / Delete Supplier Product Mapping

**`DELETE /supplier-products/:id`**

**Example:** `DELETE /supplier-products/1`

**Success Response — `200`**
```json
{
  "success": true,
  "message": "Product unlinked from supplier successfully"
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
| 404    | Supplier, Product, or Mapping not found |
| 500    | Server error                         |
