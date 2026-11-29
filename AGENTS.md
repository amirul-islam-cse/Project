# AGENTS.md — FixitNow Project Guide

This repository contains **FixitNow**, an on-demand local hardware repair and technical service platform (CSE 3292 Software Development III).

## Team & Ownership
- **Backend & Architecture:** Amirul Islam (`42240201594`) — Express.js REST API, Supabase PostgreSQL (3NF + JSONB), JWT + RBAC, Jest/Supertest integration tests, Render deployment.
- **Frontend & UI/UX:** Sahadat Hossain Rafi (`42240201595`) — Next.js App Router, Tailwind CSS, PWA support, Vercel deployment.

## Repository Structure
```text
e:\Project\
├── AGENTS.md                           # This file (agent instructions & conventions)
├── docs/
│   ├── ARCHITECTURE.md                 # System topology, 3NF DB schema, gap resolutions
│   ├── UI_DESIGN.md                    # Screen-by-screen UI/UX blueprint for all 4 roles
│   └── superpowers/plans/              # Step-by-step TDD implementation plans
├── design-system/fixitnow/
│   ├── MASTER.md                       # Source-of-truth design tokens & UI rules
│   └── tokens.css                      # CSS custom properties
├── backend/                            # Node.js + Express.js API (deployed to Render)
│   ├── src/
│   │   ├── config/                     # DB pool (Supabase), Stripe, env config
│   │   ├── middleware/                 # auth.js (JWT), rbac.js, errorHandler.js
│   │   ├── routes/                     # Express routers by domain
│   │   ├── controllers/                # Request/response handlers
│   │   ├── services/                   # Business logic (OTP, quotes, scheduling)
│   │   └── app.js & server.js
│   └── tests/                          # Jest + Supertest integration & unit tests
└── frontend/                           # Next.js App Router + Tailwind (deployed to Vercel)
    ├── src/app/                        # App Router pages colocated with _components/
    └── src/lib/                        # API client, auth helpers
```

## Architecture & Tech Stack Rules
1. **Frontend:** Next.js (App Router), Tailwind CSS, `lucide-react` icons (no emoji icons). Read `design-system/fixitnow/MASTER.md` before building any UI.
2. **Backend:** Node.js + Express.js using `pg` (node-postgres) connecting to **Supabase PostgreSQL**. Keep business logic in `services/`, HTTP handling in `controllers/`.
3. **Auth & RBAC:** Stateless JWT (15m access token + 7d refresh or standard bearer JWT for MVP) with `bcrypt` password hashing and `helmet` headers. Four strict roles: `customer`, `technician`, `inventory_manager`, `admin`.
4. **Payments:** Stripe Test Mode (or SSLCommerz Sandbox) — zero real charges, webhook/intent verification in `backend/src/services/paymentService.js`.
5. **Real-Time:** Client polling (every 5s on active booking pages) or Socket.IO on Render. Avoid Vercel serverless WebSocket assumptions.

## Core Domain Rules (Do Not Violate)
- **Booking Model:** Customers browse verified technicians by area/service and book an open fixed time slot directly (`assigned`). No race-condition broadcast queue.
- **Emergency Leave:** Technicians can toggle emergency leave for a time window. Existing bookings in that window move to `emergency_reschedule`, giving the customer 2 options: pick another technician OR send to Admin Emergency Queue (15-min SLA).
- **Interactive Quotation:** Technicians submit a quote (`service_fee` + `parts` array). Customers can swap any part (redirected to filtered `/catalog/parts`) or remove parts, recalculating total before approving. Quotes expire after 10 minutes if unapproved.
- **Partner Shop Pickup:** Technicians pick up approved parts from a verified partner shop using the booking ID and receive a `procurement_fee`.
- **Completion OTP:** A 4-digit `completion_otp` is generated per booking. Only the customer sees it after inspecting the repaired device. Technicians get max **3 attempts** to submit the OTP before the booking locks for Admin review.

## Development & Testing Commands
- **Backend tests:** `cd backend && npm test` (Jest + Supertest; must pass before committing).
- **Frontend build/lint:** `cd frontend && npm run lint && npm run build`.
- **Health check endpoint:** `GET /api/health` must return `200 OK` with DB connectivity status (used to prevent Render free-tier cold starts).
