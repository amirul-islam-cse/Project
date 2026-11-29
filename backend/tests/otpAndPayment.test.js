const request = require('supertest');
const jwt = require('jsonwebtoken');

const mockStripeCreate = jest.fn();

jest.mock('stripe', () =>
  jest.fn(() => ({
    paymentIntents: {
      create: mockStripeCreate,
    },
  }))
);

jest.mock('../src/config/db', () => ({
  query: jest.fn(),
  connect: jest.fn(),
}));

const pool = require('../src/config/db');
const app = require('../src/app');
const { JWT_SECRET } = require('../src/config/env');
const { createSandboxPaymentIntent } = require('../src/services/paymentService');

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '15m' });
}

describe('Completion OTP Verification, Sandbox Payment & Reviews', () => {
  const techToken = signToken({ user_id: 'tech-uuid-1', role: 'technician' });
  const otherTechToken = signToken({ user_id: 'tech-uuid-2', role: 'technician' });
  const customerToken = signToken({ user_id: 'cust-uuid-1', role: 'customer' });
  const otherCustomerToken = signToken({ user_id: 'cust-uuid-2', role: 'customer' });

  beforeEach(() => {
    jest.clearAllMocks();
    mockStripeCreate.mockResolvedValue({ id: 'pi_mock_123', status: 'succeeded' });
  });

  describe('POST /api/bookings/:id/verify-otp', () => {
    test('wrong OTP increments otp_attempts and returns 400 with attempts_remaining', async () => {
      const booking = {
        booking_id: 'booking-uuid-1',
        customer_id: 'cust-uuid-1',
        tech_id: 'tech-uuid-1',
        status: 'parts_pickup',
        completion_otp: '4829',
        otp_attempts: 0,
      };

      pool.query
        .mockResolvedValueOnce({ rows: [booking] }) // SELECT booking
        .mockResolvedValueOnce({
          rows: [{ ...booking, otp_attempts: 1 }],
        }); // atomic UPDATE

      const res = await request(app)
        .post('/api/bookings/booking-uuid-1/verify-otp')
        .set('Authorization', `Bearer ${techToken}`)
        .send({ otp: '1111' });

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/invalid otp/i);
      expect(res.body.attempts_remaining).toBe(2);
      expect(pool.query).toHaveBeenCalledTimes(2);
      expect(pool.query.mock.calls[1][0]).toMatch(/otp_attempts\s*=\s*otp_attempts\s*\+\s*1/i);
    });

    test('3rd wrong OTP locks booking to disputed and returns 423 Locked', async () => {
      const booking = {
        booking_id: 'booking-uuid-1',
        customer_id: 'cust-uuid-1',
        tech_id: 'tech-uuid-1',
        status: 'parts_pickup',
        completion_otp: '4829',
        otp_attempts: 2,
      };

      pool.query
        .mockResolvedValueOnce({ rows: [booking] })
        .mockResolvedValueOnce({
          rows: [{ ...booking, otp_attempts: 3, status: 'disputed' }],
        });

      const res = await request(app)
        .post('/api/bookings/booking-uuid-1/verify-otp')
        .set('Authorization', `Bearer ${techToken}`)
        .send({ otp: '9999' });

      expect(res.statusCode).toBe(423);
      expect(res.body.error).toMatch(/locked/i);
    });

    test('4th attempt on a disputed booking returns 423 Locked without incrementing', async () => {
      const booking = {
        booking_id: 'booking-uuid-1',
        customer_id: 'cust-uuid-1',
        tech_id: 'tech-uuid-1',
        status: 'disputed',
        completion_otp: '4829',
        otp_attempts: 3,
      };

      pool.query.mockResolvedValueOnce({ rows: [booking] });

      const res = await request(app)
        .post('/api/bookings/booking-uuid-1/verify-otp')
        .set('Authorization', `Bearer ${techToken}`)
        .send({ otp: '4829' });

      expect(res.statusCode).toBe(423);
      expect(res.body.error).toMatch(/locked/i);
      expect(pool.query).toHaveBeenCalledTimes(1);
    });

    test('correct OTP transitions booking to repair_completed and marks parts installed', async () => {
      const booking = {
        booking_id: 'booking-uuid-1',
        customer_id: 'cust-uuid-1',
        tech_id: 'tech-uuid-1',
        status: 'parts_pickup',
        completion_otp: '4829',
        otp_attempts: 1,
        quotation: {
          service_fee: 500,
          procurement_fee: 100,
          parts_total: 850,
          total_amount: 1450,
          approved: true,
          parts: [
            {
              part_id: 'part-uuid-1',
              part_name: '1.5 Ton AC Capacitor',
              unit_price_standard: 850,
              pickup_status: 'collected',
            },
          ],
        },
      };

      pool.query
        .mockResolvedValueOnce({ rows: [booking] })
        .mockImplementationOnce(async (_sql, params) => {
          const updatedQuotation = JSON.parse(params[0]);
          return {
            rows: [
              {
                ...booking,
                status: 'repair_completed',
                quotation: updatedQuotation,
              },
            ],
          };
        });

      const res = await request(app)
        .post('/api/bookings/booking-uuid-1/verify-otp')
        .set('Authorization', `Bearer ${techToken}`)
        .send({ otp: '4829' });

      expect(res.statusCode).toBe(200);
      expect(res.body.booking.status).toBe('repair_completed');
      expect(res.body.booking.completion_otp).toBeUndefined();
      expect(res.body.booking.quotation.parts[0].pickup_status).toBe('installed');
    });

    test('rejects unassigned technician with 403', async () => {
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            booking_id: 'booking-uuid-1',
            customer_id: 'cust-uuid-1',
            tech_id: 'tech-uuid-1',
            status: 'parts_pickup',
            completion_otp: '4829',
            otp_attempts: 0,
          },
        ],
      });

      const res = await request(app)
        .post('/api/bookings/booking-uuid-1/verify-otp')
        .set('Authorization', `Bearer ${otherTechToken}`)
        .send({ otp: '4829' });

      expect(res.statusCode).toBe(403);
    });
  });

  describe('POST /api/bookings/:id/pay', () => {
    test('creates invoice with 15% platform_commission and sets booking status to paid in a transaction', async () => {
      const booking = {
        booking_id: 'booking-uuid-1',
        customer_id: 'cust-uuid-1',
        tech_id: 'tech-uuid-1',
        status: 'repair_completed',
        completion_otp: '4829',
        quotation: {
          service_fee: 500,
          procurement_fee: 100,
          parts_total: 1400,
          total_amount: 2000,
          approved: true,
          parts: [],
        },
      };

      const mockClient = {
        query: jest.fn(),
        release: jest.fn(),
      };

      pool.query.mockResolvedValueOnce({ rows: [booking] });
      pool.connect.mockResolvedValueOnce(mockClient);

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockImplementationOnce(async (_sql, params) => ({
          rows: [
            {
              invoice_id: 'inv-uuid-1',
              booking_id: params[0],
              service_fee: params[1],
              procurement_fee: params[2],
              parts_total: params[3],
              platform_commission: params[4],
              total_amount: params[5],
              payment_status: 'paid',
              transaction_ref: params[6],
            },
          ],
        })) // INSERT INTO invoices
        .mockResolvedValueOnce({
          rows: [{ ...booking, status: 'paid' }],
        }) // UPDATE bookings
        .mockResolvedValueOnce({}); // COMMIT

      const res = await request(app)
        .post('/api/bookings/booking-uuid-1/pay')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ payment_method: 'pm_card_visa' });

      expect(res.statusCode).toBe(200);
      expect(res.body.booking.status).toBe('paid');
      expect(res.body.invoice.total_amount).toBe(2000);
      expect(res.body.invoice.platform_commission).toBe(300);
      expect(res.body.invoice.payment_status).toBe('paid');
      expect(res.body.invoice.transaction_ref).toMatch(/^pi_/);

      expect(mockClient.query).toHaveBeenNthCalledWith(1, 'BEGIN');
      expect(mockClient.query).toHaveBeenNthCalledWith(4, 'COMMIT');
      expect(mockClient.release).toHaveBeenCalledTimes(1);
    });

    test('rolls back transaction if invoice insert fails', async () => {
      const booking = {
        booking_id: 'booking-uuid-1',
        customer_id: 'cust-uuid-1',
        tech_id: 'tech-uuid-1',
        status: 'repair_completed',
        quotation: null,
      };

      const mockClient = {
        query: jest.fn(),
        release: jest.fn(),
      };

      pool.query.mockResolvedValueOnce({ rows: [booking] });
      pool.connect.mockResolvedValueOnce(mockClient);

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockRejectedValueOnce(new Error('DB insert failed')) // INSERT invoices
        .mockResolvedValueOnce({}); // ROLLBACK

      const res = await request(app)
        .post('/api/bookings/booking-uuid-1/pay')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({});

      expect(res.statusCode).toBe(500);
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
      expect(mockClient.release).toHaveBeenCalledTimes(1);
    });

    test('rejects payment when booking is not repair_completed', async () => {
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            booking_id: 'booking-uuid-1',
            customer_id: 'cust-uuid-1',
            tech_id: 'tech-uuid-1',
            status: 'parts_pickup',
          },
        ],
      });

      const res = await request(app)
        .post('/api/bookings/booking-uuid-1/pay')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({});

      expect(res.statusCode).toBe(400);
    });

    test('rejects non-owning customer with 403', async () => {
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            booking_id: 'booking-uuid-1',
            customer_id: 'cust-uuid-1',
            tech_id: 'tech-uuid-1',
            status: 'repair_completed',
          },
        ],
      });

      const res = await request(app)
        .post('/api/bookings/booking-uuid-1/pay')
        .set('Authorization', `Bearer ${otherCustomerToken}`)
        .send({});

      expect(res.statusCode).toBe(403);
    });
  });

  describe('POST /api/bookings/:id/review', () => {
    test('creates review and updates technician rating_avg returning 201', async () => {
      const booking = {
        booking_id: 'booking-uuid-1',
        customer_id: 'cust-uuid-1',
        tech_id: 'tech-uuid-1',
        status: 'paid',
      };

      pool.query
        .mockResolvedValueOnce({ rows: [booking] }) // SELECT booking
        .mockResolvedValueOnce({
          rows: [
            {
              review_id: 'rev-uuid-1',
              booking_id: 'booking-uuid-1',
              customer_id: 'cust-uuid-1',
              tech_id: 'tech-uuid-1',
              rating: 5,
              comment: 'Fast and clean repair',
            },
          ],
        }) // INSERT review
        .mockResolvedValueOnce({ rows: [] }); // UPDATE technician_profiles

      const res = await request(app)
        .post('/api/bookings/booking-uuid-1/review')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ rating: 5, comment: 'Fast and clean repair' });

      expect(res.statusCode).toBe(201);
      expect(res.body.review.rating).toBe(5);
      expect(pool.query).toHaveBeenCalledTimes(3);
      expect(pool.query.mock.calls[2][0]).toMatch(/UPDATE technician_profiles/i);
    });

    test('rejects review when booking is not paid', async () => {
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            booking_id: 'booking-uuid-1',
            customer_id: 'cust-uuid-1',
            tech_id: 'tech-uuid-1',
            status: 'repair_completed',
          },
        ],
      });

      const res = await request(app)
        .post('/api/bookings/booking-uuid-1/review')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ rating: 4 });

      expect(res.statusCode).toBe(400);
    });
  });

  describe('createSandboxPaymentIntent', () => {
    test('maps stripe_sandbox paymentMethod to pm_card_visa instead of passing stripe_sandbox to Stripe', async () => {
      const prevKey = process.env.STRIPE_SECRET_KEY;
      process.env.STRIPE_SECRET_KEY = 'sk_test_mock_key';
      try {
        const result = await createSandboxPaymentIntent({
          amount: 1500,
          bookingId: 'booking-uuid-1',
          paymentMethod: 'stripe_sandbox',
        });

        expect(mockStripeCreate).toHaveBeenCalledTimes(1);
        const passedParams = mockStripeCreate.mock.calls[0][0];
        expect(passedParams.payment_method).toBe('pm_card_visa');
        expect(passedParams.payment_method).not.toBe('stripe_sandbox');
        expect(result).toEqual({
          transaction_ref: 'pi_mock_123',
          status: 'succeeded',
        });
      } finally {
        if (prevKey === undefined) {
          delete process.env.STRIPE_SECRET_KEY;
        } else {
          process.env.STRIPE_SECRET_KEY = prevKey;
        }
      }
    });
  });

  describe('PostgreSQL 22P02 invalid UUID handling', () => {
    test('returns 400 Invalid ID format when database raises 22P02', async () => {
      const pgErr = new Error('invalid input syntax for type uuid');
      pgErr.code = '22P02';
      pool.query.mockRejectedValueOnce(pgErr);

      const res = await request(app)
        .get('/api/bookings/not-a-valid-uuid')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(res.statusCode).toBe(400);
      expect(res.body).toEqual({ error: 'Invalid ID format' });
    });
  });
});
