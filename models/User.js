const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');

class User {
  /**
   * Helper to strip sensitive password field from user object
   */
  static formatUser(user) {
    if (!user) return null;
    const { password, ...formatted } = user;
    return formatted;
  }

  /**
   * Compare password with bcrypt hash or fallback string match
   */
  static async verifyPassword(inputPassword, storedPassword) {
    if (!storedPassword || !inputPassword) return false;

    // Check bcrypt hash format (starts with $2a$, $2b$, or $2y$)
    if (storedPassword.startsWith('$2a$') || storedPassword.startsWith('$2b$') || storedPassword.startsWith('$2y$')) {
      return bcrypt.compare(inputPassword, storedPassword);
    }

    // Fallback: direct plain-text string match
    return inputPassword === storedPassword;
  }

  /**
   * Insert a new user into `users` table
   */
  static async createUser({ name, email, phone, password, role = 'STAFF', status = 'ACTIVE' }) {
    const query = `
      INSERT INTO users (name, email, phone, password, role, status)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    const [result] = await pool.execute(query, [
      name,
      email ? email.toLowerCase().trim() : null,
      phone ? phone.trim() : null,
      password,
      role,
      status,
    ]);

    return this.findById(result.insertId);
  }

  /**
   * Create a new Staff user and assign permissions in a single transaction
   */
  static async createUserWithPermissions({ name, email, phone, password, role = 'STAFF', status = 'ACTIVE', permissions = [] }) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // 1. Hash password
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);

      // 2. Insert into users table
      const insertUserQuery = `
        INSERT INTO users (name, email, phone, password, role, status)
        VALUES (?, ?, ?, ?, ?, ?)
      `;
      const [userResult] = await connection.execute(insertUserQuery, [
        name.trim(),
        email ? email.toLowerCase().trim() : null,
        phone ? phone.trim() : null,
        hashedPassword,
        role,
        status,
      ]);

      const userId = userResult.insertId;

      // 3. Insert granted permissions if provided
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

      return this.getUserWithPermissions(userId);
    } catch (error) {
      await connection.rollback();
      connection.release();
      throw error;
    }
  }

  /**
   * Find user by email address
   */
  static async findByEmail(email) {
    if (!email) return null;
    const query = `SELECT * FROM users WHERE email = ? LIMIT 1`;
    const [rows] = await pool.execute(query, [email.toLowerCase().trim()]);
    return rows[0] || null;
  }

  /**
   * Find user by phone number
   */
  static async findByPhone(phone) {
    if (!phone) return null;
    const query = `SELECT * FROM users WHERE phone = ? LIMIT 1`;
    const [rows] = await pool.execute(query, [phone.trim()]);
    return rows[0] || null;
  }

  /**
   * Find user by name, email, or phone number
   */
  static async findByNameOrEmail(input) {
    if (!input) return null;
    const cleanInput = input.trim();
    const query = `SELECT * FROM users WHERE name = ? OR email = ? OR phone = ? LIMIT 1`;
    const [rows] = await pool.execute(query, [cleanInput, cleanInput.toLowerCase(), cleanInput]);
    return rows[0] || null;
  }

  /**
   * Find user by primary key ID
   */
  static async findById(id) {
    const query = `SELECT * FROM users WHERE id = ? LIMIT 1`;
    const [rows] = await pool.execute(query, [id]);
    return rows[0] || null;
  }

  /**
   * Get user details with nested permissions & sub-permissions arrays
   * For ADMIN & SUPER_ADMIN, returns all system permissions for frontend UI checks.
   */
  static async getUserWithPermissions(userId) {
    const user = await this.findById(userId);
    if (!user) return null;

    const formatted = this.formatUser(user);

    let permissionsList = [];

    // If Admin or Super Admin, return all system permissions
    if (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') {
      const Permission = require('./Permission');
      permissionsList = await Permission.getAllPermissionsWithSubs();
    } else {
      // For STAFF users, fetch granted permissions and group into nested arrays
      const permQuery = `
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
      const [rows] = await pool.execute(permQuery, [userId]);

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

      permissionsList = Array.from(permMap.values());
    }

    return {
      ...formatted,
      permissions: permissionsList,
    };
  }

  /**
   * Update user account status (ACTIVE | INACTIVE)
   */
  static async updateUserStatus(id, status) {
    const query = `UPDATE users SET status = ? WHERE id = ?`;
    const [result] = await pool.execute(query, [status, id]);
    if (result.affectedRows === 0) return null;
    return this.getUserWithPermissions(id);
  }

  /**
   * Check if email or phone already exists excluding a specific user ID
   */
  static async checkExistingExcludeSelf({ id, email, phone }) {
    if (!email && !phone) return null;

    const conditions = [];
    const params = [];

    if (email) {
      conditions.push('email = ?');
      params.push(email.toLowerCase().trim());
    }
    if (phone) {
      conditions.push('phone = ?');
      params.push(phone.trim());
    }

    const query = `SELECT * FROM users WHERE (${conditions.join(' OR ')}) AND id != ? LIMIT 1`;
    params.push(id);

    const [rows] = await pool.execute(query, params);
    return rows[0] || null;
  }

  /**
   * Update user details and optionally replace assigned permissions in a transaction
   */
  static async updateUserWithPermissions(id, { name, email, phone, role, status, permissions }) {
    const existing = await this.findById(id);
    if (!existing) return null;

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const updatedName = name !== undefined ? name.trim() : existing.name;
      const updatedEmail = email !== undefined ? (email ? email.toLowerCase().trim() : null) : existing.email;
      const updatedPhone = phone !== undefined ? (phone ? phone.trim() : null) : existing.phone;
      const updatedRole = role !== undefined ? role : existing.role;
      const updatedStatus = status !== undefined ? status : existing.status;

      const updateUserQuery = `
        UPDATE users SET name = ?, email = ?, phone = ?, role = ?, status = ?
        WHERE id = ?
      `;
      await connection.execute(updateUserQuery, [
        updatedName,
        updatedEmail,
        updatedPhone,
        updatedRole,
        updatedStatus,
        id,
      ]);

      // If permissions array is provided, replace assigned permissions
      if (Array.isArray(permissions)) {
        await connection.execute(`DELETE FROM user_permissions WHERE user_id = ?`, [id]);

        for (const item of permissions) {
          const { permission_id, sub_permission_id } = item;
          await connection.execute(
            `INSERT INTO user_permissions (user_id, permission_id, sub_permission_id) VALUES (?, ?, ?)`,
            [id, permission_id, sub_permission_id || null]
          );
        }
      }

      await connection.commit();
      connection.release();

      return this.getUserWithPermissions(id);
    } catch (error) {
      await connection.rollback();
      connection.release();
      throw error;
    }
  }

  /**
   * Check if email or phone already exists
   */
  static async checkExisting({ email, phone }) {
    if (!email && !phone) return null;

    const conditions = [];
    const params = [];

    if (email) {
      conditions.push('email = ?');
      params.push(email.toLowerCase().trim());
    }
    if (phone) {
      conditions.push('phone = ?');
      params.push(phone.trim());
    }

    const query = `SELECT * FROM users WHERE ${conditions.join(' OR ')} LIMIT 1`;
    const [rows] = await pool.execute(query, params);
    return rows[0] || null;
  }

  /**
   * Get all visible staff users with pagination, search, status filter, and assigned nested permissions
   * (Excludes ADMIN and SUPER_ADMIN from user list)
   */
  static async findVisibleUsers({ page = 1, limit = 10, search = '', status = '' } = {}) {
    const { getPaginationParams, formatPaginationMeta } = require('../helpers/paginationHelper');
    const { page: pageNum, limit: limitNum, offset } = getPaginationParams({ page, limit });

    const conditions = [`role NOT IN ('SUPER_ADMIN', 'ADMIN')`];
    const params = [];

    if (search && search.trim() !== '') {
      const searchTerm = `%${search.trim()}%`;
      conditions.push(`(name LIKE ? OR email LIKE ? OR phone LIKE ?)`);
      params.push(searchTerm, searchTerm, searchTerm);
    }

    if (status && status.trim() !== '') {
      conditions.push(`status = ?`);
      params.push(status.trim().toUpperCase());
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    // 1. Get total items count
    const countQuery = `SELECT COUNT(*) AS total FROM users ${whereClause}`;
    const [countRows] = await pool.execute(countQuery, params);
    const totalItems = countRows[0] ? countRows[0].total : 0;

    // 2. Fetch paginated user items
    const selectQuery = `
      SELECT id, name, email, phone, role, status, created_at, updated_at 
      FROM users 
      ${whereClause} 
      ORDER BY id DESC 
      LIMIT ${limitNum} OFFSET ${offset}
    `;
    const [users] = await pool.execute(selectQuery, params);

    if (users.length === 0) {
      return {
        items: [],
        pagination: formatPaginationMeta(totalItems, pageNum, limitNum),
      };
    }

    // 3. Batch fetch permissions for users on the current page
    const userIds = users.map((u) => u.id);
    const placeholders = userIds.map(() => '?').join(',');

    const permQuery = `
      SELECT 
        up.user_id,
        p.id AS permission_id,
        p.name AS permission_name,
        p.label AS permission_label,
        sp.id AS sub_permission_id,
        sp.name AS sub_permission_name,
        sp.label AS sub_permission_label
      FROM user_permissions up
      JOIN permissions p ON up.permission_id = p.id
      LEFT JOIN sub_permissions sp ON up.sub_permission_id = sp.id
      WHERE up.user_id IN (${placeholders})
      ORDER BY p.name ASC, sp.name ASC
    `;

    const [permRows] = await pool.execute(permQuery, userIds);

    const userPermMap = new Map();
    permRows.forEach((row) => {
      if (!userPermMap.has(row.user_id)) {
        userPermMap.set(row.user_id, new Map());
      }
      const permMap = userPermMap.get(row.user_id);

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

    const items = users.map((u) => {
      const permMap = userPermMap.get(u.id);
      const permissions = permMap ? Array.from(permMap.values()) : [];
      return {
        ...u,
        permissions,
      };
    });

    return {
      items,
      pagination: formatPaginationMeta(totalItems, pageNum, limitNum),
    };
  }

  /**
   * Delete user by ID
   */
  static async deleteUser(id) {
    const query = `DELETE FROM users WHERE id = ?`;
    const [result] = await pool.execute(query, [id]);
    return result.affectedRows > 0;
  }

  /**
   * Seed default Admin & Super Admin accounts automatically on startup
   */
  static async seedAccounts() {
    try {
      // 1. Ensure MySQL role enum supports SUPER_ADMIN
      await pool.execute(
        "ALTER TABLE users MODIFY COLUMN role ENUM('SUPER_ADMIN', 'ADMIN', 'STAFF') NOT NULL DEFAULT 'STAFF'"
      );

      // 2. Seed Super Admin (superadmin@gmail.com / superadminpromax)
      const existingSuperAdmin = await this.findByEmail('superadmin@gmail.com');
      if (!existingSuperAdmin) {
        const hashedPassword = await bcrypt.hash('superadminpromax', 10);
        await pool.execute(
          `INSERT INTO users (name, email, password, role, status) VALUES (?, ?, ?, ?, ?)`,
          ['Super Admin', 'superadmin@gmail.com', hashedPassword, 'SUPER_ADMIN', 'ACTIVE']
        );
        console.log('[Seed] Created Super Admin user: superadmin@gmail.com');
      }

      // 3. Seed Dev Agro Admin (devagroadmin@gmail.com / 1234)
      const existingAdmin = await this.findByEmail('devagroadmin@gmail.com');
      if (!existingAdmin) {
        const hashedPassword = await bcrypt.hash('1234', 10);
        await pool.execute(
          `INSERT INTO users (name, email, password, role, status) VALUES (?, ?, ?, ?, ?)`,
          ['Dev Agro Admin', 'devagroadmin@gmail.com', hashedPassword, 'ADMIN', 'ACTIVE']
        );
        console.log('[Seed] Created Admin user: devagroadmin@gmail.com');
      }
    } catch (error) {
      console.warn('[Seed Warning] Seed accounts failed:', error.message);
    }
  }
}

module.exports = User;
