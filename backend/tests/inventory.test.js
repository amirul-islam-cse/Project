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

describe('Inventory Manager & Partner Shop Management', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/inventory/parts', () => {
    test('returns active parts filtered by category, brand, search, and maxPrice', async () => {
      const mockParts = [
        {
          part_id: 'part-uuid-1',
          part_name: 'Samsung 980 PRO 1TB NVMe',
          sku_code: 'SSD-SAM-980-1TB',
          category: 'SSD',
          brand: 'Samsung',
          stock_quantity: 12,
          unit_price_standard: '11500.00',
          reorder_threshold: 5,
          is_active: true,
        },
      ];

      pool.query.mockResolvedValueOnce({ rows: mockParts });

      const res = await request(app).get(
        '/api/inventory/parts?category=SSD&brand=Samsung&search=980&maxPrice=15000'
      );

      expect(res.statusCode).toBe(200);
      expect(res.body.parts).toEqual(mockParts);
      expect(pool.query).toHaveBeenCalledTimes(1);

      const [sql, params] = pool.query.mock.calls[0];
      expect(sql).toMatch(/is_active\s*=\s*true/i);
      expect(params).toContain('SSD');
      expect(params).toContain('Samsung');
      expect(params).toContain('%980%');
      expect(params).toContain(15000);
    });

    test('includes inactive parts only when includeInactive=true by inventory_manager or admin', async () => {
      const managerToken = signToken({ user_id: 'inv-uuid-1', role: 'inventory_manager' });
      pool.query.mockResolvedValueOnce({ rows: [] });

      const res = await request(app)
        .get('/api/inventory/parts?includeInactive=true')
        .set('Authorization', `Bearer ${managerToken}`);

      expect(res.statusCode).toBe(200);
      const [sql] = pool.query.mock.calls[0];
      expect(sql).not.toMatch(/is_active\s*=\s*true/i);
    });

    test('ignores includeInactive=true for non-privileged callers', async () => {
      const customerToken = signToken({ user_id: 'cust-uuid-1', role: 'customer' });
      pool.query.mockResolvedValueOnce({ rows: [] });

      const res = await request(app)
        .get('/api/inventory/parts?includeInactive=true')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(res.statusCode).toBe(200);
      const [sql] = pool.query.mock.calls[0];
      expect(sql).toMatch(/is_active\s*=\s*true/i);
    });

    test('returns 400 when maxPrice is negative or invalid', async () => {
      const res = await request(app).get('/api/inventory/parts?maxPrice=-10');
      expect(res.statusCode).toBe(400);
      expect(pool.query).not.toHaveBeenCalled();
    });
  });

  describe('POST /api/inventory/parts', () => {
    const validPart = {
      part_name: 'Kingston 16GB DDR4 RAM',
      sku_code: 'RAM-KNG-16G-D4',
      category: 'RAM',
      brand: 'Kingston',
      stock_quantity: 20,
      unit_price_standard: 4200,
      reorder_threshold: 5,
    };

    test('creates new SKU for inventory_manager (201)', async () => {
      const managerToken = signToken({ user_id: 'inv-uuid-1', role: 'inventory_manager' });
      const createdPart = {
        part_id: 'part-uuid-2',
        ...validPart,
        unit_price_standard: '4200.00',
        is_active: true,
      };
      pool.query.mockResolvedValueOnce({ rows: [createdPart] });

      const res = await request(app)
        .post('/api/inventory/parts')
        .set('Authorization', `Bearer ${managerToken}`)
        .send(validPart);

      expect(res.statusCode).toBe(201);
      expect(res.body.part).toEqual(createdPart);
      expect(pool.query).toHaveBeenCalledTimes(1);
    });

    test('returns 403 for customer', async () => {
      const customerToken = signToken({ user_id: 'cust-uuid-1', role: 'customer' });

      const res = await request(app)
        .post('/api/inventory/parts')
        .set('Authorization', `Bearer ${customerToken}`)
        .send(validPart);

      expect(res.statusCode).toBe(403);
      expect(pool.query).not.toHaveBeenCalled();
    });

    test('returns 400 when numeric price or quantity is negative', async () => {
      const managerToken = signToken({ user_id: 'inv-uuid-1', role: 'inventory_manager' });

      const res = await request(app)
        .post('/api/inventory/parts')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ ...validPart, unit_price_standard: -100 });

      expect(res.statusCode).toBe(400);
      expect(pool.query).not.toHaveBeenCalled();
    });

    test('returns 409 Conflict on duplicate sku_code (23505)', async () => {
      const adminToken = signToken({ user_id: 'admin-uuid-1', role: 'admin' });
      const dupErr = new Error('duplicate key value violates unique constraint');
      dupErr.code = '23505';
      pool.query.mockRejectedValueOnce(dupErr);

      const res = await request(app)
        .post('/api/inventory/parts')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validPart);

      expect(res.statusCode).toBe(409);
      expect(res.body.error).toMatch(/sku_code/i);
    });
  });

  describe('PUT /api/inventory/parts/:id', () => {
    test('updates stock, pricing, or is_active (200)', async () => {
      const managerToken = signToken({ user_id: 'inv-uuid-1', role: 'inventory_manager' });
      const updatedPart = {
        part_id: 'part-uuid-1',
        part_name: 'Samsung 980 PRO 1TB NVMe',
        sku_code: 'SSD-SAM-980-1TB',
        category: 'SSD',
        brand: 'Samsung',
        stock_quantity: 8,
        unit_price_standard: '11000.00',
        reorder_threshold: 5,
        is_active: true,
      };
      pool.query.mockResolvedValueOnce({ rows: [updatedPart] });

      const res = await request(app)
        .put('/api/inventory/parts/part-uuid-1')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ stock_quantity: 8, unit_price_standard: 11000 });

      expect(res.statusCode).toBe(200);
      expect(res.body.part).toEqual(updatedPart);
    });

    test('returns 404 when part is not found', async () => {
      const managerToken = signToken({ user_id: 'inv-uuid-1', role: 'inventory_manager' });
      pool.query.mockResolvedValueOnce({ rows: [] });

      const res = await request(app)
        .put('/api/inventory/parts/missing-id')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ stock_quantity: 5 });

      expect(res.statusCode).toBe(404);
    });

    test('returns 400 when stock_quantity is negative', async () => {
      const managerToken = signToken({ user_id: 'inv-uuid-1', role: 'inventory_manager' });

      const res = await request(app)
        .put('/api/inventory/parts/part-uuid-1')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ stock_quantity: -1 });

      expect(res.statusCode).toBe(400);
      expect(pool.query).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/inventory/partner-shops', () => {
    test('returns active partner shops filtered by area for authenticated users (200)', async () => {
      const techToken = signToken({ user_id: 'tech-uuid-1', role: 'technician' });
      const mockShops = [
        {
          shop_id: 'shop-uuid-1',
          shop_name: 'TechHub Dhanmondi',
          area: 'Dhanmondi',
          location_address: 'Satmasjid Road, House 42',
          contact_phone: '01711000001',
          is_active: true,
        },
      ];
      pool.query.mockResolvedValueOnce({ rows: mockShops });

      const res = await request(app)
        .get('/api/inventory/partner-shops?area=Dhanmondi')
        .set('Authorization', `Bearer ${techToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.partner_shops).toEqual(mockShops);
      const [sql, params] = pool.query.mock.calls[0];
      expect(sql).toMatch(/is_active\s*=\s*true/i);
      expect(params).toEqual(['Dhanmondi']);
    });

    test('returns 401 when unauthenticated', async () => {
      const res = await request(app).get('/api/inventory/partner-shops');
      expect(res.statusCode).toBe(401);
    });
  });

  describe('POST /api/inventory/partner-shops', () => {
    const validShop = {
      shop_name: 'Mirpur Parts Center',
      area: 'Mirpur',
      location_address: 'Mirpur 10 Circle, Plot 8',
      contact_phone: '01711000009',
    };

    test('creates partner shop for inventory_manager (201)', async () => {
      const managerToken = signToken({ user_id: 'inv-uuid-1', role: 'inventory_manager' });
      const createdShop = { shop_id: 'shop-uuid-2', ...validShop, is_active: true };
      pool.query.mockResolvedValueOnce({ rows: [createdShop] });

      const res = await request(app)
        .post('/api/inventory/partner-shops')
        .set('Authorization', `Bearer ${managerToken}`)
        .send(validShop);

      expect(res.statusCode).toBe(201);
      expect(res.body.partner_shop).toEqual(createdShop);
    });

    test('returns 403 for customer', async () => {
      const customerToken = signToken({ user_id: 'cust-uuid-1', role: 'customer' });

      const res = await request(app)
        .post('/api/inventory/partner-shops')
        .set('Authorization', `Bearer ${customerToken}`)
        .send(validShop);

      expect(res.statusCode).toBe(403);
    });
  });

  describe('POST /api/inventory/partner-shops/voucher/verify', () => {
    test('updates partner_shop_id and marks quotation parts pickup_status collected (200)', async () => {
      const techToken = signToken({ user_id: 'tech-uuid-1', role: 'technician' });
      const existingBooking = {
        booking_id: 'booking-uuid-1',
        customer_id: 'cust-uuid-1',
        tech_id: 'tech-uuid-1',
        status: 'quote_approved',
        completion_otp: '1234',
        partner_shop_id: null,
        quotation: {
          service_fee: 500,
          procurement_fee: 100,
          parts_total: 11500,
          total_amount: 12100,
          approved: true,
          parts: [
            {
              part_id: 'part-uuid-1',
              part_name: 'Samsung 980 PRO 1TB NVMe',
              brand: 'Samsung',
              unit_price_standard: 11500,
              pickup_status: 'pending',
            },
          ],
        },
      };

      const updatedBooking = {
        ...existingBooking,
        partner_shop_id: 'shop-uuid-1',
        quotation: {
          ...existingBooking.quotation,
          parts: [
            {
              ...existingBooking.quotation.parts[0],
              pickup_status: 'collected',
            },
          ],
        },
      };

      pool.query
        .mockResolvedValueOnce({ rows: [existingBooking] })
        .mockResolvedValueOnce({ rows: [{ shop_id: 'shop-uuid-1', is_active: true }] })
        .mockResolvedValueOnce({ rows: [updatedBooking] });

      const res = await request(app)
        .post('/api/inventory/partner-shops/voucher/verify')
        .set('Authorization', `Bearer ${techToken}`)
        .send({
          booking_id: 'booking-uuid-1',
          partner_shop_id: 'shop-uuid-1',
          pickup_status: 'collected',
        });

      expect(res.statusCode).toBe(200);
      expect(res.body.booking.partner_shop_id).toBe('shop-uuid-1');
      expect(res.body.booking.quotation.parts[0].pickup_status).toBe('collected');
      expect(res.body.booking.completion_otp).toBeUndefined();
    });

    test('returns 400 when booking status is not quote_approved or parts_pickup', async () => {
      const managerToken = signToken({ user_id: 'inv-uuid-1', role: 'inventory_manager' });
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            booking_id: 'booking-uuid-2',
            tech_id: 'tech-uuid-1',
            status: 'assigned',
            quotation: null,
          },
        ],
      });

      const res = await request(app)
        .post('/api/inventory/partner-shops/voucher/verify')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          booking_id: 'booking-uuid-2',
          partner_shop_id: 'shop-uuid-1',
        });

      expect(res.statusCode).toBe(400);
      expect(pool.query).toHaveBeenCalledTimes(1);
    });

    test('returns 400 when pickup_status is invalid', async () => {
      const managerToken = signToken({ user_id: 'inv-uuid-1', role: 'inventory_manager' });

      const res = await request(app)
        .post('/api/inventory/partner-shops/voucher/verify')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          booking_id: 'booking-uuid-1',
          partner_shop_id: 'shop-uuid-1',
          pickup_status: 'lost',
        });

      expect(res.statusCode).toBe(400);
      expect(pool.query).not.toHaveBeenCalled();
    });
  });
});
