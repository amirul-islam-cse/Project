# FixitNow — System Architecture & Gap Resolution

## 1. High-Level Deployment Topology

```mermaid
flowchart LR
    User["Customer / Technician / Admin / Inventory"] -->|HTTPS| Vercel["Frontend: Next.js App Router (Vercel)"]
    Vercel -->|REST API + JWT| Render["Backend: Node.js + Express.js (Render)"]
    Render -->|SQL / Pooler| Supabase["Database: PostgreSQL 15+ (Supabase)"]
    Render -->|Test Mode API| Stripe["Payment Gateway: Stripe Sandbox"]
    Cron["UptimeRobot / CronJob (10m)"] -->|GET /api/health| Render
```

### Why This Stack?
* **Vercel (Frontend):** Instant CI/CD, global CDN, optimal for Next.js App Router and Tailwind CSS.
* **Render (Backend):** Continuous Node.js process supports Express middleware, long-running jobs, and optional Socket.IO without serverless timeout issues.
* **Supabase (Database):** Managed PostgreSQL 15+ with free tier, native `JSONB` support, and connection pooling.
* **Stripe Test Mode (Payments):** Free sandbox with instant test cards (`4242...`) and no merchant license barrier.

---

## 2. Gap Resolutions (Filling All Plan & SRS Gaps)

| # | Identified Gap | Resolution & Concrete Rule |
| :--- | :--- | :--- |
| 1 | **Timeline Discrepancy** (48h in SRS vs 5 weeks in Proposal) | Standardized to a **5-week sprint schedule** (Week 1: DB & Auth; Week 2: Scheduling & Booking; Week 3: Quotation & Inventory; Week 4: OTP & Stripe; Week 5: Admin, Polish & Deployment). |
| 2 | **Unlabelled ERD Entities** (`Untitled-Entity-1`, `Untitled-Entity`) | Replaced with **`reviews`** (1–5 star ratings + comments) and **`invoices`** (itemized breakdown + payment status + commission). |
| 3 | **Dhaka Address Ambiguity** (Messes/narrow lanes) | `bookings` stores structured `area` (e.g., Dhanmondi, Mirpur, Uttara), `street_address`, and `landmark` (required) so technicians can navigate easily. |
| 4 | **Quotation Waiting Timeout** | Quotations include `quote_expires_at` (10 minutes from submission). If expired, the technician can resend or cancel without penalty. |
| 5 | **Emergency Leave Abuse** | `technician_profiles` tracks `late_leave_count`. Activating leave within 2 hours of an `assigned` slot increments the counter; >2 flags the profile for Admin review. |
| 6 | **Orphaned Bookings on Leave** | Booking transitions to `emergency_reschedule`. Customer sees 2 buttons: **"Pick Another Technician"** (self-service) or **"Let Admin Assign"** (enters Admin Emergency Queue with 15-min SLA). |
| 7 | **OTP Brute-Force Risk** | `bookings` tracks `otp_attempts` (default `0`). 3 wrong attempts lock the booking (`disputed`) and alert Admin. |
| 8 | **Part Return / Shop Stock-Out** | `quotation.parts` items track `pickup_status` (`pending`, `collected`, `installed`, `returned`). If customer cancels post-pickup, technician logs `returned` at the partner shop. |
| 9 | **Render Free-Tier Cold Start** | Implemented `GET /api/health` returning `{ status: "ok", db: "connected" }` pinged every 10 minutes via UptimeRobot. |

---

## 3. Role-Based Access Control (RBAC) Matrix

All protected routes pass through `authenticateJWT` followed by `authorizeRoles(...allowedRoles)`:

| Endpoint Group | `customer` | `technician` | `inventory_manager` | `admin` |
| :--- | :---: | :---: | :---: | :---: |
| `GET /api/technicians` | Read | Read | - | Read |
| `POST /api/bookings` | Create | - | - | Read |
| `PATCH /api/bookings/:id/reassign` | Update (self) | - | - | Update (any) |
| `POST /api/technicians/schedule` | - | Update (self) | - | Read |
| `POST /api/technicians/emergency-leave` | - | Update (self) | - | Read |
| `POST /api/bookings/:id/quotation` | - | Create | - | Read |
| `PATCH /api/bookings/:id/quotation/customize` | Update (self) | - | - | Read |
| `POST /api/bookings/:id/verify-otp` | - | Execute | - | Read |
| `POST /api/bookings/:id/pay` | Execute (self) | - | - | Read |
| `POST/PUT /api/inventory/parts` | - | - | Full CRUD | Full CRUD |
| `POST/PUT /api/inventory/partner-shops` | - | - | Full CRUD | Full CRUD |
| `PATCH /api/admin/technicians/:id/verify` | - | - | - | Execute |
| `GET /api/admin/emergency-queue` | - | - | - | Read/Assign |

---

## 4. PostgreSQL Schema (Supabase Ready)

```sql
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE user_role AS ENUM ('customer', 'technician', 'inventory_manager', 'admin');
CREATE TYPE booking_status AS ENUM (
    'assigned', 'emergency_reschedule', 'admin_queue', 'en_route',
    'diagnosing', 'quote_sent', 'quote_approved', 'parts_pickup',
    'repair_completed', 'paid', 'disputed', 'cancelled'
);
CREATE TYPE payment_status AS ENUM ('unpaid', 'paid', 'refunded');

CREATE TABLE users (
    user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    phone VARCHAR(20) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role user_role NOT NULL DEFAULT 'customer',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE technician_profiles (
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

CREATE TABLE inventory (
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

CREATE TABLE partner_shops (
    shop_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_name VARCHAR(150) NOT NULL,
    area VARCHAR(100) NOT NULL,
    location_address TEXT NOT NULL,
    contact_phone VARCHAR(20) NOT NULL,
    is_active BOOLEAN DEFAULT TRUE
);

CREATE TABLE bookings (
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

CREATE TABLE invoices (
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

CREATE TABLE reviews (
    review_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id UUID UNIQUE NOT NULL REFERENCES bookings(booking_id),
    customer_id UUID NOT NULL REFERENCES users(user_id),
    tech_id UUID NOT NULL REFERENCES technician_profiles(tech_id),
    rating INT CHECK (rating >= 1 AND rating <= 5),
    comment TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```
