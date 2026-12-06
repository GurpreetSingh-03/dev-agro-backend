# Units API

**Base URL:** `http://192.168.1.68:5000/api/v1`

**Auth Header (all requests):**
```
Authorization: Bearer <token>
```

---

## 1. Add Unit

**`POST /units`**

**Payload:**
```json
{
  "name": "KG"
}
```

| Field  | Type   | Required | Notes                       |
|--------|--------|----------|-----------------------------|
| name   | string | ✅ Yes   | Unique unit name (e.g. KG, L, Unit, Bag, Packet) |

**Success Response — `201`**
```json
{
  "success": true,
  "message": "Unit created successfully",
  "data": {
    "id": 4,
    "name": "Bag",
    "status": "ACTIVE",
    "created_at": "2026-09-23T14:40:00.000Z",
    "updated_at": "2026-09-23T14:40:00.000Z"
  }
}
```

---

## 2. Dropdown / Units List API

**`GET /units/dropdown`** or **`GET /units`**

*(Unpaginated dropdown list, max 20 limit by default, searchable)*

**Query Params:**

| Param  | Type   | Required | Notes                               |
|--------|--------|----------|-------------------------------------|
| search | string | ❌ No    | Filter unit by name                 |
| limit  | number | ❌ No    | Limit items (default `20`, max `100`)|

**Example:** `GET /units/dropdown?search=kg`

**Success Response — `200`**
```json
{
  "success": true,
  "message": "Units dropdown retrieved successfully",
  "data": [
    {
      "id": 1,
      "name": "KG",
      "status": "ACTIVE",
      "created_at": "2026-09-23T14:00:00.000Z",
      "updated_at": "2026-09-23T14:00:00.000Z"
    },
    {
      "id": 2,
      "name": "L",
      "status": "ACTIVE",
      "created_at": "2026-09-23T14:00:00.000Z",
      "updated_at": "2026-09-23T14:00:00.000Z"
    },
    {
      "id": 3,
      "name": "Unit",
      "status": "ACTIVE",
      "created_at": "2026-09-23T14:00:00.000Z",
      "updated_at": "2026-09-23T14:00:00.000Z"
    }
  ]
}
```

---

## 3. Get Unit by ID

**`GET /units/:id`**

**Example:** `GET /units/1`

**Success Response — `200`**
```json
{
  "success": true,
  "message": "Unit details retrieved successfully",
  "data": {
    "id": 1,
    "name": "KG",
    "status": "ACTIVE",
    "created_at": "2026-09-23T14:00:00.000Z",
    "updated_at": "2026-09-23T14:00:00.000Z"
  }
}
```

---

## 4. Edit Unit

**`PUT /units/:id`**

**Example:** `PUT /units/1`

**Payload:**
```json
{
  "name": "Kilogram",
  "status": "ACTIVE"
}
```

| Field  | Type   | Required | Notes                          |
|--------|--------|----------|--------------------------------|
| name   | string | ❌ No    | Unit name                      |
| status | string | ❌ No    | `ACTIVE` / `INACTIVE`          |

**Success Response — `200`**
```json
{
  "success": true,
  "message": "Unit updated successfully",
  "data": {
    "id": 1,
    "name": "Kilogram",
    "status": "ACTIVE",
    "created_at": "2026-09-23T14:00:00.000Z",
    "updated_at": "2026-09-23T14:45:00.000Z"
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
| 404    | Unit not found               |
| 409    | Unit name already exists     |
| 500    | Server error                 |
