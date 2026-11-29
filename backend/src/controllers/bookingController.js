const crypto = require('crypto');
const pool = require('../config/db');
const { isSlotAvailable } = require('../services/scheduleService');
const {
  submitQuotation,
  customizeQuotation,
  advanceTechnicianStatus,
} = require('../services/quotationService');
const { createSandboxPaymentIntent } = require('../services/paymentService');

const OTP_ALLOWED_STATUSES = ['parts_pickup', 'quote_approved', 'diagnosing'];

function roundCurrency(value) {
  return Math.round(Number(value) * 100) / 100;
}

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

/**
 * POST /api/bookings/:id/verify-otp
 * Verifies the customer's 4-digit completion OTP; locks booking to disputed on 3rd failure.
 */
async function verifyCompletionOtp(req, res) {
  try {
    const { otp } = req.body || {};
    if (typeof otp !== 'string' || !otp.trim()) {
      return res.status(400).json({ error: 'otp is required' });
    }

    const { rows: existingRows } = await pool.query(
      'SELECT * FROM bookings WHERE booking_id = $1',
      [req.params.id]
    );
    if (existingRows.length === 0) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    const booking = existingRows[0];
    if (booking.tech_id !== req.user.user_id) {
      return res.status(403).json({ error: 'Forbidden: you are not assigned to this booking' });
    }

    if (booking.status === 'disputed' || Number(booking.otp_attempts) >= 3) {
      return res.status(423).json({ error: 'Booking locked due to failed OTP attempts' });
    }

    if (!OTP_ALLOWED_STATUSES.includes(booking.status)) {
      return res.status(400).json({
        error: `Cannot verify OTP when booking is in ${booking.status} status`,
      });
    }

    if (otp.trim() !== booking.completion_otp) {
      const { rows: updatedRows } = await pool.query(
        `UPDATE bookings
         SET otp_attempts = otp_attempts + 1,
             status = CASE WHEN otp_attempts + 1 >= 3 THEN 'disputed'::booking_status ELSE status END
         WHERE booking_id = $1
           AND tech_id = $2
           AND status = ANY($3::booking_status[])
           AND otp_attempts < 3
         RETURNING *`,
        [req.params.id, req.user.user_id, OTP_ALLOWED_STATUSES]
      );

      if (updatedRows.length === 0) {
        return res.status(423).json({ error: 'Booking locked due to failed OTP attempts' });
      }

      const updated = updatedRows[0];
      if (Number(updated.otp_attempts) >= 3 || updated.status === 'disputed') {
        return res.status(423).json({
          error: 'Booking locked due to failed OTP attempts',
          booking: sanitizeBookingForUser(updated, req.user),
        });
      }

      return res.status(400).json({
        error: 'Invalid OTP',
        attempts_remaining: 3 - Number(updated.otp_attempts),
      });
    }

    let updatedQuotationJson = null;
    if (booking.quotation && Array.isArray(booking.quotation.parts)) {
      updatedQuotationJson = JSON.stringify({
        ...booking.quotation,
        parts: booking.quotation.parts.map((part) => ({
          ...part,
          pickup_status: 'installed',
        })),
      });
    } else if (booking.quotation) {
      updatedQuotationJson = JSON.stringify(booking.quotation);
    }

    const { rows: completedRows } = await pool.query(
      `UPDATE bookings
       SET status = 'repair_completed',
           quotation = COALESCE($1::jsonb, quotation)
       WHERE booking_id = $2
         AND tech_id = $3
         AND status = ANY($4::booking_status[])
         AND otp_attempts < 3
       RETURNING *`,
      [updatedQuotationJson, req.params.id, req.user.user_id, OTP_ALLOWED_STATUSES]
    );

    if (completedRows.length === 0) {
      return res.status(409).json({ error: 'Booking status changed concurrently' });
    }

    return res.status(200).json({
      booking: sanitizeBookingForUser(completedRows[0], req.user),
    });
  } catch (err) {
    console.error('Verify OTP error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * POST /api/bookings/:id/pay
 * Processes sandbox payment, records invoice with 15% commission, and marks booking paid.
 */
async function payForBooking(req, res) {
  let client;
  try {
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

    if (booking.status !== 'repair_completed') {
      return res.status(400).json({
        error: 'Booking must be in repair_completed status before payment',
      });
    }

    const quote = booking.quotation;
    const serviceFee = quote ? roundCurrency(quote.service_fee || 0) : 500;
    const procurementFee = quote ? roundCurrency(quote.procurement_fee || 0) : 0;
    const partsTotal = quote ? roundCurrency(quote.parts_total || 0) : 0;
    const totalAmount = roundCurrency(serviceFee + procurementFee + partsTotal);
    const platformCommission = Number((totalAmount * 0.15).toFixed(2));

    const payment = await createSandboxPaymentIntent({
      amount: totalAmount,
      bookingId: req.params.id,
      paymentMethod: req.body?.payment_method,
    });

    client = await pool.connect();
    await client.query('BEGIN');

    const { rows: invoiceRows } = await client.query(
      `INSERT INTO invoices (
         booking_id, service_fee, procurement_fee, parts_total,
         platform_commission, total_amount, payment_status, transaction_ref
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'paid', $7)
       RETURNING *`,
      [
        req.params.id,
        serviceFee,
        procurementFee,
        partsTotal,
        platformCommission,
        totalAmount,
        payment.transaction_ref,
      ]
    );

    const { rows: bookingRows } = await client.query(
      `UPDATE bookings
       SET status = 'paid'
       WHERE booking_id = $1 AND customer_id = $2 AND status = 'repair_completed'
       RETURNING *`,
      [req.params.id, req.user.user_id]
    );

    if (bookingRows.length === 0) {
      const conflictErr = new Error('Booking status changed concurrently');
      conflictErr.statusCode = 409;
      throw conflictErr;
    }

    await client.query('COMMIT');

    return res.status(200).json({
      invoice: invoiceRows[0],
      booking: sanitizeBookingForUser(bookingRows[0], req.user),
    });
  } catch (err) {
    if (client) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackErr) {
        console.error('Rollback error:', rollbackErr);
      }
    }
    if (err && err.code === '23505') {
      return res.status(409).json({ error: 'Invoice already exists for this booking' });
    }
    return handleServiceError(res, err, 'Pay for booking error');
  } finally {
    if (client) {
      client.release();
    }
  }
}

/**
 * POST /api/bookings/:id/review
 * Submits a 1-5 star review for a paid booking and recalculates technician rating_avg.
 */
async function submitReview(req, res) {
  try {
    const { rating, comment } = req.body || {};
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'rating must be an integer between 1 and 5' });
    }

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

    if (booking.status !== 'paid') {
      return res.status(400).json({ error: 'Booking must be paid before submitting a review' });
    }

    const normalizedComment = typeof comment === 'string' && comment.trim() ? comment.trim() : null;

    const { rows: reviewRows } = await pool.query(
      `INSERT INTO reviews (booking_id, customer_id, tech_id, rating, comment)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [req.params.id, req.user.user_id, booking.tech_id, rating, normalizedComment]
    );

    await pool.query(
      `UPDATE technician_profiles
       SET rating_avg = (
         SELECT ROUND(AVG(rating)::numeric, 2)
         FROM reviews
         WHERE tech_id = $1
       )
       WHERE tech_id = $1`,
      [booking.tech_id]
    );

    return res.status(201).json({ review: reviewRows[0] });
  } catch (err) {
    if (err && err.code === '23505') {
      return res.status(409).json({ error: 'Review already submitted for this booking' });
    }
    console.error('Submit review error:', err);
    return res.status(500).json({ error: 'Internal server error' });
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
  verifyCompletionOtp,
  payForBooking,
  submitReview,
};
