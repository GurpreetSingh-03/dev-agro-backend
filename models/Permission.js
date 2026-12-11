const { pool } = require('../config/db');
const { PERMISSIONS, SUB_PERMISSIONS } = require('../constants/appConstants');

class Permission {
  /**
   * Insert a new main permission with label
   */
  static async createPermission(name, label) {
    const formattedName = name.trim().toLowerCase().replace(/\s+/g, '_');
    const formattedLabel = label ? label.trim() : name.trim();

    const query = `INSERT INTO permissions (name, label) VALUES (?, ?)`;
    const [result] = await pool.execute(query, [formattedName, formattedLabel]);
    return this.findPermissionById(result.insertId);
  }

  /**
   * Insert a new sub-permission with label
   */
  static async createSubPermission(name, label) {
    const formattedName = name.trim().toLowerCase().replace(/\s+/g, '_');
    const formattedLabel = label ? label.trim() : name.trim();

    const query = `INSERT INTO sub_permissions (name, label) VALUES (?, ?)`;
    const [result] = await pool.execute(query, [formattedName, formattedLabel]);
    return this.findSubPermissionById(result.insertId);
  }

  /**
   * Find main permission by ID
   */
  static async findPermissionById(id) {
    const query = `SELECT * FROM permissions WHERE id = ? LIMIT 1`;
    const [rows] = await pool.execute(query, [id]);
    return rows[0] || null;
  }

  /**
   * Find main permission by name
   */
  static async findPermissionByName(name) {
    const query = `SELECT * FROM permissions WHERE name = ? LIMIT 1`;
    const [rows] = await pool.execute(query, [name.trim().toLowerCase()]);
    return rows[0] || null;
  }

  /**
   * Find sub-permission by ID
   */
  static async findSubPermissionById(id) {
    const query = `SELECT * FROM sub_permissions WHERE id = ? LIMIT 1`;
    const [rows] = await pool.execute(query, [id]);
    return rows[0] || null;
  }

  /**
   * Get all main permissions with the 4 master sub-permissions
   */
  static async getAllPermissionsWithSubs() {
    const permQuery = `SELECT id, name, label, created_at, updated_at FROM permissions ORDER BY id ASC`;
    const [permissions] = await pool.execute(permQuery);

    if (!permissions.length) return [];

    const subQuery = `SELECT id, name, label, created_at, updated_at FROM sub_permissions ORDER BY id ASC`;
    const [subPermissions] = await pool.execute(subQuery);

    // Attach master sub-permissions list to each main permission module
    return permissions.map((perm) => ({
      ...perm,
      sub_permissions: subPermissions,
    }));
  }

  /**
   * Delete main permission by ID
   */
  static async deletePermission(id) {
    const query = `DELETE FROM permissions WHERE id = ?`;
    const [result] = await pool.execute(query, [id]);
    return result.affectedRows > 0;
  }

  /**
   * Delete sub-permission by ID
   */
  static async deleteSubPermission(id) {
    const query = `DELETE FROM sub_permissions WHERE id = ?`;
    const [result] = await pool.execute(query, [id]);
    return result.affectedRows > 0;
  }

  /**
   * Seed all default permission modules and the 4 master sub-permissions (add, edit, view, delete)
   */
  static async seedDefaultPermissions() {
    try {
      const standardSubs = [
        { name: SUB_PERMISSIONS.ADD, label: 'Add' },
        { name: SUB_PERMISSIONS.EDIT, label: 'Edit' },
        { name: SUB_PERMISSIONS.VIEW, label: 'View' },
        { name: SUB_PERMISSIONS.DELETE, label: 'Delete' },
      ];

      const defaultModules = [
        { name: PERMISSIONS.MANAGE_DASHBOARD, label: 'Manage Dashboard' },
        { name: PERMISSIONS.MANAGE_USERS, label: 'Manage Users' },
        { name: PERMISSIONS.MANAGE_PRODUCTS, label: 'Manage Products' },
        { name: PERMISSIONS.MANAGE_CUSTOMERS, label: 'Manage Customers' },
        { name: PERMISSIONS.MANAGE_SUPPLIERS, label: 'Manage Suppliers' },
        { name: PERMISSIONS.MANAGE_PURCHASES, label: 'Manage Purchases' },
        { name: PERMISSIONS.MANAGE_INVENTORY, label: 'Manage Inventory' },
        { name: PERMISSIONS.MANAGE_CUSTOMER_ORDERS, label: 'Manage Customer Orders' },
      ];

      // 1. Clean up any extra/duplicate sub-permissions from database
      await pool.execute(
        `DELETE FROM sub_permissions WHERE name NOT IN ('add', 'edit', 'view', 'delete')`
      );

      // 2. Ensure master sub_permissions table has exactly the 4 standard sub-permissions
      for (const sub of standardSubs) {
        const [existing] = await pool.execute(
          `SELECT * FROM sub_permissions WHERE name = ? LIMIT 1`,
          [sub.name]
        );
        if (existing.length === 0) {
          await pool.execute(
            `INSERT INTO sub_permissions (name, label) VALUES (?, ?)`,
            [sub.name, sub.label]
          );
          console.log(`[Seed] Created master sub-permission: '${sub.name}' (${sub.label})`);
        } else {
          await pool.execute(
            `UPDATE sub_permissions SET label = ? WHERE name = ?`,
            [sub.label, sub.name]
          );
        }
      }

      // If there are duplicate rows in sub_permissions for standard names, keep only the lowest ID per name
      await pool.execute(`
        DELETE s1 FROM sub_permissions s1
        INNER JOIN sub_permissions s2 
        WHERE s1.id > s2.id AND s1.name = s2.name
      `);

      // 3. Ensure default permission modules exist
      for (const mod of defaultModules) {
        let permObj = await this.findPermissionByName(mod.name);
        if (!permObj) {
          await this.createPermission(mod.name, mod.label);
          console.log(`[Seed] Created default permission: '${mod.name}' (${mod.label})`);
        }
      }
    } catch (error) {
      console.warn('[Seed Warning] Failed to seed default permissions:', error.message);
    }
  }
}

module.exports = Permission;
