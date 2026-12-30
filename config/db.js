const mysql = require('mysql2/promise');
const config = require('./config');

const pool = mysql.createPool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  waitForConnections: true,
  connectionLimit: config.db.connectionLimit,
  queueLimit: 0,
});

/**
 * Ensures all database tables exist on server startup
 */
const initTables = async (connection) => {
  // 1. permissions table
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`permissions\` (
      \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
      \`name\` varchar(150) NOT NULL,
      \`label\` varchar(150) NOT NULL,
      \`created_at\` timestamp NOT NULL DEFAULT current_timestamp(),
      \`updated_at\` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`permission_name\` (\`name\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  const [permCols] = await connection.query("SHOW COLUMNS FROM permissions LIKE 'label'");
  if (permCols.length === 0) {
    await connection.query("ALTER TABLE permissions ADD COLUMN label varchar(150) NOT NULL AFTER name");
  }

  // 2. sub_permissions table (Master lookup table with 4 global sub-permissions: add, edit, view, delete)
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`sub_permissions\` (
      \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
      \`name\` varchar(150) NOT NULL,
      \`label\` varchar(150) NOT NULL,
      \`created_at\` timestamp NOT NULL DEFAULT current_timestamp(),
      \`updated_at\` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`sub_permission_name\` (\`name\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Drop permission_id column if sub_permissions table was created with old schema
  const [subPermIdCol] = await connection.query("SHOW COLUMNS FROM sub_permissions LIKE 'permission_id'");
  if (subPermIdCol.length > 0) {
    const [fkRows] = await connection.query(`
      SELECT CONSTRAINT_NAME 
      FROM information_schema.TABLE_CONSTRAINTS 
      WHERE TABLE_SCHEMA = DATABASE() 
        AND TABLE_NAME = 'sub_permissions' 
        AND CONSTRAINT_TYPE = 'FOREIGN KEY'
    `);
    for (const fk of fkRows) {
      await connection.query(`ALTER TABLE sub_permissions DROP FOREIGN KEY \`${fk.CONSTRAINT_NAME}\``);
    }
    await connection.query("ALTER TABLE sub_permissions DROP COLUMN permission_id");
  }

  // 3. user_permissions table
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`user_permissions\` (
      \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
      \`user_id\` bigint(20) unsigned NOT NULL,
      \`permission_id\` bigint(20) unsigned NOT NULL,
      \`sub_permission_id\` bigint(20) unsigned DEFAULT NULL,
      \`created_at\` timestamp NOT NULL DEFAULT current_timestamp(),
      \`updated_at\` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
      PRIMARY KEY (\`id\`),
      KEY \`fk_user_permissions_user_id\` (\`user_id\`),
      KEY \`fk_user_permissions_permission_id\` (\`permission_id\`),
      KEY \`fk_user_permissions_sub_permission_id\` (\`sub_permission_id\`),
      CONSTRAINT \`fk_user_permissions_user_id\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE,
      CONSTRAINT \`fk_user_permissions_permission_id\` FOREIGN KEY (\`permission_id\`) REFERENCES \`permissions\` (\`id\`) ON DELETE CASCADE,
      CONSTRAINT \`fk_user_permissions_sub_permission_id\` FOREIGN KEY (\`sub_permission_id\`) REFERENCES \`sub_permissions\` (\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // 4. units table
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`units\` (
      \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
      \`name\` varchar(100) NOT NULL,
      \`status\` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
      \`created_at\` timestamp NOT NULL DEFAULT current_timestamp(),
      \`updated_at\` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`idx_unit_name\` (\`name\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // 5. product_segments table
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`product_segments\` (
      \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
      \`name\` varchar(150) NOT NULL,
      \`status\` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
      \`created_at\` timestamp NOT NULL DEFAULT current_timestamp(),
      \`updated_at\` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`idx_segment_name\` (\`name\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // 6. products table
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`products\` (
      \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
      \`product_name\` varchar(255) NOT NULL,
      \`segment_id\` bigint(20) unsigned DEFAULT NULL,
      \`sku\` varchar(100) DEFAULT NULL,
      \`molecule\` text DEFAULT NULL,
      \`segment\` enum('Fungicide','Insecticide','Herbicide','Pesticide','Fertilizer','Biostimulant','Growth Regulator','Seeds','Tools','Other') DEFAULT 'Fungicide',
      \`uom\` bigint(20) unsigned DEFAULT NULL,
      \`super_cash_net_price\` decimal(10,2) NOT NULL DEFAULT 0.00,
      \`credit_net_price\` decimal(10,2) NOT NULL DEFAULT 0.00,
      \`status\` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
      \`created_at\` timestamp NOT NULL DEFAULT current_timestamp(),
      \`updated_at\` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
      PRIMARY KEY (\`id\`),
      KEY \`idx_product_name\` (\`product_name\`),
      KEY \`idx_segment\` (\`segment\`),
      KEY \`idx_segment_id\` (\`segment_id\`),
      KEY \`idx_products_uom\` (\`uom\`),
      KEY \`idx_status\` (\`status\`),
      CONSTRAINT \`fk_products_segment\` FOREIGN KEY (\`segment_id\`) REFERENCES \`product_segments\` (\`id\`) ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT \`fk_products_uom\` FOREIGN KEY (\`uom\`) REFERENCES \`units\` (\`id\`) ON DELETE SET NULL ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  const [prodSegIdCol] = await connection.query("SHOW COLUMNS FROM products LIKE 'segment_id'");
  if (prodSegIdCol.length === 0) {
    await connection.query("ALTER TABLE products ADD COLUMN segment_id bigint(20) unsigned DEFAULT NULL AFTER product_name");
    await connection.query("ALTER TABLE products ADD CONSTRAINT fk_products_segment FOREIGN KEY (segment_id) REFERENCES product_segments(id) ON DELETE SET NULL ON UPDATE CASCADE");
  }

  // Migration: products.uom enum -> bigint unsigned FK
  const [prodUomCol] = await connection.query("SHOW COLUMNS FROM products LIKE 'uom'");
  if (prodUomCol.length > 0 && prodUomCol[0].Type.startsWith('enum')) {
    await connection.query("ALTER TABLE products MODIFY COLUMN uom bigint(20) unsigned DEFAULT NULL");
    // Add FK if not exists
    const [prodUomFK] = await connection.query(`
      SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'products'
        AND CONSTRAINT_NAME = 'fk_products_uom' AND CONSTRAINT_TYPE = 'FOREIGN KEY'
    `);
    if (prodUomFK.length === 0) {
      await connection.query("ALTER TABLE products ADD CONSTRAINT fk_products_uom FOREIGN KEY (uom) REFERENCES units(id) ON DELETE SET NULL ON UPDATE CASCADE");
    }
    console.log('[Migration] products.uom converted from enum to bigint unsigned FK');
  }

  const [prodQtyPerCaseCol] = await connection.query("SHOW COLUMNS FROM products LIKE 'qty_per_case'");
  if (prodQtyPerCaseCol.length > 0) {
    await connection.query("ALTER TABLE products DROP COLUMN qty_per_case");
    console.log('[Migration] Dropped qty_per_case column from products');
  }

  const [prodPerCol] = await connection.query("SHOW COLUMNS FROM products LIKE 'per'");
  if (prodPerCol.length > 0) {
    await connection.query("ALTER TABLE products DROP COLUMN per");
    console.log('[Migration] Dropped per column from products');
  }

  // 6. suppliers table
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`suppliers\` (
      \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
      \`name\` varchar(150) NOT NULL,
      \`phone\` varchar(20) DEFAULT NULL,
      \`address\` text DEFAULT NULL,
      \`status\` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
      \`created_at\` timestamp NOT NULL DEFAULT current_timestamp(),
      \`updated_at\` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
      PRIMARY KEY (\`id\`),
      KEY \`idx_suppliers_name\` (\`name\`),
      KEY \`idx_suppliers_phone\` (\`phone\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // 8. supplier_products table (Pivot mapping table: id, supplier_id, product_id)
  const [spProdNameCol] = await connection.query("SHOW COLUMNS FROM supplier_products LIKE 'product_name'");
  if (spProdNameCol.length > 0) {
    console.log('[Migration] Recreating supplier_products table with 3 core columns: id, supplier_id, product_id');
    await connection.query("DROP TABLE IF EXISTS `supplier_products`");
  }

  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`supplier_products\` (
      \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
      \`supplier_id\` bigint(20) unsigned NOT NULL,
      \`product_id\` bigint(20) unsigned NOT NULL,
      \`created_at\` timestamp NOT NULL DEFAULT current_timestamp(),
      \`updated_at\` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`uq_supplier_product\` (\`supplier_id\`, \`product_id\`),
      KEY \`idx_supplier_products_supplier\` (\`supplier_id\`),
      KEY \`idx_supplier_products_product\` (\`product_id\`),
      CONSTRAINT \`fk_supplier_products_supplier\` FOREIGN KEY (\`supplier_id\`) REFERENCES \`suppliers\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT \`fk_supplier_products_product\` FOREIGN KEY (\`product_id\`) REFERENCES \`products\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // 8. purchases table
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`purchases\` (
      \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
      \`supplier_id\` bigint(20) unsigned DEFAULT NULL,
      \`purchase_number\` varchar(100) NOT NULL,
      \`purchase_date\` datetime NOT NULL DEFAULT current_timestamp(),
      \`total_amount\` decimal(15,2) NOT NULL DEFAULT 0.00,
      \`status\` enum('PENDING','DELIVERED') NOT NULL DEFAULT 'PENDING',
      \`notes\` text DEFAULT NULL,
      \`created_by\` bigint(20) unsigned DEFAULT NULL,
      \`created_at\` timestamp NOT NULL DEFAULT current_timestamp(),
      \`updated_at\` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`uq_purchase_number\` (\`purchase_number\`),
      KEY \`idx_purchases_supplier\` (\`supplier_id\`),
      KEY \`idx_purchases_date\` (\`purchase_date\`),
      CONSTRAINT \`fk_purchases_supplier\` FOREIGN KEY (\`supplier_id\`) REFERENCES \`suppliers\` (\`id\`) ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT \`fk_purchases_user\` FOREIGN KEY (\`created_by\`) REFERENCES \`users\` (\`id\`) ON DELETE SET NULL ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  const [purchasesStatusCol] = await connection.query("SHOW COLUMNS FROM purchases LIKE 'status'");
  if (purchasesStatusCol.length === 0) {
    await connection.query("ALTER TABLE purchases ADD COLUMN status enum('PENDING','DELIVERED') NOT NULL DEFAULT 'PENDING' AFTER total_amount");
  }

  // 9. purchase_items table
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`purchase_items\` (
      \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
      \`purchase_id\` bigint(20) unsigned NOT NULL,
      \`product_id\` bigint(20) unsigned NOT NULL,
      \`quantity\` decimal(15,3) NOT NULL,
      \`unit_price\` decimal(15,2) NOT NULL,
      \`gst_percentage\` decimal(5,2) NOT NULL DEFAULT 0.00,
      \`total_amount\` decimal(15,2) GENERATED ALWAYS AS (\`quantity\` * \`unit_price\`) STORED,
      \`created_at\` timestamp NOT NULL DEFAULT current_timestamp(),
      PRIMARY KEY (\`id\`),
      KEY \`idx_purchase_items_purchase\` (\`purchase_id\`),
      KEY \`idx_purchase_items_product\` (\`product_id\`),
      CONSTRAINT \`fk_purchase_items_purchase\` FOREIGN KEY (\`purchase_id\`) REFERENCES \`purchases\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT \`fk_purchase_items_product\` FOREIGN KEY (\`product_id\`) REFERENCES \`products\` (\`id\`) ON DELETE RESTRICT ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  const [purchaseItemGstCol] = await connection.query("SHOW COLUMNS FROM purchase_items LIKE 'gst_percentage'");
  if (purchaseItemGstCol.length === 0) {
    await connection.query("ALTER TABLE purchase_items ADD COLUMN gst_percentage decimal(5,2) NOT NULL DEFAULT 0.00 AFTER unit_price");
  }

  // 10. inventory_movements table
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`inventory_movements\` (
      \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
      \`product_id\` bigint(20) unsigned NOT NULL,
      \`supplier_id\` bigint(20) unsigned DEFAULT NULL,
      \`batch_id\` bigint(20) unsigned DEFAULT NULL,
      \`movement_type\` enum('PURCHASE','CUSTOMER_ISSUE','CUSTOMER_RETURN','ADJUSTMENT_IN','ADJUSTMENT_OUT','DAMAGE') NOT NULL,
      \`quantity\` decimal(15,3) NOT NULL,
      \`reference_type\` varchar(50) DEFAULT NULL,
      \`reference_id\` bigint(20) unsigned DEFAULT NULL,
      \`notes\` text DEFAULT NULL,
      \`created_by\` bigint(20) unsigned DEFAULT NULL,
      \`created_at\` timestamp NOT NULL DEFAULT current_timestamp(),
      PRIMARY KEY (\`id\`),
      KEY \`idx_inventory_movements_product\` (\`product_id\`),
      KEY \`idx_inventory_movements_type\` (\`movement_type\`),
      KEY \`idx_inventory_movements_reference\` (\`reference_type\`, \`reference_id\`),
      KEY \`idx_inventory_movements_created_at\` (\`created_at\`),
      CONSTRAINT \`fk_inventory_movements_product\` FOREIGN KEY (\`product_id\`) REFERENCES \`products\` (\`id\`) ON DELETE RESTRICT ON UPDATE CASCADE,
      CONSTRAINT \`fk_inventory_movements_user\` FOREIGN KEY (\`created_by\`) REFERENCES \`users\` (\`id\`) ON DELETE SET NULL ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // 11. inventory table
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`inventory\` (
      \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
      \`product_id\` bigint(20) unsigned NOT NULL,
      \`quantity\` decimal(15,3) NOT NULL DEFAULT 0.000,
      \`updated_at\` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`uq_inventory_product\` (\`product_id\`),
      CONSTRAINT \`fk_inventory_product\` FOREIGN KEY (\`product_id\`) REFERENCES \`products\` (\`id\`) ON DELETE RESTRICT ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // 12. customer_orders table
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`customer_orders\` (
      \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
      \`customer_id\` bigint(20) unsigned NOT NULL,
      \`order_number\` varchar(100) NOT NULL,
      \`order_date\` datetime NOT NULL DEFAULT current_timestamp(),
      \`pricing_type\` enum('SUPER_CASH','CREDIT') NOT NULL DEFAULT 'CREDIT',
      \`total_amount\` decimal(15,2) NOT NULL DEFAULT 0.00,
      \`paid_amount\` decimal(15,2) NOT NULL DEFAULT 0.00,
      \`payment_status\` enum('UNPAID','PARTIAL','PAID') NOT NULL DEFAULT 'UNPAID',
      \`status\` enum('PENDING','DELIVERED','CANCELLED') NOT NULL DEFAULT 'PENDING',
      \`notes\` text DEFAULT NULL,
      \`created_by\` bigint(20) unsigned DEFAULT NULL,
      \`created_at\` timestamp NOT NULL DEFAULT current_timestamp(),
      \`updated_at\` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`uq_customer_order_number\` (\`order_number\`),
      KEY \`idx_customer_orders_customer\` (\`customer_id\`),
      KEY \`idx_customer_orders_status\` (\`status\`),
      KEY \`idx_customer_orders_payment_status\` (\`payment_status\`),
      KEY \`idx_customer_orders_date\` (\`order_date\`),
      CONSTRAINT \`fk_customer_orders_customer\` FOREIGN KEY (\`customer_id\`) REFERENCES \`customers\` (\`id\`) ON DELETE RESTRICT ON UPDATE CASCADE,
      CONSTRAINT \`fk_customer_orders_user\` FOREIGN KEY (\`created_by\`) REFERENCES \`users\` (\`id\`) ON DELETE SET NULL ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // 13. customer_order_items table
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`customer_order_items\` (
      \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
      \`order_id\` bigint(20) unsigned NOT NULL,
      \`product_id\` bigint(20) unsigned NOT NULL,
      \`supplier_id\` bigint(20) unsigned DEFAULT NULL,
      \`quantity\` decimal(15,3) NOT NULL,
      \`unit_price\` decimal(15,2) NOT NULL,
      \`gst_percentage\` decimal(5,2) NOT NULL DEFAULT 0.00,
      \`total_amount\` decimal(15,2) GENERATED ALWAYS AS (\`quantity\` * \`unit_price\`) STORED,
      \`created_at\` timestamp NOT NULL DEFAULT current_timestamp(),
      PRIMARY KEY (\`id\`),
      KEY \`idx_customer_order_items_order\` (\`order_id\`),
      KEY \`idx_customer_order_items_product\` (\`product_id\`),
      CONSTRAINT \`fk_customer_order_items_order\` FOREIGN KEY (\`order_id\`) REFERENCES \`customer_orders\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT \`fk_customer_order_items_product\` FOREIGN KEY (\`product_id\`) REFERENCES \`products\` (\`id\`) ON DELETE RESTRICT ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // 14. customer_payments table
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`customer_payments\` (
      \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
      \`customer_id\` bigint(20) unsigned NOT NULL,
      \`order_id\` bigint(20) unsigned DEFAULT NULL,
      \`amount\` decimal(15,2) NOT NULL,
      \`payment_type\` enum('PAYMENT','DISCOUNT') NOT NULL DEFAULT 'PAYMENT',
      \`payment_mode\` enum('CASH','UPI','BANK_TRANSFER','CHEQUE','OTHER') NOT NULL DEFAULT 'CASH',
      \`payment_date\` datetime NOT NULL DEFAULT current_timestamp(),
      \`reference_number\` varchar(100) DEFAULT NULL,
      \`notes\` text DEFAULT NULL,
      \`received_by\` bigint(20) unsigned DEFAULT NULL,
      \`created_at\` timestamp NOT NULL DEFAULT current_timestamp(),
      \`updated_at\` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
      PRIMARY KEY (\`id\`),
      KEY \`idx_customer_payments_customer\` (\`customer_id\`),
      KEY \`idx_customer_payments_order\` (\`order_id\`),
      KEY \`idx_customer_payments_date\` (\`payment_date\`),
      CONSTRAINT \`fk_customer_payments_customer\` FOREIGN KEY (\`customer_id\`) REFERENCES \`customers\` (\`id\`) ON DELETE RESTRICT ON UPDATE CASCADE,
      CONSTRAINT \`fk_customer_payments_order\` FOREIGN KEY (\`order_id\`) REFERENCES \`customer_orders\` (\`id\`) ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT \`fk_customer_payments_user\` FOREIGN KEY (\`received_by\`) REFERENCES \`users\` (\`id\`) ON DELETE SET NULL ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  const [custPayTypeCol] = await connection.query("SHOW COLUMNS FROM customer_payments LIKE 'payment_type'");
  if (custPayTypeCol.length === 0) {
    await connection.query(
      "ALTER TABLE customer_payments ADD COLUMN payment_type enum('PAYMENT','DISCOUNT') NOT NULL DEFAULT 'PAYMENT' AFTER amount"
    );
  }

  // Migration: add father_name to customers table
  const [custFatherCol] = await connection.query("SHOW COLUMNS FROM customers LIKE 'father_name'");
  if (custFatherCol.length === 0) {
    await connection.query("ALTER TABLE customers ADD COLUMN father_name varchar(150) DEFAULT NULL AFTER name");
    console.log('[Migration] Added father_name column to customers');
  }

  // 15. inventory_batches table (Tracks supplier-wise & FIFO stock lots)
  await connection.query(`
    CREATE TABLE IF NOT EXISTS \`inventory_batches\` (
      \`id\` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
      \`product_id\` bigint(20) unsigned NOT NULL,
      \`supplier_id\` bigint(20) unsigned DEFAULT NULL,
      \`purchase_id\` bigint(20) unsigned DEFAULT NULL,
      \`initial_quantity\` decimal(15,3) NOT NULL DEFAULT 0.000,
      \`remaining_quantity\` decimal(15,3) NOT NULL DEFAULT 0.000,
      \`received_at\` datetime NOT NULL DEFAULT current_timestamp(),
      \`created_at\` timestamp NOT NULL DEFAULT current_timestamp(),
      \`updated_at\` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
      PRIMARY KEY (\`id\`),
      KEY \`idx_inv_batches_product\` (\`product_id\`),
      KEY \`idx_inv_batches_supplier\` (\`supplier_id\`),
      KEY \`idx_inv_batches_fifo\` (\`product_id\`, \`remaining_quantity\`, \`received_at\`, \`id\`),
      CONSTRAINT \`fk_inv_batches_product\` FOREIGN KEY (\`product_id\`) REFERENCES \`products\` (\`id\`) ON DELETE RESTRICT ON UPDATE CASCADE,
      CONSTRAINT \`fk_inv_batches_supplier\` FOREIGN KEY (\`supplier_id\`) REFERENCES \`suppliers\` (\`id\`) ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT \`fk_inv_batches_purchase\` FOREIGN KEY (\`purchase_id\`) REFERENCES \`purchases\` (\`id\`) ON DELETE SET NULL ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // Migration: add supplier_id to customer_order_items
  const [coiSupplierCol] = await connection.query("SHOW COLUMNS FROM customer_order_items LIKE 'supplier_id'");
  if (coiSupplierCol.length === 0) {
    await connection.query(
      "ALTER TABLE customer_order_items ADD COLUMN supplier_id bigint(20) unsigned DEFAULT NULL AFTER product_id, ADD KEY idx_coi_supplier (supplier_id)"
    );
    console.log('[Migration] Added supplier_id column to customer_order_items');
  }

  // Migration: add supplier_id & batch_id to inventory_movements
  const [imSupplierCol] = await connection.query("SHOW COLUMNS FROM inventory_movements LIKE 'supplier_id'");
  if (imSupplierCol.length === 0) {
    await connection.query(
      "ALTER TABLE inventory_movements ADD COLUMN supplier_id bigint(20) unsigned DEFAULT NULL AFTER product_id, ADD KEY idx_im_supplier (supplier_id)"
    );
  }
  const [imBatchCol] = await connection.query("SHOW COLUMNS FROM inventory_movements LIKE 'batch_id'");
  if (imBatchCol.length === 0) {
    await connection.query(
      "ALTER TABLE inventory_movements ADD COLUMN batch_id bigint(20) unsigned DEFAULT NULL AFTER supplier_id, ADD KEY idx_im_batch (batch_id)"
    );
  }

  // Backfill existing positive inventory into inventory_batches if product has no batch rows yet
  const [unbatchedInv] = await connection.query(`
    SELECT i.product_id, i.quantity
    FROM inventory i
    WHERE i.quantity > 0
      AND NOT EXISTS (SELECT 1 FROM inventory_batches ib WHERE ib.product_id = i.product_id)
  `);
  for (const row of unbatchedInv) {
    const [latestPur] = await connection.query(
      `SELECT p.id AS purchase_id, p.supplier_id, p.purchase_date
       FROM purchase_items pi
       JOIN purchases p ON pi.purchase_id = p.id
       WHERE pi.product_id = ? AND p.status = 'DELIVERED'
       ORDER BY p.purchase_date DESC, p.id DESC
       LIMIT 1`,
      [row.product_id]
    );
    const supId = latestPur[0]?.supplier_id || null;
    const purId = latestPur[0]?.purchase_id || null;
    const recDate = latestPur[0]?.purchase_date || new Date();
    await connection.query(
      `INSERT INTO inventory_batches (product_id, supplier_id, purchase_id, initial_quantity, remaining_quantity, received_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [row.product_id, supId, purId, row.quantity, row.quantity, recDate]
    );
  }
};

/** Track whether DB has been initialized */
let dbInitialized = false;

/**
 * Lazy DB initializer — call at the start of every API route.
 * Runs connectDB + seeding only once.
 */
const ensureDB = async () => {
  if (dbInitialized) return pool;

  try {
    const connection = await pool.getConnection();
    console.log(`[Database] MySQL Connected successfully to database: '${config.db.database}' on ${config.db.host}:${config.db.port}`);

    // Automatically verify & initialize tables
    await initTables(connection);
    connection.release();

    // Lazy load models to seed initial data
    const User = require('../models/User');
    const Permission = require('../models/Permission');
    const ProductSegment = require('../models/ProductSegment');
    const Unit = require('../models/Unit');

    await User.seedAccounts();
    await Permission.seedDefaultPermissions();
    await ProductSegment.seedDefaultSegments();
    await Unit.seedDefaults();

    dbInitialized = true;
    return pool;
  } catch (error) {
    console.warn(`[Database Warning] Could not connect to MySQL database '${config.db.database}'. Error: ${error.message}`);
    return null;
  }
};

module.exports = {
  pool,
  ensureDB,
};
