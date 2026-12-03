# CSE 3292 — Assignments Reference (FixitNow)

## Assignment 1: Web Development Fundamentals

### 1. HTML (2 Marks)
*(Note: Next.js uses JSX/TSX components that render standard HTML form elements.)*

**A. File Location in Your Project:**  
`frontend/src/app/**/page.tsx`

**B. Form Input Fields Used in Your Project:**

| Input Name | Input Type (`text`, `number`, `select`, etc.) | Purpose in Project |
| :--- | :--- | :--- |
| `service-type` | `select` | Selects the repair service category (e.g., Laptop Repair, SSD Upgrade) |
| `issue-description` | `textarea` | Captures detailed hardware problem symptoms from the customer |
| `street-address` | `text` | Stores the customer's street/house address in the selected Dhaka area |
| `landmark` | `text` | Captures a nearby landmark so the technician can locate the address |

**C. HTML Form Code (10–15 lines):**
```html
<form onSubmit={handleSubmit}>
  <select id="service-type" value={serviceType} onChange={(e) => setServiceType(e.target.value)}>
    <option value="Laptop Repair">Laptop Repair</option>
    <option value="SSD Upgrade">SSD Upgrade</option>
  </select>
  <textarea id="issue-description" rows={3} required value={issueDescription}
    onChange={(e) => setIssueDescription(e.target.value)}
    placeholder="Describe the hardware issue" />
  <input id="street-address" type="text" required value={streetAddress}
    onChange={(e) => setStreetAddress(e.target.value)}
    placeholder="House 14, Road 2, Dhanmondi" />
  <input id="landmark" type="text" required value={landmark}
    onChange={(e) => setLandmark(e.target.value)}
    placeholder="Opposite Star Kabab, Dhanmondi 2" />
  <button type="submit">Confirm Booking</button>
</form>
```

---

### 2. CSS (2 Marks)

**A. File Location in Your Project:**  
`frontend/src/app/globals.css` (and Tailwind CSS utility classes in `frontend/src/app/**/page.tsx`)

**B. Layout Method Used (Flexbox / Grid / Bootstrap / Tailwind):**  
Tailwind CSS (using CSS Grid `grid`, Flexbox `flex`, and CSS Custom Properties `:root` tokens)

**C. CSS Code & Layout Classes:**
```css
:root {
  --color-primary: #1E40AF;
  --color-accent: #EA580C;
  --color-background: #EFF6FF;
  --color-foreground: #1E3A8A;
  --color-border: #BFDBFE;
}
/* Tailwind Grid & Flexbox layout classes used in booking form */
/* grid gap-4 sm:grid-cols-2 | flex items-center justify-end gap-3 */
```

**D. Screenshot of Page UI:**  
Run `npm run dev`, open `http://localhost:3000/technicians`, click "Select & Book", and attach a screenshot.

---

### 3. JavaScript (2 Marks)

**A. File Location in Your Project:**  
`frontend/src/lib/api.ts`

**B. What Does This JavaScript Code Do in Your Project?**  
It wraps the browser `fetch` API to send authenticated REST requests (attaching `Content-Type: application/json` and the `Authorization: Bearer <token>` JWT header), parses JSON responses, and throws structured `ApiError` messages on failed HTTP status codes.

**C. JavaScript Code (10–15 lines):**
```javascript
export async function apiFetch(path, options = {}) {
  const url = `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(url, { ...options, headers });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new ApiError(data?.error || `Request failed (${response.status})`, response.status);
  }
  return data;
}
```

---

### 4. CRUD Operations (2 Marks)

**A. Controller / Backend File Location:**  
`backend/src/controllers/inventoryController.js`

**B. Database Table / Collection Name:**  
`inventory` (PostgreSQL on Supabase)

**C. Backend Code for Each Operation:**

1. **CREATE (Insert Data):**
```javascript
const { rows } = await pool.query(
  `INSERT INTO inventory (
    part_name, sku_code, category, brand, stock_quantity, unit_price_standard, reorder_threshold
  ) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
  [part_name.trim(), sku_code.trim(), category.trim(), brand.trim(), stock_quantity, unit_price_standard, reorder_threshold]
);
return res.status(201).json({ part: rows[0] });
```

2. **READ (Fetch Data):**
```javascript
const { rows } = await pool.query(
  `SELECT * FROM inventory ${whereClause} ORDER BY part_name ASC`,
  params
);
return res.status(200).json({ parts: rows });
```

3. **UPDATE (Edit Data):**
```javascript
const { rows } = await pool.query(
  `UPDATE inventory SET ${updates.join(', ')} WHERE part_id = $${params.length} RETURNING *`,
  params
);
return res.status(200).json({ part: rows[0] });
```

4. **DELETE (Soft Delete via `is_active = false` to preserve referential integrity with past quotations/invoices):**
```javascript
// Executed via updatePart (PUT /api/inventory/parts/:id) with { "is_active": false }
const { rows } = await pool.query(
  `UPDATE inventory SET is_active = $1, updated_at = NOW() WHERE part_id = $2 RETURNING *`,
  [false, req.params.id]
);
return res.status(200).json({ part: rows[0] });
```

**D. Screenshot of Database Table:**  
Open Supabase Dashboard $\to$ Table Editor $\to$ `inventory` table and attach a screenshot showing stored records.

---

### 5. API / Routing (2 Marks)

**A. Route File Location:**  
`backend/src/routes/inventoryRoutes.js` (mounted at `/api/inventory` in `backend/src/app.js`)

**B. Route & Method Table:**

| Operation | HTTP Method | URL / Route Path | Controller / Function Name |
| :--- | :--- | :--- | :--- |
| **Create** | `POST` | `/api/inventory/parts` | `createPart` |
| **Read** | `GET` | `/api/inventory/parts` | `listParts` |
| **Update** | `PUT` | `/api/inventory/parts/:id` | `updatePart` |
| **Delete** | `PUT` | `/api/inventory/parts/:id` *(with `is_active: false`)* | `updatePart` |

**C. Sample Data (JSON) Sent or Received:**
```json
{
  "part_name": "Samsung 980 500GB NVMe SSD",
  "sku_code": "SSD-SAM-980-500",
  "category": "SSD",
  "brand": "Samsung",
  "stock_quantity": 12,
  "unit_price_standard": 4500,
  "reorder_threshold": 3
}
```

**D. Screenshot of Browser Inspect $\to$ Network Tab:**  
Open `http://localhost:3000/inventory/catalog` with DevTools (`F12`) $\to$ **Network** tab open, reload or add a part, and capture the `parts` request.

---

## Assignment 2: Schema Diagram (Hardcopy Reference)

Relational schema from `backend/src/db/schema.sql` with all 7 tables, Primary Keys (`PK`), Foreign Keys (`FK`), Unique constraints (`UK`), and cardinalities.

```mermaid
erDiagram
    USERS {
        uuid user_id PK
        varchar full_name
        varchar email UK
        varchar phone UK
        varchar password_hash
        user_role role
        boolean is_active
        timestamptz created_at
    }

    TECHNICIAN_PROFILES {
        uuid tech_id PK,FK
        varchar operating_area
        jsonb skills
        varchar nid_number
        text document_url
        boolean is_verified
        numeric rating_avg
        int late_leave_count
        jsonb working_hours
        jsonb emergency_leave
    }

    PARTNER_SHOPS {
        uuid shop_id PK
        varchar shop_name
        varchar area
        text location_address
        varchar contact_phone
        boolean is_active
    }

    INVENTORY {
        uuid part_id PK
        varchar part_name
        varchar sku_code UK
        varchar category
        varchar brand
        int stock_quantity
        numeric unit_price_standard
        int reorder_threshold
        boolean is_active
        timestamptz updated_at
    }

    BOOKINGS {
        uuid booking_id PK
        uuid customer_id FK
        uuid tech_id FK
        uuid partner_shop_id FK
        varchar service_type
        text issue_description
        varchar area
        text street_address
        varchar landmark
        timestamptz scheduled_slot
        booking_status status
        varchar completion_otp
        int otp_attempts
        jsonb quotation
        timestamptz quote_expires_at
        timestamptz created_at
    }

    INVOICES {
        uuid invoice_id PK
        uuid booking_id FK,UK
        numeric service_fee
        numeric procurement_fee
        numeric parts_total
        numeric platform_commission
        numeric total_amount
        payment_status payment_status
        varchar transaction_ref
        timestamptz created_at
    }

    REVIEWS {
        uuid review_id PK
        uuid booking_id FK,UK
        uuid customer_id FK
        uuid tech_id FK
        int rating
        text comment
        timestamptz created_at
    }

    USERS ||--o| TECHNICIAN_PROFILES : "has profile (tech_id -> user_id)"
    USERS ||--o{ BOOKINGS : "books (customer_id -> user_id)"
    TECHNICIAN_PROFILES ||--o{ BOOKINGS : "assigned to (tech_id)"
    PARTNER_SHOPS ||--o{ BOOKINGS : "supplies parts (partner_shop_id)"
    BOOKINGS ||--o| INVOICES : "billed by (booking_id)"
    BOOKINGS ||--o| REVIEWS : "rated by (booking_id)"
    USERS ||--o{ REVIEWS : "writes (customer_id)"
    TECHNICIAN_PROFILES ||--o{ REVIEWS : "receives (tech_id)"
```

### Hardcopy Drawing Checklist (Foreign Key Arrows)
1. `technician_profiles.tech_id` $\longrightarrow$ `users.user_id` (`1:1`)
2. `bookings.customer_id` $\longrightarrow$ `users.user_id` (`N:1`)
3. `bookings.tech_id` $\longrightarrow$ `technician_profiles.tech_id` (`N:1`)
4. `bookings.partner_shop_id` $\longrightarrow$ `partner_shops.shop_id` (`N:1`)
5. `invoices.booking_id` $\longrightarrow$ `bookings.booking_id` (`1:1`)
6. `reviews.booking_id` $\longrightarrow$ `bookings.booking_id` (`1:1`)
7. `reviews.customer_id` $\longrightarrow$ `users.user_id` (`N:1`)
8. `reviews.tech_id` $\longrightarrow$ `technician_profiles.tech_id` (`N:1`)
9. *(Note: `bookings.quotation` JSONB references `inventory.part_id` logically without a rigid FK so historical quotes stay intact if a part price changes.)*
