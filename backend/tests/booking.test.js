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

describe('Customer Discovery, Direct Booking & Emergency Reassignment', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/technicians', () => {
    test('returns verified active technicians filtered by area and service', async () => {
      const mockTechs = [
        {
          tech_id: 'tech-uuid-1',
          full_name: 'Karim Hasan',
          operating_area: 'Dhanmondi',
          skills: ['AC Repair', 'Refrigerator'],
          is_verified: true,
          rating_avg: '4.85',
          working_hours: { days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'], start: '10:00', end: '18:00' },
          emergency_leave: { active: false, start: null, end: null, reason: null },
        },
      ];

      pool.query.mockResolvedValueOnce({ rows: mockTechs });

      const res = await request(app).get('/api/technicians?area=Dhanmondi&service=AC%20Repair');

      expect(res.statusCode).toBe(200);
      expect(res.body.technicians).toEqual(mockTechs);
      expect(pool.query).toHaveBeenCalledTimes(1);

      const [sql, params] = pool.query.mock.calls[0];
      expect(sql).toMatch(/tp\.is_verified\s*=\s*true/i);
      expect(sql).toMatch(/u\.is_active\s*=\s*true/i);
      expect(params).toContain('Dhanmondi');
      expect(params).toContain(JSON.stringify(['AC Repair']));
    });

    test('returns all verified active technicians when no filters provided', async () => {
      pool.query.mockResolvedValueOnce({ rows: [] });

      const res = await request(app).get('/api/technicians');

      expect(res.statusCode).toBe(200);
      expect(res.body.technicians).toEqual([]);
      const [sql, params] = pool.query.mock.calls[0];
      expect(sql).toMatch(/tp\.is_verified\s*=\s*true/i);
      expect(params).toEqual([]);
    });
  });

  describe('POST /api/bookings', () => {
    const validPayload = {
      tech_id: 'tech-uuid-1',
      service_type: 'AC Repair',
      issue_description: 'AC not cooling properly',
      area: 'Dhanmondi',
      street_address: 'House 12, Road 5',
      landmark: 'Near LabAid Hospital',
      scheduled_slot: '2026-12-01T10:00:00.000Z',
    };

    test('creates booking with 4-digit completion_otp and status assigned (201)', async () => {
      const customerToken = signToken({ user_id: 'cust-uuid-1', role: 'customer' });
      isSlotAvailable.mockResolvedValueOnce(true);

      pool.query.mockImplementationOnce(async (_sql, params) => ({
        rows: [
          {
            booking_id: 'booking-uuid-1',
            customer_id: params[0],
            tech_id: params[1],
            service_type: params[2],
            issue_description: params[3],
            area: params[4],
            street_address: params[5],
            landmark: params[6],
            scheduled_slot: params[7],
            status: 'assigned',
            completion_otp: params[8],
          },
        ],
      }));

      const res = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${customerToken}`)
        .send(validPayload);

      expect(res.statusCode).toBe(201);
      expect(isSlotAvailable).toHaveBeenCalledWith('tech-uuid-1', validPayload.scheduled_slot);
      expect(res.body.booking).toBeDefined();
      expect(res.body.booking.status).toBe('assigned');
      expect(res.body.booking.customer_id).toBe('cust-uuid-1');
      expect(res.body.booking.completion_otp).toMatch(/^\d{4}$/);
      expect(Number(res.body.booking.completion_otp)).toBeGreaterThanOrEqual(1000);
      expect(Number(res.body.booking.completion_otp)).toBeLessThanOrEqual(9999);
    });

    test('returns 409 Conflict when isSlotAvailable returns false', async () => {
      const customerToken = signToken({ user_id: 'cust-uuid-1', role: 'customer' });
      isSlotAvailable.mockResolvedValueOnce(false);

      const res = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${customerToken}`)
        .send(validPayload);

      expect(res.statusCode).toBe(409);
      expect(pool.query).not.toHaveBeenCalled();
    });

    test('returns 409 Conflict when database raises 23505 unique violation', async () => {
      const customerToken = signToken({ user_id: 'cust-uuid-1', role: 'customer' });
      isSlotAvailable.mockResolvedValueOnce(true);
      const pgErr = new Error('duplicate key value violates unique constraint');
      pgErr.code = '23505';
      pool.query.mockRejectedValueOnce(pgErr);

      const res = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${customerToken}`)
        .send(validPayload);

      expect(res.statusCode).toBe(409);
      expect(res.body.error).toBe('Slot is not available');
    });

    test('returns 400 when required fields are missing', async () => {
      const customerToken = signToken({ user_id: 'cust-uuid-1', role: 'customer' });

      const res = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ tech_id: 'tech-uuid-1' });

      expect(res.statusCode).toBe(400);
      expect(isSlotAvailable).not.toHaveBeenCalled();
    });

    test('rejects technician role with 403 Forbidden', async () => {
      const techToken = signToken({ user_id: 'tech-uuid-1', role: 'technician' });

      const res = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${techToken}`)
        .send(validPayload);

      expect(res.statusCode).toBe(403);
    });

    test('rejects unauthenticated request with 401', async () => {
      const res = await request(app)
        .post('/api/bookings')
        .send(validPayload);

      expect(res.statusCode).toBe(401);
    });
  });

  describe('GET /api/bookings & GET /api/bookings/:id', () => {
    const sampleBooking = {
      booking_id: 'booking-uuid-1',
      customer_id: 'cust-uuid-1',
      tech_id: 'tech-uuid-1',
      service_type: 'AC Repair',
      issue_description: 'AC not cooling',
      area: 'Dhanmondi',
      street_address: 'House 12, Road 5',
      landmark: 'Near LabAid',
      scheduled_slot: '2026-12-01T10:00:00.000Z',
      status: 'assigned',
      completion_otp: '4829',
    };

    test('GET /api/bookings returns customer bookings with completion_otp', async () => {
      const customerToken = signToken({ user_id: 'cust-uuid-1', role: 'customer' });
      pool.query.mockResolvedValueOnce({ rows: [{ ...sampleBooking }] });

      const res = await request(app)
        .get('/api/bookings')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.bookings).toHaveLength(1);
      expect(res.body.bookings[0].completion_otp).toBe('4829');
    });

    test('GET /api/bookings hides completion_otp from technician', async () => {
      const techToken = signToken({ user_id: 'tech-uuid-1', role: 'technician' });
      pool.query.mockResolvedValueOnce({ rows: [{ ...sampleBooking }] });

      const res = await request(app)
        .get('/api/bookings')
        .set('Authorization', `Bearer ${techToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.bookings).toHaveLength(1);
      expect(res.body.bookings[0].completion_otp).toBeUndefined();
    });

    test('GET /api/bookings/:id shows completion_otp to owning customer', async () => {
      const customerToken = signToken({ user_id: 'cust-uuid-1', role: 'customer' });
      pool.query.mockResolvedValueOnce({ rows: [{ ...sampleBooking }] });

      const res = await request(app)
        .get('/api/bookings/booking-uuid-1')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.booking.completion_otp).toBe('4829');
    });

    test('GET /api/bookings/:id hides completion_otp from technician caller', async () => {
      const techToken = signToken({ user_id: 'tech-uuid-1', role: 'technician' });
      pool.query.mockResolvedValueOnce({ rows: [{ ...sampleBooking }] });

      const res = await request(app)
        .get('/api/bookings/booking-uuid-1')
        .set('Authorization', `Bearer ${techToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.booking.booking_id).toBe('booking-uuid-1');
      expect(res.body.booking.completion_otp).toBeUndefined();
    });

    test('GET /api/bookings/:id returns 403 for unrelated user', async () => {
      const otherToken = signToken({ user_id: 'cust-uuid-999', role: 'customer' });
      pool.query.mockResolvedValueOnce({ rows: [{ ...sampleBooking }] });

      const res = await request(app)
        .get('/api/bookings/booking-uuid-1')
        .set('Authorization', `Bearer ${otherToken}`);

      expect(res.statusCode).toBe(403);
    });

    test('GET /api/bookings/:id returns 404 when booking not found', async () => {
      const customerToken = signToken({ user_id: 'cust-uuid-1', role: 'customer' });
      pool.query.mockResolvedValueOnce({ rows: [] });

      const res = await request(app)
        .get('/api/bookings/missing-id')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(res.statusCode).toBe(404);
    });
  });

  describe('PATCH /api/bookings/:id/reassign', () => {
    const emergencyBooking = {
      booking_id: 'booking-uuid-1',
      customer_id: 'cust-uuid-1',
      tech_id: 'tech-uuid-1',
      scheduled_slot: '2026-12-01T10:00:00.000Z',
      status: 'emergency_reschedule',
      completion_otp: '4829',
    };

    test('lets customer pick a new available technician and sets status to assigned', async () => {
      const customerToken = signToken({ user_id: 'cust-uuid-1', role: 'customer' });
      pool.query.mockResolvedValueOnce({ rows: [{ ...emergencyBooking }] });
      isSlotAvailable.mockResolvedValueOnce(true);
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            ...emergencyBooking,
            tech_id: 'tech-uuid-2',
            status: 'assigned',
          },
        ],
      });

      const res = await request(app)
        .patch('/api/bookings/booking-uuid-1/reassign')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ new_tech_id: 'tech-uuid-2' });

      expect(res.statusCode).toBe(200);
      expect(isSlotAvailable).toHaveBeenCalledWith('tech-uuid-2', emergencyBooking.scheduled_slot);
      expect(res.body.booking.tech_id).toBe('tech-uuid-2');
      expect(res.body.booking.status).toBe('assigned');
    });

    test('returns 409 when new_tech_id is unavailable for the slot', async () => {
      const customerToken = signToken({ user_id: 'cust-uuid-1', role: 'customer' });
      pool.query.mockResolvedValueOnce({ rows: [{ ...emergencyBooking }] });
      isSlotAvailable.mockResolvedValueOnce(false);

      const res = await request(app)
        .patch('/api/bookings/booking-uuid-1/reassign')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ new_tech_id: 'tech-uuid-2' });

      expect(res.statusCode).toBe(409);
      expect(pool.query).toHaveBeenCalledTimes(1);
    });

    test('lets customer send booking to admin_queue with tech_id = null', async () => {
      const customerToken = signToken({ user_id: 'cust-uuid-1', role: 'customer' });
      pool.query.mockResolvedValueOnce({ rows: [{ ...emergencyBooking }] });
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            ...emergencyBooking,
            tech_id: null,
            status: 'admin_queue',
          },
        ],
      });

      const res = await request(app)
        .patch('/api/bookings/booking-uuid-1/reassign')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ mode: 'admin_queue' });

      expect(res.statusCode).toBe(200);
      expect(isSlotAvailable).not.toHaveBeenCalled();
      expect(res.body.booking.status).toBe('admin_queue');
      expect(res.body.booking.tech_id).toBeNull();
    });

    test('returns 400 when booking is not in emergency_reschedule status', async () => {
      const customerToken = signToken({ user_id: 'cust-uuid-1', role: 'customer' });
      pool.query.mockResolvedValueOnce({
        rows: [{ ...emergencyBooking, status: 'assigned' }],
      });

      const res = await request(app)
        .patch('/api/bookings/booking-uuid-1/reassign')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ mode: 'admin_queue' });

      expect(res.statusCode).toBe(400);
    });

    test('returns 403 when customer does not own the booking', async () => {
      const otherCustomerToken = signToken({ user_id: 'cust-uuid-999', role: 'customer' });
      pool.query.mockResolvedValueOnce({ rows: [{ ...emergencyBooking }] });

      const res = await request(app)
        .patch('/api/bookings/booking-uuid-1/reassign')
        .set('Authorization', `Bearer ${otherCustomerToken}`)
        .send({ mode: 'admin_queue' });

      expect(res.statusCode).toBe(403);
    });

    test('returns 409 Conflict when concurrent status change causes 0-row update', async () => {
      const customerToken = signToken({ user_id: 'cust-uuid-1', role: 'customer' });
      pool.query.mockResolvedValueOnce({ rows: [{ ...emergencyBooking }] });
      isSlotAvailable.mockResolvedValueOnce(true);
      pool.query.mockResolvedValueOnce({ rows: [] });

      const res = await request(app)
        .patch('/api/bookings/booking-uuid-1/reassign')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ new_tech_id: 'tech-uuid-2' });

      expect(res.statusCode).toBe(409);
      expect(res.body.error).toBe('Booking status changed concurrently');
    });
  });
});
