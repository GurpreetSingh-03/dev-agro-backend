const APP_CONSTANTS = {
  ROLES: {
    SUPER_ADMIN: 'SUPER_ADMIN',
    ADMIN: 'ADMIN',
    STAFF: 'STAFF',
  },
  PERMISSIONS: {
    MANAGE_DASHBOARD: 'manage_dashboard',
    MANAGE_USERS: 'manage_users',
    MANAGE_PRODUCTS: 'manage_products',
    MANAGE_CUSTOMERS: 'manage_customers',
    MANAGE_SUPPLIERS: 'manage_suppliers',
    MANAGE_PURCHASES: 'manage_purchases',
    MANAGE_INVENTORY: 'manage_inventory',
    MANAGE_CUSTOMER_ORDERS: 'manage_customer_orders',
  },
  SUB_PERMISSIONS: {
    ADD: 'add',
    EDIT: 'edit',
    VIEW: 'view',
    DELETE: 'delete',
  },
  STATUS: {
    ACTIVE: 'ACTIVE',
    INACTIVE: 'INACTIVE',
  },
  SEGMENTS: [
    'Fungicide',
    'Insecticide',
    'Herbicide',
    'Pesticide',
    'Fertilizer',
    'Biostimulant',
    'Growth Regulator',
    'Seeds',
    'Tools',
    'Other',
  ],
  UOM_UNITS: [
    'KG',
    'L',
    'GM',
    'ML',
    'UNIT',
    'PACKET',
    'BAG',
    'BOTTLE',
    'BOX',
    'PIECE',
  ],
  PAGINATION: {
    DEFAULT_PAGE: 1,
    DEFAULT_LIMIT: 10,
    MAX_LIMIT: 100,
  },
};

module.exports = APP_CONSTANTS;
