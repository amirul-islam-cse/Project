const crypto = require('crypto');
const pool = require('../config/db');
const { isSlotAvailable } = require('../services/scheduleService');
const {
  submitQuotation,
  customizeQuotation,
  advanceTechnicianStatus,
} = require('../services/quotationService');

const REQUIRED_BOOKING_FIELDS = [
  'tech_id',
  'service_type',
  'issue_description',
  'area',
  'street_address',
  'landmark',
  'scheduled_slot',
];

function sanitizeBookingForUser(booking, user) {
  if (user && user.role === 'customer' && user.user_id === booking.customer_id) {
    return { ...booking };
  }
  const { completion_otp, ...rest } = booking;
  return rest;
}

/**
 * GET /api/bookings
 * Lists bookings for the authenticated customer or technician.
 */
async function listBookings(req, res) {
  try {
    const column = req.user.role === 'customer' ? 'customer_id' : 'tech_id';
    const { rows } = await pool.query(
      `SELECT * FROM bookings WHERE ${column} = $1 ORDER BY created_at DESC`,
      [req.user.user_id]
    );

    const bookings = rows.map((row) => sanitizeBookingForUser(row, req.user));
    return res.status(200).json({ bookings });
  } catch (err) {
    console.error('List bookings error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * GET /api/bookings/:id
 * Returns booking details; hides completion_otp unless caller is the owning customer.
 */
async function getBookingById(req, res) {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM bookings WHERE booking_id = $1',
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    const booking = rows[0];
    const isOwningCustomer =
      req.user.role === 'customer' && req.user.user_id === booking.customer_id;
    const isAssignedTech =
      req.user.role === 'technician' && req.user.user_id === booking.tech_id;
    const isAdmin = req.user.role === 'admin';

    if (!isOwningCustomer && !isAssignedTech && !isAdmin) {
      return res.status(403).json({ error: 'Forbidden: insufficient permissions' });
    }

    return res.status(200).json({ booking: sanitizeBookingForUser(booking, req.user) });
  } catch (err) {
    console.error('Get booking error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * POST /api/bookings
 * Creates a direct booking for an available technician slot with a 4-digit completion_otp.
 */
async function createBooking(req, res) {
  try {
    const body = req.body || {};

    for (const field of REQUIRED_BOOKING_FIELDS) {
      if (typeof body[field] !== 'string' || !body[field].trim()) {
        return res.status(400).json({ error: `${field} is required` });
      }
    }

    const slotDate = new Date(body.scheduled_slot);
    if (Number.isNaN(slotDate.getTime())) {
      return res.status(400).json({ error: 'scheduled_slot must be a valid timestamp' });
    }

    const techId = body.tech_id.trim();
    const available = await isSlotAvailable(techId, body.scheduled_slot);
    if (!available) {
      return res.status(409).json({ error: 'Selected time slot is not available' });
    }

    const completionOtp = String(crypto.randomInt(1000, 10000));

    const { rows } = await pool.query(
      `INSERT INTO bookings (
         customer_id, tech_id, service_type, issue_description,
         area, street_address, landmark, scheduled_slot,
         status, completion_otp
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'assigned', $9)
       RETURNING *`,
      [
        req.user.user_id,
        techId,
        body.service_type.trim(),
        body.issue_description.trim(),
        body.area.trim(),
        body.street_address.trim(),
        body.landmark.trim(),
        body.scheduled_slot,
        completionOtp,
      ]
    );

    return res.status(201).json({ booking: rows[0] });
  } catch (err) {
    if (err && err.code === '23505') {
      return res.status(409).json({ error: 'Slot is not available' });
    }
    console.error('Create booking error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * PATCH /api/bookings/:id/reassign
 * Lets the owning customer reassign an emergency_reschedule booking to another technician
 * or route it to the admin_queue.
 */
async function reassignBooking(req, res) {
  try {
    const { mode, new_tech_id } = req.body || {};

    const { rows: existingRows } = await pool.query(
      'SELECT * FROM bookings WHERE booking_id = $1',
      [req.params.id]
    );

    if (existingRows.length === 0) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    const booking = existingRows[0];
    if (booking.customer_id !== req.user.user_id) {
      return res.status(403).json({ error: 'Forbidden: you do not own this booking' });
    }

    if (booking.status !== 'emergency_reschedule') {
      return res.status(400).json({ error: 'Booking is not in emergency_reschedule status' });
    }

    if (mode === 'admin_queue') {
      const { rows } = await pool.query(
        `UPDATE bookings
         SET status = 'admin_queue', tech_id = NULL
         WHERE booking_id = $1 AND status = 'emergency_reschedule'
         RETURNING *`,
        [req.params.id]
      );
      if (rows.length === 0) {
        return res.status(409).json({ error: 'Booking status changed concurrently' });
      }
      return res.status(200).json({ booking: rows[0] });
    }

    if (typeof new_tech_id !== 'string' || !new_tech_id.trim()) {
      return res.status(400).json({ error: 'new_tech_id is required unless mode is admin_queue' });
    }

    const trimmedTechId = new_tech_id.trim();
    const available = await isSlotAvailable(trimmedTechId, booking.scheduled_slot);
    if (!available) {
      return res.status(409).json({ error: 'Selected technician is not available for this slot' });
    }

    const { rows } = await pool.query(
      `UPDATE bookings
       SET tech_id = $1, status = 'assigned'
       WHERE booking_id = $2 AND status = 'emergency_reschedule'
       RETURNING *`,
      [trimmedTechId, req.params.id]
    );

    if (rows.length === 0) {
      return res.status(409).json({ error: 'Booking status changed concurrently' });
    }

    return res.status(200).json({ booking: rows[0] });
  } catch (err) {
    if (err && err.code === '23505') {
      return res.status(409).json({ error: 'Slot is not available' });
    }
    console.error('Reassign booking error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

function handleServiceError(res, err, label) {
  if (err && err.statusCode) {
    return res.status(err.statusCode).json({ error: err.message });
  }
  console.error(`${label}:`, err);
  return res.status(500).json({ error: 'Internal server error' });
}

/**
 * POST /api/bookings/:id/quotation
 * Submits an itemized quotation for the assigned booking.
 */
async function createQuotation(req, res) {
  try {
    const { service_fee, procurement_fee, parts } = req.body || {};
    const booking = await submitQuotation({
      bookingId: req.params.id,
      techId: req.user.user_id,
      serviceFee: service_fee,
      procurementFee: procurement_fee,
      parts,
    });
    return res.status(200).json({ booking: sanitizeBookingForUser(booking, req.user) });
  } catch (err) {
    return handleServiceError(res, err, 'Create quotation error');
  }
}

/**
 * PATCH /api/bookings/:id/quotation/customize
 * Allows the owning customer to swap/remove parts and approve a pending quotation.
 */
async function customizeBookingQuotation(req, res) {
  try {
    const { parts, approve } = req.body || {};
    const booking = await customizeQuotation({
      bookingId: req.params.id,
      customerId: req.user.user_id,
      parts,
      approve,
    });
    return res.status(200).json({ booking: sanitizeBookingForUser(booking, req.user) });
  } catch (err) {
    return handleServiceError(res, err, 'Customize quotation error');
  }
}

/**
 * PATCH /api/bookings/:id/status
 * Advances an assigned booking through technician operational statuses.
 */
async function updateBookingStatus(req, res) {
  try {
    const { status } = req.body || {};
    const booking = await advanceTechnicianStatus({
      bookingId: req.params.id,
      techId: req.user.user_id,
      nextStatus: status,
    });
    return res.status(200).json({ booking: sanitizeBookingForUser(booking, req.user) });
  } catch (err) {
    return handleServiceError(res, err, 'Update booking status error');
  }
}

module.exports = {
  listBookings,
  getBookingById,
  createBooking,
  reassignBooking,
  createQuotation,
  customizeBookingQuotation,
  updateBookingStatus,
};
