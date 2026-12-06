# Khaad-Wala / Dev Agro Express.js Backend

A production-ready, modular Node.js, Express.js, and MySQL backend with layered MVC architecture.

## Directory Structure

```text
Khaad-wala/
├── app.js               # Express app setup (helmet, cors, parsers, /api/v1, error handlers)
├── server.js            # HTTP server entry point & graceful shutdown
├── package.json         # Dependencies and scripts
├── .env.example         # Environment variable template
├── config/              # App config and MySQL pool + auto table/seed initialization
├── constants/           # HTTP status codes, messages, app constants
├── controllers/         # Request handlers for all API modules
├── docs/                # Frontend API integration guides (*.md)
├── helpers/             # ApiError, ApiResponse, asyncHandler, jwtHelper, paginationHelper, logger
├── middlewares/         # Auth/RBAC, Joi validation, Multer upload, DB init, 404 & error handlers
├── models/              # MySQL query models & transactions
├── routes/              # Express v1 routers mounted at /api/v1
└── validators/          # Joi request validation schemas
```

## Getting Started

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment:**
   Copy `.env.example` to `.env` and update your MySQL and JWT settings:
   ```env
   NODE_ENV=development
   PORT=5000

   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=
   DB_NAME=dev_agro

   JWT_SECRET=your_jwt_secret_here
   JWT_EXPIRES_IN=2d
   CORS_ORIGIN=*
   ```

3. **Run server:**
   ```bash
   npm run dev    # Development (auto-reload with node --watch)
   npm start      # Production
   ```

## API Modules (`/api/v1`)

* **Health:** `GET /api/v1/health`
* **Auth:** `POST /api/v1/auth/login`, `GET /api/v1/auth/me`
* **Users & Permissions:** `/api/v1/users`, `/api/v1/permissions`
* **Products, Segments & Units:** `/api/v1/products`, `/api/v1/product-segments`, `/api/v1/units`
* **Customers & Suppliers:** `/api/v1/customers`, `/api/v1/suppliers`, `/api/v1/supplier-products`
* **Purchases & Inventory:** `/api/v1/purchases`, `/api/v1/inventory`
* **Customer Orders, Payments & Ledger:** `/api/v1/customer-orders`, `/api/v1/customer-payments`, `/api/v1/customers/:id/ledger`

Detailed endpoint documentation is available in the `docs/` folder.
