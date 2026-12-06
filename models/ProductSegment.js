const { pool } = require('../config/db');
const { SEGMENTS } = require('../constants/appConstants');

class ProductSegment {
  /**
   * Seed default product segments if product_segments table is empty
   */
  static async seedDefaultSegments() {
    try {
      const [rows] = await pool.execute('SELECT COUNT(*) AS total FROM product_segments');
      if (rows[0].total > 0) return;

      console.log('[Seed] Seeding default product segments into database...');
      for (const segmentName of SEGMENTS) {
        await pool.execute(
          `INSERT IGNORE INTO product_segments (name, status) VALUES (?, 'ACTIVE')`,
          [segmentName]
        );
      }
      console.log('[Seed] Default product segments seeded successfully.');
    } catch (err) {
      console.warn(`[Seed Warning] Could not seed product segments: ${err.message}`);
    }
  }

  /**
   * Find product segment by ID
   * @param {number|string} id 
   * @returns {Promise<object|null>}
   */
  static async findSegmentById(id) {
    const [rows] = await pool.execute(
      `SELECT id, name, status, created_at, updated_at FROM product_segments WHERE id = ? LIMIT 1`,
      [id]
    );
    return rows[0] || null;
  }

  /**
   * Find product segment by exact name (case-insensitive)
   * @param {string} name 
   * @returns {Promise<object|null>}
   */
  static async findSegmentByName(name) {
    if (!name) return null;
    const [rows] = await pool.execute(
      `SELECT id, name, status, created_at, updated_at FROM product_segments WHERE LOWER(name) = LOWER(?) LIMIT 1`,
      [String(name).trim()]
    );
    return rows[0] || null;
  }

  /**
   * Resolve segment_id from either segment_id (numeric) or segment_name (string).
   * Automatically creates the segment if a new string name is provided.
   * 
   * @param {number|string} segmentInput 
   * @returns {Promise<number|null>}
   */
  static async resolveSegmentId(segmentInput) {
    if (!segmentInput && segmentInput !== 0) {
      const defaultSeg = await this.findSegmentByName('Fungicide');
      return defaultSeg ? defaultSeg.id : null;
    }

    // 1. If passed a valid numeric ID
    if (!isNaN(segmentInput) && Number.isInteger(Number(segmentInput)) && Number(segmentInput) > 0) {
      const seg = await this.findSegmentById(segmentInput);
      if (seg) return seg.id;
    }

    // 2. If passed a segment name string
    const cleanName = String(segmentInput).trim();
    if (!cleanName) {
      const defaultSeg = await this.findSegmentByName('Fungicide');
      return defaultSeg ? defaultSeg.id : null;
    }

    const existing = await this.findSegmentByName(cleanName);
    if (existing) return existing.id;

    // 3. Create new segment if it doesn't exist
    const [result] = await pool.execute(
      `INSERT INTO product_segments (name, status) VALUES (?, 'ACTIVE')`,
      [cleanName]
    );
    return result.insertId;
  }

  /**
   * Get all product segments with optional search & status filtering
   */
  static async getSegments({ search = '', status = '' } = {}) {
    const conditions = [];
    const params = [];

    if (search && String(search).trim() !== '') {
      conditions.push(`name LIKE ?`);
      params.push(`%${String(search).trim()}%`);
    }

    if (status && String(status).trim() !== '') {
      conditions.push(`status = ?`);
      params.push(String(status).trim().toUpperCase());
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const query = `SELECT id, name, status, created_at, updated_at FROM product_segments ${whereClause} ORDER BY name ASC`;

    const [rows] = await pool.execute(query, params);
    return rows;
  }

  /**
   * Create a new segment
   */
  static async createSegment({ name, status = 'ACTIVE' }) {
    const cleanName = String(name).trim();
    const [result] = await pool.execute(
      `INSERT INTO product_segments (name, status) VALUES (?, ?)`,
      [cleanName, status || 'ACTIVE']
    );

    return this.findSegmentById(result.insertId);
  }

  /**
   * Update segment details
   */
  static async updateSegment(id, { name, status }) {
    const existing = await this.findSegmentById(id);
    if (!existing) return null;

    const newName = name !== undefined ? String(name).trim() : existing.name;
    const newStatus = status !== undefined ? String(status).toUpperCase() : existing.status;

    await pool.execute(
      `UPDATE product_segments SET name = ?, status = ? WHERE id = ?`,
      [newName, newStatus, id]
    );

    return this.findSegmentById(id);
  }
}

module.exports = ProductSegment;
