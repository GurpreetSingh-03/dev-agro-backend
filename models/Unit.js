const { pool } = require('../config/db');

class Unit {
  /**
   * Find a unit by ID
   */
  static async findById(id) {
    const [rows] = await pool.execute(
      `SELECT id, name, status, created_at, updated_at FROM units WHERE id = ?`,
      [id]
    );
    return rows[0] || null;
  }

  /**
   * Find a unit by name (case-insensitive)
   */
  static async findByName(name) {
    const [rows] = await pool.execute(
      `SELECT id, name, status, created_at, updated_at FROM units WHERE LOWER(name) = LOWER(?)`,
      [String(name).trim()]
    );
    return rows[0] || null;
  }

  /**
   * Get all units (for dropdown — no pagination)
   */
  static async getAll({ search = '', limit = 20 } = {}) {
    let query = `SELECT id, name, status, created_at, updated_at FROM units WHERE status = 'ACTIVE'`;
    const params = [];

    if (search && search.trim() !== '') {
      query += ` AND name LIKE ?`;
      params.push(`%${search.trim()}%`);
    }

    query += ` ORDER BY name ASC LIMIT ?`;
    params.push(parseInt(limit, 10) || 20);

    const [rows] = await pool.execute(query, params);
    return rows;
  }

  /**
   * Create a new unit
   */
  static async create(name) {
    const [result] = await pool.execute(
      `INSERT INTO units (name) VALUES (?)`,
      [String(name).trim()]
    );
    return this.findById(result.insertId);
  }

  /**
   * Resolve a unit input (id, name string) to a unit ID.
   * If numeric ID given, validates it exists. If name given, finds or creates it.
   * Returns unit ID or null.
   */
  static async resolveUnitId(unitInput) {
    if (!unitInput && unitInput !== 0) {
      // Default to KG
      const defaultUnit = await this.findByName('KG');
      return defaultUnit ? defaultUnit.id : null;
    }

    // 1. If passed a valid numeric ID
    if (!isNaN(unitInput) && Number.isInteger(Number(unitInput)) && Number(unitInput) > 0) {
      const unit = await this.findById(unitInput);
      if (unit) return unit.id;
    }

    // 2. If passed a name string
    const cleanName = String(unitInput).trim();
    if (!cleanName) {
      const defaultUnit = await this.findByName('KG');
      return defaultUnit ? defaultUnit.id : null;
    }

    // Normalize common aliases
    const normalized = this.normalizeName(cleanName);

    const existing = await this.findByName(normalized);
    if (existing) return existing.id;

    // 3. Create new unit if it doesn't exist
    const [result] = await pool.execute(
      `INSERT INTO units (name, status) VALUES (?, 'ACTIVE')`,
      [normalized]
    );
    return result.insertId;
  }

  /**
   * Normalize common unit name aliases to standard names
   */
  static normalizeName(rawName) {
    if (!rawName) return 'KG';
    const clean = String(rawName).trim().toUpperCase();

    if (clean.includes('KG') || clean.includes('KILO')) return 'KG';
    if (clean === 'L' || clean.includes('LTR') || clean.includes('LITER') || clean.includes('LITRE') || clean.includes('LIT')) return 'L';
    if (clean.includes('UNIT') || clean.includes('PCS') || clean.includes('PIECE') || clean === 'PC') return 'Unit';

    // Return as-is if no alias match
    return clean;
  }

  /**
   * Update unit name or status
   */
  static async update(id, { name, status }) {
    const existing = await this.findById(id);
    if (!existing) return null;

    const newName = name !== undefined ? String(name).trim() : existing.name;
    const newStatus = status !== undefined ? String(status).toUpperCase() : existing.status;

    await pool.execute(
      `UPDATE units SET name = ?, status = ? WHERE id = ?`,
      [newName, newStatus, id]
    );
    return this.findById(id);
  }

  /**
   * Seed default units (KG, L, Unit)
   */
  static async seedDefaults() {
    const defaults = ['KG', 'L', 'Unit'];
    for (const name of defaults) {
      const existing = await this.findByName(name);
      if (!existing) {
        await pool.execute(
          `INSERT INTO units (name, status) VALUES (?, 'ACTIVE')`,
          [name]
        );
        console.log(`[Seed] Unit '${name}' created`);
      }
    }
  }
}

module.exports = Unit;
