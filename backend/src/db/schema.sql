-- FixitNow PostgreSQL Schema (3NF + JSONB)
-- Aligned with docs/ARCHITECTURE.md Section 4

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('customer', 'technician', 'inventory_manager', 'admin');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE booking_status AS ENUM (
        'assigned', 'emergency_reschedule', 'admin_queue', 'en_route',
        'diagnosing', 'quote_sent', 'quote_approved', 'parts_pickup',
        'repair_completed', 'paid', 'disputed', 'cancelled'
    );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE payment_status AS ENUM ('unpaid', 'paid', 'refunded');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS users (
    user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    phone VARCHAR(20) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role user_role NOT NULL DEFAULT 'customer',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS technician_profiles (
    tech_id UUID PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
    operating_area VARCHAR(100) NOT NULL,
    skills JSONB NOT NULL DEFAULT '[]',
    nid_number VARCHAR(30),
    document_url TEXT,
    is_verified BOOLEAN DEFAULT FALSE,
    rating_avg NUMERIC(3,2) DEFAULT 5.00,
    late_leave_count INT DEFAULT 0,
    working_hours JSONB NOT NULL DEFAULT '{"days":["Sun","Mon","Tue","Wed","Thu"],"start":"10:00","end":"18:00"}',
    emergency_leave JSONB NOT NULL DEFAULT '{"active": false, "start": null, "end": null, "reason": null}'
);

CREATE TABLE IF NOT EXISTS inventory (
    part_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    part_name VARCHAR(150) NOT NULL,
    sku_code VARCHAR(50) UNIQUE NOT NULL,
    category VARCHAR(50) NOT NULL,
    brand VARCHAR(50) NOT NULL,
    stock_quantity INT NOT NULL DEFAULT 0,
    unit_price_standard NUMERIC(10,2) NOT NULL,
    reorder_threshold INT DEFAULT 5,
    is_active BOOLEAN DEFAULT TRUE,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS partner_shops (
    shop_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_name VARCHAR(150) NOT NULL,
    area VARCHAR(100) NOT NULL,
    location_address TEXT NOT NULL,
    contact_phone VARCHAR(20) NOT NULL,
    is_active BOOLEAN DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS bookings (
    booking_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL REFERENCES users(user_id),
    tech_id UUID REFERENCES technician_profiles(tech_id),
    service_type VARCHAR(100) NOT NULL,
    issue_description TEXT NOT NULL,
    area VARCHAR(100) NOT NULL,
    street_address TEXT NOT NULL,
    landmark VARCHAR(150) NOT NULL,
    scheduled_slot TIMESTAMPTZ NOT NULL,
    status booking_status DEFAULT 'assigned',
    completion_otp VARCHAR(4) NOT NULL,
    otp_attempts INT DEFAULT 0,
    quotation JSONB DEFAULT NULL,
    quote_expires_at TIMESTAMPTZ DEFAULT NULL,
    partner_shop_id UUID REFERENCES partner_shops(shop_id),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_unique_active_slot
    ON bookings (tech_id, scheduled_slot)
    WHERE tech_id IS NOT NULL
      AND status NOT IN ('cancelled', 'emergency_reschedule', 'admin_queue', 'paid', 'disputed');

CREATE TABLE IF NOT EXISTS invoices (
    invoice_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID UNIQUE NOT NULL REFERENCES bookings(booking_id),
    service_fee NUMERIC(10,2) NOT NULL,
    procurement_fee NUMERIC(10,2) DEFAULT 0.00,
    parts_total NUMERIC(10,2) DEFAULT 0.00,
    platform_commission NUMERIC(10,2) NOT NULL,
    total_amount NUMERIC(10,2) NOT NULL,
    payment_status payment_status DEFAULT 'unpaid',
    transaction_ref VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reviews (
    review_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID UNIQUE NOT NULL REFERENCES bookings(booking_id),
    customer_id UUID NOT NULL REFERENCES users(user_id),
    tech_id UUID NOT NULL REFERENCES technician_profiles(tech_id),
    rating INT CHECK (rating >= 1 AND rating <= 5),
    comment TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
