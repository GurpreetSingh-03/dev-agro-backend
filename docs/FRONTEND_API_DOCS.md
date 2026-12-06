# 🚀 Khaad-Wala Backend API Integration Guide for Frontend Developers

Welcome! This document provides a complete integration guide for connecting your frontend application to the **Khaad-Wala Backend API**. It covers the architecture story, authentication flow, role-based & permission-based access control, request payloads, response JSON structures, and error handling.

---

## 🌐 1. Server Connection & Base URLs

### Base URLs
- **Local Network (Wi-Fi / LAN IP)**: `http://192.168.1.87:5000/api/v1`
- **Local Machine (Same PC)**: `http://localhost:5000/api/v1`

### Default System Accounts (Seeded)

| Account Type | Email / Login Name | Password | Access Level | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Super Admin** | `superadmin@gmail.com` | `superadminpromax` | **Master Access** | Hidden under the hood. Does not appear in user lists. |
| **Admin** | `devagroadmin@gmail.com` | `1234` | **Full Admin** | Full access to manage users, staff, and permissions. |

---

## 📖 2. The API & Permission Story (How Frontend Should Integrate)

1. **Login & Token Storage**:
   - The user logs in via `POST /api/v1/auth/login` sending `{ "name": "email_or_username", "password": "..." }`.
   - On success, the API returns a JWT Bearer Token (`token`) and the user's profile object containing a **nested `permissions` array**.
   - Store the `token` in `localStorage` / `sessionStorage` or secure state.

2. **Sending Authorized Requests**:
   - Pass the token in all protected API calls via header:
     ```http
     Authorization: Bearer <YOUR_JWT_TOKEN>
     ```

3. **Frontend UI Button & Tab Permission Checks**:
   - For `ADMIN` and `SUPER_ADMIN` accounts, `user.permissions` contains all system permissions with their nested `sub_permissions` arrays.
   - For `STAFF` users, `user.permissions` contains only the specific permissions and sub-permissions assigned by the Admin.
   - **Nested Permission Structure in User Profile**:
     ```json
     "permissions": [
       {
         "id": 2,
         "name": "manage_users",
         "label": "Manage Users",
         "sub_permissions": [
           { "id": 2, "name": "add", "label": "Add" },
           { "id": 3, "name": "edit", "label": "Edit" },
           { "id": 4, "name": "view", "label": "View" }
         ]
       }
     ]
     ```
   - **Frontend Helper Function Example**:
     ```javascript
     function hasPermission(user, permName, subPermName) {
       if (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') return true;
       const targetPerm = user.permissions.find(p => p.name === permName);
       if (!targetPerm) return false;
       if (!subPermName) return true;
       return targetPerm.sub_permissions.some(sp => sp.name === subPermName);
     }

     // Usage:
     const canAddUser = hasPermission(currentUser, 'manage_users', 'add');
     const canDeleteUser = hasPermission(currentUser, 'manage_users', 'delete');
     ```

---

## 🔑 3. Authentication APIs

### 3.1 User Login API
Authenticates users (Admin, Staff, Super Admin) using email or name along with password.

- **Endpoint**: `POST /api/v1/auth/login`
- **Auth Required**: No

#### Request Body
```json
{
  "name": "devagroadmin@gmail.com",
  "password": "1234"
}
```

#### Success Response (`200 OK`)
```json
{
  "success": true,
  "message": "User logged in successfully",
  "data": {
    "user": {
      "id": 2,
      "name": "Dev Agro Admin",
      "email": "devagroadmin@gmail.com",
      "phone": null,
      "role": "ADMIN",
      "status": "ACTIVE",
      "permissions": [
        {
          "id": 2,
          "name": "manage_users",
          "label": "Manage Users",
          "sub_permissions": [
            { "id": 2, "permission_id": 2, "name": "add", "label": "Add" },
            { "id": 3, "permission_id": 2, "name": "edit", "label": "Edit" },
            { "id": 4, "permission_id": 2, "name": "view", "label": "View" },
            { "id": 5, "permission_id": 2, "name": "delete", "label": "Delete" }
          ]
        }
      ]
    },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

---

### 3.2 Get Current User Profile API
Fetches the currently authenticated user's profile and granted nested permissions list.

- **Endpoint**: `GET /api/v1/auth/me`
- **Auth Required**: Yes (`Bearer Token`)

#### Success Response (`200 OK`)
```json
{
  "success": true,
  "message": "User profile retrieved successfully",
  "data": {
    "id": 6,
    "name": "Rahul Sharma",
    "email": "rahul.staff@devagro.com",
    "phone": "9876543210",
    "role": "STAFF",
    "status": "ACTIVE",
    "permissions": [
      {
        "id": 2,
        "name": "manage_users",
        "label": "Manage Users",
        "sub_permissions": [
          { "id": 2, "name": "add", "label": "Add" },
          { "id": 3, "name": "edit", "label": "Edit" },
          { "id": 4, "name": "view", "label": "View" }
        ]
      }
    ]
  }
}
```

---

## 👥 4. Users & Staff Management APIs

### 4.1 List Users API (With Pagination, Search & Filters)
Fetches staff accounts (Excludes Admin and Super Admin accounts) with search, status filtering, pagination metadata, and assigned permissions.

- **Endpoint**: `GET /api/v1/users`
- **Auth Required**: Yes (`Bearer Token`)
- **Permission Required**: `manage_users` -> `view`

#### Query Parameters (Optional)

| Parameter | Type | Example | Description |
| :--- | :--- | :--- | :--- |
| `page` | `integer` | `1` | Page number (Default: `1`) |
| `limit` | `integer` | `10` | Items per page (Default: `10`, Max: `100`) |
| `search` | `string` | `Priya` | Keyword search in name, email, or phone |
| `status` | `string` | `ACTIVE` | Filter by user status (`ACTIVE` or `INACTIVE`) |

#### Success Response (`200 OK`)
```json
{
  "success": true,
  "message": "Users retrieved successfully",
  "data": [
    {
      "id": 6,
      "name": "Priya Verma",
      "email": "priya.staff@devagro.com",
      "phone": "9812345678",
      "role": "STAFF",
      "status": "ACTIVE",
      "created_at": "2026-09-06T12:00:00.000Z",
      "updated_at": "2026-09-06T12:00:00.000Z",
      "permissions": [
        {
          "id": 2,
          "name": "manage_users",
          "label": "Manage Users",
          "sub_permissions": [
            { "id": 2, "name": "add", "label": "Add" },
            { "id": 4, "name": "view", "label": "View" }
          ]
        }
      ]
    }
  ],
  "pagination": {
    "totalRecords": 10
  }
}
```

---

### 4.2 Create Staff Account with Permissions API
Allows Admin to create a new Staff account with email, password, and granted permissions in a single call.

- **Endpoint**: `POST /api/v1/users`
- **Auth Required**: Yes (`Bearer Token`)
- **Permission Required**: `manage_users` -> `add`

#### Request Body
```json
{
  "name": "Priya Verma",
  "email": "priya.staff@devagro.com",
  "phone": "9812345678",
  "password": "StaffPassword123!",
  "role": "STAFF",
  "permissions": [
    {
      "permission_id": 2,
      "sub_permission_id": 2
    },
    {
      "permission_id": 2,
      "sub_permission_id": 4
    }
  ]
}
```

---

### 4.3 Update User Details & Permissions API ✏️
Updates a user's details (`name`, `email`, `phone`, `role`, `status`) and replaces their granted permissions array in a single atomic call.

- **Endpoint**: `PUT /api/v1/users/:id`
- **Auth Required**: Yes (`Bearer Token`)
- **Permission Required**: `manage_users` -> `edit`

#### Request Body
```json
{
  "name": "Priya Verma Updated",
  "email": "priya.verma@devagro.com",
  "phone": "9812345678",
  "role": "STAFF",
  "status": "ACTIVE",
  "permissions": [
    {
      "permission_id": 2,
      "sub_permission_id": 2
    },
    {
      "permission_id": 2,
      "sub_permission_id": 3
    },
    {
      "permission_id": 2,
      "sub_permission_id": 4
    }
  ]
}
```

#### Success Response (`200 OK`)
```json
{
  "success": true,
  "message": "User profile updated successfully",
  "data": {
    "id": 6,
    "name": "Priya Verma Updated",
    "email": "priya.verma@devagro.com",
    "phone": "9812345678",
    "role": "STAFF",
    "status": "ACTIVE",
    "permissions": [
      {
        "id": 2,
        "name": "manage_users",
        "label": "Manage Users",
        "sub_permissions": [
          { "id": 2, "name": "add", "label": "Add" },
          { "id": 3, "name": "edit", "label": "Edit" },
          { "id": 4, "name": "view", "label": "View" }
        ]
      }
    ]
  }
}
```

---

### 4.4 Update User Status API (`ACTIVE` / `INACTIVE`)
Toggles a user's account status between `ACTIVE` and `INACTIVE`.

- **Endpoint**: `PATCH /api/v1/users/:id/status`
- **Auth Required**: Yes (`Bearer Token`)
- **Permission Required**: `manage_users` -> `edit`

#### Request Body
```json
{
  "status": "INACTIVE"
}
```

---

## 🔐 5. Permissions Management APIs

### 5.1 List All Permissions & Sub-Permissions API
Returns the master tree of all system permissions with display labels and nested sub-permissions.

- **Endpoint**: `GET /api/v1/permissions`
- **Auth Required**: Yes (`Bearer Token`)
- **Permission Required**: `manage_users` -> `view`

---

### 5.2 Assign Permissions to User API
Replaces and updates a user's assigned permissions and sub-permissions.

- **Endpoint**: `POST /api/v1/permissions/user/:userId`
- **Auth Required**: Yes (`Bearer Token`)
- **Permission Required**: `manage_users` -> `edit`

#### Request Body
```json
{
  "permissions": [
    {
      "permission_id": 2,
      "sub_permission_id": 2
    },
    {
      "permission_id": 2,
      "sub_permission_id": 3
    },
    {
      "permission_id": 2,
      "sub_permission_id": 4
    }
  ]
}
```
