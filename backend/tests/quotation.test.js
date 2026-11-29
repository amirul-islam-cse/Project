const request = require('supertest');
const jwt = require('jsonwebtoken');

jest.mock('../src/config/db', () => ({
  query: jest.fn(),
  connect: jest.fn(),
}));

const pool = require('../src/config/db');
const app = require('../src/app');
const { JWT_SECRET } = require('../src/config/env');

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '15m' });
}

describe('Interactive Quotation Builder & Customer Part-Swapping', () => {
  const techToken = signToken({ user_id: 'tech-uuid-1', role: 'technician' });
  const otherTechToken = signToken({ user_id: 'tech-uuid-2', role: 'technician' });
  const customerToken = signToken({ user_id: 'cust-uuid-1', role: 'customer' });
  const otherCustomerToken = signToken({ user_id: 'cust-uuid-2', role: 'customer' });

  const partA = {
    part_id: 'part-uuid-1',
    part_name: '1.5 Ton AC Capacitor',
    brand: 'Gree',
    unit_price_standard: '850.00',
  };

  const partB = {
    part_id: 'part-uuid-2',
    part_name: 'Copper Cooling Coil',
    brand: 'Walton',
    unit_price_standard: '2400.00',
  };

  const partC = {
    part_id: 'part-uuid-3',
    part_name: 'Heavy Duty Capacitor',
    brand: 'Daikin',
    unit_price_standard: '1200.00',
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/bookings/:id/quotation', () => {
    test('creates itemized quote with quote_expires_at (+10 mins) and status quote_sent', async () => {
      const booking = {
        booking_id: 'booking-uuid-1',
        customer_id: 'cust-uuid-1',
        tech_id: 'tech-uuid-1',
        status: 'diagnosing',
      };

      const futureExpiry = new Date(Date.now() + 10 * 60 * 1000).toISOString();

      pool.query
        .mockResolvedValueOnce({ rows: [booking] }) // SELECT booking
        .mockResolvedValueOnce({ rows: [partA, partB] }) // SELECT inventory
        .mockImplementationOnce(async (_sql, params) => {
          const parsedQuotation = JSON.parse(params[0]);
          return {
            rows: [
              {
                ...booking,
                status: 'quote_sent',
                quotation: parsedQuotation,
                quote_expires_at: futureExpiry,
              },
            ],
          };
        });

      const res = await request(app)
        .post('/api/bookings/booking-uuid-1/quotation')
        .set('Authorization', `Bearer ${techToken}`)
        .send({
          service_fee: 500,
          procurement_fee: 150,
          parts: [{ part_id: 'part-uuid-1' }, { part_id: 'part-uuid-2' }],
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.booking.status).toBe('quote_sent');
      expect(res.body.booking.quote_expires_at).toBeDefined();
      expect(res.body.booking.quotation).toEqual({
        service_fee: 500,
        procurement_fee: 150,
        parts_total: 3250,
        total_amount: 3900,
        approved: false,
        parts: [
          {
            part_id: 'part-uuid-1',
            part_name: '1.5 Ton AC Capacitor',
            brand: 'Gree',
            unit_price_standard: 850,
            pickup_status: 'pending',
          },
          {
            part_id: 'part-uuid-2',
            part_name: 'Copper Cooling Coil',
            brand: 'Walton',
            unit_price_standard: 2400,
            pickup_status: 'pending',
          },
        ],
      });
    });

    test('rejects unknown or inactive part_id with 400', async () => {
      pool.query
        .mockResolvedValueOnce({
          rows: [{ booking_id: 'booking-uuid-1', tech_id: 'tech-uuid-1', status: 'diagnosing' }],
        })
        .mockResolvedValueOnce({ rows: [partA] }); // part-uuid-missing not returned

      const res = await request(app)
        .post('/api/bookings/booking-uuid-1/quotation')
        .set('Authorization', `Bearer ${techToken}`)
        .send({
          service_fee: 500,
          procurement_fee: 100,
          parts: [{ part_id: 'part-uuid-1' }, { part_id: 'part-uuid-missing' }],
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/part/i);
    });

    test('rejects negative or non-numeric fees with 400', async () => {
      const res = await request(app)
        .post('/api/bookings/booking-uuid-1/quotation')
        .set('Authorization', `Bearer ${techToken}`)
        .send({
          service_fee: -100,
          procurement_fee: 50,
          parts: [],
        });

      expect(res.statusCode).toBe(400);
      expect(pool.query).not.toHaveBeenCalled();
    });

    test('rejects non-assigned technician with 403', async () => {
      pool.query.mockResolvedValueOnce({
        rows: [{ booking_id: 'booking-uuid-1', tech_id: 'tech-uuid-1', status: 'diagnosing' }],
      });

      const res = await request(app)
        .post('/api/bookings/booking-uuid-1/quotation')
        .set('Authorization', `Bearer ${otherTechToken}`)
        .send({
          service_fee: 500,
          procurement_fee: 100,
          parts: [],
        });

      expect(res.statusCode).toBe(403);
    });

    test('rejects customer role with 403', async () => {
      const res = await request(app)
        .post('/api/bookings/booking-uuid-1/quotation')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ service_fee: 500, parts: [] });

      expect(res.statusCode).toBe(403);
    });
  });

  describe('PATCH /api/bookings/:id/quotation/customize', () => {
    const existingQuotation = {
      service_fee: 500,
      procurement_fee: 150,
      parts_total: 3250,
      total_amount: 3900,
      approved: false,
      parts: [
        {
          part_id: 'part-uuid-1',
          part_name: '1.5 Ton AC Capacitor',
          brand: 'Gree',
          unit_price_standard: 850,
          pickup_status: 'pending',
        },
        {
          part_id: 'part-uuid-2',
          part_name: 'Copper Cooling Coil',
          brand: 'Walton',
          unit_price_standard: 2400,
          pickup_status: 'pending',
        },
      ],
    };

    test('swaps part_id, recalculates total from inventory, and sets status quote_approved', async () => {
      const futureExpiry = new Date(Date.now() + 5 * 60 * 1000).toISOString();
      const booking = {
        booking_id: 'booking-uuid-1',
        customer_id: 'cust-uuid-1',
        tech_id: 'tech-uuid-1',
        status: 'quote_sent',
        quote_expires_at: futureExpiry,
        quotation: existingQuotation,
      };

      pool.query
        .mockResolvedValueOnce({ rows: [booking] }) // SELECT booking
        .mockResolvedValueOnce({ rows: [partC] }) // SELECT inventory for swapped part
        .mockImplementationOnce(async (_sql, params) => ({
          rows: [
            {
              ...booking,
              status: params[1],
              quotation: JSON.parse(params[0]),
            },
          ],
        }));

      const res = await request(app)
        .patch('/api/bookings/booking-uuid-1/quotation/customize')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          parts: [{ part_id: 'part-uuid-3' }],
          approve: true,
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.booking.status).toBe('quote_approved');
      expect(res.body.booking.quotation).toEqual({
        service_fee: 500,
        procurement_fee: 150,
        parts_total: 1200,
        total_amount: 1850,
        approved: true,
        parts: [
          {
            part_id: 'part-uuid-3',
            part_name: 'Heavy Duty Capacitor',
            brand: 'Daikin',
            unit_price_standard: 1200,
            pickup_status: 'pending',
          },
        ],
      });
    });

    test('removes all parts and sets procurement_fee to 0 when parts array is empty', async () => {
      const futureExpiry = new Date(Date.now() + 5 * 60 * 1000).toISOString();
      const booking = {
        booking_id: 'booking-uuid-1',
        customer_id: 'cust-uuid-1',
        tech_id: 'tech-uuid-1',
        status: 'quote_sent',
        quote_expires_at: futureExpiry,
        quotation: existingQuotation,
      };

      pool.query
        .mockResolvedValueOnce({ rows: [booking] })
        .mockImplementationOnce(async (_sql, params) => ({
          rows: [
            {
              ...booking,
              status: params[1],
              quotation: JSON.parse(params[0]),
            },
          ],
        }));

      const res = await request(app)
        .patch('/api/bookings/booking-uuid-1/quotation/customize')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          parts: [],
          approve: true,
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.booking.status).toBe('quote_approved');
      expect(res.body.booking.quotation.parts).toEqual([]);
      expect(res.body.booking.quotation.parts_total).toBe(0);
      expect(res.body.booking.quotation.procurement_fee).toBe(0);
      expect(res.body.booking.quotation.total_amount).toBe(500);
      expect(res.body.booking.quotation.approved).toBe(true);
    });

    test('returns 400 Bad Request "Quotation expired" after quote_expires_at', async () => {
      const pastExpiry = new Date(Date.now() - 60 * 1000).toISOString();
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            booking_id: 'booking-uuid-1',
            customer_id: 'cust-uuid-1',
            tech_id: 'tech-uuid-1',
            status: 'quote_sent',
            quote_expires_at: pastExpiry,
            quotation: existingQuotation,
          },
        ],
      });

      const res = await request(app)
        .patch('/api/bookings/booking-uuid-1/quotation/customize')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ parts: [], approve: true });

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toBe('Quotation expired');
    });

    test('rejects non-owner customer with 403', async () => {
      const futureExpiry = new Date(Date.now() + 5 * 60 * 1000).toISOString();
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            booking_id: 'booking-uuid-1',
            customer_id: 'cust-uuid-1',
            tech_id: 'tech-uuid-1',
            status: 'quote_sent',
            quote_expires_at: futureExpiry,
            quotation: existingQuotation,
          },
        ],
      });

      const res = await request(app)
        .patch('/api/bookings/booking-uuid-1/quotation/customize')
        .set('Authorization', `Bearer ${otherCustomerToken}`)
        .send({ parts: [], approve: true });

      expect(res.statusCode).toBe(403);
    });
  });

  describe('PATCH /api/bookings/:id/status', () => {
    test('allows assigned technician to transition through en_route, diagnosing, parts_pickup', async () => {
      pool.query
        .mockResolvedValueOnce({
          rows: [{ booking_id: 'booking-uuid-1', tech_id: 'tech-uuid-1', status: 'assigned' }],
        })
        .mockResolvedValueOnce({
          rows: [{ booking_id: 'booking-uuid-1', tech_id: 'tech-uuid-1', status: 'en_route' }],
        });

      const res1 = await request(app)
        .patch('/api/bookings/booking-uuid-1/status')
        .set('Authorization', `Bearer ${techToken}`)
        .send({ status: 'en_route' });

      expect(res1.statusCode).toBe(200);
      expect(res1.body.booking.status).toBe('en_route');

      pool.query
        .mockResolvedValueOnce({
          rows: [{ booking_id: 'booking-uuid-1', tech_id: 'tech-uuid-1', status: 'quote_approved' }],
        })
        .mockResolvedValueOnce({
          rows: [{ booking_id: 'booking-uuid-1', tech_id: 'tech-uuid-1', status: 'parts_pickup' }],
        });

      const res2 = await request(app)
        .patch('/api/bookings/booking-uuid-1/status')
        .set('Authorization', `Bearer ${techToken}`)
        .send({ status: 'parts_pickup' });

      expect(res2.statusCode).toBe(200);
      expect(res2.body.booking.status).toBe('parts_pickup');
    });

    test('rejects invalid status transition with 400', async () => {
      pool.query.mockResolvedValueOnce({
        rows: [{ booking_id: 'booking-uuid-1', tech_id: 'tech-uuid-1', status: 'assigned' }],
      });

      const res = await request(app)
        .patch('/api/bookings/booking-uuid-1/status')
        .set('Authorization', `Bearer ${techToken}`)
        .send({ status: 'parts_pickup' });

      expect(res.statusCode).toBe(400);
    });

    test('rejects non-assigned technician with 403', async () => {
      pool.query.mockResolvedValueOnce({
        rows: [{ booking_id: 'booking-uuid-1', tech_id: 'tech-uuid-1', status: 'assigned' }],
      });

      const res = await request(app)
        .patch('/api/bookings/booking-uuid-1/status')
        .set('Authorization', `Bearer ${otherTechToken}`)
        .send({ status: 'en_route' });

      expect(res.statusCode).toBe(403);
    });
  });
});
