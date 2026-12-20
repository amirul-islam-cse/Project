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

describe('Parts Inventory API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/inventory/parts', () => {
    test('rejects unauthenticated callers with 401', async () => {
      const res = await request(app).get('/api/inventory/parts');
      expect(res.statusCode).toBe(401);
    });

    test('lists parts with optional search and maxPrice filters (200)', async () => {
      const token = makeToken('cust-1', 'customer');
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'part-1',
            sku: 'SSD-SAM-980-500',
            name: 'Samsung 980 500GB NVMe SSD',
            unit_price: '4500.00',
            warehouse_stock_qty: 12,
            reorder_threshold: 4,
          },
        ],
      });

      const res = await request(app)
        .get('/api/inventory/parts?search=Samsung&maxPrice=5000')
        .set('Authorization', `Bearer ${token}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.parts).toHaveLength(1);
      expect(pool.query.mock.calls[0][0]).toContain('FROM parts_inventory');
      expect(pool.query.mock.calls[0][1]).toEqual(['%Samsung%', 5000]);
    });

    test('rejects negative maxPrice with 400', async () => {
      const token = makeToken('cust-1', 'customer');
      const res = await request(app)
        .get('/api/inventory/parts?maxPrice=-10')
        .set('Authorization', `Bearer ${token}`);
      expect(res.statusCode).toBe(400);
    });
  });

  describe('POST /api/inventory/parts', () => {
    test('creates a part for inventory_manager (201)', async () => {
      const token = makeToken('inv-1', 'inventory_manager');
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'part-2',
            sku: 'RAM-CRU-D4-8G',
            name: 'Crucial 8GB DDR4',
            unit_price: '2200.00',
            warehouse_stock_qty: 20,
            reorder_threshold: 5,
            updated_by: 'inv-1',
          },
        ],
      });

      const res = await request(app)
        .post('/api/inventory/parts')
        .set('Authorization', `Bearer ${token}`)
        .send({
          sku: 'RAM-CRU-D4-8G',
          name: 'Crucial 8GB DDR4',
          unit_price: 2200,
          warehouse_stock_qty: 20,
          reorder_threshold: 5,
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.part.sku).toBe('RAM-CRU-D4-8G');
      expect(pool.query.mock.calls[0][1][5]).toBe('inv-1');
    });

    test('maps duplicate sku (23505) to 409', async () => {
      const token = makeToken('admin-1', 'admin');
      const dupErr = new Error('duplicate sku');
      dupErr.code = '23505';
      pool.query.mockRejectedValueOnce(dupErr);

      const res = await request(app)
        .post('/api/inventory/parts')
        .set('Authorization', `Bearer ${token}`)
        .send({
          sku: 'RAM-CRU-D4-8G',
          name: 'Crucial 8GB DDR4',
          unit_price: 2200,
        });

      expect(res.statusCode).toBe(409);
    });

    test('rejects customer role with 403', async () => {
      const token = makeToken('cust-1', 'customer');
      const res = await request(app)
        .post('/api/inventory/parts')
        .set('Authorization', `Bearer ${token}`)
        .send({ sku: 'X', name: 'Y', unit_price: 100 });

      expect(res.statusCode).toBe(403);
    });
  });

  describe('PUT /api/inventory/parts/:id', () => {
    test('updates part fields and updated_by (200)', async () => {
      const token = makeToken('inv-1', 'inventory_manager');
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'part-1',
            sku: 'SSD-SAM-980-500',
            name: 'Samsung 980 500GB NVMe SSD',
            unit_price: '4300.00',
            warehouse_stock_qty: 15,
            updated_by: 'inv-1',
          },
        ],
      });

      const res = await request(app)
        .put('/api/inventory/parts/part-1')
        .set('Authorization', `Bearer ${token}`)
        .send({ unit_price: 4300, warehouse_stock_qty: 15 });

      expect(res.statusCode).toBe(200);
      expect(res.body.part.warehouse_stock_qty).toBe(15);
    });

    test('returns 404 when part does not exist', async () => {
      const token = makeToken('inv-1', 'inventory_manager');
      pool.query.mockResolvedValueOnce({ rows: [] });

      const res = await request(app)
        .put('/api/inventory/parts/missing-id')
        .set('Authorization', `Bearer ${token}`)
        .send({ unit_price: 100 });

      expect(res.statusCode).toBe(404);
    });
  });
});
