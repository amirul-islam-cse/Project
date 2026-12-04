const pool = require('../config/db');
const { handlePgError } = require('../utils/errors');

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function validateNonNegativeNumber(value, fieldName, { integer = false, min = 0 } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min) {
    return `${fieldName} must be a number >= ${min}`;
  }
  if (integer && !Number.isInteger(value)) {
    return `${fieldName} must be an integer >= ${min}`;
  }
  return null;
}

/**
 * GET /api/inventory/parts
 * Searchable parts catalog (?search=&maxPrice=).
 */
async function listParts(req, res) {
  try {
    const { search, maxPrice } = req.query || {};
    const conditions = [];
    const params = [];

    if (isNonEmptyString(search)) {
      params.push(`%${search.trim()}%`);
      const idx = params.length;
      conditions.push(`(name ILIKE $${idx} OR sku ILIKE $${idx})`);
    }

    if (maxPrice !== undefined && maxPrice !== '') {
      const parsedMax = Number(maxPrice);
      if (!Number.isFinite(parsedMax) || parsedMax < 0) {
        return res.status(400).json({ error: 'maxPrice must be a non-negative number' });
      }
      params.push(parsedMax);
      conditions.push(`unit_price <= $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await pool.query(
      `SELECT id, sku, name, unit_price, warehouse_stock_qty, reorder_threshold, updated_by, updated_at
       FROM parts_inventory
       ${whereClause}
       ORDER BY name ASC`,
      params
    );

    return res.status(200).json({ parts: rows });
  } catch (err) {
    return handlePgError(err, res, 'List parts error');
  }
}

/**
 * POST /api/inventory/parts
 * Creates a new SKU in parts_inventory (inventory_manager, admin).
 */
async function createPart(req, res) {
  try {
    const {
      sku,
      name,
      unit_price,
      warehouse_stock_qty = 0,
      reorder_threshold = 5,
    } = req.body || {};

    if (!isNonEmptyString(sku)) {
      return res.status(400).json({ error: 'sku is required' });
    }
    if (!isNonEmptyString(name)) {
      return res.status(400).json({ error: 'name is required' });
    }

    const priceErr = validateNonNegativeNumber(unit_price, 'unit_price');
    if (priceErr) {
      return res.status(400).json({ error: priceErr });
    }

    const stockErr = validateNonNegativeNumber(warehouse_stock_qty, 'warehouse_stock_qty', {
      integer: true,
    });
    if (stockErr) {
      return res.status(400).json({ error: stockErr });
    }

    const thresholdErr = validateNonNegativeNumber(reorder_threshold, 'reorder_threshold', {
      integer: true,
    });
    if (thresholdErr) {
      return res.status(400).json({ error: thresholdErr });
    }

    const { rows } = await pool.query(
      `INSERT INTO parts_inventory (
         sku, name, unit_price, warehouse_stock_qty, reorder_threshold, updated_by
       )
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, sku, name, unit_price, warehouse_stock_qty, reorder_threshold, updated_by, updated_at`,
      [
        sku.trim(),
        name.trim(),
        unit_price,
        warehouse_stock_qty,
        reorder_threshold,
        req.user.user_id,
      ]
    );

    return res.status(201).json({ part: rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'A part with this sku already exists' });
    }
    return handlePgError(err, res, 'Create part error');
  }
}

/**
 * PUT /api/inventory/parts/:id
 * Updates SKU, name, unit_price, warehouse_stock_qty, or reorder_threshold (inventory_manager, admin).
 */
async function updatePart(req, res) {
  try {
    const body = req.body || {};
    const updates = [];
    const params = [];

    for (const field of ['sku', 'name']) {
      if (body[field] !== undefined) {
        if (!isNonEmptyString(body[field])) {
          return res.status(400).json({ error: `${field} must be a non-empty string` });
        }
        params.push(body[field].trim());
        updates.push(`${field} = $${params.length}`);
      }
    }

    if (body.unit_price !== undefined) {
      const errMsg = validateNonNegativeNumber(body.unit_price, 'unit_price');
      if (errMsg) return res.status(400).json({ error: errMsg });
      params.push(body.unit_price);
      updates.push(`unit_price = $${params.length}`);
    }

    if (body.warehouse_stock_qty !== undefined) {
      const errMsg = validateNonNegativeNumber(body.warehouse_stock_qty, 'warehouse_stock_qty', {
        integer: true,
      });
      if (errMsg) return res.status(400).json({ error: errMsg });
      params.push(body.warehouse_stock_qty);
      updates.push(`warehouse_stock_qty = $${params.length}`);
    }

    if (body.reorder_threshold !== undefined) {
      const errMsg = validateNonNegativeNumber(body.reorder_threshold, 'reorder_threshold', {
        integer: true,
      });
      if (errMsg) return res.status(400).json({ error: errMsg });
      params.push(body.reorder_threshold);
      updates.push(`reorder_threshold = $${params.length}`);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No valid fields provided for update' });
    }

    params.push(req.user.user_id);
    updates.push(`updated_by = $${params.length}`);
    updates.push('updated_at = NOW()');

    params.push(req.params.id);

    const { rows } = await pool.query(
      `UPDATE parts_inventory
       SET ${updates.join(', ')}
       WHERE id = $${params.length}
       RETURNING id, sku, name, unit_price, warehouse_stock_qty, reorder_threshold, updated_by, updated_at`,
      params
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Part not found' });
    }

    return res.status(200).json({ part: rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'A part with this sku already exists' });
    }
    return handlePgError(err, res, 'Update part error');
  }
}

/**
 * GET /api/inventory/requisitions
 * Lists part requisitions (technician sees own, inventory_manager/admin see all).
 */
async function listRequisitions(req, res) {
  try {
    const conditions = [];
    const params = [];

    if (req.user.role === 'technician') {
      params.push(req.user.user_id);
      conditions.push(`pr.technician_id = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await pool.query(
      `SELECT
         pr.*,
         pi.sku,
         pi.name AS part_name,
         pi.unit_price,
         b.booking_code,
         b.status AS booking_status
       FROM part_requisitions pr
       JOIN parts_inventory pi ON pi.id = pr.part_id
       JOIN bookings b ON b.id = pr.booking_id
       ${whereClause}
       ORDER BY pr.requested_at DESC`,
      params
    );

    return res.status(200).json({ requisitions: rows });
  } catch (err) {
    return handlePgError(err, res, 'List requisitions error');
  }
}

/**
 * POST /api/inventory/requisitions
 * Creates a pending part requisition for an assigned booking (technician).
 */
async function createRequisition(req, res) {
  try {
    const { booking_id, part_id, quantity } = req.body || {};

    if (!isNonEmptyString(booking_id)) {
      return res.status(400).json({ error: 'booking_id is required' });
    }
    if (!isNonEmptyString(part_id)) {
      return res.status(400).json({ error: 'part_id is required' });
    }

    const qtyErr = validateNonNegativeNumber(quantity, 'quantity', { integer: true, min: 1 });
    if (qtyErr) {
      return res.status(400).json({ error: qtyErr });
    }

    const bookingRes = await pool.query(
      'SELECT id, technician_id FROM bookings WHERE id = $1',
      [booking_id.trim()]
    );
    if (bookingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Booking not found' });
    }
    if (bookingRes.rows[0].technician_id !== req.user.user_id) {
      return res.status(403).json({ error: 'Forbidden: you are not assigned to this booking' });
    }

    const partRes = await pool.query(
      'SELECT id FROM parts_inventory WHERE id = $1',
      [part_id.trim()]
    );
    if (partRes.rows.length === 0) {
      return res.status(404).json({ error: 'Part not found' });
    }

    const { rows } = await pool.query(
      `INSERT INTO part_requisitions (booking_id, technician_id, part_id, quantity, status)
       VALUES ($1, $2, $3, $4, 'pending')
       RETURNING *`,
      [booking_id.trim(), req.user.user_id, part_id.trim(), quantity]
    );

    return res.status(201).json({ requisition: rows[0] });
  } catch (err) {
    return handlePgError(err, res, 'Create requisition error');
  }
}

/**
 * PATCH /api/inventory/requisitions/:id/resolve
 * Approves or rejects a pending part requisition (inventory_manager, admin).
 * On approval: verifies & deducts warehouse stock, upserts technician_field_stock.
 */
async function resolveRequisition(req, res) {
  let client;
  try {
    const { action } = req.body || {};
    if (!['approved', 'rejected'].includes(action)) {
      return res.status(400).json({ error: "action must be 'approved' or 'rejected'" });
    }

    client = await pool.connect();
    await client.query('BEGIN');

    const { rows: reqRows } = await client.query(
      'SELECT * FROM part_requisitions WHERE id = $1 FOR UPDATE',
      [req.params.id]
    );
    if (reqRows.length === 0) {
      const notFoundErr = new Error('Requisition not found');
      notFoundErr.statusCode = 404;
      throw notFoundErr;
    }

    const requisition = reqRows[0];
    if (requisition.status !== 'pending') {
      const conflictErr = new Error(`Requisition is already ${requisition.status}`);
      conflictErr.statusCode = 409;
      throw conflictErr;
    }

    if (action === 'rejected') {
      const { rows: updatedRows } = await client.query(
        `UPDATE part_requisitions
         SET status = 'rejected', approved_by = $1, resolved_at = NOW()
         WHERE id = $2
         RETURNING *`,
        [req.user.user_id, requisition.id]
      );
      await client.query('COMMIT');
      return res.status(200).json({ requisition: updatedRows[0] });
    }

    const { rows: partRows } = await client.query(
      'SELECT id, warehouse_stock_qty FROM parts_inventory WHERE id = $1 FOR UPDATE',
      [requisition.part_id]
    );
    if (partRows.length === 0) {
      const partNotFoundErr = new Error('Part not found');
      partNotFoundErr.statusCode = 404;
      throw partNotFoundErr;
    }

    if (Number(partRows[0].warehouse_stock_qty) < Number(requisition.quantity)) {
      const stockErr = new Error('Insufficient warehouse stock');
      stockErr.statusCode = 409;
      throw stockErr;
    }

    await client.query(
      `UPDATE parts_inventory
       SET warehouse_stock_qty = warehouse_stock_qty - $1,
           updated_by = $2,
           updated_at = NOW()
       WHERE id = $3`,
      [requisition.quantity, req.user.user_id, requisition.part_id]
    );

    await client.query(
      `INSERT INTO technician_field_stock (technician_id, part_id, assigned_qty, consumed_qty, updated_at)
       VALUES ($1, $2, $3, 0, NOW())
       ON CONFLICT (technician_id, part_id)
       DO UPDATE SET assigned_qty = technician_field_stock.assigned_qty + EXCLUDED.assigned_qty,
                     updated_at = NOW()`,
      [requisition.technician_id, requisition.part_id, requisition.quantity]
    );

    const { rows: updatedRows } = await client.query(
      `UPDATE part_requisitions
       SET status = 'approved', approved_by = $1, resolved_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [req.user.user_id, requisition.id]
    );

    await client.query('COMMIT');
    return res.status(200).json({ requisition: updatedRows[0] });
  } catch (err) {
    if (client) {
      try {
        await client.query('ROLLBACK');
      } catch (_) {
        // Ignore rollback failure
      }
    }
    return handlePgError(err, res, 'Resolve requisition error');
  } finally {
    if (client) {
      client.release();
    }
  }
}

/**
 * POST /api/inventory/requisitions/:id/consume
 * Marks an approved requisition as consumed and increments technician_field_stock.consumed_qty.
 */
async function consumeRequisition(req, res) {
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');

    const { rows: reqRows } = await client.query(
      'SELECT * FROM part_requisitions WHERE id = $1 FOR UPDATE',
      [req.params.id]
    );
    if (reqRows.length === 0) {
      const notFoundErr = new Error('Requisition not found');
      notFoundErr.statusCode = 404;
      throw notFoundErr;
    }

    const requisition = reqRows[0];
    if (requisition.technician_id !== req.user.user_id) {
      const forbiddenErr = new Error('Forbidden: you do not own this requisition');
      forbiddenErr.statusCode = 403;
      throw forbiddenErr;
    }

    if (requisition.status !== 'approved') {
      const badStateErr = new Error('Only approved requisitions can be consumed');
      badStateErr.statusCode = 400;
      throw badStateErr;
    }

    const { rows: updatedRows } = await client.query(
      `UPDATE part_requisitions
       SET status = 'consumed', consumed_at = NOW()
       WHERE id = $1 AND status = 'approved'
       RETURNING *`,
      [requisition.id]
    );

    await client.query(
      `UPDATE technician_field_stock
       SET consumed_qty = consumed_qty + $1,
           updated_at = NOW()
       WHERE technician_id = $2 AND part_id = $3`,
      [requisition.quantity, requisition.technician_id, requisition.part_id]
    );

    await client.query('COMMIT');
    return res.status(200).json({ requisition: updatedRows[0] });
  } catch (err) {
    if (client) {
      try {
        await client.query('ROLLBACK');
      } catch (_) {
        // Ignore rollback failure
      }
    }
    return handlePgError(err, res, 'Consume requisition error');
  } finally {
    if (client) {
      client.release();
    }
  }
}

/**
 * GET /api/inventory/field-stock
 * Returns the authenticated technician's field stock joined with parts_inventory.
 */
async function getFieldStock(req, res) {
  try {
    const { rows } = await pool.query(
      `SELECT
         tfs.technician_id,
         tfs.part_id,
         pi.sku,
         pi.name AS part_name,
         pi.unit_price,
         tfs.assigned_qty,
         tfs.consumed_qty,
         (tfs.assigned_qty - tfs.consumed_qty) AS available_qty,
         tfs.updated_at
       FROM technician_field_stock tfs
       JOIN parts_inventory pi ON pi.id = tfs.part_id
       WHERE tfs.technician_id = $1
       ORDER BY pi.name ASC`,
      [req.user.user_id]
    );

    return res.status(200).json({ field_stock: rows });
  } catch (err) {
    return handlePgError(err, res, 'Get field stock error');
  }
}

module.exports = {
  listParts,
  createPart,
  updatePart,
  listRequisitions,
  createRequisition,
  resolveRequisition,
  consumeRequisition,
  getFieldStock,
};
