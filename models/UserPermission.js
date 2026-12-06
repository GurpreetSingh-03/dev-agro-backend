const { pool } = require('../config/db');

class UserPermission {
  /**
   * Check if a user possesses a specific permission and sub-permission in MySQL
   */
  static async hasPermission(userId, permissionName, subPermissionName = null) {
    if (!userId || !permissionName) return false;

    let query = `
      SELECT up.id 
      FROM user_permissions up
      JOIN permissions p ON up.permission_id = p.id
      LEFT JOIN sub_permissions sp ON up.sub_permission_id = sp.id
      WHERE up.user_id = ? AND LOWER(p.name) = LOWER(?)
    `;
    const params = [userId, permissionName];

    if (subPermissionName) {
      query += ` AND (LOWER(sp.name) = LOWER(?) OR up.sub_permission_id IS NULL)`;
      params.push(subPermissionName);
    }

    query += ` LIMIT 1`;

    const [rows] = await pool.execute(query, params);
    return rows.length > 0;
  }

  /**
   * Assign permissions to a user (Replaces existing assignments)
   * @param {number} userId - Target User ID
   * @param {Array} permissions - Array of objects e.g., [{ permission_id: 1, sub_permission_id: 2 }]
   */
  static async assignPermissions(userId, permissions = []) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // Delete existing assignments for this user
      await connection.execute(`DELETE FROM user_permissions WHERE user_id = ?`, [userId]);

      if (permissions && permissions.length > 0) {
        for (const item of permissions) {
          const { permission_id, sub_permission_id } = item;
          await connection.execute(
            `INSERT INTO user_permissions (user_id, permission_id, sub_permission_id) VALUES (?, ?, ?)`,
            [userId, permission_id, sub_permission_id || null]
          );
        }
      }

      await connection.commit();
      connection.release();
      return this.getUserPermissions(userId);
    } catch (error) {
      await connection.rollback();
      connection.release();
      throw error;
    }
  }

  /**
   * Fetch all permissions and sub-permissions assigned to a user as nested arrays
   */
  static async getUserPermissions(userId) {
    const query = `
      SELECT 
        p.id AS permission_id,
        p.name AS permission_name,
        p.label AS permission_label,
        sp.id AS sub_permission_id,
        sp.name AS sub_permission_name,
        sp.label AS sub_permission_label
      FROM user_permissions up
      JOIN permissions p ON up.permission_id = p.id
      LEFT JOIN sub_permissions sp ON up.sub_permission_id = sp.id
      WHERE up.user_id = ?
      ORDER BY p.name ASC, sp.name ASC
    `;
    const [rows] = await pool.execute(query, [userId]);

    const permMap = new Map();
    rows.forEach((row) => {
      if (!permMap.has(row.permission_id)) {
        permMap.set(row.permission_id, {
          id: row.permission_id,
          name: row.permission_name,
          label: row.permission_label,
          sub_permissions: [],
        });
      }

      if (row.sub_permission_id) {
        const permObj = permMap.get(row.permission_id);
        if (!permObj.sub_permissions.some((sp) => sp.id === row.sub_permission_id)) {
          permObj.sub_permissions.push({
            id: row.sub_permission_id,
            name: row.sub_permission_name,
            label: row.sub_permission_label,
          });
        }
      }
    });

    return Array.from(permMap.values());
  }

  /**
   * Clear all permissions for a user
   */
  static async removeUserPermissions(userId) {
    const query = `DELETE FROM user_permissions WHERE user_id = ?`;
    const [result] = await pool.execute(query, [userId]);
    return result.affectedRows > 0;
  }
}

module.exports = UserPermission;
