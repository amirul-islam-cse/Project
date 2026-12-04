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

describe('Bookings & Status History & Disputes API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/bookings', () => {
    test('creates a pending_dispatch booking without technician_id and logs status history (201)', async () => {
      const token = makeToken('cust-1', 'customer');
      const mockClient = { query: jest.fn(), release: jest.fn() };
      pool.connect.mockResolvedValueOnce(mockClient);

      pool.query.mockResolvedValueOnce({ rows: [{ id: 'cat-1' }] }); // category lookup
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'booking-1',
              booking_code: 'FX-1234ABCD',
              customer_id: 'cust-1',
              technician_id: null,
              category_id: 'cat-1',
              status: 'pending_dispatch',
            },
          ],
        }) // INSERT INTO bookings
        .mockResolvedValueOnce({ rows: [] }) // INSERT INTO booking_status_history
        .mockResolvedValueOnce({}); // COMMIT

      const res = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${token}`)
        .send({
          category_id: 'cat-1',
          issue_description: 'Screen flickering',
          service_address: 'House 12, Road 4, Dhanmondi',
          latitude: 23.7461,
          longitude: 90.3742,
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.booking.status).toBe('pending_dispatch');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
      expect(mockClient.release).toHaveBeenCalledTimes(1);
    });

    test('creates an assigned booking when verified technician_id is provided (201)', async () => {
      const token = makeToken('cust-1', 'customer');
      const mockClient = { query: jest.fn(), release: jest.fn() };
      pool.connect.mockResolvedValueOnce(mockClient);

      pool.query
        .mockResolvedValueOnce({ rows: [{ id: 'cat-1' }] })
        .mockResolvedValueOnce({ rows: [{ technician_id: 'tech-1' }] });

      mockClient.query
        .mockResolvedValueOnce({})
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'booking-2',
              booking_code: 'FX-9999AAAA',
              customer_id: 'cust-1',
              technician_id: 'tech-1',
              category_id: 'cat-1',
              status: 'assigned',
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({});

      const res = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${token}`)
        .send({
          category_id: 'cat-1',
          technician_id: 'tech-1',
          issue_description: 'NVMe upgrade',
          service_address: 'Mirpur 10',
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.booking.status).toBe('assigned');
      expect(res.body.booking.technician_id).toBe('tech-1');
    });

    test('rejects missing required fields with 400', async () => {
      const token = makeToken('cust-1', 'customer');
      const res = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${token}`)
        .send({ category_id: 'cat-1' });

      expect(res.statusCode).toBe(400);
    });

    test('rejects technician role from creating booking with 403', async () => {
      const token = makeToken('tech-1', 'technician');
      const res = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${token}`)
        .send({});

      expect(res.statusCode).toBe(403);
    });
  });

  describe('GET /api/bookings & GET /api/bookings/:id', () => {
    test('lists customer bookings with joined category and names (200)', async () => {
      const token = makeToken('cust-1', 'customer');
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'booking-1',
            booking_code: 'FX-1234',
            category_name: 'SSD & RAM Upgrade',
            customer_name: 'Nusrat Jahan',
          },
        ],
      });

      const res = await request(app)
        .get('/api/bookings')
        .set('Authorization', `Bearer ${token}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.bookings).toHaveLength(1);
      expect(pool.query.mock.calls[0][1]).toEqual(['cust-1']);
    });

    test('GET /api/bookings/:id returns full booking details for owner', async () => {
      const token = makeToken('cust-1', 'customer');
      pool.query
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'booking-1',
              customer_id: 'cust-1',
              technician_id: 'tech-1',
              status: 'in_progress',
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [{ id: 'h1', to_status: 'assigned' }] }) // history
        .mockResolvedValueOnce({ rows: [] }) // requisitions
        .mockResolvedValueOnce({ rows: [] }) // invoices
        .mockResolvedValueOnce({ rows: [] }) // reviews
        .mockResolvedValueOnce({ rows: [] }); // disputes

      const res = await request(app)
        .get('/api/bookings/booking-1')
        .set('Authorization', `Bearer ${token}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.booking.status_history).toHaveLength(1);
      expect(res.body.booking.requisitions).toEqual([]);
    });

    test('GET /api/bookings/:id forbids unrelated customer (403)', async () => {
      const token = makeToken('other-cust', 'customer');
      pool.query.mockResolvedValueOnce({
        rows: [{ id: 'booking-1', customer_id: 'cust-1', technician_id: 'tech-1' }],
      });

      const res = await request(app)
        .get('/api/bookings/booking-1')
        .set('Authorization', `Bearer ${token}`);

      expect(res.statusCode).toBe(403);
    });
  });

  describe('PATCH /api/bookings/:id/status', () => {
    test('transitions assigned -> in_progress and records history (200)', async () => {
      const token = makeToken('tech-1', 'technician');
      const mockClient = { query: jest.fn(), release: jest.fn() };
      pool.connect.mockResolvedValueOnce(mockClient);

      pool.query.mockResolvedValueOnce({
        rows: [{ id: 'booking-1', technician_id: 'tech-1', status: 'assigned' }],
      });
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rows: [{ id: 'booking-1', technician_id: 'tech-1', status: 'in_progress' }],
        })
        .mockResolvedValueOnce({ rows: [] }) // status history
        .mockResolvedValueOnce({}); // COMMIT

      const res = await request(app)
        .patch('/api/bookings/booking-1/status')
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'in_progress', notes: 'Started diagnostics' });

      expect(res.statusCode).toBe(200);
      expect(res.body.booking.status).toBe('in_progress');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });

    test('rejects invalid transition with 400', async () => {
      const token = makeToken('tech-1', 'technician');
      pool.query.mockResolvedValueOnce({
        rows: [{ id: 'booking-1', technician_id: 'tech-1', status: 'assigned' }],
      });

      const res = await request(app)
        .patch('/api/bookings/booking-1/status')
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'paid' });

      expect(res.statusCode).toBe(400);
    });
  });

  describe('POST /api/bookings/:id/dispute', () => {
    test('creates dispute, updates booking status to disputed, logs history (201)', async () => {
      const token = makeToken('cust-1', 'customer');
      const mockClient = { query: jest.fn(), release: jest.fn() };
      pool.connect.mockResolvedValueOnce(mockClient);

      pool.query.mockResolvedValueOnce({
        rows: [{ id: 'booking-1', customer_id: 'cust-1', technician_id: 'tech-1', status: 'in_progress' }],
      });
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rows: [{ id: 'disp-1', booking_id: 'booking-1', raised_by: 'cust-1', status: 'open' }],
        })
        .mockResolvedValueOnce({
          rows: [{ id: 'booking-1', status: 'disputed' }],
        })
        .mockResolvedValueOnce({ rows: [] }) // history
        .mockResolvedValueOnce({}); // COMMIT

      const res = await request(app)
        .post('/api/bookings/booking-1/dispute')
        .set('Authorization', `Bearer ${token}`)
        .send({ reason: 'Part was damaged during installation' });

      expect(res.statusCode).toBe(201);
      expect(res.body.dispute.status).toBe('open');
      expect(res.body.booking.status).toBe('disputed');
    });
  });
});
