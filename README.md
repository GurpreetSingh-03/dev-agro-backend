# Khaad-Wala Express.js Backend Architecture

A production-ready, modular Node.js and Express.js backend setup designed with clean layered architecture (MVC / Separation of Concerns).

## 🚀 Features

- **Modular Architecture**: Separate layers for controllers, routes, models, validators, middlewares, helpers, constants, and config.
- **Often Used Database Queries**: Pre-configured Mongoose static methods and query builders for:
  - Dynamic multi-field text search (`buildSearchQuery`)
  - Paginated queries (`paginateQuery`, `getPagination`)
  - Soft delete (`softDeleteById`)
  - Low stock inventory alerts (`findLowStock`)
  - Category filtering (`findByCategory`)
  - Atomic stock quantity updates (`updateStock`)
- **Centralized Error Handling**: Custom `ApiError` class with global error middleware for database errors, JWT errors, and operational exceptions.
- **Standardized API Responses**: `ApiResponse` formatter for uniform JSON success and error formats.
- **Request Validation**: Schema validation using `Joi` middleware.
- **Authentication & Security**: JWT authentication, RBAC authorization middleware, `bcryptjs` password hashing, `helmet`, and `cors`.
- **Environment Management**: `.env` setup with validated central configuration loader.

---

## 📁 Directory Structure

```
Khaad-wala/
├── .env                  # Environment variables
├── .env.example          # Environment template
├── package.json          # Node dependencies and scripts
└── src/
    ├── app.js            # Express app configuration
    ├── server.js         # HTTP server entry point
    ├── config/           # App config and database connection
    ├── constants/        # HTTP status, messages, app enums
    ├── controllers/      # Route controllers (Auth, Users, Products, Health)
    ├── helpers/          # ApiError, ApiResponse, asyncHandler, jwtHelper, queryHelper, logger
    ├── middlewares/      # Auth/RBAC, Error, 404 Not Found, Validation
    ├── models/           # Mongoose Schemas & Static Query Helpers (User, Product)
    ├── routes/           # Express router endpoints
    └── validators/       # Joi request validation schemas
```

---

## ⚙️ Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Environment Setup

Create `.env` file from template:

```bash
cp .env.example .env
```

Default configuration:
```env
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/khaad_wala_db
JWT_SECRET=super_secret_jwt_key_khaad_wala_2026_change_in_production
JWT_EXPIRES_IN=7d
CORS_ORIGIN=*
```

### 3. Run Development Server

```bash
npm run dev
```

### 4. Run Production Server

```bash
npm start
```

### 5. Run Architecture Verification Test

```bash
npm test
```

---

## 🔌 API Endpoints Summary

### Health Check
- `GET /api/v1/health` - Server & Database health status

### Authentication
- `POST /api/v1/auth/register` - Register new user
- `POST /api/v1/auth/login` - Login user & receive JWT token
- `GET /api/v1/auth/me` - Get current authenticated user profile

### User Management
- `GET /api/v1/users` - Get paginated users list (Admin/Manager)
- `GET /api/v1/users/:id` - Get user details by ID
- `PUT /api/v1/users/:id` - Update user details
- `DELETE /api/v1/users/:id` - Soft delete user (Admin)

### Products & Inventory Management
- `GET /api/v1/products?page=1&limit=10&search=fertilizer&category=FERTILIZER` - Search & paginate products
- `GET /api/v1/products/low-stock` - Get products with low stock alert
- `GET /api/v1/products/:id` - Get product details
- `POST /api/v1/products` - Create product
- `PUT /api/v1/products/:id` - Update product details
- `PATCH /api/v1/products/:id/stock` - Increment/decrement stock quantity
- `DELETE /api/v1/products/:id` - Soft delete product
