# 📦 Khaad-Wala Products API Integration Guide for Frontend Developers

Welcome! This document provides a dedicated integration guide for the **Products & Inventory Module** in the **Khaad-Wala Backend API**.

---

## 🌐 1. Server Connection & Base URLs

### Base URLs
- **Local Network (Wi-Fi / LAN IP)**: `http://192.168.1.87:5000/api/v1`
- **Local Machine (Same PC)**: `http://localhost:5000/api/v1`

### Authentication Header
Pass the JWT Bearer Token in all protected product API requests:
```http
Authorization: Bearer <YOUR_JWT_TOKEN>
```

---

## 📊 2. Products Table Field Mapping & ENUM Specifications

The `products` table columns map directly to the uploaded product sheet with strict **ENUM** values for `segment` and `uom`:

| Field Name | Data Type | Mandatory | Allowed ENUM Values / Example | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `bigint` | Auto | `1` | Primary Key ID |
| `product_name` | `string` | **Yes** | `"MANZIM 500 GM"` | Product Title / Name |
| `molecule` | `string` | No | `"MANCOZEB 63% +CARBENDAZIM 12%"` | Chemical Composition / Molecule |
| `segment` | `ENUM` | Default `'Fungicide'` | `"Fungicide"`, `"Insecticide"`, `"Herbicide"`, `"Pesticide"`, `"Fertilizer"`, `"Biostimulant"`, `"Growth Regulator"`, `"Seeds"`, `"Tools"`, `"Other"` | Category / Segment ENUM |
| `per` | `decimal` | Default `1.00` | `1.00` | Quantity Per Unit |
| `uom` | `ENUM` | **Yes** | `"KG"`, `"L"`, `"GM"`, `"ML"`, `"UNIT"`, `"PACKET"`, `"BAG"`, `"BOTTLE"`, `"BOX"`, `"PIECE"` | Unit of Measurement ENUM |
| `qty_per_case` | `integer` | Default `1` | `10` | Quantity per case |
| `super_cash_net_price` | `decimal` | **Yes** | `653.00` | Super Cash Net Price (with GST) |
| `credit_net_price` | `decimal` | **Yes** | `684.00` | Credit Net Price (with GST) |
| `status` | `ENUM` | Default `"ACTIVE"` | `"ACTIVE"` or `"INACTIVE"` | Availability status flag |
| `created_at` | `timestamp` | Auto | `"2026-09-06T12:00:00.000Z"` | Creation timestamp |
| `updated_at` | `timestamp` | Auto | `"2026-09-06T12:00:00.000Z"` | Update timestamp |

---

## 🚀 3. Products API Endpoints

### 3.1 Create Product API
Adds a new product to the inventory database.

- **Endpoint**: `POST /api/v1/products`
- **Auth Required**: Yes (`Bearer Token`)
- **Permission Required**: `manage_products` -> `add`

#### Request Body
```json
{
  "product_name": "MANZIM 500 GM",
  "molecule": "MANCOZEB 63% +CARBENDAZIM 12%",
  "segment": "Fungicide",
  "per": 1.0,
  "uom": "KG",
  "qty_per_case": 10,
  "super_cash_net_price": 653.00,
  "credit_net_price": 684.00,
  "status": "ACTIVE"
}
```

#### Success Response (`201 Created`)
```json
{
  "success": true,
  "message": "Product created successfully",
  "data": {
    "id": 1,
    "product_name": "MANZIM 500 GM",
    "molecule": "MANCOZEB 63% +CARBENDAZIM 12%",
    "segment": "Fungicide",
    "per": "1.00",
    "uom": "KG",
    "qty_per_case": 10,
    "super_cash_net_price": "653.00",
    "credit_net_price": "684.00",
    "status": "ACTIVE",
    "created_at": "2026-09-06T12:00:00.000Z",
    "updated_at": "2026-09-06T12:00:00.000Z"
  }
}
```

---

### 3.2 List Products API (With Search & Pagination)
Lists products with multi-field search (searches `product_name`, `molecule`, and `segment`), segment filter, and status filter.

- **Endpoint**: `GET /api/v1/products`
- **Auth Required**: Yes (`Bearer Token`)
- **Permission Required**: `manage_products` -> `view`

#### Query Parameters (Optional)

| Parameter | Type | Example | Description |
| :--- | :--- | :--- | :--- |
| `page` | `integer` | `1` | Page number (Default: `1`) |
| `limit` | `integer` | `10` | Items per page (Default: `10`, Max: `100`) |
| `search` | `string` | `MANZIM` | Keyword search in name, molecule, or segment |
| `segment` | `string` | `Fungicide` | Filter by exact segment ENUM |
| `status` | `string` | `ACTIVE` | Filter by status (`ACTIVE` or `INACTIVE`) |

#### Example Request URL
`GET /api/v1/products?page=1&limit=10&search=Azoxystrobin&segment=Fungicide`

---

### 3.3 Update Product Status API (`ACTIVE` / `INACTIVE`)
Toggles product availability status between `ACTIVE` and `INACTIVE`.

- **Endpoint**: `PATCH /api/v1/products/:id/status`
- **Auth Required**: Yes (`Bearer Token`)
- **Permission Required**: `manage_products` -> `status`

#### Request Body
```json
{
  "status": "INACTIVE"
}
```

---

### 3.4 Delete Product API
Removes a product from the database.

- **Endpoint**: `DELETE /api/v1/products/:id`
- **Auth Required**: Yes (`Bearer Token`)
- **Permission Required**: `manage_products` -> `delete`

---

### 3.5 Import Products via Excel / CSV File Upload API 📄
Uploads an Excel (`.xlsx`, `.xls`) or CSV (`.csv`) sheet containing product data and imports all valid rows into MySQL.

- **Endpoint**: `POST /api/v1/products/import`
- **Auth Required**: Yes (`Bearer Token`)
- **Permission Required**: `manage_products` -> `add`
- **Content-Type**: `multipart/form-data`

#### Form Data Parameters
- `file`: The Excel (`.xlsx`, `.xls`) or CSV (`.csv`) document file buffer (Max size: 10MB).

#### Recognized Header Column Aliases
The backend automatically normalizes spreadsheet column headers:
- **Product Name**: `PRODUCT`, `Product`, `product_name`, `Product Name`
- **Molecule**: `MOLECULE`, `Molecule`, `molecule`
- **Segment**: `Segment`, `SEGMENT`, `segment`
- **PER**: `PER`, `Per`, `per`
- **UoM**: `UoM`, `UOM`, `uom`, `Unit`
- **Qty Per Case**: `Qty (Lt/Kg/Unit) Per Case`, `qty_per_case`, `Qty Per Case`
- **Super Cash Price**: `SUPER CASH Net Price Rs /Lit/Kg/Unit Wlth GST`, `super_cash_net_price`, `Super Cash Net Price`
- **Credit Price**: `CREDIT Net Price Rs /Lit/Kg/Unit Wlth GST`, `credit_net_price`, `Credit Net Price`

#### Success Response (`200 OK`)
```json
{
  "success": true,
  "message": "Products import completed: 15 inserted, 0 failed out of 15 total rows",
  "data": {
    "totalProcessed": 15,
    "inserted": 15,
    "failed": 0,
    "errors": []
  }
}
```

---

### 3.6 Import Products via Bulk JSON Payload API 📦
Imports an array of product objects in a single API call.

- **Endpoint**: `POST /api/v1/products/import-bulk`
- **Auth Required**: Yes (`Bearer Token`)
- **Permission Required**: `manage_products` -> `add`
- **Content-Type**: `application/json`

#### Request Body
```json
[
  {
    "product_name": "CORAGEN 150 ML",
    "molecule": "Chlorantraniliprole 18.5% w/w SC",
    "segment": "Insecticide",
    "per": 1,
    "uom": "ML",
    "qty_per_case": 24,
    "super_cash_net_price": 1850.00,
    "credit_net_price": 1950.00
  },
  {
    "product_name": "CONFIDOR 100 ML",
    "molecule": "Imidacloprid 17.8% SL",
    "segment": "Insecticide",
    "per": 1,
    "uom": "ML",
    "qty_per_case": 20,
    "super_cash_net_price": 350.00,
    "credit_net_price": 375.00
  }
]
```

---

### 3.7 Product ENUM Dropdowns APIs 📋
Retrieves all allowed ENUM values for product forms and import sheet field options (`segment`, `uom`, `status`).

#### A) Get All Product ENUM Options
- **Endpoint**: `GET /api/v1/products/enums`
- **Auth Required**: Yes (`Bearer Token`)

##### Success Response (`200 OK`)
```json
{
  "success": true,
  "message": "Product ENUM dropdown options retrieved successfully",
  "data": {
    "segments": [
      "Fungicide",
      "Insecticide",
      "Herbicide",
      "Pesticide",
      "Fertilizer",
      "Biostimulant",
      "Growth Regulator",
      "Seeds",
      "Tools",
      "Other"
    ],
    "uoms": [
      "KG",
      "L",
      "GM",
      "ML",
      "UNIT",
      "PACKET",
      "BAG",
      "BOTTLE",
      "BOX",
      "PIECE"
    ],
    "statuses": [
      "ACTIVE",
      "INACTIVE"
    ]
  }
}
```

#### B) Get Segment ENUM List
- **Endpoint**: `GET /api/v1/products/enums/segments`
- **Auth Required**: Yes (`Bearer Token`)

#### C) Get UoM ENUM List
- **Endpoint**: `GET /api/v1/products/enums/uoms`
- **Auth Required**: Yes (`Bearer Token`)

