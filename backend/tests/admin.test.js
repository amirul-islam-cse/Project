const request = require('supertest');
const jwt = require('jsonwebtoken');

jest.mock('../src/config/db', () => ({
  query: jest.fn(),
  connect: jest.fn(),
}));

const pool = require('../src/config/db');
const app = require('../src/app');
const { JWT_SECRET } = require('../src/config/env');

function makeToken(user_id, role) {
  return jwt.sign({ user_id, role }, JWT_SECRET, { expiresIn: '1h' });
}

describe('Admin API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/admin/technicians/pending', () => {
    test('lists technicians with verification_status = pending (200)', async () => {
      const token = makeToken('admin-1', 'admin');
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            technician_id: 'tech-pending-1',
            full_name: 'Pending Tech',
            email: 'pending@fixitnow.bd',
            verification_status: 'pending',
          },
        ],
      });

      const res = await request(app)
        .get('/api/admin/technicians/pending')
        .set('Authorization', `Bearer ${token}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.technicians).toHaveLength(1);
      expect(pool.query.mock.calls[0][0]).toContain("tp.verification_status = 'pending'");
    });

    test('forbids non-admin role with 403', async () => {
      const token = makeToken('cust-1', 'customer');
      const res = await request(app)
        .get('/api/admin/technicians/pending')
        .set('Authorization', `Bearer ${token}`);

      expect(res.statusCode).toBe(403);
    });
  });

  describe('PATCH /api/admin/technicians/:id/verify', () => {
    test('verifies a technician with verification_status = verified (200)', async () => {
      const token = makeToken('admin-1', 'admin');
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            technician_id: 'tech-pending-1',
            verification_status: 'verified',
            verified_by: 'admin-1',
          },
        ],
      });

      const res = await request(app)
        .patch('/api/admin/technicians/tech-pending-1/verify')
        .set('Authorization', `Bearer ${token}`)
        .send({ verification_status: 'verified' });

      expect(res.statusCode).toBe(200);
      expect(res.body.technician.verification_status).toBe('verified');
      expect(pool.query.mock.calls[0][1]).toEqual(['verified', 'admin-1', 'tech-pending-1']);
    });

    test('rejects invalid verification_status with 400', async () => {
      const token = makeToken('admin-1', 'admin');
      const res = await request(app)
        .patch('/api/admin/technicians/tech-pending-1/verify')
        .set('Authorization', `Bearer ${token}`)
        .send({ verification_status: 'approved' });

      expect(res.statusCode).toBe(400);
    });
  });

  describe('GET /api/admin/disputes & PATCH /api/admin/disputes/:id/resolve', () => {
    test('lists disputes joined with bookings and users (200)', async () => {
      const token = makeToken('admin-1', 'admin');
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'disp-1',
            booking_id: 'booking-1',
            booking_code: 'FX-1234',
            raised_by_name: 'Nusrat Jahan',
            status: 'open',
          },
        ],
      });

      const res = await request(app)
        .get('/api/admin/disputes')
        .set('Authorization', `Bearer ${token}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.disputes).toHaveLength(1);
    });

    test('resolves a dispute (200)', async () => {
      const token = makeToken('admin-1', 'admin');
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'disp-1',
            status: 'resolved',
            resolution_notes: 'Refunded labor fee',
            resolved_by: 'admin-1',
          },
        ],
      });

      const res = await request(app)
        .patch('/api/admin/disputes/disp-1/resolve')
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'resolved', resolution_notes: 'Refunded labor fee' });

      expect(res.statusCode).toBe(200);
      expect(res.body.dispute.status).toBe('resolved');
    });
  });

  describe('GET /api/admin/analytics/revenue', () => {
    test('returns aggregated booking, invoice, technician, and dispute metrics (200)', async () => {
      const token = makeToken('admin-1', 'admin');
      pool.query
        .mockResolvedValueOnce({
          rows: [
            {
              total_bookings: 10,
              paid_bookings: 6,
              completed_bookings: 2,
              pending_dispatch_count: 1,
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [
            {
              total_revenue: '25000.00',
              total_labor: '6000.00',
              total_parts: '17809.52',
              total_tax: '1190.48',
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [{ active_technicians: 4 }] })
        .mockResolvedValueOnce({ rows: [{ open_disputes: 1 }] });

      const res = await request(app)
        .get('/api/admin/analytics/revenue')
        .set('Authorization', `Bearer ${token}`);

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({
        total_bookings: 10,
        paid_bookings: 6,
        completed_bookings: 2,
        pending_dispatch_count: 1,
        total_revenue: 25000,
        total_labor: 6000,
        total_parts: 17809.52,
        total_tax: 1190.48,
        active_technicians: 4,
        open_disputes: 1,
      });
    });
  });
});
