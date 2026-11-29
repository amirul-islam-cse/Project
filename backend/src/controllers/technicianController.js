const {
  DAY_NAMES,
  parseTimeToMinutes,
  updateWorkingHours,
  setEmergencyLeave,
} = require('../services/scheduleService');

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
  updateSchedule,
  toggleEmergencyLeave,
};
