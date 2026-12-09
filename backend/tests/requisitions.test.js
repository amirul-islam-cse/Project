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

describe('Part Requisitions & Field Stock API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/inventory/requisitions', () => {
    test('technician sees only their own requisitions (200)', async () => {
      const token = makeToken('tech-1', 'technician');
      pool.query.mockResolvedValueOnce({
        rows: [{ id: 'req-1', technician_id: 'tech-1', status: 'pending' }],
      });

      const res = await request(app)
        .get('/api/inventory/requisitions')
        .set('Authorization', `Bearer ${token}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.requisitions).toHaveLength(1);
      expect(pool.query.mock.calls[0][1]).toEqual(['tech-1']);
    });

    test('inventory_manager sees all requisitions (200)', async () => {
      const token = makeToken('inv-1', 'inventory_manager');
      pool.query.mockResolvedValueOnce({ rows: [{ id: 'req-1' }, { id: 'req-2' }] });

      const res = await request(app)
        .get('/api/inventory/requisitions')
        .set('Authorization', `Bearer ${token}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.requisitions).toHaveLength(2);
      expect(pool.query.mock.calls[0][1]).toEqual([]);
    });
  });

  describe('POST /api/inventory/requisitions', () => {
    test('creates a pending requisition for an assigned booking (201)', async () => {
      const token = makeToken('tech-1', 'technician');
      pool.query
        .mockResolvedValueOnce({ rows: [{ id: 'booking-1', technician_id: 'tech-1' }] })
        .mockResolvedValueOnce({ rows: [{ id: 'part-1' }] })
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'req-1',
              booking_id: 'booking-1',
              technician_id: 'tech-1',
              part_id: 'part-1',
              quantity: 2,
              status: 'pending',
            },
          ],
        });

      const res = await request(app)
        .post('/api/inventory/requisitions')
        .set('Authorization', `Bearer ${token}`)
        .send({ booking_id: 'booking-1', part_id: 'part-1', quantity: 2 });

      expect(res.statusCode).toBe(201);
      expect(res.body.requisition.status).toBe('pending');
    });

    test('forbids technician not assigned to booking (403)', async () => {
      const token = makeToken('tech-other', 'technician');
      pool.query.mockResolvedValueOnce({ rows: [{ id: 'booking-1', technician_id: 'tech-1' }] });

      const res = await request(app)
        .post('/api/inventory/requisitions')
        .set('Authorization', `Bearer ${token}`)
        .send({ booking_id: 'booking-1', part_id: 'part-1', quantity: 1 });

      expect(res.statusCode).toBe(403);
    });
  });

  describe('PATCH /api/inventory/requisitions/:id/resolve', () => {
    test('approves requisition, deducts warehouse stock, and upserts technician_field_stock (200)', async () => {
      const token = makeToken('inv-1', 'inventory_manager');
      const mockClient = { query: jest.fn(), release: jest.fn() };
      pool.connect.mockResolvedValueOnce(mockClient);

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'req-1',
              technician_id: 'tech-1',
              part_id: 'part-1',
              quantity: 2,
              status: 'pending',
            },
          ],
        }) // SELECT part_requisitions FOR UPDATE
        .mockResolvedValueOnce({
          rows: [{ id: 'part-1', warehouse_stock_qty: 10 }],
        }) // SELECT parts_inventory FOR UPDATE
        .mockResolvedValueOnce({ rows: [] }) // UPDATE parts_inventory
        .mockResolvedValueOnce({ rows: [] }) // UPSERT technician_field_stock
        .mockResolvedValueOnce({
          rows: [{ id: 'req-1', status: 'approved', approved_by: 'inv-1' }],
        }) // UPDATE part_requisitions
        .mockResolvedValueOnce({}); // COMMIT

      const res = await request(app)
        .patch('/api/inventory/requisitions/req-1/resolve')
        .set('Authorization', `Bearer ${token}`)
        .send({ action: 'approved' });

      expect(res.statusCode).toBe(200);
      expect(res.body.requisition.status).toBe('approved');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });

    test('returns 409 when warehouse stock is insufficient', async () => {
      const token = makeToken('inv-1', 'inventory_manager');
      const mockClient = { query: jest.fn(), release: jest.fn() };
      pool.connect.mockResolvedValueOnce(mockClient);

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'req-1',
              technician_id: 'tech-1',
              part_id: 'part-1',
              quantity: 5,
              status: 'pending',
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [{ id: 'part-1', warehouse_stock_qty: 2 }],
        })
        .mockResolvedValueOnce({}); // ROLLBACK

      const res = await request(app)
        .patch('/api/inventory/requisitions/req-1/resolve')
        .set('Authorization', `Bearer ${token}`)
        .send({ action: 'approved' });

      expect(res.statusCode).toBe(409);
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });
  });

  describe('POST /api/inventory/requisitions/:id/consume', () => {
    test('consumes approved requisition and increments field stock consumed_qty (200)', async () => {
      const token = makeToken('tech-1', 'technician');
      const mockClient = { query: jest.fn(), release: jest.fn() };
      pool.connect.mockResolvedValueOnce(mockClient);

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'req-1',
              technician_id: 'tech-1',
              part_id: 'part-1',
              quantity: 2,
              status: 'approved',
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [{ id: 'req-1', status: 'consumed' }],
        })
        .mockResolvedValueOnce({ rows: [] }) // UPDATE technician_field_stock
        .mockResolvedValueOnce({}); // COMMIT

      const res = await request(app)
        .post('/api/inventory/requisitions/req-1/consume')
        .set('Authorization', `Bearer ${token}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.requisition.status).toBe('consumed');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });
  });

  describe('GET /api/inventory/field-stock', () => {
    test('returns technician field stock joined with parts_inventory (200)', async () => {
      const token = makeToken('tech-1', 'technician');
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            technician_id: 'tech-1',
            part_id: 'part-1',
            sku: 'SSD-SAM-980-500',
            part_name: 'Samsung 980 500GB NVMe SSD',
            assigned_qty: 3,
            consumed_qty: 1,
            available_qty: 2,
          },
        ],
      });

      const res = await request(app)
        .get('/api/inventory/field-stock')
        .set('Authorization', `Bearer ${token}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.field_stock).toHaveLength(1);
      expect(res.body.field_stock[0].available_qty).toBe(2);
    });
  });
});
