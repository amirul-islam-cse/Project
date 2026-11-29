const request = require('supertest');
const jwt = require('jsonwebtoken');

jest.mock('../src/config/db', () => ({
  query: jest.fn(),
  connect: jest.fn(),
}));

jest.mock('../src/services/scheduleService', () => {
  const actual = jest.requireActual('../src/services/scheduleService');
  return {
    ...actual,
    isSlotAvailable: jest.fn(),
  };
});

const pool = require('../src/config/db');
const app = require('../src/app');
const { JWT_SECRET } = require('../src/config/env');
const { isSlotAvailable } = require('../src/services/scheduleService');

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '15m' });
}

describe('Admin Verification, Emergency Queue, Disputes & Analytics', () => {
  const adminToken = signToken({ user_id: 'admin-uuid-1', role: 'admin' });
  const customerToken = signToken({ user_id: 'cust-uuid-1', role: 'customer' });
  const techToken = signToken({ user_id: 'tech-uuid-1', role: 'technician' });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('RBAC & Authentication', () => {
    test('rejects unauthenticated requests with 401', async () => {
      const res = await request(app).get('/api/admin/technicians/pending');
      expect(res.statusCode).toBe(401);
    });

    test('rejects non-admin role (customer) calling /api/admin/* with 403 Forbidden', async () => {
      const res = await request(app)
        .get('/api/admin/technicians/pending')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(res.statusCode).toBe(403);
      expect(pool.query).not.toHaveBeenCalled();
    });

    test('rejects non-admin role (technician) calling /api/admin/analytics/revenue with 403 Forbidden', async () => {
      const res = await request(app)
        .get('/api/admin/analytics/revenue')
        .set('Authorization', `Bearer ${techToken}`);

      expect(res.statusCode).toBe(403);
      expect(pool.query).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/admin/technicians/pending', () => {
    test('lists unverified technicians joined with users (200)', async () => {
      const pendingRows = [
        {
          tech_id: 'tech-uuid-1',
          full_name: 'Karim Hasan',
          email: 'karim@example.com',
          phone: '01711111111',
          operating_area: 'Dhanmondi',
          skills: ['AC Repair'],
          nid_number: '1990123456789',
          document_url: 'https://example.com/nid.pdf',
          is_verified: false,
          created_at: '2026-11-29T10:00:00.000Z',
        },
      ];

      pool.query.mockResolvedValueOnce({ rows: pendingRows });

      const res = await request(app)
        .get('/api/admin/technicians/pending')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.technicians).toEqual(pendingRows);
      const [sql] = pool.query.mock.calls[0];
      expect(sql).toMatch(/is_verified\s*=\s*false/i);
      expect(sql).toMatch(/JOIN\s+users/i);
    });
  });

  describe('PATCH /api/admin/technicians/:id/verify', () => {
    test('approves technician verification (200)', async () => {
      const updatedProfile = {
        tech_id: 'tech-uuid-1',
        operating_area: 'Dhanmondi',
        is_verified: true,
      };
      pool.query.mockResolvedValueOnce({ rows: [updatedProfile] });

      const res = await request(app)
        .patch('/api/admin/technicians/tech-uuid-1/verify')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ is_verified: true });

      expect(res.statusCode).toBe(200);
      expect(res.body.technician).toEqual(updatedProfile);
      const [sql, params] = pool.query.mock.calls[0];
      expect(sql).toMatch(/UPDATE\s+technician_profiles/i);
      expect(params).toEqual([true, 'tech-uuid-1']);
    });

    test('returns 400 when is_verified is not a boolean', async () => {
      const res = await request(app)
        .patch('/api/admin/technicians/tech-uuid-1/verify')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ is_verified: 'yes' });

      expect(res.statusCode).toBe(400);
      expect(pool.query).not.toHaveBeenCalled();
    });

    test('returns 404 when technician is not found', async () => {
      pool.query.mockResolvedValueOnce({ rows: [] });

      const res = await request(app)
        .patch('/api/admin/technicians/non-existent/verify')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ is_verified: false });

      expect(res.statusCode).toBe(404);
    });
  });

  describe('GET /api/admin/emergency-queue', () => {
    test('lists admin_queue bookings ordered by created_at ASC with SLA info (200)', async () => {
      const oldCreatedAt = new Date(Date.now() - 20 * 60 * 1000).toISOString();
      const queueRows = [
        {
          booking_id: 'booking-uuid-1',
          customer_id: 'cust-uuid-1',
          tech_id: null,
          service_type: 'AC Repair',
          area: 'Dhanmondi',
          scheduled_slot: '2026-12-01T10:00:00.000Z',
          status: 'admin_queue',
          created_at: oldCreatedAt,
        },
      ];

      pool.query.mockResolvedValueOnce({ rows: queueRows });

      const res = await request(app)
        .get('/api/admin/emergency-queue')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.statusCode).toBe(200);
      expect(Array.isArray(res.body.bookings)).toBe(true);
      expect(res.body.bookings).toHaveLength(1);
      expect(res.body.bookings[0].booking_id).toBe('booking-uuid-1');
      expect(res.body.bookings[0].sla_minutes).toBe(15);
      expect(res.body.bookings[0].is_sla_breached).toBe(true);
      expect(res.body.bookings[0].sla_deadline).toBeDefined();

      const [sql] = pool.query.mock.calls[0];
      expect(sql).toMatch(/status\s*=\s*'admin_queue'/i);
      expect(sql).toMatch(/ORDER\s+BY\s+created_at\s+ASC/i);
    });
  });

  describe('POST /api/admin/reassign-booking', () => {
    const queueBooking = {
      booking_id: 'booking-uuid-1',
      customer_id: 'cust-uuid-1',
      tech_id: null,
      scheduled_slot: '2026-12-01T10:00:00.000Z',
      status: 'admin_queue',
    };

    test('assigns new technician atomically when slot is available (200)', async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [queueBooking] })
        .mockResolvedValueOnce({
          rows: [{ ...queueBooking, tech_id: 'tech-uuid-2', status: 'assigned' }],
        });
      isSlotAvailable.mockResolvedValueOnce(true);

      const res = await request(app)
        .post('/api/admin/reassign-booking')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ booking_id: 'booking-uuid-1', new_tech_id: 'tech-uuid-2' });

      expect(res.statusCode).toBe(200);
      expect(isSlotAvailable).toHaveBeenCalledWith('tech-uuid-2', queueBooking.scheduled_slot);
      expect(res.body.booking.tech_id).toBe('tech-uuid-2');
      expect(res.body.booking.status).toBe('assigned');

      const [updateSql, updateParams] = pool.query.mock.calls[1];
      expect(updateSql).toMatch(/AND\s+status\s*=\s*'admin_queue'/i);
      expect(updateParams).toEqual(['tech-uuid-2', 'booking-uuid-1']);
    });

    test('returns 409 Conflict when new technician slot is unavailable', async () => {
      pool.query.mockResolvedValueOnce({ rows: [queueBooking] });
      isSlotAvailable.mockResolvedValueOnce(false);

      const res = await request(app)
        .post('/api/admin/reassign-booking')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ booking_id: 'booking-uuid-1', new_tech_id: 'tech-uuid-2' });

      expect(res.statusCode).toBe(409);
      expect(pool.query).toHaveBeenCalledTimes(1);
    });

    test('returns 409 Conflict when atomic update affects 0 rows (concurrent change)', async () => {
      pool.query
        .mockResolvedValueOnce({ rows: [queueBooking] })
        .mockResolvedValueOnce({ rows: [] });
      isSlotAvailable.mockResolvedValueOnce(true);

      const res = await request(app)
        .post('/api/admin/reassign-booking')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ booking_id: 'booking-uuid-1', new_tech_id: 'tech-uuid-2' });

      expect(res.statusCode).toBe(409);
    });

    test('maps PostgreSQL 23505 unique violation to 409 Conflict', async () => {
      const uniqueErr = new Error('duplicate key value violates unique constraint');
      uniqueErr.code = '23505';

      pool.query
        .mockResolvedValueOnce({ rows: [queueBooking] })
        .mockRejectedValueOnce(uniqueErr);
      isSlotAvailable.mockResolvedValueOnce(true);

      const res = await request(app)
        .post('/api/admin/reassign-booking')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ booking_id: 'booking-uuid-1', new_tech_id: 'tech-uuid-2' });

      expect(res.statusCode).toBe(409);
    });

    test('returns 400 when required fields are missing', async () => {
      const res = await request(app)
        .post('/api/admin/reassign-booking')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({});

      expect(res.statusCode).toBe(400);
    });
  });

  describe('GET /api/admin/disputes', () => {
    test('lists disputed bookings (200)', async () => {
      const disputedRows = [
        {
          booking_id: 'booking-uuid-9',
          status: 'disputed',
          otp_attempts: 3,
        },
      ];
      pool.query.mockResolvedValueOnce({ rows: disputedRows });

      const res = await request(app)
        .get('/api/admin/disputes')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.bookings).toEqual(disputedRows);
      const [sql] = pool.query.mock.calls[0];
      expect(sql).toMatch(/status\s*=\s*'disputed'/i);
    });
  });

  describe('GET /api/admin/analytics/revenue', () => {
    test('returns total bookings, paid bookings, revenue, commission, active technicians, and queue count (200)', async () => {
      pool.query
        .mockResolvedValueOnce({
          rows: [{ total_bookings: '25', paid_bookings: '18', emergency_queue_count: '2' }],
        })
        .mockResolvedValueOnce({
          rows: [{ total_revenue: '45000.00', total_commission: '6750.00' }],
        })
        .mockResolvedValueOnce({
          rows: [{ active_technicians: '12' }],
        });

      const res = await request(app)
        .get('/api/admin/analytics/revenue')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({
        total_bookings: 25,
        paid_bookings: 18,
        total_revenue: 45000,
        total_commission: 6750,
        active_technicians: 12,
        emergency_queue_count: 2,
      });
    });
  });
});
