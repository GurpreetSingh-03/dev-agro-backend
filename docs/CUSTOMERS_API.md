# Customers API

**Base URL:** `http://192.168.1.68:5000/api/v1`

**Auth Header (all requests):**
```
Authorization: Bearer <token>
```

---

## 1. Add Customer

**`POST /customers`**

**Payload:**
```json
{
  "name": "Ali Ahmed",
  "phone": "03001234567",
  "address": "Multan Road, Lahore",
  "status": "ACTIVE"
}
```

| Field   | Type   | Required | Notes                          |
|---------|--------|----------|--------------------------------|
| name    | string | ✅ Yes   | Min 2, Max 150 chars           |
| phone   | string | ❌ No    | Max 20 chars                   |
| address | string | ❌ No    |                                |
| status  | string | ❌ No    | `ACTIVE` (default) / `INACTIVE`|

**Success Response — `201`**
```json
{
  "success": true,
  "message": "Customer added successfully",
  "data": {
    "id": 1,
    "name": "Ali Ahmed",
    "phone": "03001234567",
    "address": "Multan Road, Lahore",
    "status": "ACTIVE",
    "created_at": "2026-09-23T14:00:00.000Z",
    "updated_at": "2026-09-23T14:00:00.000Z"
  }
}
```

---

## 2. List Customers

**`GET /customers`**

**Query Params:**

| Param  | Type   | Required | Notes                           |
|--------|--------|----------|---------------------------------|
| page   | number | ❌ No    | Default `1`                     |
| limit  | number | ❌ No    | Default `10`, Max `100`         |
| search | string | ❌ No    | Searches in name, phone, address|
| status | string | ❌ No    | `ACTIVE` / `INACTIVE`           |

**Example:** `GET /customers?page=1&limit=10&search=ali&status=ACTIVE`

**Success Response — `200`**
```json
{
  "success": true,
  "message": "Customers retrieved successfully",
  "data": [
    {
      "id": 1,
      "name": "Ali Ahmed",
      "phone": "03001234567",
      "address": "Multan Road, Lahore",
      "status": "ACTIVE",
      "created_at": "2026-09-23T14:00:00.000Z",
      "updated_at": "2026-09-23T14:00:00.000Z"
    }
  ],
  "pagination": {
    "currentPage": 1,
    "totalPages": 5,
    "totalItems": 48,
    "limit": 10
  }
}
```

---

## 3. Get Customer by ID

**`GET /customers/:id`**

**Example:** `GET /customers/1`

**Success Response — `200`**
```json
{
  "success": true,
  "message": "Customer details retrieved successfully",
  "data": {
    "id": 1,
    "name": "Ali Ahmed",
    "phone": "03001234567",
    "address": "Multan Road, Lahore",
    "status": "ACTIVE",
    "created_at": "2026-09-23T14:00:00.000Z",
    "updated_at": "2026-09-23T14:00:00.000Z"
  }
}
```

---

## Error Response (all APIs)

```json
{
  "success": false,
  "message": "Error description",
  "errors": ["field-level error details (if any)"]
}
```

| Status | Meaning       |
|--------|---------------|
| 400    | Validation error |
| 401    | Unauthorized / invalid token |
| 403    | No permission |
| 404    | Customer not found |
| 409    | Duplicate entry |
| 500    | Server error |
