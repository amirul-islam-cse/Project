const pool = require('../config/db');
const { handlePgError } = require('../utils/errors');

/**
 * GET /api/admin/technicians/pending
 * Lists technician profiles with verification_status = 'pending' joined with user details.
 */
async function listPendingTechnicians(req, res) {
  try {
    const { rows } = await pool.query(
      `SELECT
         tp.technician_id,
         u.full_name,
         u.email,
         u.phone,
         tp.verification_status,
         tp.is_online,
         tp.rating_avg,
         tp.rating_count,
         u.created_at
       FROM technician_profiles tp
       JOIN users u ON u.id = tp.technician_id
       WHERE tp.verification_status = 'pending'
       ORDER BY u.created_at ASC`
    );

    return res.status(200).json({ technicians: rows });
  } catch (err) {
    return handlePgError(err, res, 'List pending technicians error');
  }
}

/**
 * PATCH /api/admin/technicians/:id/verify
 * Sets a technician's verification_status to 'verified' or 'rejected'.
 */
async function verifyTechnician(req, res) {
  try {
    const { verification_status } = req.body || {};

    if (!['verified', 'rejected'].includes(verification_status)) {
      return res.status(400).json({
        error: "verification_status must be 'verified' or 'rejected'",
      });
    }

    const { rows } = await pool.query(
      `UPDATE technician_profiles
       SET verification_status = $1,
           verified_by = $2,
           verified_at = NOW()
       WHERE technician_id = $3
       RETURNING *`,
      [verification_status, req.user.user_id, req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Technician profile not found' });
    }

    return res.status(200).json({ technician: rows[0] });
  } catch (err) {
    return handlePgError(err, res, 'Verify technician error');
  }
}

/**
 * GET /api/admin/disputes
 * Lists disputes joined with bookings (booking_code) and users (raised_by).
 */
async function listDisputes(req, res) {
  try {
    const { rows } = await pool.query(
      `SELECT
         d.*,
         b.booking_code,
         b.status AS booking_status,
         u.full_name AS raised_by_name,
         u.email AS raised_by_email
       FROM disputes d
       JOIN bookings b ON b.id = d.booking_id
       JOIN users u ON u.id = d.raised_by
       ORDER BY d.created_at DESC`
    );

    return res.status(200).json({ disputes: rows });
  } catch (err) {
    return handlePgError(err, res, 'List disputes error');
  }
}

/**
 * PATCH /api/admin/disputes/:id/resolve
 * Resolves or rejects a dispute with resolution_notes.
 */
async function resolveDispute(req, res) {
  try {
    const { status, resolution_notes = null } = req.body || {};

    if (!['resolved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: "status must be 'resolved' or 'rejected'" });
    }

    const normalizedNotes =
      typeof resolution_notes === 'string' && resolution_notes.trim()
        ? resolution_notes.trim()
        : null;

    const { rows } = await pool.query(
      `UPDATE disputes
       SET status = $1,
           resolution_notes = $2,
           resolved_by = $3,
           resolved_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [status, normalizedNotes, req.user.user_id, req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Dispute not found' });
    }

    return res.status(200).json({ dispute: rows[0] });
  } catch (err) {
    return handlePgError(err, res, 'Resolve dispute error');
  }
}

/**
 * GET /api/admin/analytics/revenue
 * Aggregates bookings, paid invoices, verified active technicians, and open disputes.
 */
async function getRevenueAnalytics(req, res) {
  try {
    const { rows: bookingStats } = await pool.query(
      `SELECT
         COUNT(*)::int AS total_bookings,
         COUNT(*) FILTER (WHERE status = 'paid')::int AS paid_bookings,
         COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_bookings,
         COUNT(*) FILTER (WHERE status = 'pending_dispatch')::int AS pending_dispatch_count
       FROM bookings`
    );

    const { rows: invoiceStats } = await pool.query(
      `SELECT
         COALESCE(SUM(total_amount), 0) AS total_revenue,
         COALESCE(SUM(labor_fee), 0) AS total_labor,
         COALESCE(SUM(parts_total), 0) AS total_parts,
         COALESCE(SUM(tax_amount), 0) AS total_tax
       FROM invoices
       WHERE payment_status = 'paid'`
    );

    const { rows: techStats } = await pool.query(
      `SELECT COUNT(*)::int AS active_technicians
       FROM technician_profiles tp
       JOIN users u ON u.id = tp.technician_id
       WHERE tp.verification_status = 'verified' AND u.is_active = true`
    );

    const { rows: disputeStats } = await pool.query(
      `SELECT COUNT(*)::int AS open_disputes
       FROM disputes
       WHERE status = 'open'`
    );

    const bStats = bookingStats[0] || {};
    const iStats = invoiceStats[0] || {};
    const tStats = techStats[0] || {};
    const dStats = disputeStats[0] || {};

    return res.status(200).json({
      total_bookings: Number(bStats.total_bookings || 0),
      paid_bookings: Number(bStats.paid_bookings || 0),
      completed_bookings: Number(bStats.completed_bookings || 0),
      pending_dispatch_count: Number(bStats.pending_dispatch_count || 0),
      total_revenue: Number(iStats.total_revenue || 0),
      total_labor: Number(iStats.total_labor || 0),
      total_parts: Number(iStats.total_parts || 0),
      total_tax: Number(iStats.total_tax || 0),
      active_technicians: Number(tStats.active_technicians || 0),
      open_disputes: Number(dStats.open_disputes || 0),
    });
  } catch (err) {
    return handlePgError(err, res, 'Get revenue analytics error');
  }
}

module.exports = {
  listPendingTechnicians,
  verifyTechnician,
  listDisputes,
  resolveDispute,
  getRevenueAnalytics,
};
