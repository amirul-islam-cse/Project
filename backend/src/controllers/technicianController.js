const pool = require('../config/db');
const { handlePgError } = require('../utils/errors');

/**
 * GET /api/technicians
 * Lists verified and active technicians with optional ?online=true filter.
 */
async function listTechnicians(req, res) {
  try {
    const { online } = req.query || {};
    const conditions = ["tp.verification_status = 'verified'", 'u.is_active = true'];
    const params = [];

    if (online === 'true') {
      conditions.push('tp.is_online = true');
    } else if (online === 'false') {
      conditions.push('tp.is_online = false');
    }

    const sql = `
      SELECT
        tp.technician_id,
        u.full_name,
        u.phone,
        tp.verification_status,
        tp.is_online,
        tp.current_lat,
        tp.current_lng,
        tp.rating_avg,
        tp.rating_count
      FROM technician_profiles tp
      JOIN users u ON u.id = tp.technician_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY tp.rating_avg DESC, u.full_name ASC
    `;

    const { rows } = await pool.query(sql, params);
    return res.status(200).json({ technicians: rows });
  } catch (err) {
    return handlePgError(err, res, 'List technicians error');
  }
}

/**
 * PATCH /api/technicians/status
 * Updates the authenticated technician's online status and live GPS coordinates.
 */
async function updateTechnicianStatus(req, res) {
  try {
    const { is_online, current_lat, current_lng } = req.body || {};
    const updates = [];
    const params = [];

    if (is_online !== undefined) {
      if (typeof is_online !== 'boolean') {
        return res.status(400).json({ error: 'is_online must be a boolean' });
      }
      params.push(is_online);
      updates.push(`is_online = $${params.length}`);
    }

    if (current_lat !== undefined) {
      if (
        typeof current_lat !== 'number' ||
        !Number.isFinite(current_lat) ||
        current_lat < -90 ||
        current_lat > 90
      ) {
        return res.status(400).json({ error: 'current_lat must be a valid latitude (-90 to 90)' });
      }
      params.push(current_lat);
      updates.push(`current_lat = $${params.length}`);
    }

    if (current_lng !== undefined) {
      if (
        typeof current_lng !== 'number' ||
        !Number.isFinite(current_lng) ||
        current_lng < -180 ||
        current_lng > 180
      ) {
        return res.status(400).json({ error: 'current_lng must be a valid longitude (-180 to 180)' });
      }
      params.push(current_lng);
      updates.push(`current_lng = $${params.length}`);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'At least one of is_online, current_lat, or current_lng is required' });
    }

    updates.push('location_updated_at = NOW()');
    params.push(req.user.user_id);

    const { rows } = await pool.query(
      `UPDATE technician_profiles
       SET ${updates.join(', ')}
       WHERE technician_id = $${params.length}
       RETURNING technician_id, verification_status, is_online, current_lat, current_lng, location_updated_at, rating_avg, rating_count`,
      params
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Technician profile not found' });
    }

    return res.status(200).json({ technician: rows[0] });
  } catch (err) {
    return handlePgError(err, res, 'Update technician status error');
  }
}

/**
 * GET /api/service-categories
 * Lists all active service categories.
 */
async function listServiceCategories(req, res) {
  try {
    const { rows } = await pool.query(
      `SELECT id, name, description, base_price, estimated_duration_mins
       FROM service_categories
       WHERE is_active = true
       ORDER BY name ASC`
    );
    return res.status(200).json({ service_categories: rows });
  } catch (err) {
    return handlePgError(err, res, 'List service categories error');
  }
}

module.exports = {
  listTechnicians,
  updateTechnicianStatus,
  listServiceCategories,
};
