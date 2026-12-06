const APP_CONSTANTS = {
  ROLES: {
    SUPER_ADMIN: 'SUPER_ADMIN',
    ADMIN: 'ADMIN',
    STAFF: 'STAFF',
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
