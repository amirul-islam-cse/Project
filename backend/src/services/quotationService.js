const pool = require('../config/db');

const VALID_QUOTE_SOURCE_STATUSES = ['assigned', 'en_route', 'diagnosing', 'quote_sent'];

const TECH_STATUS_TRANSITIONS = {
  assigned: ['en_route'],
  en_route: ['diagnosing'],
  quote_approved: ['parts_pickup'],
};

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function roundCurrency(value) {
  return Math.round(Number(value) * 100) / 100;
}

function parseNonNegativeFee(value, fieldName) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw createHttpError(400, `${fieldName} must be a non-negative number`);
  }
  return roundCurrency(value);
}

/**
 * Resolves an array of requested part items against active inventory records.
 */
async function resolveInventoryParts(rawParts) {
  if (!Array.isArray(rawParts)) {
    throw createHttpError(400, 'parts must be an array');
  }

  if (rawParts.length === 0) {
    return { parts: [], partsTotal: 0 };
  }

  const partIds = rawParts.map((item) => {
    if (!item || typeof item.part_id !== 'string' || !item.part_id.trim()) {
      throw createHttpError(400, 'Each part must include a valid part_id');
    }
    return item.part_id.trim();
  });

  const uniqueIds = [...new Set(partIds)];
  const { rows } = await pool.query(
    `SELECT part_id, part_name, brand, unit_price_standard
     FROM inventory
     WHERE part_id = ANY($1) AND is_active = true`,
    [uniqueIds]
  );

  const inventoryMap = new Map(rows.map((row) => [row.part_id, row]));

  const resolvedParts = rawParts.map((item) => {
    const partId = item.part_id.trim();
    const inv = inventoryMap.get(partId);
    if (!inv) {
      throw createHttpError(400, `Unknown or inactive part_id: ${partId}`);
    }
    return {
      part_id: inv.part_id,
      part_name: inv.part_name,
      brand: inv.brand,
      unit_price_standard: roundCurrency(inv.unit_price_standard),
      pickup_status: typeof item.pickup_status === 'string' && item.pickup_status.trim()
        ? item.pickup_status.trim()
        : 'pending',
    };
  });

  const partsTotal = roundCurrency(
    resolvedParts.reduce((sum, part) => sum + part.unit_price_standard, 0)
  );

  return { parts: resolvedParts, partsTotal };
}

function buildQuotation({ serviceFee, procurementFee, parts, partsTotal, approved }) {
  return {
    service_fee: serviceFee,
    procurement_fee: procurementFee,
    parts_total: partsTotal,
    total_amount: roundCurrency(serviceFee + procurementFee + partsTotal),
    approved,
    parts,
  };
}

async function fetchBookingOrThrow(bookingId) {
  const { rows } = await pool.query(
    'SELECT * FROM bookings WHERE booking_id = $1',
    [bookingId]
  );
  if (rows.length === 0) {
    throw createHttpError(404, 'Booking not found');
  }
  return rows[0];
}

/**
 * Submits or resends an itemized quotation for an assigned booking.
 */
async function submitQuotation({ bookingId, techId, serviceFee, procurementFee, parts }) {
  const validatedServiceFee = parseNonNegativeFee(serviceFee, 'service_fee');
  const validatedProcurementFee =
    procurementFee === undefined ? 0 : parseNonNegativeFee(procurementFee, 'procurement_fee');

  if (parts !== undefined && !Array.isArray(parts)) {
    throw createHttpError(400, 'parts must be an array');
  }

  const booking = await fetchBookingOrThrow(bookingId);
  if (booking.tech_id !== techId) {
    throw createHttpError(403, 'Forbidden: you are not assigned to this booking');
  }

  if (!VALID_QUOTE_SOURCE_STATUSES.includes(booking.status)) {
    throw createHttpError(400, `Cannot submit quotation when booking is in ${booking.status} status`);
  }

  const { parts: resolvedParts, partsTotal } = await resolveInventoryParts(parts || []);
  const quotation = buildQuotation({
    serviceFee: validatedServiceFee,
    procurementFee: validatedProcurementFee,
    parts: resolvedParts,
    partsTotal,
    approved: false,
  });

  const { rows } = await pool.query(
    `UPDATE bookings
     SET quotation = $1::jsonb,
         quote_expires_at = NOW() + INTERVAL '10 minutes',
         status = 'quote_sent'
     WHERE booking_id = $2
       AND tech_id = $3
       AND status = ANY($4::booking_status[])
     RETURNING *`,
    [JSON.stringify(quotation), bookingId, techId, VALID_QUOTE_SOURCE_STATUSES]
  );

  if (rows.length === 0) {
    throw createHttpError(409, 'Booking status changed concurrently');
  }

  return rows[0];
}

/**
 * Lets the owning customer swap or remove parts on a pending quotation before it expires.
 */
async function customizeQuotation({ bookingId, customerId, parts, approve }) {
  if (parts !== undefined && !Array.isArray(parts)) {
    throw createHttpError(400, 'parts must be an array');
  }

  const booking = await fetchBookingOrThrow(bookingId);
  if (booking.customer_id !== customerId) {
    throw createHttpError(403, 'Forbidden: you do not own this booking');
  }

  if (booking.status !== 'quote_sent') {
    throw createHttpError(400, 'Booking does not have a pending quotation');
  }

  if (!booking.quote_expires_at || new Date() > new Date(booking.quote_expires_at)) {
    throw createHttpError(400, 'Quotation expired');
  }

  const existingQuote = booking.quotation || {};
  const serviceFee = roundCurrency(existingQuote.service_fee || 0);
  const existingProcurementFee = roundCurrency(existingQuote.procurement_fee || 0);
  const requestedParts = parts !== undefined ? parts : existingQuote.parts || [];

  const { parts: resolvedParts, partsTotal } = await resolveInventoryParts(requestedParts);
  const procurementFee = resolvedParts.length === 0 ? 0 : existingProcurementFee;
  const isApproved = approve !== false;
  const nextStatus = isApproved ? 'quote_approved' : 'quote_sent';

  const quotation = buildQuotation({
    serviceFee,
    procurementFee,
    parts: resolvedParts,
    partsTotal,
    approved: isApproved,
  });

  const { rows } = await pool.query(
    `UPDATE bookings
     SET quotation = $1::jsonb,
         status = $2
     WHERE booking_id = $3
       AND customer_id = $4
       AND status = 'quote_sent'
       AND quote_expires_at >= NOW()
     RETURNING *`,
    [JSON.stringify(quotation), nextStatus, bookingId, customerId]
  );

  if (rows.length === 0) {
    throw createHttpError(409, 'Quotation expired or booking status changed concurrently');
  }

  return rows[0];
}

/**
 * Advances a booking through valid technician operational statuses.
 */
async function advanceTechnicianStatus({ bookingId, techId, nextStatus }) {
  if (typeof nextStatus !== 'string' || !nextStatus.trim()) {
    throw createHttpError(400, 'status is required');
  }

  const targetStatus = nextStatus.trim();
  const booking = await fetchBookingOrThrow(bookingId);

  if (booking.tech_id !== techId) {
    throw createHttpError(403, 'Forbidden: you are not assigned to this booking');
  }

  const allowedNext = TECH_STATUS_TRANSITIONS[booking.status] || [];
  if (!allowedNext.includes(targetStatus)) {
    throw createHttpError(
      400,
      `Invalid status transition from ${booking.status} to ${targetStatus}`
    );
  }

  const { rows } = await pool.query(
    `UPDATE bookings
     SET status = $1
     WHERE booking_id = $2
       AND tech_id = $3
       AND status = $4
     RETURNING *`,
    [targetStatus, bookingId, techId, booking.status]
  );

  if (rows.length === 0) {
    throw createHttpError(409, 'Booking status changed concurrently');
  }

  return rows[0];
}

module.exports = {
  submitQuotation,
  customizeQuotation,
  advanceTechnicianStatus,
};
