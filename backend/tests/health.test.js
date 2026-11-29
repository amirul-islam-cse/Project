const request = require('supertest');

jest.mock('../src/config/db', () => ({
  query: jest.fn(),
}));

const pool = require('../src/config/db');
const app = require('../src/app');

describe('GET /api/health', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('returns 200 and db status when database is connected', async () => {
    pool.query.mockResolvedValueOnce({ rows: [{ '?column?': 1 }] });
    const res = await request(app).get('/api/health');
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ status: 'ok', db: 'connected' });
    expect(pool.query).toHaveBeenCalledWith('SELECT 1');
  });

  test('returns 500 and error status when database query rejects', async () => {
    pool.query.mockRejectedValueOnce(new Error('Connection refused'));
    const res = await request(app).get('/api/health');
    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({ status: 'error', db: 'disconnected' });
    expect(pool.query).toHaveBeenCalledWith('SELECT 1');
  });
});
