# Permissions & Access Control Documentation

> **Note:** Existing `.md` documentation files were left unchanged. This document covers all centralized permission constants, seeded modules, route middleware enforcement, and permission management APIs.

---

## 1. Permission Constants (`constants/appConstants.js`)

### Main Permission Modules (`PERMISSIONS`)
All 8 module keys are automatically seeded into the `permissions` table by `Permission.seedDefaultPermissions()` on startup:

| Constant Key | Value (`permissions.name`) | Label (`permissions.label`) | Scope |
|---|---|---|---|
| `MANAGE_DASHBOARD` | `manage_dashboard` | `Manage Dashboard` | Dashboard KPIs, charts, top performers, alerts, recent activity |
| `MANAGE_USERS` | `manage_users` | `Manage Users` | Staff user CRUD, user status, permission & sub-permission management |
| `MANAGE_PRODUCTS` | `manage_products` | `Manage Products` | Products, bulk import, product segments, units CRUD |
| `MANAGE_CUSTOMERS` | `manage_customers` | `Manage Customers` | Customer CRUD & status management |
| `MANAGE_SUPPLIERS` | `manage_suppliers` | `Manage Suppliers` | Supplier CRUD, status, and supplier-product mappings |
| `MANAGE_PURCHASES` | `manage_purchases` | `Manage Purchases` | Purchase orders creation, listing, delivery & status |
| `MANAGE_INVENTORY` | `manage_inventory` | `Manage Inventory` | Stock overview, product stock details & manual adjustments |
| `MANAGE_CUSTOMER_ORDERS` | `manage_customer_orders` | `Manage Customer Orders` | Customer orders, deliveries, cancellations, payments, settlement, due customers & ledger |

### Sub-Permissions (`SUB_PERMISSIONS`)
Every module supports the 4 global sub-permissions seeded in `sub_permissions`:

| Constant Key | Value (`sub_permissions.name`) | Label |
|---|---|---|
| `ADD` | `add` | `Add` |
| `EDIT` | `edit` | `Edit` |
| `VIEW` | `view` | `View` |
| `DELETE` | `delete` | `Delete` |

---

## 2. Role & Middleware Behavior

- **`SUPER_ADMIN` and `ADMIN`**:
  - Automatically bypass `checkPermission(...)` in `middlewares/authMiddleware.js`.
  - `POST /api/v1/auth/login` and `GET /api/v1/auth/me` return **all** seeded modules with all 4 sub-permissions so frontend menu/UI checks have the full map.
- **`STAFF`**:
  - Evaluated against `user_permissions` in MySQL via `UserPermission.hasPermission(userId, permissionName, subPermissionName)`.
  - If an assigned row has `sub_permission_id = NULL`, all sub-actions (`add`, `edit`, `view`, `delete`) for that module are permitted.
  - Unauthorized requests return `403 Forbidden`.
- **Authenticated Dropdown / Lookup Endpoints** (`authenticate` only, no module restriction so forms across modules remain usable):
  - `GET /api/v1/products/dropdown`, `/enums`, `/enums/segments`, `/enums/uoms`
  - `GET /api/v1/product-segments`
  - `GET /api/v1/units`, `GET /api/v1/units/dropdown`
  - `GET /api/v1/suppliers/dropdown`
  - `GET /api/v1/supplier-products/dropdown`

---

## 3. Route-to-Permission Enforcement Matrix

| Module Route Base | Endpoint | Required Permission (`name` + `sub`) |
|---|---|---|
| `/api/v1/dashboard` | `GET /`, `/summary`, `/charts`, `/top-performers`, `/alerts`, `/recent-activity` | `manage_dashboard` + `view` |
| `/api/v1/users` | `GET /`, `GET /:id` | `manage_users` + `view` |
| `/api/v1/users` | `POST /` | `manage_users` + `add` |
| `/api/v1/users` | `PUT /:id`, `PATCH /:id/status` | `manage_users` + `edit` |
| `/api/v1/users` | `DELETE /:id` | `manage_users` + `delete` |
| `/api/v1/permissions` | `GET /`, `GET /user/:userId` | `manage_users` + `view` |
| `/api/v1/permissions` | `POST /`, `POST /:id/sub-permissions` | `manage_users` + `add` |
| `/api/v1/permissions` | `POST /user/:userId` | `manage_users` + `edit` |
| `/api/v1/permissions` | `DELETE /:id`, `DELETE /sub-permissions/:id` | `manage_users` + `delete` |
| `/api/v1/products` | `GET /`, `GET /:id` | `manage_products` + `view` |
| `/api/v1/products` | `POST /`, `/import`, `/import-bulk` | `manage_products` + `add` |
| `/api/v1/products` | `PUT /:id`, `PATCH /:id/status` | `manage_products` + `edit` |
| `/api/v1/products` | `DELETE /:id` | `manage_products` + `delete` |
| `/api/v1/product-segments` | `GET /:id` | `manage_products` + `view` |
| `/api/v1/product-segments` | `POST /` | `manage_products` + `add` |
| `/api/v1/product-segments` | `PUT /:id` | `manage_products` + `edit` |
| `/api/v1/units` | `GET /:id` | `manage_products` + `view` |
| `/api/v1/units` | `POST /` | `manage_products` + `add` |
| `/api/v1/units` | `PUT /:id`, `PATCH /:id` | `manage_products` + `edit` |
| `/api/v1/customers` | `GET /`, `GET /:id` | `manage_customers` + `view` |
| `/api/v1/customers` | `POST /` | `manage_customers` + `add` |
| `/api/v1/customers` | `PUT /:id`, `PATCH /:id/status` | `manage_customers` + `edit` |
| `/api/v1/customers` | `GET /due`, `/:id/ledger`, `/:id/payments`, `/:id/orders` | `manage_customer_orders` + `view` |
| `/api/v1/customers` | `POST /:id/settle` | `manage_customer_orders` + `add` |
| `/api/v1/customer-orders` | `GET /`, `GET /:id` | `manage_customer_orders` + `view` |
| `/api/v1/customer-orders` | `POST /` | `manage_customer_orders` + `add` |
| `/api/v1/customer-orders` | `PATCH /:id/deliver`, `PATCH /:id/cancel` | `manage_customer_orders` + `edit` |
| `/api/v1/customer-payments` | `GET /` | `manage_customer_orders` + `view` |
| `/api/v1/customer-payments` | `POST /` | `manage_customer_orders` + `add` |
| `/api/v1/suppliers` | `GET /`, `GET /:id` | `manage_suppliers` + `view` |
| `/api/v1/suppliers` | `POST /` | `manage_suppliers` + `add` |
| `/api/v1/suppliers` | `PUT /:id`, `PATCH /:id/status` | `manage_suppliers` + `edit` |
| `/api/v1/supplier-products` | `GET /`, `GET /:id` | `manage_suppliers` + `view` |
| `/api/v1/supplier-products` | `POST /` | `manage_suppliers` + `add` |
| `/api/v1/supplier-products` | `DELETE /:id` | `manage_suppliers` + `delete` |
| `/api/v1/purchases` | `GET /`, `GET /:id` | `manage_purchases` + `view` |
| `/api/v1/purchases` | `POST /` | `manage_purchases` + `add` |
| `/api/v1/purchases` | `PATCH /:id/deliver`, `PATCH /:id/status` | `manage_purchases` + `edit` |
| `/api/v1/inventory` | `GET /`, `GET /:product_id` | `manage_inventory` + `view` |
| `/api/v1/inventory` | `PUT /`, `POST /`, `PUT /:product_id`, `PATCH /:product_id` | `manage_inventory` + `edit` |

---

## 4. Permission Management APIs

- **`GET /api/v1/permissions`**: Fetch all 8 main modules with nested `sub_permissions` (`add`, `edit`, `view`, `delete`).
- **`GET /api/v1/permissions/user/:userId`**: Fetch permissions assigned to a specific user.
- **`POST /api/v1/permissions/user/:userId`**: Replace/assign permissions for a user:
  ```json
  {
    "permissions": [
      { "permission_id": 1, "sub_permission_id": 3 },
      { "permission_id": 4, "sub_permission_id": null }
    ]
  }
  ```
  > Passing `sub_permission_id: null` grants full module access across `add`, `edit`, `view`, and `delete`.

---

## 5. Production Database Query (Optional Manual Sync)
`Permission.seedDefaultPermissions()` automatically inserts any missing modules when the backend starts. If you want to seed them manually in live MySQL right away:

```sql
INSERT IGNORE INTO permissions (name, label) VALUES
  ('manage_dashboard', 'Manage Dashboard'),
  ('manage_users', 'Manage Users'),
  ('manage_products', 'Manage Products'),
  ('manage_customers', 'Manage Customers'),
  ('manage_suppliers', 'Manage Suppliers'),
  ('manage_purchases', 'Manage Purchases'),
  ('manage_inventory', 'Manage Inventory'),
  ('manage_customer_orders', 'Manage Customer Orders');
```
