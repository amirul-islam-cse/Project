const pool = require('../config/db');

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

/**
 * Parses an 'HH:MM' 24-hour string into minutes since midnight.
 * Returns null if invalid.
 */
function parseTimeToMinutes(timeStr) {
  if (typeof timeStr !== 'string') return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeStr.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Checks whether a technician is verified and available at the given scheduledSlot.
 *
 * @param {string} techId
 * @param {string|Date} scheduledSlot
 * @returns {Promise<boolean>}
 */
async function isSlotAvailable(techId, scheduledSlot) {
  if (!techId || !scheduledSlot) return false;

  const slotDate = new Date(scheduledSlot);
  const slotMs = slotDate.getTime();
  if (Number.isNaN(slotMs)) return false;

  const { rows: profileRows } = await pool.query(
    'SELECT is_verified, working_hours, emergency_leave FROM technician_profiles WHERE tech_id = $1',
    [techId]
  );

  if (profileRows.length === 0) return false;
  const profile = profileRows[0];

  if (!profile.is_verified) return false;

  const leave = profile.emergency_leave;
  if (leave && leave.active && leave.start && leave.end) {
    const leaveStart = new Date(leave.start).getTime();
    const leaveEnd = new Date(leave.end).getTime();
    if (!Number.isNaN(leaveStart) && !Number.isNaN(leaveEnd)) {
      if (slotMs >= leaveStart && slotMs <= leaveEnd) {
        return false;
      }
    }
  }

  const hours = profile.working_hours;
  if (!hours || !Array.isArray(hours.days)) return false;

  const dayName = DAY_NAMES[slotDate.getUTCDay()];
  if (!hours.days.includes(dayName)) return false;

  const startMinutes = parseTimeToMinutes(hours.start);
  const endMinutes = parseTimeToMinutes(hours.end);
  if (startMinutes === null || endMinutes === null) return false;

  const slotMinutes = slotDate.getUTCHours() * 60 + slotDate.getUTCMinutes();
  if (slotMinutes < startMinutes || slotMinutes >= endMinutes) {
    return false;
  }

  const { rows: bookingRows } = await pool.query(
    `SELECT booking_id
     FROM bookings
     WHERE tech_id = $1
       AND scheduled_slot = $2
       AND status NOT IN ('cancelled', 'emergency_reschedule')
     LIMIT 1`,
    [techId, slotDate.toISOString()]
  );

  return bookingRows.length === 0;
}

/**
 * Updates a technician's working_hours JSONB on technician_profiles.
 *
 * @param {string} techId
 * @param {{ days: string[], start: string, end: string }} workingHours
 */
async function updateWorkingHours(techId, workingHours) {
  const { rows } = await pool.query(
    `UPDATE technician_profiles
     SET working_hours = $1::jsonb
     WHERE tech_id = $2
     RETURNING tech_id, working_hours`,
    [JSON.stringify(workingHours), techId]
  );

  return rows[0] || null;
}

/**
 * Sets a technician's emergency_leave JSONB, transitions overlapping assigned bookings
 * to 'emergency_reschedule', and increments late_leave_count if any overlapping booking
 * is within 2 hours of NOW().
 *
 * @param {string} techId
 * @param {{ active: boolean, start?: string|null, end?: string|null, reason?: string|null }} payload
 */
async function setEmergencyLeave(techId, { active, start = null, end = null, reason = null }) {
  const leaveObj = {
    active,
    start: active ? start : null,
    end: active ? end : null,
    reason: active ? (reason || null) : null,
  };

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: profileRows } = await client.query(
      `UPDATE technician_profiles
       SET emergency_leave = $1::jsonb
       WHERE tech_id = $2
       RETURNING tech_id, emergency_leave, late_leave_count`,
      [JSON.stringify(leaveObj), techId]
    );

    if (profileRows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }

    let profile = profileRows[0];
    let affectedBookingsCount = 0;
    let lateLeaveIncremented = false;

    if (active) {
      const { rows: overlappingRows } = await client.query(
        `UPDATE bookings
         SET status = 'emergency_reschedule'
         WHERE tech_id = $1
           AND status = 'assigned'
           AND scheduled_slot >= $2
           AND scheduled_slot <= $3
         RETURNING booking_id, scheduled_slot`,
        [techId, start, end]
      );

      affectedBookingsCount = overlappingRows.length;

      const nowMs = Date.now();
      const hasLateOverlap = overlappingRows.some((row) => {
        const slotMs = new Date(row.scheduled_slot).getTime();
        return !Number.isNaN(slotMs) && Math.abs(slotMs - nowMs) <= TWO_HOURS_MS;
      });

      if (hasLateOverlap) {
        const { rows: updatedRows } = await client.query(
          `UPDATE technician_profiles
           SET late_leave_count = late_leave_count + 1
           WHERE tech_id = $1
           RETURNING late_leave_count`,
          [techId]
        );
        if (updatedRows.length > 0) {
          profile.late_leave_count = updatedRows[0].late_leave_count;
        }
        lateLeaveIncremented = true;
      }
    }

    await client.query('COMMIT');

    return {
      tech_id: profile.tech_id,
      emergency_leave: profile.emergency_leave,
      affected_bookings_count: affectedBookingsCount,
      late_leave_incremented: lateLeaveIncremented,
      late_leave_count: profile.late_leave_count,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  DAY_NAMES,
  parseTimeToMinutes,
  isSlotAvailable,
  updateWorkingHours,
  setEmergencyLeave,
};
