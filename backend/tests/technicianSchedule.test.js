const request = require('supertest');
const jwt = require('jsonwebtoken');

jest.mock('../src/config/db', () => ({
  query: jest.fn(),
  connect: jest.fn(),
}));

const pool = require('../src/config/db');
const app = require('../src/app');
const { JWT_SECRET } = require('../src/config/env');
const { isSlotAvailable } = require('../src/services/scheduleService');

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '15m' });
}

describe('Technician Schedule, Fixed Slots & Emergency Leave', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/technicians/schedule', () => {
    test('updates working_hours (200) for technician role', async () => {
      const techToken = signToken({ user_id: 'tech-uuid-1', role: 'technician' });
      const workingHours = {
        days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'],
        start: '09:00',
        end: '17:00',
      };

      pool.query.mockResolvedValueOnce({
        rows: [
          {
            tech_id: 'tech-uuid-1',
            working_hours: workingHours,
          },
        ],
      });

      const res = await request(app)
        .post('/api/technicians/schedule')
        .set('Authorization', `Bearer ${techToken}`)
        .send(workingHours);

      expect(res.statusCode).toBe(200);
      expect(res.body.working_hours).toEqual(workingHours);
      expect(pool.query).toHaveBeenCalledTimes(1);
      const [sql, params] = pool.query.mock.calls[0];
      expect(sql).toMatch(/UPDATE technician_profiles/i);
      expect(params[1]).toBe('tech-uuid-1');
    });

    test('rejects customer role with 403 Forbidden', async () => {
      const customerToken = signToken({ user_id: 'cust-uuid-1', role: 'customer' });

      const res = await request(app)
        .post('/api/technicians/schedule')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          days: ['Mon', 'Tue'],
          start: '10:00',
          end: '18:00',
        });

      expect(res.statusCode).toBe(403);
      expect(pool.query).not.toHaveBeenCalled();
    });

    test('rejects unauthenticated request with 401', async () => {
      const res = await request(app)
        .post('/api/technicians/schedule')
        .send({
          days: ['Mon', 'Tue'],
          start: '10:00',
          end: '18:00',
        });

      expect(res.statusCode).toBe(401);
    });

    test('rejects invalid working_hours payload with 400', async () => {
      const techToken = signToken({ user_id: 'tech-uuid-1', role: 'technician' });

      const res = await request(app)
        .post('/api/technicians/schedule')
        .set('Authorization', `Bearer ${techToken}`)
        .send({
          days: [],
          start: '18:00',
          end: '10:00',
        });

      expect(res.statusCode).toBe(400);
      expect(pool.query).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/technicians/emergency-leave', () => {
    test('sets emergency_leave window and transitions overlapping assigned bookings without late_leave_count when > 2h away', async () => {
      const techToken = signToken({ user_id: 'tech-uuid-1', role: 'technician' });
      const mockClient = {
        query: jest.fn(),
        release: jest.fn(),
      };
      pool.connect.mockResolvedValueOnce(mockClient);

      const farSlot = new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString();
      const start = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
      const end = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rows: [
            {
              tech_id: 'tech-uuid-1',
              emergency_leave: { active: true, start, end, reason: 'Family emergency' },
              late_leave_count: 0,
            },
          ],
        }) // UPDATE technician_profiles SET emergency_leave
        .mockResolvedValueOnce({
          rows: [{ booking_id: 'booking-uuid-1', scheduled_slot: farSlot }],
        }) // UPDATE bookings SET status = 'emergency_reschedule'
        .mockResolvedValueOnce({}); // COMMIT

      const res = await request(app)
        .post('/api/technicians/emergency-leave')
        .set('Authorization', `Bearer ${techToken}`)
        .send({
          active: true,
          start,
          end,
          reason: 'Family emergency',
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.emergency_leave.active).toBe(true);
      expect(res.body.affected_bookings_count).toBe(1);
      expect(res.body.late_leave_incremented).toBe(false);
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
      expect(mockClient.release).toHaveBeenCalledTimes(1);
    });

    test('increments late_leave_count when leaving within 2 hours of an overlapping booking slot', async () => {
      const techToken = signToken({ user_id: 'tech-uuid-1', role: 'technician' });
      const mockClient = {
        query: jest.fn(),
        release: jest.fn(),
      };
      pool.connect.mockResolvedValueOnce(mockClient);

      const soonSlot = new Date(Date.now() + 45 * 60 * 1000).toISOString();
      const start = new Date(Date.now()).toISOString();
      const end = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rows: [
            {
              tech_id: 'tech-uuid-1',
              emergency_leave: { active: true, start, end, reason: 'Medical' },
              late_leave_count: 0,
            },
          ],
        }) // UPDATE technician_profiles SET emergency_leave
        .mockResolvedValueOnce({
          rows: [{ booking_id: 'booking-uuid-2', scheduled_slot: soonSlot }],
        }) // UPDATE bookings SET status = 'emergency_reschedule'
        .mockResolvedValueOnce({
          rows: [{ late_leave_count: 1 }],
        }) // UPDATE technician_profiles SET late_leave_count = late_leave_count + 1
        .mockResolvedValueOnce({}); // COMMIT

      const res = await request(app)
        .post('/api/technicians/emergency-leave')
        .set('Authorization', `Bearer ${techToken}`)
        .send({
          active: true,
          start,
          end,
          reason: 'Medical',
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.affected_bookings_count).toBe(1);
      expect(res.body.late_leave_incremented).toBe(true);
      expect(res.body.late_leave_count).toBe(1);
      expect(mockClient.query).toHaveBeenCalledTimes(5);
      expect(mockClient.release).toHaveBeenCalledTimes(1);
    });

    test('rejects customer role with 403 Forbidden', async () => {
      const customerToken = signToken({ user_id: 'cust-uuid-1', role: 'customer' });

      const res = await request(app)
        .post('/api/technicians/emergency-leave')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          active: true,
          start: '2026-12-01T10:00:00Z',
          end: '2026-12-01T14:00:00Z',
          reason: 'Sick',
        });

      expect(res.statusCode).toBe(403);
      expect(pool.connect).not.toHaveBeenCalled();
    });
  });

  describe('isSlotAvailable(techId, scheduledSlot)', () => {
    const workingHours = {
      days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'],
      start: '10:00',
      end: '18:00',
    };

    test('returns false during active emergency_leave window', async () => {
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            is_verified: true,
            working_hours: workingHours,
            emergency_leave: {
              active: true,
              start: '2026-12-01T10:00:00Z',
              end: '2026-12-01T16:00:00Z',
              reason: 'Emergency',
            },
          },
        ],
      });

      // 2026-12-01 is a Tuesday (Tue), 12:00 UTC is within working hours but in emergency_leave
      const available = await isSlotAvailable('tech-uuid-1', '2026-12-01T12:00:00Z');
      expect(available).toBe(false);
    });

    test('returns false when outside working_hours', async () => {
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            is_verified: true,
            working_hours: workingHours,
            emergency_leave: { active: false, start: null, end: null, reason: null },
          },
        ],
      });

      // 2026-12-04 is a Friday (Fri), which is not in working_hours.days
      const available = await isSlotAvailable('tech-uuid-1', '2026-12-04T12:00:00Z');
      expect(available).toBe(false);
    });

    test('returns false when an existing non-cancelled/non-rescheduled booking exists at scheduledSlot', async () => {
      pool.query
        .mockResolvedValueOnce({
          rows: [
            {
              is_verified: true,
              working_hours: workingHours,
              emergency_leave: { active: false, start: null, end: null, reason: null },
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [{ booking_id: 'existing-booking-1' }],
        });

      const available = await isSlotAvailable('tech-uuid-1', '2026-12-01T12:00:00Z');
      expect(available).toBe(false);
    });

    test('returns true when technician is verified, within working_hours, not on leave, and slot is free', async () => {
      pool.query
        .mockResolvedValueOnce({
          rows: [
            {
              is_verified: true,
              working_hours: workingHours,
              emergency_leave: { active: false, start: null, end: null, reason: null },
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [],
        });

      const available = await isSlotAvailable('tech-uuid-1', '2026-12-01T12:00:00Z');
      expect(available).toBe(true);
    });
  });
});
