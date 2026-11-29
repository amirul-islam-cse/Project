const bcrypt = require('bcrypt');

jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('$2b$10$mockedhashedpassword'),
}));

const { seedDatabase } = require('../src/db/seed');

describe('seedDatabase', () => {
  let mockPool;

  beforeEach(() => {
    jest.clearAllMocks();
    let techCounter = 0;
    mockPool = {
      query: jest.fn(async (sql, params) => {
        if (typeof sql === 'string' && sql.includes('INSERT INTO users') && params?.[5] === 'technician') {
          techCounter += 1;
          return { rows: [{ user_id: `tech-uuid-${techCounter}` }] };
        }
        if (typeof sql === 'string' && sql.includes('INSERT INTO users')) {
          return { rows: [{ user_id: params?.[0] || 'user-uuid' }] };
        }
        return { rows: [] };
      }),
    };
  });

  test('executes schema.sql and seeds all required roles, profiles, parts, and partner shops idempotently', async () => {
    const result = await seedDatabase(mockPool);

    expect(bcrypt.hash).toHaveBeenCalled();

    const calls = mockPool.query.mock.calls;

    // First query applies schema.sql
    expect(calls[0][0]).toContain('CREATE TABLE IF NOT EXISTS users');
    expect(calls[0][0]).toContain('CREATE TABLE IF NOT EXISTS technician_profiles');
    expect(calls[0][0]).toContain('CREATE TABLE IF NOT EXISTS inventory');
    expect(calls[0][0]).toContain('CREATE TABLE IF NOT EXISTS partner_shops');

    const userInserts = calls.filter(([sql]) => sql.includes('INSERT INTO users'));
    const techProfileInserts = calls.filter(([sql]) => sql.includes('INSERT INTO technician_profiles'));
    const inventoryInserts = calls.filter(([sql]) => sql.includes('INSERT INTO inventory'));
    const shopInserts = calls.filter(([sql]) => sql.includes('INSERT INTO partner_shops'));

    // 1 admin + 1 inventory_manager + 2 technicians + 1 customer = 5 users
    expect(userInserts).toHaveLength(5);
    const roles = userInserts.map(([, params]) => params[5]);
    expect(roles.filter((r) => r === 'admin')).toHaveLength(1);
    expect(roles.filter((r) => r === 'inventory_manager')).toHaveLength(1);
    expect(roles.filter((r) => r === 'technician')).toHaveLength(2);
    expect(roles.filter((r) => r === 'customer')).toHaveLength(1);

    // Every insert uses ON CONFLICT DO NOTHING
    for (const [sql] of [...userInserts, ...techProfileInserts, ...inventoryInserts, ...shopInserts]) {
      expect(sql.toUpperCase()).toContain('ON CONFLICT');
      expect(sql.toUpperCase()).toContain('DO NOTHING');
    }

    // 2 verified technicians: Dhanmondi and Mirpur
    expect(techProfileInserts).toHaveLength(2);
    const areas = techProfileInserts.map(([, params]) => params[1]);
    expect(areas).toEqual(expect.arrayContaining(['Dhanmondi', 'Mirpur']));
    for (const [, params] of techProfileInserts) {
      expect(params[5]).toBe(true); // is_verified
    }

    // 5 inventory parts
    expect(inventoryInserts).toHaveLength(5);

    // 2 partner shops
    expect(shopInserts).toHaveLength(2);

    expect(result).toEqual({
      users: 5,
      technicians: 2,
      inventory: 5,
      partnerShops: 2,
    });
  });

  test('remains idempotent when users already exist (ON CONFLICT returns empty rows)', async () => {
    let selectCount = 0;
    mockPool.query = jest.fn(async (sql) => {
      if (typeof sql === 'string' && sql.includes('SELECT user_id FROM users WHERE email')) {
        selectCount += 1;
        return { rows: [{ user_id: `existing-tech-${selectCount}` }] };
      }
      return { rows: [] };
    });

    await expect(seedDatabase(mockPool)).resolves.toEqual({
      users: 5,
      technicians: 2,
      inventory: 5,
      partnerShops: 2,
    });

    const techProfileInserts = mockPool.query.mock.calls.filter(([sql]) =>
      sql.includes('INSERT INTO technician_profiles')
    );
    expect(techProfileInserts).toHaveLength(2);
    expect(techProfileInserts[0][1][0]).toBe('existing-tech-1');
    expect(techProfileInserts[1][1][0]).toBe('existing-tech-2');
  });

  test('throws cleanly when pool is invalid or a query fails', async () => {
    await expect(seedDatabase(null)).rejects.toThrow('PostgreSQL pool');

    mockPool.query.mockRejectedValueOnce(new Error('Database connection lost'));
    await expect(seedDatabase(mockPool)).rejects.toThrow('Database connection lost');
  });
});
