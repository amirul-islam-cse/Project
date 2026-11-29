const pool = require('../config/db');
const { isSlotAvailable } = require('../services/scheduleService');

const EMERGENCY_SLA_MINUTES = 15;

function stripOtp(booking) {
  if (!booking) return booking;
  const { completion_otp, ...rest } = booking;
  return rest;
}

/**
 * GET /api/admin/technicians/pending
 * Lists unverified technician profiles joined with user details.
 */
async function listPendingTechnicians(req, res) {
  try {
    const { rows } = await pool.query(
      `SELECT
         tp.tech_id,
         u.full_name,
         u.email,
         u.phone,
         tp.operating_area,
         tp.skills,
         tp.nid_number,
         tp.document_url,
         tp.is_verified,
         u.created_at
       FROM technician_profiles tp
       JOIN users u ON u.user_id = tp.tech_id
       WHERE tp.is_verified = false
       ORDER BY u.created_at ASC`
    );

    return res.status(200).json({ technicians: rows });
  } catch (err) {
    console.error('List pending technicians error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * PATCH /api/admin/technicians/:id/verify
 * Approves or rejects a technician's verification status.
 */
async function verifyTechnician(req, res) {
  try {
    const { is_verified } = req.body || {};

    if (typeof is_verified !== 'boolean') {
      return res.status(400).json({ error: 'is_verified must be a boolean' });
    }

    const { rows } = await pool.query(
      `UPDATE technician_profiles
       SET is_verified = $1
       WHERE tech_id = $2
       RETURNING *`,
      [is_verified, req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Technician profile not found' });
    }

    return res.status(200).json({ technician: rows[0] });
  } catch (err) {
    console.error('Verify technician error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * GET /api/admin/emergency-queue
 * Lists bookings in admin_queue ordered oldest-first with 15-minute SLA metadata.
 */
async function listEmergencyQueue(req, res) {
  try {
    const { rows } = await pool.query(
      `SELECT *
       FROM bookings
       WHERE status = 'admin_queue'
       ORDER BY created_at ASC`
    );

    const nowMs = Date.now();
    const bookings = rows.map((row) => {
      const createdMs = new Date(row.created_at).getTime();
      const hasValidCreated = !Number.isNaN(createdMs);
      const deadlineMs = hasValidCreated
        ? createdMs + EMERGENCY_SLA_MINUTES * 60 * 1000
        : null;

      return {
        ...stripOtp(row),
        sla_minutes: EMERGENCY_SLA_MINUTES,
        sla_deadline: deadlineMs !== null ? new Date(deadlineMs).toISOString() : null,
        minutes_in_queue: hasValidCreated
          ? Math.max(0, Math.floor((nowMs - createdMs) / 60000))
          : null,
        is_sla_breached: deadlineMs !== null ? nowMs > deadlineMs : false,
      };
    });

    return res.status(200).json({ bookings });
  } catch (err) {
    console.error('List emergency queue error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * POST /api/admin/reassign-booking
 * Atomically reassigns an admin_queue booking to an available verified technician.
 */
async function reassignEmergencyBooking(req, res) {
  try {
    const { booking_id, new_tech_id } = req.body || {};

    if (typeof booking_id !== 'string' || !booking_id.trim()) {
      return res.status(400).json({ error: 'booking_id is required' });
    }

    if (typeof new_tech_id !== 'string' || !new_tech_id.trim()) {
      return res.status(400).json({ error: 'new_tech_id is required' });
    }

    const trimmedBookingId = booking_id.trim();
    const trimmedTechId = new_tech_id.trim();

    const { rows: existingRows } = await pool.query(
      'SELECT * FROM bookings WHERE booking_id = $1',
      [trimmedBookingId]
    );

    if (existingRows.length === 0) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    const booking = existingRows[0];
    if (booking.status !== 'admin_queue') {
      return res.status(400).json({ error: 'Booking is not in admin_queue status' });
    }

    const available = await isSlotAvailable(trimmedTechId, booking.scheduled_slot);
    if (!available) {
      return res.status(409).json({ error: 'Selected technician is not available for this slot' });
    }

    const { rows } = await pool.query(
      `UPDATE bookings
       SET tech_id = $1, status = 'assigned'
       WHERE booking_id = $2 AND status = 'admin_queue'
       RETURNING *`,
      [trimmedTechId, trimmedBookingId]
    );

    if (rows.length === 0) {
      return res.status(409).json({ error: 'Booking status changed concurrently' });
    }

    return res.status(200).json({ booking: stripOtp(rows[0]) });
  } catch (err) {
    if (err && err.code === '23505') {
      return res.status(409).json({ error: 'Slot is not available' });
    }
    console.error('Admin reassign booking error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * GET /api/admin/disputes
 * Lists bookings currently in disputed status (e.g., locked after 3 failed OTP attempts).
 */
async function listDisputes(req, res) {
  try {
    const { rows } = await pool.query(
      `SELECT *
       FROM bookings
       WHERE status = 'disputed'
       ORDER BY created_at DESC`
    );

    return res.status(200).json({ bookings: rows.map(stripOtp) });
  } catch (err) {
    console.error('List disputes error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * GET /api/admin/analytics/revenue
 * Returns platform booking, revenue, commission, technician, and queue metrics.
 */
async function getRevenueAnalytics(req, res) {
  try {
    const { rows: bookingStats } = await pool.query(
      `SELECT
         COUNT(*)::int AS total_bookings,
         COUNT(*) FILTER (WHERE status = 'paid')::int AS paid_bookings,
         COUNT(*) FILTER (WHERE status = 'admin_queue')::int AS emergency_queue_count
       FROM bookings`
    );

    const { rows: invoiceStats } = await pool.query(
      `SELECT
         COALESCE(SUM(total_amount), 0) AS total_revenue,
         COALESCE(SUM(platform_commission), 0) AS total_commission
       FROM invoices
       WHERE payment_status = 'paid'`
    );

    const { rows: techStats } = await pool.query(
      `SELECT COUNT(*)::int AS active_technicians
       FROM technician_profiles tp
       JOIN users u ON u.user_id = tp.tech_id
       WHERE tp.is_verified = true AND u.is_active = true`
    );

    const bStats = bookingStats[0] || {};
    const iStats = invoiceStats[0] || {};
    const tStats = techStats[0] || {};

    return res.status(200).json({
      total_bookings: Number(bStats.total_bookings || 0),
      paid_bookings: Number(bStats.paid_bookings || 0),
      total_revenue: Number(iStats.total_revenue || 0),
      total_commission: Number(iStats.total_commission || 0),
      active_technicians: Number(tStats.active_technicians || 0),
      emergency_queue_count: Number(bStats.emergency_queue_count || 0),
    });
  } catch (err) {
    console.error('Get revenue analytics error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  listPendingTechnicians,
  verifyTechnician,
  listEmergencyQueue,
  reassignEmergencyBooking,
  listDisputes,
  getRevenueAnalytics,
};
