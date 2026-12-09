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

describe('Payment & Reviews API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/bookings/:id/pay', () => {
    test('processes sandbox payment for completed booking, creates invoice with 5% tax, and logs history (200)', async () => {
      const token = makeToken('cust-1', 'customer');
      const mockClient = { query: jest.fn(), release: jest.fn() };
      pool.connect.mockResolvedValueOnce(mockClient);

      pool.query
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'booking-1',
              customer_id: 'cust-1',
              technician_id: 'tech-1',
              status: 'completed',
              base_price: '500.00',
            },
          ],
        }) // booking + category
        .mockResolvedValueOnce({
          rows: [{ parts_total: '4500.00' }],
        }); // consumed parts total

      // labor=500, parts=4500, tax=5% of 5000 = 250, total=5250
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'inv-1',
              booking_id: 'booking-1',
              labor_fee: '500.00',
              parts_total: '4500.00',
              tax_amount: '250.00',
              total_amount: '5250.00',
              payment_method: 'stripe_sandbox',
              payment_status: 'paid',
              payment_reference: 'pi_test_booking-1',
            },
          ],
        }) // INSERT INTO invoices
        .mockResolvedValueOnce({
          rows: [{ id: 'booking-1', customer_id: 'cust-1', status: 'paid' }],
        }) // UPDATE bookings
        .mockResolvedValueOnce({ rows: [] }) // INSERT INTO booking_status_history
        .mockResolvedValueOnce({}); // COMMIT

      const res = await request(app)
        .post('/api/bookings/booking-1/pay')
        .set('Authorization', `Bearer ${token}`)
        .send({ payment_method: 'stripe_sandbox' });

      expect(res.statusCode).toBe(200);
      expect(res.body.invoice.total_amount).toBe('5250.00');
      expect(res.body.booking.status).toBe('paid');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });

    test('rejects payment when booking is not completed (400)', async () => {
      const token = makeToken('cust-1', 'customer');
      pool.query.mockResolvedValueOnce({
        rows: [{ id: 'booking-1', customer_id: 'cust-1', status: 'in_progress', base_price: '500.00' }],
      });

      const res = await request(app)
        .post('/api/bookings/booking-1/pay')
        .set('Authorization', `Bearer ${token}`)
        .send({});

      expect(res.statusCode).toBe(400);
    });

    test('rolls back transaction on DB insert failure (500)', async () => {
      const token = makeToken('cust-1', 'customer');
      const mockClient = { query: jest.fn(), release: jest.fn() };
      pool.connect.mockResolvedValueOnce(mockClient);

      pool.query
        .mockResolvedValueOnce({
          rows: [{ id: 'booking-1', customer_id: 'cust-1', status: 'completed', base_price: '500.00' }],
        })
        .mockResolvedValueOnce({ rows: [{ parts_total: '0' }] });

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockRejectedValueOnce(new Error('DB insert failed')) // INSERT invoices fails
        .mockResolvedValueOnce({}); // ROLLBACK

      const res = await request(app)
        .post('/api/bookings/booking-1/pay')
        .set('Authorization', `Bearer ${token}`)
        .send({});

      expect(res.statusCode).toBe(500);
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
      expect(mockClient.release).toHaveBeenCalledTimes(1);
    });
  });

  describe('POST /api/bookings/:id/review', () => {
    test('submits review for paid booking and updates technician rating_avg & rating_count (201)', async () => {
      const token = makeToken('cust-1', 'customer');
      pool.query
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'booking-1',
              customer_id: 'cust-1',
              technician_id: 'tech-1',
              status: 'paid',
            },
          ],
        }) // SELECT booking
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'rev-1',
              booking_id: 'booking-1',
              customer_id: 'cust-1',
              technician_id: 'tech-1',
              rating: 5,
              comment: 'Great service!',
            },
          ],
        }) // INSERT review
        .mockResolvedValueOnce({ rows: [] }); // UPDATE technician_profiles

      const res = await request(app)
        .post('/api/bookings/booking-1/review')
        .set('Authorization', `Bearer ${token}`)
        .send({ rating: 5, comment: 'Great service!' });

      expect(res.statusCode).toBe(201);
      expect(res.body.review.rating).toBe(5);
      expect(pool.query.mock.calls[2][0]).toContain('rating_count');
    });

    test('rejects invalid rating with 400', async () => {
      const token = makeToken('cust-1', 'customer');
      const res = await request(app)
        .post('/api/bookings/booking-1/review')
        .set('Authorization', `Bearer ${token}`)
        .send({ rating: 6 });

      expect(res.statusCode).toBe(400);
    });
  });
});
