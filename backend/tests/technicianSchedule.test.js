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

describe('Technicians & Service Categories API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/technicians', () => {
    test('rejects unauthenticated callers with 401', async () => {
      const res = await request(app).get('/api/technicians');
      expect(res.statusCode).toBe(401);
    });

    test('lists verified active technicians', async () => {
      const token = makeToken('cust-1', 'customer');
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            technician_id: 'tech-1',
            full_name: 'Tariqul Islam',
            phone: '+8801700000003',
            verification_status: 'verified',
            is_online: true,
            current_lat: '23.746100',
            current_lng: '90.374200',
            rating_avg: '4.90',
            rating_count: 14,
          },
        ],
      });

      const res = await request(app)
        .get('/api/technicians')
        .set('Authorization', `Bearer ${token}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.technicians).toHaveLength(1);
      expect(res.body.technicians[0].technician_id).toBe('tech-1');
      expect(pool.query.mock.calls[0][0]).toContain("tp.verification_status = 'verified'");
      expect(pool.query.mock.calls[0][0]).toContain('u.is_active = true');
    });

    test('filters by ?online=true', async () => {
      const token = makeToken('cust-1', 'customer');
      pool.query.mockResolvedValueOnce({ rows: [] });

      const res = await request(app)
        .get('/api/technicians?online=true')
        .set('Authorization', `Bearer ${token}`);

      expect(res.statusCode).toBe(200);
      expect(pool.query.mock.calls[0][0]).toContain('tp.is_online = true');
    });
  });

  describe('PATCH /api/technicians/status', () => {
    test('updates online status and GPS coordinates for technician (200)', async () => {
      const token = makeToken('tech-1', 'technician');
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            technician_id: 'tech-1',
            verification_status: 'verified',
            is_online: true,
            current_lat: '23.750000',
            current_lng: '90.380000',
            location_updated_at: '2026-12-04T12:00:00Z',
            rating_avg: '4.90',
            rating_count: 14,
          },
        ],
      });

      const res = await request(app)
        .patch('/api/technicians/status')
        .set('Authorization', `Bearer ${token}`)
        .send({ is_online: true, current_lat: 23.75, current_lng: 90.38 });

      expect(res.statusCode).toBe(200);
      expect(res.body.technician.is_online).toBe(true);
      expect(pool.query.mock.calls[0][0]).toContain('location_updated_at = NOW()');
    });

    test('rejects customer role with 403', async () => {
      const token = makeToken('cust-1', 'customer');
      const res = await request(app)
        .patch('/api/technicians/status')
        .set('Authorization', `Bearer ${token}`)
        .send({ is_online: true });

      expect(res.statusCode).toBe(403);
    });

    test('rejects invalid coordinates or empty body with 400', async () => {
      const token = makeToken('tech-1', 'technician');
      const resEmpty = await request(app)
        .patch('/api/technicians/status')
        .set('Authorization', `Bearer ${token}`)
        .send({});
      expect(resEmpty.statusCode).toBe(400);

      const resBadLat = await request(app)
        .patch('/api/technicians/status')
        .set('Authorization', `Bearer ${token}`)
        .send({ current_lat: 120 });
      expect(resBadLat.statusCode).toBe(400);
    });
  });

  describe('GET /api/service-categories', () => {
    test('returns active service categories (200)', async () => {
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            id: '10000000-0000-4000-8000-000000000001',
            name: 'Laptop Screen & Display Repair',
            description: 'Doorstep LCD/LED panel replacement.',
            base_price: '800.00',
            estimated_duration_mins: 90,
          },
        ],
      });

      const res = await request(app).get('/api/service-categories');

      expect(res.statusCode).toBe(200);
      expect(res.body.service_categories).toHaveLength(1);
      expect(res.body.service_categories[0].name).toBe('Laptop Screen & Display Repair');
    });
  });
});
