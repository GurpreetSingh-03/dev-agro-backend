# Suppliers API

**Base URL:** `http://192.168.1.68:5000/api/v1`

**Auth Header (all requests):**
```
Authorization: Bearer <token>
```

---

## 1. Add Supplier

**`POST /suppliers`**

**Payload:**
```json
{
  "name": "Agro Chemicals Ltd",
  "phone": "03001234567",
  "address": "Industrial Area, Multan Road, Lahore",
  "status": "ACTIVE"
}
```

| Field   | Type   | Required | Notes                          |
|---------|--------|----------|--------------------------------|
| name    | string | ✅ Yes   | Min 2, Max 150 chars           |
| phone   | string | ❌ No    | Max 20 chars                   |
| address | string | ❌ No    | Text address                   |
| status  | string | ❌ No    | `ACTIVE` (default) / `INACTIVE`|

**Success Response — `201`**
```json
{
  "success": true,
  "message": "Supplier added successfully",
  "data": {
    "id": 1,
    "name": "Agro Chemicals Ltd",
    "phone": "03001234567",
    "address": "Industrial Area, Multan Road, Lahore",
    "status": "ACTIVE",
    "created_at": "2026-09-23T14:00:00.000Z",
    "updated_at": "2026-09-23T14:00:00.000Z"
  }
}
```

---

## 2. List Suppliers

**`GET /suppliers`**

**Query Params:**

| Param  | Type   | Required | Notes                           |
|--------|--------|----------|---------------------------------|
| page   | number | ❌ No    | Default `1`                     |
| limit  | number | ❌ No    | Default `10`, Max `100`         |
| search | string | ❌ No    | Searches in name, phone, address|
| status | string | ❌ No    | `ACTIVE` / `INACTIVE`           |

**Example:** `GET /suppliers?page=1&limit=10&search=agro&status=ACTIVE`

**Success Response — `200`**
```json
{
  "success": true,
  "message": "Suppliers retrieved successfully",
  "data": [
    {
      "id": 1,
      "name": "Agro Chemicals Ltd",
      "phone": "03001234567",
      "address": "Industrial Area, Multan Road, Lahore",
      "status": "ACTIVE",
      "created_at": "2026-09-23T14:00:00.000Z",
      "updated_at": "2026-09-23T14:00:00.000Z"
    }
  ],
  "pagination": {
    "currentPage": 1,
    "totalPages": 3,
    "totalItems": 24,
    "limit": 10
  }
}
```

---

## 3. Suppliers Dropdown List

**`GET /suppliers/dropdown`**

*(Unpaginated dropdown list, max 20 limit by default, searchable)*

**Query Params:**

| Param  | Type   | Required | Notes                               |
|--------|--------|----------|-------------------------------------|
| search | string | ❌ No    | Filter supplier by name or phone    |
| limit  | number | ❌ No    | Limit items (default `20`, max `100`)|

**Example:** `GET /suppliers/dropdown?search=agro`

**Success Response — `200`**
```json
{
  "success": true,
  "message": "Suppliers dropdown retrieved successfully",
  "data": [
    {
      "id": 1,
      "name": "Agro Chemicals Ltd",
      "phone": "03001234567",
      "address": "Industrial Area, Multan Road, Lahore"
    }
  ]
}
```

---

## 4. Get Supplier by ID

**`GET /suppliers/:id`**

**Example:** `GET /suppliers/1`

**Success Response — `200`**
```json
{
  "success": true,
  "message": "Supplier details retrieved successfully",
  "data": {
    "id": 1,
    "name": "Agro Chemicals Ltd",
    "phone": "03001234567",
    "address": "Industrial Area, Multan Road, Lahore",
    "status": "ACTIVE",
    "created_at": "2026-09-23T14:00:00.000Z",
    "updated_at": "2026-09-23T14:00:00.000Z"
  }
}
```

---

## 5. Edit Supplier

**`PUT /suppliers/:id`**

**Example:** `PUT /suppliers/1`

**Payload:**
```json
{
  "name": "Agro Chemicals Pvt Ltd",
  "phone": "03009876543",
  "address": "Ferozepur Road, Lahore",
  "status": "ACTIVE"
}
```

| Field   | Type   | Required | Notes                          |
|---------|--------|----------|--------------------------------|
| name    | string | ❌ No    | Min 2, Max 150 chars           |
| phone   | string | ❌ No    | Max 20 chars                   |
| address | string | ❌ No    | Text address                   |
| status  | string | ❌ No    | `ACTIVE` / `INACTIVE`          |

**Success Response — `200`**
```json
{
  "success": true,
  "message": "Supplier details updated successfully",
  "data": {
    "id": 1,
    "name": "Agro Chemicals Pvt Ltd",
    "phone": "03009876543",
    "address": "Ferozepur Road, Lahore",
    "status": "ACTIVE",
    "created_at": "2026-09-23T14:00:00.000Z",
    "updated_at": "2026-09-23T15:10:00.000Z"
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

| Status | Meaning                      |
|--------|------------------------------|
| 400    | Bad request / validation error|
| 401    | Unauthorized / invalid token |
| 403    | Forbidden / no permission    |
| 404    | Supplier not found           |
| 500    | Server error                 |
