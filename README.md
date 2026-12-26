# BREW BREAK. — THE CAFÉ & CO. (ESTD. 2026)

Complete full-stack café ordering, payment verification, receptionist management, and kitchen worker display system powered by **NeonDB (PostgreSQL)**, **Node.js + Express**, **Socket.IO**, **React + Vite + Tailwind CSS**, **Dynamic UPI QR Codes**, **PDF Receipts**, and the **WhatsApp Business Cloud API**.

---

## Architecture Overview

```
brew-break-cafe/
├── backend/                 # Express REST API, Socket.IO, NeonDB (pg), UPI QR, PDFKit, WhatsApp Cloud API
│   ├── src/
│   │   ├── config/          # env.js, db.js (NeonDB SSL Pool + transactions)
│   │   ├── db/              # schema.sql, migrate.js, seed.js (16 menu items + 3 add-ons + hashed staff codes)
│   │   ├── middleware/      # JWT + RBAC auth, express-rate-limit, multer uploads, error handler
│   │   ├── services/        # upiService.js, pdfService.js, whatsappService.js
│   │   ├── routes/          # authRoutes, productRoutes, orderRoutes, paymentRoutes, notificationRoutes
│   │   ├── socket.js        # Real-time Socket.IO rooms & emitters
│   │   └── server.js        # App entrypoint
│   └── .env.example
├── frontend/                # Mobile-first React + Vite + Tailwind CSS + Framer Motion
│   ├── src/
│   │   ├── components/      # Navbar, Hero, MenuSection, AboutSection, Footer, CartDrawer, CheckoutModal, AccessCodeModal, ReceiptModal
│   │   ├── pages/           # CustomerHome (/), OrderTrackingPage (/track), ReceptionistDashboard (/receptionist), WorkerDashboard (/worker)
│   │   ├── context/         # CartContext, AuthContext
│   │   └── services/        # api.js, socket.js
│   └── .env.example
├── API_DOCUMENTATION.md     # Full REST API & Socket.IO reference
└── README.md
```

---

## 1. NeonDB (PostgreSQL) Setup

1. Create a free or production PostgreSQL project at **[console.neon.tech](https://console.neon.tech)**.
2. Copy your **Connection String** (either Pooled `-pooler` or Direct) — ensure `?sslmode=require` is included.
3. Paste it into `backend/.env` as `DATABASE_URL`.
4. Run the schema migration and menu/staff seed script:

```bash
cd backend
cp .env.example .env
# Edit backend/.env with your NeonDB DATABASE_URL, JWT_SECRET, CAFE_UPI_ID, and staff access codes
npm install
npm run db:setup
```

`npm run db:setup` executes:
- `src/db/migrate.js` — Applies `src/db/schema.sql` (`users`, `products`, `addons`, `orders`, `order_items`, `order_status_history`, `payments`, `notifications`, and `order_number_seq` for `BB20260001` IDs).
- `src/db/seed.js` — Seeds all **16 Brew Break menu items**, **3 add-ons**, and **bcrypt-hashed** Receptionist & Worker access codes.

---

## 2. Running Backend & Frontend Locally

### Start Backend API + Socket.IO
```bash
cd backend
npm run dev
# Runs on http://localhost:5000
# Verify health & NeonDB connection: http://localhost:5000/api/health
```

### Start Frontend Website
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
# Runs on http://localhost:5173
```

Visiting `http://localhost:5173` opens the **Customer Dashboard** immediately with no login required.

---

## 3. Secure Staff Access (Receptionist & Worker)

- Staff dashboards are **never** linked in the public navigation bar.
- Both buttons (`Worker Dashboard` and `Receptionist Dashboard`) are located at the bottom of the website footer.
- Access codes are **never** stored in frontend JavaScript or exposed via APIs.
- To change staff access codes securely:
  1. Update `RECEPTIONIST_ACCESS_CODE` and `WORKER_ACCESS_CODE` in `backend/.env`.
  2. Re-run `npm run db:seed` inside `backend/` to re-hash and update the bcrypt hashes in NeonDB.
  3. Login attempts are rate-limited (`10 attempts / 15 minutes`) and issue signed HTTP-only JWT cookies + Bearer tokens with strict RBAC middleware.

---

## 4. Configuring Merchant UPI QR Payments

In `backend/.env`:
```env
CAFE_UPI_ID=yourmerchant@upi
CAFE_MERCHANT_NAME=Brew Break The Cafe & Co
CAFE_UPI_CURRENCY=INR
```

- When a customer chooses **Online Payment (UPI)**, the backend calculates the exact total from NeonDB prices and generates a dynamic NPCI UPI QR code (`upi://pay?pa=...&am=...&tr=BB20260001`).
- Payment status is strictly initialized to `AWAITING_PAYMENT_VERIFICATION`.
- Receptionists must verify the payment against actual merchant UPI records (entering the UTR/reference) before accepting the order.
- Optional server-side payment gateway webhooks are supported at `POST /api/payments/webhook` using HMAC-SHA256 verification (`x-payment-signature` signed with `PAYMENT_WEBHOOK_SECRET`).

---

## 5. Configuring WhatsApp Business Cloud API

1. Create a Meta Developer App with the **WhatsApp** product enabled at [developers.facebook.com](https://developers.facebook.com).
2. Obtain your **Phone Number ID** (`WHATSAPP_PHONE_NUMBER_ID`) and permanent **System User Access Token** (`WHATSAPP_ACCESS_TOKEN`).
3. Add them to `backend/.env`:
```env
WHATSAPP_API_VERSION=v21.0
WHATSAPP_PHONE_NUMBER_ID=your_phone_number_id
WHATSAPP_ACCESS_TOKEN=your_permanent_access_token
WHATSAPP_COUNTRY_CODE=91
WHATSAPP_USE_TEMPLATES=true
WHATSAPP_RECEIPT_TEMPLATE_NAME=brew_break_order_receipt
WHATSAPP_READY_TEMPLATE_NAME=brew_break_order_ready
WHATSAPP_TEMPLATE_LANG=en
```
4. For production outside the 24-hour customer service window, create and get Meta approval for two utility templates:
   - `brew_break_order_receipt` with 4 body variables: `{{1}}` Customer Name, `{{2}}` Order ID, `{{3}}` Total Amount, `{{4}}` Payment Status.
   - `brew_break_order_ready` with 2 body variables: `{{1}}` Customer Name, `{{2}}` Order ID.
5. **No Fake Deliveries**: If credentials are omitted or Meta rejects a message, the exact error and status (`UNCONFIGURED` or `FAILED`) are saved in NeonDB's `notifications` table and displayed in the Receptionist Dashboard's **WhatsApp Logs** tab with a one-click **Retry Send** button.
