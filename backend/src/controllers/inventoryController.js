const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { JWT_SECRET } = require('../config/env');

const VALID_BOOKING_VOUCHER_STATUSES = ['quote_approved', 'parts_pickup'];
const VALID_PICKUP_STATUSES = ['collected', 'returned'];

function getOptionalUser(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return null;
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    return { user_id: decoded.user_id, role: decoded.role };
  } catch (err) {
    return null;
  }
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function validateNonNegativeNumber(value, fieldName, { integer = false } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return `${fieldName} must be a non-negative number`;
  }
  if (integer && !Number.isInteger(value)) {
    return `${fieldName} must be a non-negative integer`;
  }
  return null;
}

/**
 * GET /api/inventory/parts
 * Searchable parts catalog. Returns active parts unless includeInactive=true by inventory_manager/admin.
 */
async function listParts(req, res) {
  try {
    const { category, brand, search, maxPrice, includeInactive } = req.query || {};
    const optionalUser = getOptionalUser(req);
    const isPrivileged =
      optionalUser && ['inventory_manager', 'admin'].includes(optionalUser.role);

    const conditions = [];
    const params = [];

    if (!(includeInactive === 'true' && isPrivileged)) {
      conditions.push('is_active = true');
    }

    if (isNonEmptyString(category)) {
      params.push(category.trim());
      conditions.push(`LOWER(category) = LOWER($${params.length})`);
    }

    if (isNonEmptyString(brand)) {
      params.push(brand.trim());
      conditions.push(`LOWER(brand) = LOWER($${params.length})`);
    }

    if (isNonEmptyString(search)) {
      params.push(`%${search.trim()}%`);
      const idx = params.length;
      conditions.push(`(part_name ILIKE $${idx} OR sku_code ILIKE $${idx} OR brand ILIKE $${idx})`);
    }

    if (maxPrice !== undefined && maxPrice !== '') {
      const parsedMax = Number(maxPrice);
      if (!Number.isFinite(parsedMax) || parsedMax < 0) {
        return res.status(400).json({ error: 'maxPrice must be a non-negative number' });
      }
      params.push(parsedMax);
      conditions.push(`unit_price_standard <= $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await pool.query(
      `SELECT * FROM inventory ${whereClause} ORDER BY part_name ASC`,
      params
    );

    return res.status(200).json({ parts: rows });
  } catch (err) {
    console.error('List parts error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * POST /api/inventory/parts
 * Creates a new SKU in inventory (inventory_manager, admin).
 */
async function createPart(req, res) {
  try {
    const {
      part_name,
      sku_code,
      category,
      brand,
      stock_quantity = 0,
      unit_price_standard,
      reorder_threshold = 5,
    } = req.body || {};

    for (const [field, val] of Object.entries({ part_name, sku_code, category, brand })) {
      if (!isNonEmptyString(val)) {
        return res.status(400).json({ error: `${field} is required` });
      }
    }

    const priceErr = validateNonNegativeNumber(unit_price_standard, 'unit_price_standard');
    if (priceErr) {
      return res.status(400).json({ error: priceErr });
    }

    const stockErr = validateNonNegativeNumber(stock_quantity, 'stock_quantity', { integer: true });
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
      `INSERT INTO inventory (
        part_name, sku_code, category, brand, stock_quantity, unit_price_standard, reorder_threshold
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *`,
      [
        part_name.trim(),
        sku_code.trim(),
        category.trim(),
        brand.trim(),
        stock_quantity,
        unit_price_standard,
        reorder_threshold,
      ]
    );

    return res.status(201).json({ part: rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'A part with this sku_code already exists' });
    }
    console.error('Create part error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * PUT /api/inventory/parts/:id
 * Updates stock, pricing, metadata, or is_active for a SKU (inventory_manager, admin).
 */
async function updatePart(req, res) {
  try {
    const body = req.body || {};
    const updates = [];
    const params = [];

    const stringFields = ['part_name', 'sku_code', 'category', 'brand'];
    for (const field of stringFields) {
      if (body[field] !== undefined) {
        if (!isNonEmptyString(body[field])) {
          return res.status(400).json({ error: `${field} must be a non-empty string` });
        }
        params.push(body[field].trim());
        updates.push(`${field} = $${params.length}`);
      }
    }

    if (body.stock_quantity !== undefined) {
      const errMsg = validateNonNegativeNumber(body.stock_quantity, 'stock_quantity', {
        integer: true,
      });
      if (errMsg) return res.status(400).json({ error: errMsg });
      params.push(body.stock_quantity);
      updates.push(`stock_quantity = $${params.length}`);
    }

    if (body.unit_price_standard !== undefined) {
      const errMsg = validateNonNegativeNumber(body.unit_price_standard, 'unit_price_standard');
      if (errMsg) return res.status(400).json({ error: errMsg });
      params.push(body.unit_price_standard);
      updates.push(`unit_price_standard = $${params.length}`);
    }

    if (body.reorder_threshold !== undefined) {
      const errMsg = validateNonNegativeNumber(body.reorder_threshold, 'reorder_threshold', {
        integer: true,
      });
      if (errMsg) return res.status(400).json({ error: errMsg });
      params.push(body.reorder_threshold);
      updates.push(`reorder_threshold = $${params.length}`);
    }

    if (body.is_active !== undefined) {
      if (typeof body.is_active !== 'boolean') {
        return res.status(400).json({ error: 'is_active must be a boolean' });
      }
      params.push(body.is_active);
      updates.push(`is_active = $${params.length}`);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No valid fields provided for update' });
    }

    updates.push('updated_at = NOW()');
    params.push(req.params.id);

    const { rows } = await pool.query(
      `UPDATE inventory SET ${updates.join(', ')} WHERE part_id = $${params.length} RETURNING *`,
      params
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Part not found' });
    }

    return res.status(200).json({ part: rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'A part with this sku_code already exists' });
    }
    console.error('Update part error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * GET /api/inventory/partner-shops
 * Lists active partner shops, optionally filtered by area (authenticated).
 */
async function listPartnerShops(req, res) {
  try {
    const { area } = req.query || {};
    const conditions = ['is_active = true'];
    const params = [];

    if (isNonEmptyString(area)) {
      params.push(area.trim());
      conditions.push(`LOWER(area) = LOWER($${params.length})`);
    }

    const { rows } = await pool.query(
      `SELECT * FROM partner_shops WHERE ${conditions.join(' AND ')} ORDER BY shop_name ASC`,
      params
    );

    return res.status(200).json({ partner_shops: rows });
  } catch (err) {
    console.error('List partner shops error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * POST /api/inventory/partner-shops
 * Creates a new partner shop (inventory_manager, admin).
 */
async function createPartnerShop(req, res) {
  try {
    const { shop_name, area, location_address, contact_phone } = req.body || {};

    for (const [field, val] of Object.entries({
      shop_name,
      area,
      location_address,
      contact_phone,
    })) {
      if (!isNonEmptyString(val)) {
        return res.status(400).json({ error: `${field} is required` });
      }
    }

    const { rows } = await pool.query(
      `INSERT INTO partner_shops (shop_name, area, location_address, contact_phone)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [shop_name.trim(), area.trim(), location_address.trim(), contact_phone.trim()]
    );

    return res.status(201).json({ partner_shop: rows[0] });
  } catch (err) {
    console.error('Create partner shop error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * POST /api/inventory/partner-shops/voucher/verify
 * Verifies booking is in quote_approved or parts_pickup and marks parts pickup_status
 * as collected or returned with partner_shop_id on the booking.
 */
async function verifyPartnerShopVoucher(req, res) {
  try {
    const { booking_id, partner_shop_id, pickup_status = 'collected' } = req.body || {};

    if (!isNonEmptyString(booking_id) || !isNonEmptyString(partner_shop_id)) {
      return res.status(400).json({ error: 'booking_id and partner_shop_id are required' });
    }

    if (!VALID_PICKUP_STATUSES.includes(pickup_status)) {
      return res
        .status(400)
        .json({ error: "pickup_status must be 'collected' or 'returned'" });
    }

    const bookingResult = await pool.query(
      'SELECT * FROM bookings WHERE booking_id = $1',
      [booking_id.trim()]
    );

    if (bookingResult.rows.length === 0) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    const booking = bookingResult.rows[0];

    if (req.user.role === 'technician' && booking.tech_id !== req.user.user_id) {
      return res.status(403).json({ error: 'Forbidden: booking is not assigned to this technician' });
    }

    if (!VALID_BOOKING_VOUCHER_STATUSES.includes(booking.status)) {
      return res.status(400).json({
        error: 'Booking must be in quote_approved or parts_pickup status to verify voucher',
      });
    }

    const shopResult = await pool.query(
      'SELECT shop_id, is_active FROM partner_shops WHERE shop_id = $1 AND is_active = true',
      [partner_shop_id.trim()]
    );

    if (shopResult.rows.length === 0) {
      return res.status(404).json({ error: 'Active partner shop not found' });
    }

    let updatedQuotation = booking.quotation;
    if (booking.quotation && Array.isArray(booking.quotation.parts)) {
      updatedQuotation = {
        ...booking.quotation,
        parts: booking.quotation.parts.map((part) => ({
          ...part,
          pickup_status,
        })),
      };
    }

    const { rows } = await pool.query(
      `UPDATE bookings
       SET partner_shop_id = $1,
           quotation = $2::jsonb
       WHERE booking_id = $3
       RETURNING *`,
      [partner_shop_id.trim(), updatedQuotation ? JSON.stringify(updatedQuotation) : null, booking.booking_id]
    );

    const { completion_otp, ...sanitizedBooking } = rows[0];
    return res.status(200).json({ booking: sanitizedBooking });
  } catch (err) {
    console.error('Verify voucher error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  listParts,
  createPart,
  updatePart,
  listPartnerShops,
  createPartnerShop,
  verifyPartnerShopVoucher,
};
