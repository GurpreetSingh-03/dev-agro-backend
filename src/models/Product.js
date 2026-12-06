const { pool } = require('../config/db');
const { SEGMENTS, UOM_UNITS } = require('../constants/appConstants');

class Product {
  /**
   * Helper to normalize UoM value into allowed ENUM string
   */
  static normalizeUom(rawUom) {
    if (!rawUom) return 'KG';
    const clean = String(rawUom).trim().toUpperCase();

    if (clean.includes('KG') || clean.includes('KILO')) return 'KG';
    if (clean === 'L' || clean.includes('LTR') || clean.includes('LITER') || clean.includes('LITRE') || clean.includes('LIT')) return 'L';
    if (clean.includes('GM') || clean.includes('GRAM') || clean === 'G') return 'GM';
    if (clean.includes('ML')) return 'ML';
    if (clean.includes('PACKET') || clean.includes('PKT') || clean.includes('PACK')) return 'PACKET';
    if (clean.includes('BAG')) return 'BAG';
    if (clean.includes('BOTTLE') || clean.includes('BTL')) return 'BOTTLE';
    if (clean.includes('BOX')) return 'BOX';
    if (clean.includes('PIECE') || clean.includes('PCS') || clean === 'PC') return 'PIECE';

    return UOM_UNITS.includes(clean) ? clean : 'KG';
  }

  /**
   * Helper to normalize Segment value into allowed ENUM string.
   */
  static normalizeSegment(rawSegment) {
    if (!rawSegment) return 'Fungicide';
    const clean = String(rawSegment).trim().toLowerCase();

    if (clean.includes('fungi')) return 'Fungicide';
    if (clean.includes('insect')) return 'Insecticide';
    if (clean.includes('herb')) return 'Herbicide';
    if (clean.includes('pesti')) return 'Pesticide';
    if (clean.includes('ferti')) return 'Fertilizer';
    if (clean.includes('bio') || clean.includes('stimulant')) return 'Biostimulant';
    if (clean.includes('growth') || clean.includes('regulator') || clean.includes('pgr')) return 'Growth Regulator';
    if (clean.includes('seed')) return 'Seeds';
    if (clean.includes('tool') || clean.includes('equipment')) return 'Tools';

    const matched = SEGMENTS.find((s) => s.toLowerCase() === clean);
    if (matched) return matched;

    const matchedPartial = SEGMENTS.find((s) => {
      const sLower = s.toLowerCase();
      return clean.includes(sLower) || sLower.includes(clean);
    });

    return matchedPartial || 'Fungicide';
  }

  /**
   * Insert a new product into MySQL `products` table
   */
  static async createProduct({
    product_name,
    segment_id = null,
    sku = null,
    molecule = null,
    segment = null,
    per = 1.0,
    uom,
    qty_per_case = 1,
    super_cash_net_price = 0.0,
    credit_net_price = 0.0,
    status = 'ACTIVE',
  }) {
    const ProductSegment = require('./ProductSegment');
    const Unit = require('./Unit');
    const resolvedSegmentId = await ProductSegment.resolveSegmentId(segment_id || segment);
    const resolvedSegmentObj = resolvedSegmentId ? await ProductSegment.findSegmentById(resolvedSegmentId) : null;
    const resolvedSegmentName = resolvedSegmentObj ? resolvedSegmentObj.name : this.normalizeSegment(segment);
    const resolvedUnitId = await Unit.resolveUnitId(uom);

    const query = `
      INSERT INTO products (
        product_name, segment_id, sku, molecule, segment, per, uom, 
        qty_per_case, super_cash_net_price, credit_net_price, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const [result] = await pool.execute(query, [
      product_name.trim(),
      resolvedSegmentId,
      sku && String(sku).trim() ? String(sku).trim() : null,
      molecule ? molecule.trim() : null,
      this.normalizeSegment(resolvedSegmentName),
      parseFloat(per) || 1.0,
      resolvedUnitId,
      parseInt(qty_per_case, 10) || 1,
      parseFloat(super_cash_net_price) || 0.0,
      parseFloat(credit_net_price) || 0.0,
      status || 'ACTIVE',
    ]);

    return this.findProductById(result.insertId);
  }

  /**
   * Helper to extract a value from a row using flexible pattern matching for header keys
   */
  static extractRowField(row, keyPatterns) {
    if (!row || typeof row !== 'object') return null;
    const keys = Object.keys(row);

    for (const pattern of keyPatterns) {
      const cleanP = String(pattern).trim().toLowerCase().replace(/[\s_()-]+/g, '');
      const matchedKey = keys.find((k) => {
        const cleanK = String(k).trim().toLowerCase().replace(/[\s_()-]+/g, '');
        return cleanK === cleanP || cleanK.includes(cleanP);
      });

      if (matchedKey && row[matchedKey] !== undefined && row[matchedKey] !== null) {
        const strVal = String(row[matchedKey]).trim();
        if (strVal !== '') return row[matchedKey];
      }
    }
    return null;
  }

  /**
   * Import products bulk array with dynamic column alias mapping and normalization
   */
  static async importProductsBulk(rawRows = []) {
    if (!Array.isArray(rawRows) || rawRows.length === 0) {
      return { totalProcessed: 0, inserted: 0, failed: 0, errors: [] };
    }

    const ProductSegment = require('./ProductSegment');
    const Unit = require('./Unit');
    let inserted = 0;
    let failed = 0;
    const errors = [];
    let validProcessed = 0;

    // Phase 1: Pre-process all rows and resolve segments OUTSIDE the transaction
    const processedRows = [];

    for (let i = 0; i < rawRows.length; i++) {
      const row = rawRows[i];
      if (!row || typeof row !== 'object') continue;

      const hasAnyData = Object.values(row).some(
        (val) => val !== null && val !== undefined && String(val).trim() !== ''
      );
      if (!hasAnyData) continue;

      validProcessed++;

      const productName = this.extractRowField(row, [
        'product_name',
        'product',
        'productname',
        'name',
        'item',
        'title',
      ]);
      const sku = this.extractRowField(row, ['sku', 'sku_code', 'item_code', 'code', 'barcode']);
      const molecule = this.extractRowField(row, ['molecule', 'chemical', 'composition', 'formulation']);
      const segment = this.extractRowField(row, ['segment', 'category', 'type', 'segment_id']);
      const per = this.extractRowField(row, ['per', 'unit_qty', 'pack_size']);
      const uom = this.extractRowField(row, ['uom', 'unit', 'measurement']);
      const qtyPerCase = this.extractRowField(row, ['qty_per_case', 'qty', 'case_qty', 'case', 'quantity']);
      const superCashPrice = this.extractRowField(row, ['super_cash_net_price', 'super_cash', 'supercash', 'cash_price', 'price']);
      const creditPrice = this.extractRowField(row, ['credit_net_price', 'credit', 'credit_price']);
      const status = this.extractRowField(row, ['status', 'state']) || 'ACTIVE';

      if (!productName || String(productName).trim() === '') {
        failed++;
        errors.push({ row: i + 1, message: 'Missing product name' });
        continue;
      }

      // Resolve segment_id using pool (outside transaction) — safe for FK
      let resolvedSegmentId = null;
      let resolvedSegmentName = this.normalizeSegment(segment);
      try {
        resolvedSegmentId = await ProductSegment.resolveSegmentId(segment);
        if (resolvedSegmentId) {
          const segObj = await ProductSegment.findSegmentById(resolvedSegmentId);
          if (segObj) resolvedSegmentName = segObj.name;
        }
      } catch (segErr) {
        resolvedSegmentId = null;
      }

      // Resolve unit_id using pool
      let resolvedUnitId = null;
      try {
        resolvedUnitId = await Unit.resolveUnitId(uom);
      } catch (uErr) {
        resolvedUnitId = null;
      }

      processedRows.push({
        rowIndex: i + 1,
        productName: String(productName).trim(),
        segmentId: resolvedSegmentId,
        segmentName: this.normalizeSegment(resolvedSegmentName),
        sku: sku && String(sku).trim() ? String(sku).trim() : null,
        molecule: molecule ? String(molecule).trim() : null,
        per: parseFloat(per) || 1.0,
        uom: resolvedUnitId,
        qtyPerCase: parseInt(qtyPerCase, 10) || 1,
        superCashPrice: parseFloat(superCashPrice) || 0.0,
        creditPrice: parseFloat(creditPrice) || 0.0,
        status: String(status).toUpperCase() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      });
    }

    if (processedRows.length === 0) {
      return { totalProcessed: validProcessed, inserted, failed, errors };
    }

    // Phase 2: Insert all validated rows inside a transaction
    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      const insertQuery = `
        INSERT INTO products (
          product_name, segment_id, sku, molecule, segment, per, uom,
          qty_per_case, super_cash_net_price, credit_net_price, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;

      for (const pRow of processedRows) {
        try {
          await connection.execute(insertQuery, [
            pRow.productName,
            pRow.segmentId,
            pRow.sku,
            pRow.molecule,
            pRow.segmentName,
            pRow.per,
            pRow.uom,
            pRow.qtyPerCase,
            pRow.superCashPrice,
            pRow.creditPrice,
            pRow.status,
          ]);
          inserted++;
        } catch (rowErr) {
          failed++;
          errors.push({ row: pRow.rowIndex, message: rowErr.message || 'Database insert failed' });
        }
      }

      await connection.commit();
      connection.release();

      return {
        totalProcessed: validProcessed,
        inserted,
        failed,
        errors,
      };
    } catch (error) {
      await connection.rollback();
      connection.release();
      throw error;
    }
  }


  /**
   * Find single product by primary key ID
   */
  static async findProductById(id) {
    const query = `
      SELECT p.*, ps.name AS segment_name, u.name AS uom_name, u.name AS unit_name 
      FROM products p 
      LEFT JOIN product_segments ps ON p.segment_id = ps.id 
      LEFT JOIN units u ON p.uom = u.id
      WHERE p.id = ? 
      LIMIT 1
    `;
    const [rows] = await pool.execute(query, [id]);
    return rows[0] || null;
  }

  /**
   * Get products list with pagination, multi-field search, and filtering
   */
  static async getProducts({ page = 1, limit = 10, search = '', segment = '', status = '' }) {
    const { paginateQuery } = require('../helpers/paginationHelper');

    const conditions = [];
    const params = [];

    if (search && search.trim() !== '') {
      const searchTerm = `%${search.trim()}%`;
      conditions.push(`(p.product_name LIKE ? OR p.sku LIKE ? OR p.molecule LIKE ? OR ps.name LIKE ? OR p.segment LIKE ?)`);
      params.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
    }

    if (segment && segment.trim() !== '') {
      if (!isNaN(segment) && Number.isInteger(Number(segment))) {
        conditions.push(`p.segment_id = ?`);
        params.push(parseInt(segment, 10));
      } else {
        conditions.push(`(ps.name = ? OR p.segment = ?)`);
        params.push(segment.trim(), segment.trim());
      }
    }

    if (status && status.trim() !== '') {
      conditions.push(`p.status = ?`);
      params.push(status.trim().toUpperCase());
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countQuery = `SELECT COUNT(*) AS total FROM products p LEFT JOIN product_segments ps ON p.segment_id = ps.id LEFT JOIN units u ON p.uom = u.id ${whereClause}`;
    const selectQuery = `SELECT p.*, ps.name AS segment_name, u.name AS uom_name, u.name AS unit_name FROM products p LEFT JOIN product_segments ps ON p.segment_id = ps.id LEFT JOIN units u ON p.uom = u.id ${whereClause} ORDER BY p.id DESC`;

    return paginateQuery({
      pool,
      countQuery,
      selectQuery,
      params,
      page,
      limit,
    });
  }

  /**
   * Update product status (ACTIVE | INACTIVE)
   */
  static async updateProductStatus(id, status) {
    const query = `UPDATE products SET status = ? WHERE id = ?`;
    const [result] = await pool.execute(query, [status, id]);
    if (result.affectedRows === 0) return null;
    return this.findProductById(id);
  }

  /**
   * Update product details
   */
  static async updateProduct(id, data) {
    const existing = await this.findProductById(id);
    if (!existing) return null;

    const ProductSegment = require('./ProductSegment');
    const Unit = require('./Unit');

    let resolvedSegmentId = existing.segment_id;
    if (data.segment_id !== undefined || data.segment !== undefined) {
      resolvedSegmentId = await ProductSegment.resolveSegmentId(data.segment_id || data.segment);
    }
    const resolvedSegmentObj = resolvedSegmentId ? await ProductSegment.findSegmentById(resolvedSegmentId) : null;
    const resolvedSegmentName = resolvedSegmentObj ? resolvedSegmentObj.name : existing.segment;

    let resolvedUnitId = existing.uom;
    if (data.uom !== undefined) {
      resolvedUnitId = await Unit.resolveUnitId(data.uom);
    }

    const updatedData = {
      product_name: data.product_name !== undefined ? data.product_name.trim() : existing.product_name,
      segment_id: resolvedSegmentId,
      sku: data.sku !== undefined ? (data.sku && String(data.sku).trim() ? String(data.sku).trim() : null) : existing.sku,
      molecule: data.molecule !== undefined ? (data.molecule ? data.molecule.trim() : null) : existing.molecule,
      segment: this.normalizeSegment(resolvedSegmentName),
      per: data.per !== undefined ? parseFloat(data.per) : existing.per,
      uom: resolvedUnitId,
      qty_per_case: data.qty_per_case !== undefined ? parseInt(data.qty_per_case, 10) : existing.qty_per_case,
      super_cash_net_price: data.super_cash_net_price !== undefined ? parseFloat(data.super_cash_net_price) : existing.super_cash_net_price,
      credit_net_price: data.credit_net_price !== undefined ? parseFloat(data.credit_net_price) : existing.credit_net_price,
      status: data.status !== undefined ? data.status.toUpperCase() : existing.status,
    };

    const query = `
      UPDATE products SET
        product_name = ?, segment_id = ?, sku = ?, molecule = ?, segment = ?, per = ?, uom = ?,
        qty_per_case = ?, super_cash_net_price = ?, credit_net_price = ?, status = ?
      WHERE id = ?
    `;

    await pool.execute(query, [
      updatedData.product_name,
      updatedData.segment_id,
      updatedData.sku,
      updatedData.molecule,
      updatedData.segment,
      updatedData.per,
      updatedData.uom,
      updatedData.qty_per_case,
      updatedData.super_cash_net_price,
      updatedData.credit_net_price,
      updatedData.status,
      id,
    ]);

    return this.findProductById(id);
  }

  /**
   * Delete product by ID
   */
  static async deleteProduct(id) {
    const query = `DELETE FROM products WHERE id = ?`;
    const [result] = await pool.execute(query, [id]);
    return result.affectedRows > 0;
  }

  /**
   * Get active products dropdown options (no pagination, default 50 limit, search filter)
   * @param {object} options
   * @param {string} [options.search='']
   * @param {number|string} [options.limit=50]
   * @returns {Promise<Array>}
   */
  static async getProductsDropdown({ search = '', limit = 50 }) {
    const cleanLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
    const conditions = [`p.status = 'ACTIVE'`];
    const params = [];

    if (search && String(search).trim() !== '') {
      const searchTerm = `%${String(search).trim()}%`;
      conditions.push(`(p.product_name LIKE ? OR p.sku LIKE ? OR p.molecule LIKE ?)`);
      params.push(searchTerm, searchTerm, searchTerm);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const query = `
      SELECT p.id, p.product_name, p.sku, p.molecule, p.uom AS uom_id, u.name AS uom, u.name AS uom_name, p.per, p.qty_per_case, p.super_cash_net_price, p.credit_net_price, ps.name AS segment_name
      FROM products p
      LEFT JOIN product_segments ps ON p.segment_id = ps.id
      LEFT JOIN units u ON p.uom = u.id
      ${whereClause}
      ORDER BY p.product_name ASC
      LIMIT ${cleanLimit}
    `;

    const [rows] = await pool.execute(query, params);
    return rows;
  }
}

module.exports = Product;

