# 📊 Khaad-Wala Product Import Module Documentation

Welcome! This document provides a complete guide for integrating the **Product Import Functionality** in the **Khaad-Wala Application**.

It details the supported spreadsheet formats, column headers, ENUM normalization rules, API endpoints, request payloads, response JSON formats, and sample frontend code.

---

## 🌐 1. Supported File Formats & Methods

The backend supports two ways to import product data into MySQL:

1. **Excel / CSV Sheet Upload API (`POST /api/v1/products/import`)**: Upload `.xlsx`, `.xls`, or `.csv` files up to **10MB** using `multipart/form-data`.
2. **Bulk JSON Array API (`POST /api/v1/products/import-bulk`)**: Submit an array of product objects in a single API call using `application/json`.

---

## 📋 2. Expected Spreadsheet Structure & Field Mapping

### Row 1: Column Headers

You can use the exact column headers from the original spreadsheet or clean standard field names. The backend automatically recognizes all variations:

| Standard Field | Recognized Header Aliases | Mandatory | Default Value | Description / Validation |
| :--- | :--- | :--- | :--- | :--- |
| **product_name** | `PRODUCT`, `Product`, `product_name`, `Product Name` | **YES** | — | Product Title / Name (Cannot be empty) |
| **molecule** | `MOLECULE`, `Molecule`, `molecule` | No | `null` | Chemical Composition / Active ingredients |
| **segment** | `Segment`, `SEGMENT`, `segment` | No | `'Fungicide'` | Allowed ENUM values: `Fungicide`, `Insecticide`, `Herbicide`, `Pesticide`, `Fertilizer`, `Biostimulant`, `Growth Regulator`, `Seeds`, `Tools`, `Other` *(Auto-normalizes plurals like `Fungicides`, `Herbicides`, etc.)* |
| **per** | `PER`, `Per`, `per` | No | `1.00` | Quantity multiplier per unit (numeric) |
| **uom** | `UoM`, `UOM`, `uom`, `Unit` | No | `'KG'` | Allowed ENUM values: `KG`, `L`, `GM`, `ML`, `UNIT`, `PACKET`, `BAG`, `BOTTLE`, `BOX`, `PIECE` *(Auto-normalizes `ltr`, `kgs`, `gms`, `pkt`, etc.)* |
| **qty_per_case** | `Qty (Lt/Kg/Unit) Per Case`, `qty_per_case`, `Qty Per Case` | No | `1` | Quantity per case (integer) |
| **super_cash_net_price** | `SUPER CASH Net Price Rs /Lit/Kg/Unit Wlth GST`, `super_cash_net_price`, `Super Cash Net Price` | No | `0.00` | Super cash net price with GST (numeric) |
| **credit_net_price** | `CREDIT Net Price Rs /Lit/Kg/Unit Wlth GST`, `credit_net_price`, `Credit Net Price` | No | `0.00` | Credit net price with GST (numeric) |

---

## 💡 3. Sample Import Data

### A. Excel / CSV Sheet Sample Rows

```csv
PRODUCT,MOLECULE,Segment,PER,UoM,Qty (Lt/Kg/Unit) Per Case,SUPER CASH Net Price Rs /Lit/Kg/Unit Wlth GST,CREDIT Net Price Rs /Lit/Kg/Unit Wlth GST
MANZIM 500 GM,MANCOZEB 63% +CARBENDAZIM 12%,Fungicide,1,KG,10,653.00,684.00
UTTAM AZOLE 1 LTR,Azoxystrobin 18.2 % + Difenoconazole 11.4% SC,Fungicide,1,L,6,1585.00,1670.00
CORAGEN 150 ML,Chlorantraniliprole 18.5% w/w SC,Insecticides,1,ML,24,1850.00,1950.00
GLYPHOSATE 41% SL 1 LTR,Glyphosate 41% SL,Herbicide,1,LTR,10,420.00,450.00
```

---

## 🚀 4. API Endpoints Specification

### 4.1 Excel / CSV File Upload Import API 📄
Uploads an Excel (`.xlsx`, `.xls`) or CSV (`.csv`) file and imports rows in a single MySQL transaction.

- **Endpoint**: `POST /api/v1/products/import`
- **Authentication**: Required (`Bearer Token`)
- **Permission Required**: `manage_products` -> `add`
- **Content-Type**: `multipart/form-data`
- **Form Data Field Name**: `file`

#### cURL Example
```bash
curl -X POST http://localhost:5000/api/v1/products/import \
  -H "Authorization: Bearer <YOUR_JWT_TOKEN>" \
  -F "file=@/path/to/products_import.xlsx"
```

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

### 4.2 Bulk JSON Array Import API 📦
Imports an array of product objects directly via JSON payload.

- **Endpoint**: `POST /api/v1/products/import-bulk`
- **Authentication**: Required (`Bearer Token`)
- **Permission Required**: `manage_products` -> `add`
- **Content-Type**: `application/json`

#### Request Body Example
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

#### Success Response (`200 OK`)
```json
{
  "success": true,
  "message": "Products bulk import completed: 2 inserted, 0 failed out of 2 total rows",
  "data": {
    "totalProcessed": 2,
    "inserted": 2,
    "failed": 0,
    "errors": []
  }
}
```

---

### 4.3 Product Dropdown ENUM Options API 📋
Retrieves valid ENUM options to populate frontend dropdown selectors.

- **Endpoint**: `GET /api/v1/products/enums`
- **Authentication**: Required (`Bearer Token`)

#### Success Response (`200 OK`)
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

---

## 💻 5. Frontend Integration Snippets

### JavaScript / React File Upload Example

```javascript
async function uploadProductSheet(fileObject, userToken) {
  const formData = new FormData();
  formData.append('file', fileObject);

  try {
    const response = await fetch('http://localhost:5000/api/v1/products/import', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${userToken}`,
      },
      body: formData,
    });

    const result = await response.json();
    if (result.success) {
      console.log('Import Summary:', result.data);
      alert(`Import Success: ${result.data.inserted} products added!`);
    } else {
      alert(`Import Failed: ${result.message}`);
    }
  } catch (err) {
    console.error('Network Error:', err);
  }
}
```

---

## ⚠️ 6. Error Handling & Validation Rules

1. **Missing File Error (`400 Bad Request`)**:
   - If no file is attached in the `file` form key field.
2. **Invalid File Format (`400 Bad Request`)**:
   - If a non-spreadsheet file (e.g. `.png`, `.pdf`, `.docx`) is uploaded.
3. **Empty Sheet (`400 Bad Request`)**:
   - If the uploaded sheet contains no readable rows or data.
4. **Row Error Logging**:
   - Rows missing `product_name` will be counted under `failed` with error details provided in `errors` array (`{ "row": 3, "message": "Missing product name" }`).
