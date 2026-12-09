const {
  seedDatabase,
  SEED_USERS,
  SEED_SERVICE_CATEGORIES,
  SEED_PARTS_INVENTORY,
} = require('../src/db/seed');

describe('seedDatabase', () => {
  test('inserts baseline users, technician profiles, service categories, and parts inventory idempotently', async () => {
    const mockPool = {
      query: jest.fn().mockResolvedValue({ rows: [] }),
    };

    const summary = await seedDatabase(mockPool);

    expect(summary).toEqual({
      users: SEED_USERS.length,
      technicians: 2,
      serviceCategories: SEED_SERVICE_CATEGORIES.length,
      partsInventory: SEED_PARTS_INVENTORY.length,
    });

    const expectedCalls =
      SEED_USERS.length + 2 + SEED_SERVICE_CATEGORIES.length + SEED_PARTS_INVENTORY.length;
    expect(mockPool.query).toHaveBeenCalledTimes(expectedCalls);
    expect(mockPool.query.mock.calls[0][0]).toContain('ON CONFLICT (email) DO NOTHING');
  });

  test('throws when pool is invalid', async () => {
    await expect(seedDatabase(null)).rejects.toThrow('A valid pg Pool instance is required');
  });
});
