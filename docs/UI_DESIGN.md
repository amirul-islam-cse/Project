# FixitNow — UI/UX Design Blueprint

Follows [MASTER.md](file:///e:/Project/design-system/fixitnow/MASTER.md) and [tokens.css](file:///e:/Project/design-system/fixitnow/tokens.css). All interfaces use Flat Design, `1px solid #BFDBFE` borders, `Inter` for text, `JetBrains Mono` for OTPs/prices/SKUs, and `lucide-react` icons.

---

## 1. Customer Web Portal (`/`)

### Screen 1.1: Service Discovery & Technician Directory (`/technicians`)
* **Top Bar:** FixitNow Logo (`#1E40AF`) + Area Selector (`Dhanmondi`, `Mirpur`, `Uttara`, `Banani`) + Service Filter (`Laptop Repair`, `Desktop Assembly`, `Router/Network`, `OS/Software`) + My Bookings link.
* **Technician Card Grid (Responsive 1-col mobile, 3-col desktop):**
  * Verified Badge (`ShieldCheck` in `#16A34A` + "Verified Tech")
  * Name, Operating Area, Skills Tags (`bg-[#E9EEF6] text-[#1E3A8A]`)
  * Rating (`4.9 ★`) + Next Available Slot Pill (`Today 3:00 PM`)
  * Primary CTA: **"Select & Book"** (`bg-[#EA580C] text-white`)

### Screen 1.2: Instant Slot Booking (`/technicians/[id]/book`)
* **Left Column:** Technician Summary + Fixed Working Hours display.
* **Right Column:**
  * Date Tabs (Today, Tomorrow, +2 Days)
  * 2-Hour Time Slot Pills (Disabled/Greyed if booked or inside Emergency Leave)
  * Issue Form: Service Type, Issue Description, Street Address, and **Required Nearby Landmark** (e.g., *"Opposite Star Kabab, Dhanmondi 2"*)
  * Submit Button: **"Confirm Booking"**

### Screen 1.3: Live Booking Tracker & Emergency Reschedule (`/bookings/[id]`)
* **Horizontal Stepper:** `Assigned` $\to$ `En Route` $\to$ `Diagnosing` $\to$ `Quote Sent` $\to$ `Parts Pickup` $\to$ `Completed`
* **Emergency Leave Alert Banner (`bg-amber-50 border-[#D97706]`):** Shown automatically if status is `emergency_reschedule`.
  * Action Button 1: **"Pick Another Technician"** (opens inline available tech modal)
  * Action Button 2: **"Let Admin Assign"** (moves booking to Admin Emergency Queue)

### Screen 1.4: Interactive Quotation Customizer (`/bookings/[id]/quotation`)
* **Countdown Banner:** `"Approve within 09:42 to lock parts & technician"` (`JetBrains Mono`)
* **Itemized Table:**
  * Service & Diagnostic Fee (Fixed)
  * Procurement / Pickup Fee (Fixed when parts > 0)
  * **Each Part Row:** Part Name, Brand, Price (`৳4,200`) + **[Change]** button (`border-[#1E40AF] text-[#1E40AF]`) + **[Remove]** icon button (`Trash2` in `#DC2626`)
* **Clicking [Change]:** Redirects to `/catalog/parts?category=SSD&bookingId=...` with Brand, Price Range, and Capacity filters. Selecting a part returns to the quotation with updated line item and recalculated Total.
* **Sticky Bottom Bar:** Grand Total (`৳4,900`) + **"Approve & Send to Technician"** (`bg-[#EA580C]`)

### Screen 1.5: Completion OTP & Payment (`/bookings/[id]/verify`)
* Shown when status reaches `repair_completed`:
  * **Completion OTP Card:** Large centered `JetBrains Mono` box displaying **`4 8 2 9`** with warning: *"Share this code ONLY after testing your repaired device."*
  * Once Technician enters OTP $\to$ Unlocks **"Pay Now (Stripe Sandbox)"** button $\to$ Redirects to Review Modal.

---

## 2. Technician Mobile PWA (`/technician/*`)

Designed mobile-first (`375px` viewport) with large `44px+` touch targets.

* **`/technician/dashboard`:** Active job card at top, upcoming slots below, quick status badge (`Verified` / `On Leave`).
* **`/technician/schedule`:**
  * Weekly working days checkboxes + Start/End time pickers.
  * **Emergency Leave Card (`border-[#EA580C]`):** Toggle switch + Start/End Datetime picker + Reason dropdown. Warns if active bookings will be impacted.
* **`/technician/job/[id]`:**
  * Customer Landmark & Phone call button.
  * Single primary state button: `Start Trip (En Route)` $\to$ `Start Diagnosis` $\to$ `Build Quotation`.
* **`/technician/job/[id]/quote-builder`:**
  * Searchable parts picker from Inventory + Labor Fee input + Procurement Fee toggle.
* **`/technician/job/[id]/pickup`:**
  * Displays assigned **Partner Shop Name & Address** + Digital Voucher Code (`BOOK-8A2F`) to show the shopkeeper. Button: **"Confirm Parts Collected"**.
* **`/technician/job/[id]/complete`:**
  * 4-digit numeric OTP input (`inputMode="numeric"`) + attempt counter (`Attempts remaining: 3`).

---

## 3. Inventory Manager Portal (`/inventory/*`)

Dense desktop table layout (`1024px+`) for fast catalog operations.

* **`/inventory/catalog`:** Search bar, Category filter, **"Add New Part"** modal, inline stock & price edit, and red low-stock badge when `stock_quantity <= reorder_threshold`.
* **`/inventory/partner-shops`:** Table of verified partner vendors by Dhaka area (`Multiplan`, `IDB`, `Uttara`), phone numbers, and active toggle.
* **`/inventory/requisitions`:** Live table of parts attached to active bookings (`Pending Pickup` / `Collected` / `Returned`).

---

## 4. Admin Dashboard (`/admin/*`)

* **Top KPI Row (4 Cards):** Total Bookings, Active Technicians, Platform Revenue (`৳`), Pending Emergency Queue Count.
* **`/admin/technicians/pending`:** Applicant list with NID number & document preview link $\to$ **[Approve]** (`#16A34A`) / **[Reject]** (`#DC2626`).
* **`/admin/emergency-queue`:** Urgent table showing orphaned bookings with elapsed SLA timer (`04:12 / 15:00`) and inline **"Assign Technician"** dropdown.
* **`/admin/disputes`:** Locked bookings (3 failed OTPs or customer complaints) with full quotation & status audit log.
