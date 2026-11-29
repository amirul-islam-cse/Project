# FixitNow MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and deploy the complete FixitNow on-demand hardware repair platform (Customer, Technician, Inventory Manager, Admin) across Vercel, Render, and Supabase.

**Architecture:** Next.js App Router frontend on Vercel communicating via JWT-authenticated REST APIs with a Node.js/Express.js backend on Render, backed by Supabase PostgreSQL (3NF + JSONB) and Stripe Test Mode for sandbox payments.

**Tech Stack:** Node.js, Express.js, PostgreSQL (`pg`), `jsonwebtoken`, `bcrypt`, `helmet`, `stripe`, Jest + Supertest (Backend); Next.js 14+, Tailwind CSS, `lucide-react` (Frontend).

**Spec:** [docs/ARCHITECTURE.md](file:///e:/Project/docs/ARCHITECTURE.md) and [docs/UI_DESIGN.md](file:///e:/Project/docs/UI_DESIGN.md)

## Global Constraints

- Four strict RBAC roles: `customer`, `technician`, `inventory_manager`, `admin`.
- Direct technician & fixed-slot selection (no broadcast race-condition queue).
- Quotations expire 10 minutes after submission (`quote_expires_at`); customers can swap or remove parts before approving.
- Completion OTP is 4 digits; maximum 3 failed verification attempts before locking booking to `disputed`.
- UI must follow `design-system/fixitnow/MASTER.md` (Flat Design, `#1E40AF` primary, `#EA580C` CTA, no emoji icons).

## Review Focus

- Booking a slot that overlaps with a technician's active `emergency_leave` window must return `409 Conflict`.
- Technician submitting a 4th wrong `completion_otp` must lock the booking to `disputed` and prevent further attempts.
- Customer attempting to customize a quotation after `quote_expires_at` must return `400 Bad Request` ("Quotation expired").
- Non-admin user calling `/api/admin/*` or `/api/inventory/parts` (POST/PUT) must receive `403 Forbidden`.
- `GET /api/health` must return `200 OK` with database ping status for Render cold-start prevention.

---

### Task 1: Backend Scaffold, Supabase Pool & Health Check

**Files:**
- Create: `backend/package.json`
- Create: `backend/src/config/db.js`
- Create: `backend/src/app.js`
- Create: `backend/src/server.js`
- Test: `backend/tests/health.test.js`

**Interfaces:**
- Produces: `pool` (`pg.Pool` instance in `db.js`), `app` (Express app in `app.js`)

- [ ] **Step 1: Initialize `backend/package.json` with dependencies (`express`, `pg`, `cors`, `helmet`, `dotenv`, `jsonwebtoken`, `bcrypt`, `stripe`, and devDependencies `jest`, `supertest`)**
- [ ] **Step 2: Write the failing test in `backend/tests/health.test.js`**
```javascript
const request = require('supertest');
const app = require('../src/app');

test('GET /api/health returns 200 and db status', async () => {
  const res = await request(app).get('/api/health');
  expect(res.statusCode).toBe(200);
  expect(res.body).toHaveProperty('status', 'ok');
});
```
- [ ] **Step 3: Run `cd backend && npm test` to verify it fails**
Expected: FAIL with module not found.
- [ ] **Step 4: Implement `db.js` (`pg.Pool` using `process.env.DATABASE_URL`), `app.js` (`helmet()`, `cors()`, `express.json()`, `/api/health`), and `server.js`**
- [ ] **Step 5: Run `cd backend && npm test` to verify PASS, then commit**

---

### Task 2: Database Migration & Seed Script

**Files:**
- Create: `backend/src/db/schema.sql`
- Create: `backend/src/db/seed.js`

**Interfaces:**
- Consumes: `pool` from `backend/src/config/db.js`
- Produces: PostgreSQL tables (`users`, `technician_profiles`, `inventory`, `partner_shops`, `bookings`, `invoices`, `reviews`)

- [ ] **Step 1: Write `backend/src/db/schema.sql` using the exact 3NF + JSONB schema from `docs/ARCHITECTURE.md`**
- [ ] **Step 2: Write `backend/src/db/seed.js` to insert 1 admin, 1 inventory_manager, 2 verified technicians (Dhanmondi & Mirpur), 1 customer, 5 inventory parts, and 2 partner shops**
- [ ] **Step 3: Run `node backend/src/db/seed.js` against Supabase and verify rows exist**
- [ ] **Step 4: Commit schema and seed script**

---

### Task 3: Authentication & Strict RBAC Middleware

**Files:**
- Create: `backend/src/middleware/auth.js`
- Create: `backend/src/routes/authRoutes.js`
- Create: `backend/src/controllers/authController.js`
- Test: `backend/tests/auth.test.js`

**Interfaces:**
- Produces: `authenticateJWT(req, res, next)`, `authorizeRoles(...roles)`

- [ ] **Step 1: Write failing tests in `backend/tests/auth.test.js` for:**
  - `POST /api/auth/register` (creates `customer` or `technician`, hashes password with `bcrypt`)
  - `POST /api/auth/login` (returns JWT with `user_id`, `role`)
  - `authorizeRoles('admin')` rejecting a `customer` token with `403`
- [ ] **Step 2: Run `npm test -- tests/auth.test.js` and verify FAIL**
- [ ] **Step 3: Implement `auth.js`, `authController.js`, and `authRoutes.js` and mount `/api/auth` in `app.js`**
- [ ] **Step 4: Run `npm test -- tests/auth.test.js` and verify PASS, then commit**

---

### Task 4: Technician Schedule, Fixed Slots & Emergency Leave

**Files:**
- Create: `backend/src/routes/technicianRoutes.js`
- Create: `backend/src/controllers/technicianController.js`
- Create: `backend/src/services/scheduleService.js`
- Test: `backend/tests/technicianSchedule.test.js`

**Interfaces:**
- Consumes: `authenticateJWT`, `authorizeRoles`, `pool`
- Produces: `isSlotAvailable(techId, scheduledSlot)`

- [ ] **Step 1: Write failing tests in `backend/tests/technicianSchedule.test.js` verifying:**
  - `POST /api/technicians/schedule` updates `working_hours`
  - `POST /api/technicians/emergency-leave` sets `emergency_leave` window and transitions overlapping `assigned` bookings to `emergency_reschedule`
  - Leaving within 2 hours of an assigned booking increments `late_leave_count`
- [ ] **Step 2: Run test to verify FAIL**
- [ ] **Step 3: Implement `scheduleService.js`, `technicianController.js`, and `technicianRoutes.js`**
- [ ] **Step 4: Run test to verify PASS, then commit**

---

### Task 5: Customer Discovery, Direct Booking & Emergency Reassignment

**Files:**
- Create: `backend/src/routes/bookingRoutes.js`
- Create: `backend/src/controllers/bookingController.js`
- Test: `backend/tests/booking.test.js`

**Interfaces:**
- Consumes: `isSlotAvailable`, `authenticateJWT`, `authorizeRoles`
- Produces: Booking creation (`completion_otp` 4-digit generation) and reassignment endpoints

- [ ] **Step 1: Write failing tests in `backend/tests/booking.test.js` for:**
  - `GET /api/technicians?area=Dhanmondi` returns verified technicians only
  - `POST /api/bookings` creates booking with 4-digit `completion_otp` and returns `409` if slot falls in `emergency_leave` or is already booked
  - `PATCH /api/bookings/:id/reassign` lets customer pick a new technician OR pass `mode: 'admin_queue'`
- [ ] **Step 2: Run test to verify FAIL**
- [ ] **Step 3: Implement `bookingController.js` and `bookingRoutes.js`**
- [ ] **Step 4: Run test to verify PASS, then commit**

---

### Task 6: Interactive Quotation Builder & Customer Part-Swapping

**Files:**
- Create: `backend/src/services/quotationService.js`
- Modify: `backend/src/controllers/bookingController.js`
- Modify: `backend/src/routes/bookingRoutes.js`
- Test: `backend/tests/quotation.test.js`

**Interfaces:**
- Produces: `POST /api/bookings/:id/quotation`, `PATCH /api/bookings/:id/quotation/customize`

- [ ] **Step 1: Write failing tests in `backend/tests/quotation.test.js` for:**
  - Technician submits quote with `service_fee`, `procurement_fee`, and `parts` array $\to$ sets `quote_expires_at` (+10 mins)
  - Customer swaps a part ID or removes a part $\to$ recalculates total from `inventory.unit_price_standard` and sets `approved: true`
  - Attempting to customize after `quote_expires_at` returns `400`
- [ ] **Step 2: Run test to verify FAIL**
- [ ] **Step 3: Implement `quotationService.js` and wire routes**
- [ ] **Step 4: Run test to verify PASS, then commit**

---

### Task 7: Inventory Manager & Partner Shop Management

**Files:**
- Create: `backend/src/routes/inventoryRoutes.js`
- Create: `backend/src/controllers/inventoryController.js`
- Test: `backend/tests/inventory.test.js`

**Interfaces:**
- Consumes: `authenticateJWT`, `authorizeRoles('inventory_manager', 'admin')`

- [ ] **Step 1: Write failing tests in `backend/tests/inventory.test.js` for:**
  - `GET /api/inventory/parts?category=SSD` returns filtered parts (public/authenticated)
  - `POST /api/inventory/parts` succeeds for `inventory_manager` and returns `403` for `customer`
  - `POST /api/inventory/partner-shops` creates partner shop
- [ ] **Step 2: Run test to verify FAIL**
- [ ] **Step 3: Implement `inventoryController.js` and `inventoryRoutes.js`**
- [ ] **Step 4: Run test to verify PASS, then commit**

---

### Task 8: Completion OTP Verification & Stripe Sandbox Payment

**Files:**
- Create: `backend/src/services/paymentService.js`
- Modify: `backend/src/controllers/bookingController.js`
- Modify: `backend/src/routes/bookingRoutes.js`
- Test: `backend/tests/otpAndPayment.test.js`

**Interfaces:**
- Consumes: `stripe` SDK (Test Mode)
- Produces: `POST /api/bookings/:id/verify-otp`, `POST /api/bookings/:id/pay`, `POST /api/bookings/:id/review`

- [ ] **Step 1: Write failing tests in `backend/tests/otpAndPayment.test.js` for:**
  - 3 wrong OTPs increment `otp_attempts` and lock booking to `disputed` on 3rd failure
  - Correct OTP transitions booking to `repair_completed`
  - `POST /api/bookings/:id/pay` creates `invoices` record with 15% `platform_commission` and sets status to `paid`
- [ ] **Step 2: Run test to verify FAIL**
- [ ] **Step 3: Implement OTP guard and `paymentService.js`**
- [ ] **Step 4: Run test to verify PASS, then commit**

---

### Task 9: Admin Verification, Emergency Queue & Analytics

**Files:**
- Create: `backend/src/routes/adminRoutes.js`
- Create: `backend/src/controllers/adminController.js`
- Test: `backend/tests/admin.test.js`

**Interfaces:**
- Consumes: `authenticateJWT`, `authorizeRoles('admin')`

- [ ] **Step 1: Write failing tests in `backend/tests/admin.test.js` for:**
  - `PATCH /api/admin/technicians/:id/verify` approves technician
  - `GET /api/admin/emergency-queue` lists `admin_queue` bookings
  - `POST /api/admin/reassign-booking` assigns new technician
  - `GET /api/admin/analytics/revenue` returns total bookings and commission sum
- [ ] **Step 2: Run test to verify FAIL**
- [ ] **Step 3: Implement `adminController.js` and `adminRoutes.js`**
- [ ] **Step 4: Run test to verify PASS, then commit**

---

### Task 10: Next.js Frontend Shell & Design Tokens

**Files:**
- Create: `frontend/package.json`
- Create: `frontend/src/app/globals.css` (importing `design-system/fixitnow/tokens.css` variables + `Inter` & `JetBrains Mono`)
- Create: `frontend/src/lib/api.js` (Fetch wrapper attaching JWT Bearer token)
- Create: `frontend/src/app/login/page.tsx` & `frontend/src/app/register/page.tsx`

- [ ] **Step 1: Scaffold Next.js App Router with Tailwind CSS and `lucide-react`**
- [ ] **Step 2: Configure `globals.css` with `MASTER.md` colors (`#1E40AF`, `#EA580C`, `#EFF6FF`)**
- [ ] **Step 3: Build Login & Register pages with role redirect (`customer` $\to$ `/technicians`, `technician` $\to$ `/technician/dashboard`, `inventory_manager` $\to$ `/inventory/catalog`, `admin` $\to$ `/admin/overview`)**
- [ ] **Step 4: Run `cd frontend && npm run build` and verify zero TypeScript/build errors, then commit**

---

### Task 11: Customer Portal Pages

**Files:**
- Create: `frontend/src/app/technicians/page.tsx`
- Create: `frontend/src/app/technicians/[id]/book/page.tsx`
- Create: `frontend/src/app/bookings/[id]/page.tsx`
- Create: `frontend/src/app/bookings/[id]/quotation/page.tsx`
- Create: `frontend/src/app/catalog/parts/page.tsx`

- [ ] **Step 1: Implement Technician Discovery & Slot Booking pages**
- [ ] **Step 2: Implement Booking Tracker with 5-second status polling and Emergency Reschedule modal**
- [ ] **Step 3: Implement Interactive Quotation page with `[Change]` redirect to `/catalog/parts` and live total recalculation**
- [ ] **Step 4: Implement Completion OTP reveal card, Stripe Sandbox checkout button, and Review modal**
- [ ] **Step 5: Run `npm run lint && npm run build`, then commit**

---

### Task 12: Technician Mobile PWA Pages

**Files:**
- Create: `frontend/src/app/technician/dashboard/page.tsx`
- Create: `frontend/src/app/technician/schedule/page.tsx`
- Create: `frontend/src/app/technician/job/[id]/page.tsx`

- [ ] **Step 1: Build mobile-first Technician Dashboard and Schedule/Emergency Leave toggle**
- [ ] **Step 2: Build Job State progression (`En Route` $\to$ `Diagnosing` $\to$ `Quote Builder` $\to$ `Partner Shop Pickup` $\to$ `4-Digit OTP Entry`)**
- [ ] **Step 3: Run `npm run lint && npm run build`, then commit**

---

### Task 13: Inventory Manager & Admin Dashboard Pages

**Files:**
- Create: `frontend/src/app/inventory/catalog/page.tsx`
- Create: `frontend/src/app/inventory/partner-shops/page.tsx`
- Create: `frontend/src/app/admin/overview/page.tsx`
- Create: `frontend/src/app/admin/emergency-queue/page.tsx`

- [ ] **Step 1: Build Inventory Parts CRUD table & Partner Shops manager**
- [ ] **Step 2: Build Admin Overview KPIs, Technician Verification queue, and Emergency Queue reassignment table**
- [ ] **Step 3: Run `npm run lint && npm run build` and verify full end-to-end flow, then commit**
