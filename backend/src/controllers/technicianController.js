const pool = require('../config/db');
const {
  DAY_NAMES,
  parseTimeToMinutes,
  updateWorkingHours,
  setEmergencyLeave,
} = require('../services/scheduleService');

/**
 * GET /api/technicians
 * Lists verified and active technicians with optional area and service filters.
 */
async function listTechnicians(req, res) {
  try {
    const { area, service } = req.query || {};
    const conditions = ['tp.is_verified = true', 'u.is_active = true'];
    const params = [];

    if (typeof area === 'string' && area.trim()) {
      params.push(area.trim());
      conditions.push(`LOWER(tp.operating_area) = LOWER($${params.length})`);
    }

    if (typeof service === 'string' && service.trim()) {
      params.push(JSON.stringify([service.trim()]));
      conditions.push(`tp.skills @> $${params.length}::jsonb`);
    }

    const sql = `
      SELECT
        tp.tech_id,
        u.full_name,
        tp.operating_area,
        tp.skills,
        tp.is_verified,
        tp.rating_avg,
        tp.working_hours,
        tp.emergency_leave
      FROM technician_profiles tp
      JOIN users u ON u.user_id = tp.tech_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY tp.rating_avg DESC, u.full_name ASC
    `;

    const { rows } = await pool.query(sql, params);
    return res.status(200).json({ technicians: rows });
  } catch (err) {
    console.error('List technicians error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * POST /api/technicians/schedule
 * Updates the authenticated technician's working_hours JSONB.
 */
async function updateSchedule(req, res) {
  try {
    const { days, start, end } = req.body || {};

    if (!Array.isArray(days) || days.length === 0) {
      return res.status(400).json({ error: 'days must be a non-empty array' });
    }

    const validDays = days.every((d) => typeof d === 'string' && DAY_NAMES.includes(d));
    if (!validDays) {
      return res.status(400).json({ error: 'days must contain valid day names (Sun-Sat)' });
    }

    const startMin = parseTimeToMinutes(start);
    const endMin = parseTimeToMinutes(end);
    if (startMin === null || endMin === null || startMin >= endMin) {
      return res.status(400).json({ error: 'start and end must be valid HH:MM times with start < end' });
    }

    const updated = await updateWorkingHours(req.user.user_id, {
      days,
      start: start.trim(),
      end: end.trim(),
    });

    if (!updated) {
      return res.status(404).json({ error: 'Technician profile not found' });
    }

    return res.status(200).json(updated);
  } catch (err) {
    console.error('Update schedule error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * POST /api/technicians/emergency-leave
 * Sets emergency_leave window and transitions overlapping assigned bookings.
 */
async function toggleEmergencyLeave(req, res) {
  try {
    const { active, start, end, reason } = req.body || {};

    if (typeof active !== 'boolean') {
      return res.status(400).json({ error: 'active must be a boolean' });
    }

    if (active) {
      if (!start || !end) {
        return res.status(400).json({ error: 'start and end are required when active is true' });
      }
      const startMs = new Date(start).getTime();
      const endMs = new Date(end).getTime();
      if (Number.isNaN(startMs) || Number.isNaN(endMs) || startMs > endMs) {
        return res.status(400).json({ error: 'start and end must be valid timestamps with start <= end' });
      }
    }

    const result = await setEmergencyLeave(req.user.user_id, {
      active,
      start,
      end,
      reason,
    });

    if (!result) {
      return res.status(404).json({ error: 'Technician profile not found' });
    }

    return res.status(200).json(result);
  } catch (err) {
    console.error('Emergency leave error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  listTechnicians,
  updateSchedule,
  toggleEmergencyLeave,
};
