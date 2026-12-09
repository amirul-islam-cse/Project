const crypto = require('crypto');
const pool = require('../config/db');
const { createSandboxPaymentIntent } = require('../services/paymentService');
const { handlePgError } = require('../utils/errors');

const ALLOWED_STATUS_TRANSITIONS = {
  pending_dispatch: ['assigned', 'cancelled'],
  assigned: ['en_route', 'in_progress', 'cancelled'],
  en_route: ['in_progress', 'cancelled'],
  in_progress: ['completed', 'disputed'],
  completed: ['paid', 'disputed'],
};

function roundCurrency(value) {
  return Math.round(Number(value) * 100) / 100;
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function generateBookingCode() {
  return `FX-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

/**
 * GET /api/bookings
 * Lists bookings for the authenticated customer, technician, or admin.
 */
async function listBookings(req, res) {
  try {
    const conditions = [];
    const params = [];

    if (req.user.role === 'customer') {
      params.push(req.user.user_id);
      conditions.push(`b.customer_id = $${params.length}`);
    } else if (req.user.role === 'technician') {
      params.push(req.user.user_id);
      conditions.push(`b.technician_id = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await pool.query(
      `SELECT
         b.*,
         sc.name AS category_name,
         sc.base_price,
         cu.full_name AS customer_name,
         tu.full_name AS technician_name
       FROM bookings b
       JOIN service_categories sc ON sc.id = b.category_id
       JOIN users cu ON cu.id = b.customer_id
       LEFT JOIN users tu ON tu.id = b.technician_id
       ${whereClause}
       ORDER BY b.created_at DESC`,
      params
    );

    return res.status(200).json({ bookings: rows });
  } catch (err) {
    return handlePgError(err, res, 'List bookings error');
  }
}

/**
 * GET /api/bookings/:id
 * Returns booking details with status history, requisitions, invoice, review, and disputes.
 */
async function getBookingById(req, res) {
  try {
    const { rows } = await pool.query(
      `SELECT
         b.*,
         sc.name AS category_name,
         sc.base_price,
         cu.full_name AS customer_name,
         tu.full_name AS technician_name
       FROM bookings b
       JOIN service_categories sc ON sc.id = b.category_id
       JOIN users cu ON cu.id = b.customer_id
       LEFT JOIN users tu ON tu.id = b.technician_id
       WHERE b.id = $1`,
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    const booking = rows[0];
    const isOwningCustomer =
      req.user.role === 'customer' && req.user.user_id === booking.customer_id;
    const isAssignedTech =
      req.user.role === 'technician' && req.user.user_id === booking.technician_id;
    const isAdmin = req.user.role === 'admin';

    if (!isOwningCustomer && !isAssignedTech && !isAdmin) {
      return res.status(403).json({ error: 'Forbidden: insufficient permissions' });
    }

    const [historyRes, reqRes, invoiceRes, reviewRes, disputeRes] = await Promise.all([
      pool.query(
        `SELECT id, booking_id, from_status, to_status, changed_by, notes, changed_at
         FROM booking_status_history
         WHERE booking_id = $1
         ORDER BY changed_at ASC`,
        [booking.id]
      ),
      pool.query(
        `SELECT
           pr.*,
           pi.sku,
           pi.name AS part_name,
           pi.unit_price
         FROM part_requisitions pr
         JOIN parts_inventory pi ON pi.id = pr.part_id
         WHERE pr.booking_id = $1
         ORDER BY pr.requested_at ASC`,
        [booking.id]
      ),
      pool.query('SELECT * FROM invoices WHERE booking_id = $1', [booking.id]),
      pool.query('SELECT * FROM reviews WHERE booking_id = $1', [booking.id]),
      pool.query(
        'SELECT * FROM disputes WHERE booking_id = $1 ORDER BY created_at DESC',
        [booking.id]
      ),
    ]);

    return res.status(200).json({
      booking: {
        ...booking,
        status_history: historyRes.rows,
        requisitions: reqRes.rows,
        invoice: invoiceRes.rows[0] || null,
        review: reviewRes.rows[0] || null,
        disputes: disputeRes.rows,
      },
    });
  } catch (err) {
    return handlePgError(err, res, 'Get booking error');
  }
}

/**
 * POST /api/bookings
 * Creates a booking for a service category (and optional verified technician) with status history.
 */
async function createBooking(req, res) {
  let client;
  try {
    const {
      category_id,
      technician_id = null,
      issue_description,
      service_address,
      latitude = null,
      longitude = null,
    } = req.body || {};

    if (!isNonEmptyString(category_id)) {
      return res.status(400).json({ error: 'category_id is required' });
    }
    if (!isNonEmptyString(issue_description)) {
      return res.status(400).json({ error: 'issue_description is required' });
    }
    if (!isNonEmptyString(service_address)) {
      return res.status(400).json({ error: 'service_address is required' });
    }

    if (latitude !== null && latitude !== undefined) {
      if (typeof latitude !== 'number' || !Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
        return res.status(400).json({ error: 'latitude must be a valid number between -90 and 90' });
      }
    }
    if (longitude !== null && longitude !== undefined) {
      if (typeof longitude !== 'number' || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
        return res.status(400).json({ error: 'longitude must be a valid number between -180 and 180' });
      }
    }

    const catResult = await pool.query(
      'SELECT id FROM service_categories WHERE id = $1 AND is_active = true',
      [category_id.trim()]
    );
    if (catResult.rows.length === 0) {
      return res.status(404).json({ error: 'Active service category not found' });
    }

    let resolvedTechId = null;
    if (technician_id !== null && technician_id !== undefined && technician_id !== '') {
      if (typeof technician_id !== 'string') {
        return res.status(400).json({ error: 'technician_id must be a string' });
      }
      const techResult = await pool.query(
        "SELECT technician_id FROM technician_profiles WHERE technician_id = $1 AND verification_status = 'verified'",
        [technician_id.trim()]
      );
      if (techResult.rows.length === 0) {
        return res.status(404).json({ error: 'Verified technician not found' });
      }
      resolvedTechId = techResult.rows[0].technician_id;
    }

    const initialStatus = resolvedTechId ? 'assigned' : 'pending_dispatch';
    const bookingCode = generateBookingCode();

    client = await pool.connect();
    await client.query('BEGIN');

    const { rows } = await client.query(
      `INSERT INTO bookings (
         booking_code, customer_id, technician_id, category_id, status,
         issue_description, service_address, latitude, longitude, assigned_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CASE WHEN $3::uuid IS NOT NULL THEN NOW() ELSE NULL END)
       RETURNING *`,
      [
        bookingCode,
        req.user.user_id,
        resolvedTechId,
        category_id.trim(),
        initialStatus,
        issue_description.trim(),
        service_address.trim(),
        latitude ?? null,
        longitude ?? null,
      ]
    );

    const createdBooking = rows[0];

    await client.query(
      `INSERT INTO booking_status_history (booking_id, from_status, to_status, changed_by, notes)
       VALUES ($1, NULL, $2, $3, $4)`,
      [
        createdBooking.id,
        initialStatus,
        req.user.user_id,
        resolvedTechId ? 'Booking created with assigned technician' : 'Booking created pending dispatch',
      ]
    );

    await client.query('COMMIT');
    return res.status(201).json({ booking: createdBooking });
  } catch (err) {
    if (client) {
      try {
        await client.query('ROLLBACK');
      } catch (_) {
        // Ignore rollback failure
      }
    }
    return handlePgError(err, res, 'Create booking error');
  } finally {
    if (client) {
      client.release();
    }
  }
}

/**
 * PATCH /api/bookings/:id/status
 * Validates status transition, updates booking timestamps, and records status history.
 */
async function updateBookingStatus(req, res) {
  let client;
  try {
    const { status: nextStatus, notes = null, eta_minutes = null, technician_id = null } = req.body || {};

    if (!isNonEmptyString(nextStatus)) {
      return res.status(400).json({ error: 'status is required' });
    }
    const targetStatus = nextStatus.trim();

    if (eta_minutes !== null && eta_minutes !== undefined) {
      if (!Number.isInteger(eta_minutes) || eta_minutes < 0) {
        return res.status(400).json({ error: 'eta_minutes must be a non-negative integer' });
      }
    }

    const { rows: existingRows } = await pool.query(
      'SELECT * FROM bookings WHERE id = $1',
      [req.params.id]
    );
    if (existingRows.length === 0) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    const booking = existingRows[0];

    if (req.user.role === 'technician' && booking.technician_id !== req.user.user_id) {
      return res.status(403).json({ error: 'Forbidden: you are not assigned to this booking' });
    }

    const allowedNext = ALLOWED_STATUS_TRANSITIONS[booking.status] || [];
    if (!allowedNext.includes(targetStatus)) {
      return res.status(400).json({
        error: `Invalid status transition from ${booking.status} to ${targetStatus}`,
      });
    }

    let nextTechId = booking.technician_id;
    if (targetStatus === 'assigned' && isNonEmptyString(technician_id)) {
      nextTechId = technician_id.trim();
    }

    client = await pool.connect();
    await client.query('BEGIN');

    const { rows: updatedRows } = await client.query(
      `UPDATE bookings
       SET status = $1::varchar,
           technician_id = COALESCE($2, technician_id),
           eta_minutes = COALESCE($3, eta_minutes),
           assigned_at = CASE WHEN $1::varchar = 'assigned' AND assigned_at IS NULL THEN NOW() ELSE assigned_at END,
           started_at = CASE WHEN $1::varchar = 'in_progress' AND started_at IS NULL THEN NOW() ELSE started_at END,
           completed_at = CASE WHEN $1::varchar = 'completed' AND completed_at IS NULL THEN NOW() ELSE completed_at END
       WHERE id = $4 AND status = $5
       RETURNING *`,
      [targetStatus, nextTechId, eta_minutes ?? null, booking.id, booking.status]
    );

    if (updatedRows.length === 0) {
      const conflictErr = new Error('Booking status changed concurrently');
      conflictErr.statusCode = 409;
      throw conflictErr;
    }

    await client.query(
      `INSERT INTO booking_status_history (booking_id, from_status, to_status, changed_by, notes)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        booking.id,
        booking.status,
        targetStatus,
        req.user.user_id,
        isNonEmptyString(notes) ? notes.trim() : null,
      ]
    );

    await client.query('COMMIT');
    return res.status(200).json({ booking: updatedRows[0] });
  } catch (err) {
    if (client) {
      try {
        await client.query('ROLLBACK');
      } catch (_) {
        // Ignore rollback failure
      }
    }
    return handlePgError(err, res, 'Update booking status error');
  } finally {
    if (client) {
      client.release();
    }
  }
}

/**
 * POST /api/bookings/:id/dispute
 * Raises a dispute on a booking (customer or assigned technician), marks booking disputed.
 */
async function createDispute(req, res) {
  let client;
  try {
    const { reason } = req.body || {};
    if (!isNonEmptyString(reason)) {
      return res.status(400).json({ error: 'reason is required' });
    }

    const { rows: existingRows } = await pool.query(
      'SELECT * FROM bookings WHERE id = $1',
      [req.params.id]
    );
    if (existingRows.length === 0) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    const booking = existingRows[0];
    const isOwningCustomer =
      req.user.role === 'customer' && booking.customer_id === req.user.user_id;
    const isAssignedTech =
      req.user.role === 'technician' && booking.technician_id === req.user.user_id;

    if (!isOwningCustomer && !isAssignedTech) {
      return res.status(403).json({ error: 'Forbidden: you are not a participant on this booking' });
    }

    client = await pool.connect();
    await client.query('BEGIN');

    const { rows: disputeRows } = await client.query(
      `INSERT INTO disputes (booking_id, raised_by, reason, status)
       VALUES ($1, $2, $3, 'open')
       RETURNING *`,
      [booking.id, req.user.user_id, reason.trim()]
    );

    const { rows: updatedBookings } = await client.query(
      `UPDATE bookings
       SET status = 'disputed'
       WHERE id = $1
       RETURNING *`,
      [booking.id]
    );

    await client.query(
      `INSERT INTO booking_status_history (booking_id, from_status, to_status, changed_by, notes)
       VALUES ($1, $2, 'disputed', $3, $4)`,
      [booking.id, booking.status, req.user.user_id, reason.trim()]
    );

    await client.query('COMMIT');
    return res.status(201).json({
      dispute: disputeRows[0],
      booking: updatedBookings[0],
    });
  } catch (err) {
    if (client) {
      try {
        await client.query('ROLLBACK');
      } catch (_) {
        // Ignore rollback failure
      }
    }
    return handlePgError(err, res, 'Create dispute error');
  } finally {
    if (client) {
      client.release();
    }
  }
}

/**
 * POST /api/bookings/:id/pay
 * Processes sandbox payment for a completed booking, inserts invoice, and updates booking to paid.
 */
async function payForBooking(req, res) {
  let client;
  try {
    const { rows: existingRows } = await pool.query(
      `SELECT b.*, sc.base_price
       FROM bookings b
       JOIN service_categories sc ON sc.id = b.category_id
       WHERE b.id = $1`,
      [req.params.id]
    );
    if (existingRows.length === 0) {
      return res.status(404).json({ error: 'Booking not found' });
    }

    const booking = existingRows[0];
    if (booking.customer_id !== req.user.user_id) {
      return res.status(403).json({ error: 'Forbidden: you do not own this booking' });
    }

    if (booking.status !== 'completed') {
      return res.status(400).json({
        error: 'Booking must be in completed status before payment',
      });
    }

    const requestedLabor = req.body?.labor_fee;
    const laborFee =
      typeof requestedLabor === 'number' && Number.isFinite(requestedLabor) && requestedLabor >= 0
        ? roundCurrency(requestedLabor)
        : roundCurrency(booking.base_price || 0);

    const { rows: partsRows } = await pool.query(
      `SELECT COALESCE(SUM(pr.quantity * pi.unit_price), 0) AS parts_total
       FROM part_requisitions pr
       JOIN parts_inventory pi ON pi.id = pr.part_id
       WHERE pr.booking_id = $1 AND pr.status = 'consumed'`,
      [booking.id]
    );
    const partsTotal = roundCurrency(partsRows[0]?.parts_total || 0);
    const taxAmount = roundCurrency((laborFee + partsTotal) * 0.05);
    const totalAmount = roundCurrency(laborFee + partsTotal + taxAmount);

    const paymentMethod = isNonEmptyString(req.body?.payment_method)
      ? req.body.payment_method.trim()
      : 'stripe_sandbox';

    const payment = await createSandboxPaymentIntent({
      amount: totalAmount,
      bookingId: booking.id,
      paymentMethod,
    });

    client = await pool.connect();
    await client.query('BEGIN');

    const { rows: invoiceRows } = await client.query(
      `INSERT INTO invoices (
         booking_id, labor_fee, parts_total, tax_amount,
         total_amount, payment_method, payment_status, payment_reference, paid_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'paid', $7, NOW())
       RETURNING *`,
      [
        booking.id,
        laborFee,
        partsTotal,
        taxAmount,
        totalAmount,
        paymentMethod,
        payment.transaction_ref,
      ]
    );

    const { rows: bookingRows } = await client.query(
      `UPDATE bookings
       SET status = 'paid'
       WHERE id = $1 AND customer_id = $2 AND status = 'completed'
       RETURNING *`,
      [booking.id, req.user.user_id]
    );

    if (bookingRows.length === 0) {
      const conflictErr = new Error('Booking status changed concurrently');
      conflictErr.statusCode = 409;
      throw conflictErr;
    }

    await client.query(
      `INSERT INTO booking_status_history (booking_id, from_status, to_status, changed_by, notes)
       VALUES ($1, 'completed', 'paid', $2, 'Payment completed')`,
      [booking.id, req.user.user_id]
    );

    await client.query('COMMIT');

    return res.status(200).json({
      invoice: invoiceRows[0],
      booking: bookingRows[0],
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
    return handlePgError(err, res, 'Pay for booking error');
  } finally {
    if (client) {
      client.release();
    }
  }
}

/**
 * POST /api/bookings/:id/review
 * Submits a 1-5 star review for a paid booking and recalculates technician rating_avg & rating_count.
 */
async function submitReview(req, res) {
  try {
    const { rating, comment } = req.body || {};
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'rating must be an integer between 1 and 5' });
    }

    const { rows: existingRows } = await pool.query(
      'SELECT * FROM bookings WHERE id = $1',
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

    if (!booking.technician_id) {
      return res.status(400).json({ error: 'Booking has no assigned technician to review' });
    }

    const normalizedComment = isNonEmptyString(comment) ? comment.trim() : null;

    const { rows: reviewRows } = await pool.query(
      `INSERT INTO reviews (booking_id, customer_id, technician_id, rating, comment)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [booking.id, req.user.user_id, booking.technician_id, rating, normalizedComment]
    );

    await pool.query(
      `UPDATE technician_profiles
       SET rating_avg = COALESCE((
             SELECT ROUND(AVG(rating)::numeric, 2)
             FROM reviews
             WHERE technician_id = $1
           ), 0.00),
           rating_count = (
             SELECT COUNT(*)::int
             FROM reviews
             WHERE technician_id = $1
           )
       WHERE technician_id = $1`,
      [booking.technician_id]
    );

    return res.status(201).json({ review: reviewRows[0] });
  } catch (err) {
    if (err && err.code === '23505') {
      return res.status(409).json({ error: 'Review already submitted for this booking' });
    }
    return handlePgError(err, res, 'Submit review error');
  }
}

module.exports = {
  listBookings,
  getBookingById,
  createBooking,
  updateBookingStatus,
  createDispute,
  payForBooking,
  submitReview,
};
