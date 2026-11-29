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
            user_id: 'user-uuid-1',
            full_name: 'Alice Customer',
            email: 'alice@example.com',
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
        user_id: 'user-uuid-1',
        full_name: 'Alice Customer',
        email: 'alice@example.com',
        role: 'customer',
      });
      expect(res.body.token).toBeDefined();

      expect(pool.query).toHaveBeenCalledTimes(1);
      const [sql, params] = pool.query.mock.calls[0];
      expect(sql).toMatch(/INSERT INTO users/i);
      const hashedPassword = params[3];
      expect(hashedPassword).not.toBe('Password123!');
      const isMatch = await bcrypt.compare('Password123!', hashedPassword);
      expect(isMatch).toBe(true);
    });

    test('creates a technician (201) inside a transaction with is_verified = false', async () => {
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
              user_id: 'tech-uuid-1',
              full_name: 'Bob Tech',
              email: 'bob@example.com',
              role: 'technician',
            },
          ],
        }) // INSERT INTO users
        .mockResolvedValueOnce({ rows: [{ tech_id: 'tech-uuid-1', is_verified: false }] }) // INSERT INTO technician_profiles
        .mockResolvedValueOnce({}); // COMMIT

      const res = await request(app).post('/api/auth/register').send({
        full_name: 'Bob Tech',
        email: 'bob@example.com',
        phone: '01700000002',
        password: 'TechPassword123!',
        role: 'technician',
        operating_area: 'Dhanmondi',
        skills: ['laptop_repair', 'phone_screen'],
        nid_number: '1234567890',
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.user.role).toBe('technician');
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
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

    test('returns 400 when request body is missing or empty', async () => {
      const res = await request(app).post('/api/auth/register');
      expect(res.statusCode).toBe(400);
      expect(pool.query).not.toHaveBeenCalled();
    });

    test('returns 409 on duplicate email or phone (23505)', async () => {
      const dupErr = new Error('duplicate key value violates unique constraint');
      dupErr.code = '23505';
      pool.query.mockRejectedValueOnce(dupErr);

      const res = await request(app).post('/api/auth/register').send({
        full_name: 'Alice Customer',
        email: 'alice@example.com',
        phone: '01700000001',
        password: 'Password123!',
      });

      expect(res.statusCode).toBe(409);
    });
  });

  describe('POST /api/auth/login', () => {
    test('returns JWT with user_id and role (200) on valid credentials', async () => {
      const passwordHash = await bcrypt.hash('Secret123!', 10);
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            user_id: 'user-uuid-1',
            full_name: 'Alice Customer',
            email: 'alice@example.com',
            password_hash: passwordHash,
            role: 'customer',
            is_active: true,
          },
        ],
      });

      const res = await request(app).post('/api/auth/login').send({
        email: 'alice@example.com',
        password: 'Secret123!',
      });

      expect(res.statusCode).toBe(200);
      expect(res.body.token).toBeDefined();
      expect(res.body.user).toEqual({
        user_id: 'user-uuid-1',
        full_name: 'Alice Customer',
        email: 'alice@example.com',
        role: 'customer',
      });

      const decoded = jwt.verify(res.body.token, JWT_SECRET);
      expect(decoded.user_id).toBe('user-uuid-1');
      expect(decoded.role).toBe('customer');
    });

    test('returns 401 on wrong password', async () => {
      const passwordHash = await bcrypt.hash('Secret123!', 10);
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            user_id: 'user-uuid-1',
            full_name: 'Alice Customer',
            email: 'alice@example.com',
            password_hash: passwordHash,
            role: 'customer',
            is_active: true,
          },
        ],
      });

      const res = await request(app).post('/api/auth/login').send({
        email: 'alice@example.com',
        password: 'WrongPassword!',
      });

      expect(res.statusCode).toBe(401);
    });

    test('returns 403 when user is inactive', async () => {
      const passwordHash = await bcrypt.hash('Secret123!', 10);
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            user_id: 'user-uuid-1',
            full_name: 'Alice Customer',
            email: 'alice@example.com',
            password_hash: passwordHash,
            role: 'customer',
            is_active: false,
          },
        ],
      });

      const res = await request(app).post('/api/auth/login').send({
        email: 'alice@example.com',
        password: 'Secret123!',
      });

      expect(res.statusCode).toBe(403);
    });

    test('returns 401 (not 403) when deactivated user provides wrong password', async () => {
      const passwordHash = await bcrypt.hash('Secret123!', 10);
      pool.query.mockResolvedValueOnce({
        rows: [
          {
            user_id: 'user-uuid-1',
            full_name: 'Alice Customer',
            email: 'alice@example.com',
            password_hash: passwordHash,
            role: 'customer',
            is_active: false,
          },
        ],
      });

      const res = await request(app).post('/api/auth/login').send({
        email: 'alice@example.com',
        password: 'WrongPassword!',
      });

      expect(res.statusCode).toBe(401);
    });

    test('returns 400 when login body is missing or empty', async () => {
      const res = await request(app).post('/api/auth/login');
      expect(res.statusCode).toBe(400);
      expect(pool.query).not.toHaveBeenCalled();
    });
  });

  describe('authenticateJWT & authorizeRoles middleware', () => {
    function createMockRes() {
      const res = {};
      res.status = jest.fn().mockReturnValue(res);
      res.json = jest.fn().mockReturnValue(res);
      return res;
    }

    test('authenticateJWT rejects missing Authorization header with 401', () => {
      const req = { headers: {} };
      const res = createMockRes();
      const next = jest.fn();

      authenticateJWT(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    });

    test('authenticateJWT rejects invalid JWT with 401', () => {
      const req = { headers: { authorization: 'Bearer invalid.jwt.token' } };
      const res = createMockRes();
      const next = jest.fn();

      authenticateJWT(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    });

    test('authenticateJWT attaches req.user on valid Bearer token', () => {
      const token = jwt.sign({ user_id: 'u-1', role: 'admin' }, JWT_SECRET);
      const req = { headers: { authorization: `Bearer ${token}` } };
      const res = createMockRes();
      const next = jest.fn();

      authenticateJWT(req, res, next);

      expect(req.user).toEqual({ user_id: 'u-1', role: 'admin' });
      expect(next).toHaveBeenCalledTimes(1);
    });

    test('authorizeRoles("admin") rejects customer token with 403', () => {
      const token = jwt.sign({ user_id: 'u-2', role: 'customer' }, JWT_SECRET);
      const req = { headers: { authorization: `Bearer ${token}` } };
      const res = createMockRes();
      const next = jest.fn();

      authenticateJWT(req, res, () => {
        authorizeRoles('admin')(req, res, next);
      });

      expect(res.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
    });

    test('authorizeRoles("admin") allows admin token', () => {
      const token = jwt.sign({ user_id: 'u-1', role: 'admin' }, JWT_SECRET);
      const req = { headers: { authorization: `Bearer ${token}` } };
      const res = createMockRes();
      const next = jest.fn();

      authenticateJWT(req, res, () => {
        authorizeRoles('admin')(req, res, next);
      });

      expect(next).toHaveBeenCalledTimes(1);
    });
  });
});
