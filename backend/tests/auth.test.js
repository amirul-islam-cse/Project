const request = require('supertest');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

jest.mock('../src/config/db', () => ({
  query: jest.fn(),
  connect: jest.fn(),
}));

const pool = require('../src/config/db');
const app = require('../src/app');
const { authenticateJWT, authorizeRoles } = require('../src/middleware/auth');
const { JWT_SECRET } = require('../src/config/env');

describe('Auth & RBAC API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/auth/register', () => {
    test('creates a customer (201) and hashes password with bcrypt', async () => {
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'user-uuid-1',
            full_name: 'Alice Customer',
            email: 'alice@example.com',
            phone: '01700000001',
            role: 'customer',
          },
        ],
      });

      const res = await request(app).post('/api/auth/register').send({
        full_name: 'Alice Customer',
        email: 'alice@example.com',
        phone: '01700000001',
        password: 'Password123!',
        role: 'customer',
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.user).toEqual({
        id: 'user-uuid-1',
        full_name: 'Alice Customer',
        email: 'alice@example.com',
        phone: '01700000001',
        role: 'customer',
      });
      expect(res.body.token).toBeDefined();

      const decoded = jwt.verify(res.body.token, JWT_SECRET);
      expect(decoded.user_id).toBe('user-uuid-1');
      expect(decoded.role).toBe('customer');

      expect(pool.query).toHaveBeenCalledTimes(1);
      const [sql, params] = pool.query.mock.calls[0];
      expect(sql).toMatch(/INSERT INTO users/i);
      const hashedPassword = params[3];
      expect(hashedPassword).not.toBe('Password123!');
      const isMatch = await bcrypt.compare('Password123!', hashedPassword);
      expect(isMatch).toBe(true);
    });

    test('creates a technician (201) inside a transaction with verification_status = pending', async () => {
      const mockClient = {
        query: jest.fn(),
        release: jest.fn(),
      };
      pool.connect.mockResolvedValueOnce(mockClient);

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'tech-uuid-1',
              full_name: 'Bob Tech',
              email: 'bob@example.com',
              phone: '01700000002',
              role: 'technician',
            },
          ],
        }) // INSERT INTO users
        .mockResolvedValueOnce({
          rows: [{ technician_id: 'tech-uuid-1', verification_status: 'pending' }],
        }) // INSERT INTO technician_profiles
        .mockResolvedValueOnce({}); // COMMIT

      const res = await request(app).post('/api/auth/register').send({
        full_name: 'Bob Tech',
        email: 'bob@example.com',
        phone: '01700000002',
        password: 'TechPassword123!',
        role: 'technician',
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.user).toEqual({
        id: 'tech-uuid-1',
        full_name: 'Bob Tech',
        email: 'bob@example.com',
        phone: '01700000002',
        role: 'technician',
      });
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringMatching(/INSERT INTO technician_profiles/i),
        ['tech-uuid-1']
      );
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
      expect(mockClient.release).toHaveBeenCalledTimes(1);
    });

    test('rejects role: admin with 403 Forbidden', async () => {
      const res = await request(app).post('/api/auth/register').send({
        full_name: 'Evil Admin',
        email: 'evil@example.com',
        phone: '01700000099',
        password: 'Password123!',
        role: 'admin',
      });

      expect(res.statusCode).toBe(403);
      expect(pool.query).not.toHaveBeenCalled();
      expect(pool.connect).not.toHaveBeenCalled();
    });

    test('rejects role: inventory_manager with 403 Forbidden', async () => {
      const res = await request(app).post('/api/auth/register').send({
        full_name: 'Evil Inv',
        email: 'evilinv@example.com',
        phone: '01700000098',
        password: 'Password123!',
        role: 'inventory_manager',
      });

      expect(res.statusCode).toBe(403);
      expect(pool.query).not.toHaveBeenCalled();
    });

    test('returns 400 when required fields are missing', async () => {
      const res = await request(app).post('/api/auth/register').send({
        email: 'missing@example.com',
      });

      expect(res.statusCode).toBe(400);
    });

    test('returns 409 on duplicate email or phone (23505)', async () => {
      const dupErr = new Error('duplicate key value');
      dupErr.code = '23505';
      pool.query.mockRejectedValueOnce(dupErr);

      const res = await request(app).post('/api/auth/register').send({
        full_name: 'Dup User',
        email: 'dup@example.com',
        phone: '01700000003',
        password: 'Password123!',
      });

      expect(res.statusCode).toBe(409);
    });
  });

  describe('POST /api/auth/login', () => {
    test('returns 200 and JWT token for valid credentials', async () => {
      const passwordHash = await bcrypt.hash('Secret123!', 10);
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'user-uuid-2',
            full_name: 'Login User',
            email: 'login@example.com',
            phone: '01700000010',
            password_hash: passwordHash,
            role: 'customer',
            is_active: true,
          },
        ],
      });

      const res = await request(app).post('/api/auth/login').send({
        email: 'login@example.com',
        password: 'Secret123!',
      });

      expect(res.statusCode).toBe(200);
      expect(res.body.token).toBeDefined();
      expect(res.body.user).toEqual({
        id: 'user-uuid-2',
        full_name: 'Login User',
        email: 'login@example.com',
        phone: '01700000010',
        role: 'customer',
      });
    });

    test('returns 401 for wrong password', async () => {
      const passwordHash = await bcrypt.hash('Secret123!', 10);
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'user-uuid-2',
            full_name: 'Login User',
            email: 'login@example.com',
            phone: '01700000010',
            password_hash: passwordHash,
            role: 'customer',
            is_active: true,
          },
        ],
      });

      const res = await request(app).post('/api/auth/login').send({
        email: 'login@example.com',
        password: 'WrongPassword',
      });

      expect(res.statusCode).toBe(401);
    });

    test('returns 403 for deactivated account', async () => {
      const passwordHash = await bcrypt.hash('Secret123!', 10);
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            id: 'user-uuid-3',
            full_name: 'Inactive User',
            email: 'inactive@example.com',
            phone: '01700000011',
            password_hash: passwordHash,
            role: 'customer',
            is_active: false,
          },
        ],
      });

      const res = await request(app).post('/api/auth/login').send({
        email: 'inactive@example.com',
        password: 'Secret123!',
      });

      expect(res.statusCode).toBe(403);
    });
  });

  describe('Auth & RBAC Middleware', () => {
    test('authenticateJWT rejects missing token with 401', () => {
      const req = { headers: {} };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      };
      const next = jest.fn();

      authenticateJWT(req, res, next);
      expect(res.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    });

    test('authorizeRoles rejects unauthorized role with 403', () => {
      const req = { user: { user_id: 'u1', role: 'customer' } };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      };
      const next = jest.fn();

      authorizeRoles('admin')(req, res, next);
      expect(res.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
    });
  });
});
