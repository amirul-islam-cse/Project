# FixitNow — Master Design System (`MASTER.md`)

Generated with `ui-ux-pro-max` for an on-demand hardware repair & field service platform.

## 1. Visual Style & Aesthetic
- **Style:** Flat Design (minimalist, clean 1px borders, zero heavy drop shadows, high-contrast typography, icon-supported status badges).
- **Theme:** Light-first (`#EFF6FF` soft ice-blue canvas with crisp `#FFFFFF` cards) to convey technical trust, cleanliness, and transparency.
- **Primary Brand Color:** `#1E40AF` (Trustworthy Technical Blue)
- **Urgent Action / CTA:** `#EA580C` (High-visibility Orange for "Book Now", "Approve Quote", "Emergency Leave")
- **Semantic Status:**
  - Success / Verified / Paid: `#16A34A`
  - Warning / Pending / Reschedule: `#D97706`
  - Destructive / Cancel / Locked: `#DC2626`

## 2. Typography
- **UI & Headings:** `Inter` (`400`, `500`, `600`, `700`)
- **OTPs, SKUs, Prices, Timestamps:** `JetBrains Mono` (`400`, `600`) — tabular numerals ensure itemized quotes and 4-digit OTPs are unmistakable.

## 3. Global UI Rules (Pre-Delivery Checklist)
- [ ] **No emojis as UI icons:** Use `lucide-react` SVGs exclusively (`Wrench`, `ShieldCheck`, `Clock`, `MapPin`, `AlertTriangle`, `CheckCircle2`, `RefreshCw`).
- [ ] **Clickable Feedback:** `cursor-pointer` on all interactive cards, buttons, and slot pills; `150ms–200ms` color/border transitions.
- [ ] **Accessibility:** Minimum `4.5:1` text contrast; visible `focus-visible:ring-2 ring-[#1E40AF]` outlines; respect `prefers-reduced-motion`.
- [ ] **Responsive Breakpoints:** Mobile-first (`375px` for Technician PWA & Customer mobile), Tablet (`768px`), Desktop (`1024px`–`1440px` for Admin & Inventory tables).
- [ ] **Anti-Patterns to Avoid:** Never hide pricing breakdown, never omit technician verification badges, never use unlabelled status dots without text.
