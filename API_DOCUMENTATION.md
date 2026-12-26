# BREW BREAK. — REST API & Socket.IO Documentation

Base URL: `http://localhost:5000/api`

---

## Health

### `GET /api/health`
Verifies server and NeonDB PostgreSQL connectivity.

---

## Authentication & Staff Sessions

### `POST /api/auth/verify-code`
Rate-limited (`10 req / 15 min`). Verifies Receptionist or Worker access code against bcrypt hash in NeonDB.
- **Body**: `{ "role": "RECEPTIONIST" | "WORKER", "accessCode": "..." }`
- **Response**: `{ "token": "<jwt>", "staff": { "id", "name", "role" } }` (also sets `httpOnly` cookie `bb_staff_token`)

### `GET /api/auth/me`
Protected. Returns the authenticated staff user profile.

### `POST /api/auth/logout`
Clears the staff session cookie.

---

## Products & Menu

### `GET /api/products`
Public. Returns all active menu items and available add-ons from NeonDB.
- **Query Params**: `category`, `search`, `includeInactive=true`

### `POST /api/products` *(RECEPTIONIST only)*
Creates a new product. Supports `multipart/form-data` (`image` file field) or JSON (`image_url`). Emits `product:updated`.

### `PUT /api/products/:id` *(RECEPTIONIST only)*
Updates product name, category, price, description, availability, active flag, or image. Emits `product:updated`.

### `PATCH /api/products/:id/availability` *(RECEPTIONIST only)*
Quick toggle for `is_available` (Out of Stock) or `is_active` (Visible/Hidden). Emits `product:updated`.

---

## Orders & Lifecycle

### `POST /api/orders`
Public (rate-limited). Creates a new order using authoritative NeonDB product/add-on prices, checks stock, prevents duplicates via `idempotencyKey`, generates sequential `BB2026xxxx` Order ID, and returns a dynamic UPI QR code if `paymentMethod === "UPI"`.
- **Body**:
```json
{
  "customerName": "Aarav Sharma",
  "customerMobile": "9876543210",
  "paymentMethod": "UPI",
  "specialInstructions": "Less sugar",
  "idempotencyKey": "bb-unique-key-123",
  "items": [
    { "productId": "<uuid>", "quantity": 2, "addonIds": ["<addon-uuid>"] }
  ]
}
```

### `POST /api/orders/:orderId/upi-reference`
Public (scoped by customer mobile). Saves customer-provided UTR/UPI reference without marking the order paid.

### `GET /api/orders/track?orderId=BB20260001&mobile=9876543210`
Public (strictly requires BOTH `orderId` and registered `mobile`). Returns full order status and items for that customer only.

### `GET /api/orders/receptionist/summary` *(RECEPTIONIST only)*
Returns daily KPI metrics: `total_orders_today`, `pending_orders`, `awaiting_payment_verification`, `accepted_orders`, `completed_orders_today`, `total_revenue_today`.

### `GET /api/orders/receptionist` *(RECEPTIONIST only)*
Lists all orders with optional filters: `?date=YYYY-MM-DD&status=...&search=...`.

### `PATCH /api/orders/:id/accept` *(RECEPTIONIST only)*
Accepts an incoming order and sends it to the Worker Dashboard. Blocks UPI orders if `payment_status !== 'PAID'`. Automatically dispatches the WhatsApp `ORDER_RECEIPT` notification.

### `PATCH /api/orders/:id/reject` *(RECEPTIONIST only)*
Rejects or cancels an order with a mandatory `reason`.

### `GET /api/orders/worker` *(WORKER only)*
Returns ONLY receptionist-accepted kitchen orders (`ORDER_ACCEPTED`, `PREPARING`, `READY_FOR_PICKUP`, and today's `COMPLETED`), with financial/payment metadata stripped.

### `PATCH /api/orders/:id/kitchen-status` *(WORKER, or RECEPTIONIST for `COMPLETED`)*
Transitions approved orders strictly along `ORDER_ACCEPTED -> PREPARING -> READY_FOR_PICKUP -> COMPLETED`. When transitioning to `READY_FOR_PICKUP`, automatically dispatches the WhatsApp `ORDER_READY` notification.

### `GET /api/orders/:id/receipt.pdf` *(RECEPTIONIST only)*
Streams a branded PDFKit digital receipt for download.

### `POST /api/orders/:id/send-receipt` *(RECEPTIONIST only)*
Manually sends or resends the WhatsApp digital receipt notification.

---

## Payments

### `PATCH /api/payments/:orderPk/verify` *(RECEPTIONIST only)*
Marks payment `PAID` (or `FAILED`) with verified `transactionReference` and records `verified_by` + `verified_at`.

### `POST /api/payments/webhook`
Server-side payment gateway webhook verified via HMAC-SHA256 (`x-payment-signature` header signed with `PAYMENT_WEBHOOK_SECRET`).

---

## WhatsApp Notifications

### `GET /api/notifications` *(RECEPTIONIST only)*
Lists WhatsApp delivery logs (`SENT`, `FAILED`, `UNCONFIGURED`) with error messages and retry counts.

### `POST /api/notifications/:id/retry` *(RECEPTIONIST only)*
Retries a failed or unconfigured WhatsApp notification via Meta Cloud API.

---

## Socket.IO Real-Time Events

- **Client -> Server**:
  - `staff:join` `{ token }` — Joins `role:RECEPTIONIST` or `role:WORKER` after JWT verification.
  - `order:subscribe` `{ orderId }` — Joins `order:<orderId>` for live customer tracking.
- **Server -> Client**:
  - `order:new` — Sent to `role:RECEPTIONIST` when a customer places an order.
  - `order:updated` — Sent to `role:RECEPTIONIST` and (when accepted+) `role:WORKER`.
  - `order:status` — Sent to `order:<orderId>` for live customer tracking.
  - `product:updated` — Sent to `menu:public` and `role:RECEPTIONIST` on stock/price/menu edits.
  - `notification:updated` — Sent to `role:RECEPTIONIST` when WhatsApp delivery status changes.
