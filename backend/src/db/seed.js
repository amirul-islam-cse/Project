const bcrypt = require('bcrypt');

const DEFAULT_SEED_PASSWORD = process.env.SEED_DEFAULT_PASSWORD || 'FixitNow@2026';

const SEED_USERS = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    full_name: 'FixitNow Admin',
    email: 'admin@fixitnow.bd',
    phone: '+8801700000001',
    role: 'admin',
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    full_name: 'Inventory Manager',
    email: 'inventory@fixitnow.bd',
    phone: '+8801700000002',
    role: 'inventory_manager',
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    full_name: 'Tariqul Islam',
    email: 'tech.dhanmondi@fixitnow.bd',
    phone: '+8801700000003',
    role: 'technician',
    profile: {
      verification_status: 'verified',
      verified_by: '00000000-0000-4000-8000-000000000001',
      is_online: true,
      current_lat: 23.7461,
      current_lng: 90.3742,
      rating_avg: 4.9,
      rating_count: 14,
    },
  },
  {
    id: '00000000-0000-4000-8000-000000000004',
    full_name: 'Mahmudul Hasan',
    email: 'tech.mirpur@fixitnow.bd',
    phone: '+8801700000004',
    role: 'technician',
    profile: {
      verification_status: 'verified',
      verified_by: '00000000-0000-4000-8000-000000000001',
      is_online: true,
      current_lat: 23.8069,
      current_lng: 90.3687,
      rating_avg: 4.8,
      rating_count: 9,
    },
  },
  {
    id: '00000000-0000-4000-8000-000000000005',
    full_name: 'Nusrat Jahan',
    email: 'customer@fixitnow.bd',
    phone: '+8801700000005',
    role: 'customer',
  },
];

const SEED_SERVICE_CATEGORIES = [
  {
    id: '10000000-0000-4000-8000-000000000001',
    name: 'Laptop Screen & Display Repair',
    description: 'Doorstep LCD/LED panel replacement and display cable diagnostics.',
    base_price: 800,
    estimated_duration_mins: 90,
  },
  {
    id: '10000000-0000-4000-8000-000000000002',
    name: 'SSD & RAM Upgrade',
    description: 'NVMe/SATA SSD installation, RAM expansion, and OS migration.',
    base_price: 500,
    estimated_duration_mins: 60,
  },
  {
    id: '10000000-0000-4000-8000-000000000003',
    name: 'Custom PC Assembly & Thermal Service',
    description: 'Full desktop build, cable management, and thermal paste repasting.',
    base_price: 1200,
    estimated_duration_mins: 120,
  },
  {
    id: '10000000-0000-4000-8000-000000000004',
    name: 'Router & Network Troubleshooting',
    description: 'Wi-Fi router configuration, LAN cabling, and connectivity fixes.',
    base_price: 400,
    estimated_duration_mins: 45,
  },
];

const SEED_PARTS_INVENTORY = [
  {
    id: '20000000-0000-4000-8000-000000000001',
    sku: 'SSD-SAM-980-500',
    name: 'Samsung 980 500GB NVMe SSD',
    unit_price: 4500,
    warehouse_stock_qty: 12,
    reorder_threshold: 4,
    updated_by: '00000000-0000-4000-8000-000000000002',
  },
  {
    id: '20000000-0000-4000-8000-000000000002',
    sku: 'SSD-KIN-NV2-250',
    name: 'Kingston NV2 250GB NVMe SSD',
    unit_price: 2600,
    warehouse_stock_qty: 18,
    reorder_threshold: 5,
    updated_by: '00000000-0000-4000-8000-000000000002',
  },
  {
    id: '20000000-0000-4000-8000-000000000003',
    sku: 'RAM-CRU-D4-8G',
    name: 'Crucial 8GB DDR4 3200MHz SODIMM',
    unit_price: 2200,
    warehouse_stock_qty: 20,
    reorder_threshold: 5,
    updated_by: '00000000-0000-4000-8000-000000000002',
  },
  {
    id: '20000000-0000-4000-8000-000000000004',
    sku: 'THM-ARC-MX4-4G',
    name: 'Arctic MX-4 Thermal Paste (4g)',
    unit_price: 650,
    warehouse_stock_qty: 30,
    reorder_threshold: 8,
    updated_by: '00000000-0000-4000-8000-000000000002',
  },
  {
    id: '20000000-0000-4000-8000-000000000005',
    sku: 'LCD-156-FHD-IPS',
    name: '15.6" FHD IPS Laptop Display Panel',
    unit_price: 6800,
    warehouse_stock_qty: 6,
    reorder_threshold: 2,
    updated_by: '00000000-0000-4000-8000-000000000002',
  },
];

async function seedDatabase(dbPool) {
  if (!dbPool || typeof dbPool.query !== 'function') {
    throw new Error('A valid pg Pool instance is required for seeding.');
  }

  const passwordHash = await bcrypt.hash(DEFAULT_SEED_PASSWORD, 10);
  let technicianCount = 0;

  for (const user of SEED_USERS) {
    await dbPool.query(
      `INSERT INTO users (id, role, full_name, email, phone, password_hash)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (email) DO NOTHING`,
      [user.id, user.role, user.full_name, user.email, user.phone, passwordHash]
    );

    if (user.role === 'technician' && user.profile) {
      await dbPool.query(
        `INSERT INTO technician_profiles (
           technician_id, verification_status, verified_by, verified_at,
           is_online, current_lat, current_lng, location_updated_at, rating_avg, rating_count
         )
         VALUES ($1, $2, $3, NOW(), $4, $5, $6, NOW(), $7, $8)
         ON CONFLICT (technician_id) DO NOTHING`,
        [
          user.id,
          user.profile.verification_status,
          user.profile.verified_by,
          user.profile.is_online,
          user.profile.current_lat,
          user.profile.current_lng,
          user.profile.rating_avg,
          user.profile.rating_count,
        ]
      );
      technicianCount += 1;
    }
  }

  for (const cat of SEED_SERVICE_CATEGORIES) {
    await dbPool.query(
      `INSERT INTO service_categories (id, name, description, base_price, estimated_duration_mins)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (name) DO NOTHING`,
      [cat.id, cat.name, cat.description, cat.base_price, cat.estimated_duration_mins]
    );
  }

  for (const part of SEED_PARTS_INVENTORY) {
    await dbPool.query(
      `INSERT INTO parts_inventory (id, sku, name, unit_price, warehouse_stock_qty, reorder_threshold, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (sku) DO NOTHING`,
      [
        part.id,
        part.sku,
        part.name,
        part.unit_price,
        part.warehouse_stock_qty,
        part.reorder_threshold,
        part.updated_by,
      ]
    );
  }

  return {
    users: SEED_USERS.length,
    technicians: technicianCount,
    serviceCategories: SEED_SERVICE_CATEGORIES.length,
    partsInventory: SEED_PARTS_INVENTORY.length,
  };
}

if (require.main === module) {
  const pool = require('../config/db');
  seedDatabase(pool)
    .then((summary) => {
      console.log('Database seeded successfully:', summary);
      return pool.end();
    })
    .catch((err) => {
      console.error('Database seed failed:', err);
      pool.end().finally(() => process.exit(1));
    });
}

module.exports = {
  seedDatabase,
  SEED_USERS,
  SEED_SERVICE_CATEGORIES,
  SEED_PARTS_INVENTORY,
};
