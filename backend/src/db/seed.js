const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');

const DEFAULT_SEED_PASSWORD = process.env.SEED_DEFAULT_PASSWORD || 'FixitNow@2026';

const SEED_USERS = [
  {
    user_id: '00000000-0000-4000-8000-000000000001',
    full_name: 'FixitNow Admin',
    email: 'admin@fixitnow.bd',
    phone: '+8801700000001',
    role: 'admin',
  },
  {
    user_id: '00000000-0000-4000-8000-000000000002',
    full_name: 'Inventory Manager',
    email: 'inventory@fixitnow.bd',
    phone: '+8801700000002',
    role: 'inventory_manager',
  },
  {
    user_id: '00000000-0000-4000-8000-000000000003',
    full_name: 'Tariqul Islam',
    email: 'tech.dhanmondi@fixitnow.bd',
    phone: '+8801700000003',
    role: 'technician',
    profile: {
      operating_area: 'Dhanmondi',
      skills: ['Laptop Repair', 'SSD Upgrade', 'Thermal Service'],
      nid_number: '1995012345678',
      document_url: 'https://example.com/docs/tech-dhanmondi-nid.pdf',
      is_verified: true,
    },
  },
  {
    user_id: '00000000-0000-4000-8000-000000000004',
    full_name: 'Mahmudul Hasan',
    email: 'tech.mirpur@fixitnow.bd',
    phone: '+8801700000004',
    role: 'technician',
    profile: {
      operating_area: 'Mirpur',
      skills: ['Desktop Repair', 'Display Replacement', 'Power Supply'],
      nid_number: '1996098765432',
      document_url: 'https://example.com/docs/tech-mirpur-nid.pdf',
      is_verified: true,
    },
  },
  {
    user_id: '00000000-0000-4000-8000-000000000005',
    full_name: 'Nusrat Jahan',
    email: 'customer@fixitnow.bd',
    phone: '+8801700000005',
    role: 'customer',
  },
];

const SEED_INVENTORY = [
  {
    part_name: 'Samsung 980 500GB NVMe SSD',
    sku_code: 'SKU-SSD-500',
    category: 'SSD',
    brand: 'Samsung',
    stock_quantity: 20,
    unit_price_standard: 5200.0,
    reorder_threshold: 5,
  },
  {
    part_name: 'Crucial 16GB DDR4 3200MHz RAM',
    sku_code: 'SKU-RAM-16D4',
    category: 'RAM',
    brand: 'Crucial',
    stock_quantity: 18,
    unit_price_standard: 4100.0,
    reorder_threshold: 5,
  },
  {
    part_name: 'Dell Inspiron 15 4-Cell Battery',
    sku_code: 'SKU-BAT-DEL15',
    category: 'Battery',
    brand: 'Dell',
    stock_quantity: 10,
    unit_price_standard: 3600.0,
    reorder_threshold: 3,
  },
  {
    part_name: 'Arctic MX-4 Thermal Paste 4g',
    sku_code: 'SKU-THM-MX4',
    category: 'Cooling',
    brand: 'Arctic',
    stock_quantity: 35,
    unit_price_standard: 850.0,
    reorder_threshold: 8,
  },
  {
    part_name: '15.6" FHD IPS Laptop Display Panel',
    sku_code: 'SKU-DSP-156FHD',
    category: 'Display',
    brand: 'BOE',
    stock_quantity: 8,
    unit_price_standard: 6800.0,
    reorder_threshold: 2,
  },
];

const SEED_PARTNER_SHOPS = [
  {
    shop_id: '10000000-0000-4000-8000-000000000001',
    shop_name: 'Star Tech Dhanmondi Partner Hub',
    area: 'Dhanmondi',
    location_address: 'House 12, Road 27, Dhanmondi, Dhaka 1209',
    contact_phone: '+8801800000001',
    is_active: true,
  },
  {
    shop_id: '10000000-0000-4000-8000-000000000002',
    shop_name: 'Ryans Mirpur-10 Hardware Desk',
    area: 'Mirpur',
    location_address: 'Plot 45, Mirpur Road, Section 10, Dhaka 1216',
    contact_phone: '+8801800000002',
    is_active: true,
  },
];

/**
 * Applies schema.sql and idempotently seeds baseline FixitNow records.
 * @param {import('pg').Pool} pool
 * @returns {Promise<{users: number, technicians: number, inventory: number, partnerShops: number}>}
 */
async function seedDatabase(pool) {
  if (!pool || typeof pool.query !== 'function') {
    throw new TypeError('A valid PostgreSQL pool with query() is required');
  }

  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  await pool.query(schemaSql);

  const passwordHash = await bcrypt.hash(DEFAULT_SEED_PASSWORD, 10);

  let technicianCount = 0;

  for (const user of SEED_USERS) {
    const insertResult = await pool.query(
      `INSERT INTO users (user_id, full_name, email, phone, password_hash, role)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT DO NOTHING
       RETURNING user_id`,
      [user.user_id, user.full_name, user.email, user.phone, passwordHash, user.role]
    );

    if (user.profile) {
      let techId = insertResult?.rows?.[0]?.user_id;
      if (!techId) {
        const existingUser = await pool.query(
          'SELECT user_id FROM users WHERE email = $1',
          [user.email]
        );
        techId = existingUser?.rows?.[0]?.user_id;
      }

      if (techId) {
        await pool.query(
          `INSERT INTO technician_profiles (tech_id, operating_area, skills, nid_number, document_url, is_verified)
           VALUES ($1, $2, $3::jsonb, $4, $5, $6)
           ON CONFLICT DO NOTHING`,
          [
            techId,
            user.profile.operating_area,
            JSON.stringify(user.profile.skills),
            user.profile.nid_number,
            user.profile.document_url,
            user.profile.is_verified,
          ]
        );
        technicianCount += 1;
      }
    }
  }

  for (const part of SEED_INVENTORY) {
    await pool.query(
      `INSERT INTO inventory (part_name, sku_code, category, brand, stock_quantity, unit_price_standard, reorder_threshold)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT DO NOTHING`,
      [
        part.part_name,
        part.sku_code,
        part.category,
        part.brand,
        part.stock_quantity,
        part.unit_price_standard,
        part.reorder_threshold,
      ]
    );
  }

  for (const shop of SEED_PARTNER_SHOPS) {
    await pool.query(
      `INSERT INTO partner_shops (shop_id, shop_name, area, location_address, contact_phone, is_active)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT DO NOTHING`,
      [
        shop.shop_id,
        shop.shop_name,
        shop.area,
        shop.location_address,
        shop.contact_phone,
        shop.is_active,
      ]
    );
  }

  return {
    users: SEED_USERS.length,
    technicians: technicianCount,
    inventory: SEED_INVENTORY.length,
    partnerShops: SEED_PARTNER_SHOPS.length,
  };
}

if (require.main === module) {
  const pool = require('../config/db');
  seedDatabase(pool)
    .then((summary) => {
      console.log('Database seeded successfully:', summary);
    })
    .catch((err) => {
      console.error('Database seed failed:', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      if (typeof pool.end === 'function') {
        await pool.end();
      }
    });
}

module.exports = { seedDatabase };
