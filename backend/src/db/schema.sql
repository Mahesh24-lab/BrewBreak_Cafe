-- ============================================================================
-- BREW BREAK - THE CAFÉ & CO. (ESTD. 2026)
-- NeonDB (PostgreSQL) Complete Relational Schema
-- Updated to match the official Brew Break Menu Card
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Sequence for human-friendly unique Order IDs (e.g., BB20260001)
CREATE SEQUENCE IF NOT EXISTS order_number_seq START WITH 1 INCREMENT BY 1;

-- 1. Users & Staff Access Table
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  mobile VARCHAR(20),
  role VARCHAR(20) NOT NULL CHECK (role IN ('CUSTOMER', 'RECEPTIONIST', 'WORKER')),
  access_code_hash TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_mobile ON users(mobile);

-- 2. Products Table (Exact 5 Menu Categories from Brew Break Menu Card)
CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(150) NOT NULL UNIQUE,
  category VARCHAR(40) NOT NULL CHECK (
    category IN ('COFFEE', 'SHAKES', 'SANDWICHES', 'STRAWBERRY', 'DESSERTS', 'COMBOS')
  ),
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  image_url TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_active_avail ON products(is_active, is_available);

-- 3. Add-Ons Table (Fresh Cream, Choco Syrup, Extra Cheese Spread at ₹19/-)
CREATE TABLE IF NOT EXISTS addons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL UNIQUE,
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  applicable_categories TEXT[] NOT NULL DEFAULT ARRAY['COFFEE','SHAKES','STRAWBERRY','DESSERTS'],
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Orders Table
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id VARCHAR(30) NOT NULL UNIQUE,
  idempotency_key VARCHAR(120) UNIQUE,
  customer_name VARCHAR(120) NOT NULL,
  customer_mobile VARCHAR(20) NOT NULL,
  special_instructions TEXT NOT NULL DEFAULT '',
  subtotal NUMERIC(10, 2) NOT NULL CHECK (subtotal >= 0),
  addons_total NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (addons_total >= 0),
  total_amount NUMERIC(10, 2) NOT NULL CHECK (total_amount >= 0),
  payment_method VARCHAR(20) NOT NULL CHECK (payment_method IN ('UPI', 'CASH')),
  payment_status VARCHAR(40) NOT NULL CHECK (
    payment_status IN ('PENDING', 'AWAITING_PAYMENT_VERIFICATION', 'PAID', 'FAILED', 'REFUNDED')
  ),
  order_status VARCHAR(40) NOT NULL CHECK (
    order_status IN (
      'ORDER_PLACED',
      'PAYMENT_VERIFICATION',
      'ORDER_ACCEPTED',
      'PREPARING',
      'READY_FOR_PICKUP',
      'COMPLETED',
      'REJECTED',
      'CANCELLED'
    )
  ),
  cancellation_reason TEXT,
  assigned_worker VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_order_id ON orders(order_id);
CREATE INDEX IF NOT EXISTS idx_orders_mobile ON orders(customer_mobile);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(order_status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);

-- 5. Order Items Table
CREATE TABLE IF NOT EXISTS order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_pk UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  product_name VARCHAR(150) NOT NULL,
  product_image TEXT NOT NULL DEFAULT '',
  unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  addons_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  line_total NUMERIC(10, 2) NOT NULL CHECK (line_total >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_pk ON order_items(order_pk);

-- 6. Order Status Audit History Table
CREATE TABLE IF NOT EXISTS order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_pk UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  previous_status VARCHAR(40),
  new_status VARCHAR(40) NOT NULL,
  changed_by_role VARCHAR(30) NOT NULL,
  changed_by_name VARCHAR(120) NOT NULL DEFAULT 'System',
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_status_history_order_pk ON order_status_history(order_pk, created_at ASC);

-- 7. Payments Table
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_pk UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  order_id VARCHAR(30) NOT NULL,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
  payment_method VARCHAR(20) NOT NULL CHECK (payment_method IN ('UPI', 'CASH')),
  transaction_reference VARCHAR(150),
  upi_uri TEXT,
  payment_status VARCHAR(40) NOT NULL CHECK (
    payment_status IN ('PENDING', 'AWAITING_PAYMENT_VERIFICATION', 'PAID', 'FAILED', 'REFUNDED')
  ),
  verified_by VARCHAR(120),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_order_pk ON payments(order_pk);
CREATE INDEX IF NOT EXISTS idx_payments_order_id ON payments(order_id);

-- Anti-replay guard: a single UPI UTR / transaction reference can never mark two orders PAID
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_unique_paid_utr
ON payments (UPPER(TRIM(transaction_reference)))
WHERE payment_status = 'PAID' AND transaction_reference IS NOT NULL;

-- 8. WhatsApp Notifications Tracking Table
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_pk UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  order_id VARCHAR(30) NOT NULL,
  mobile_number VARCHAR(20) NOT NULL,
  message_type VARCHAR(40) NOT NULL CHECK (message_type IN ('ORDER_RECEIPT', 'ORDER_READY')),
  message_body TEXT NOT NULL,
  delivery_status VARCHAR(30) NOT NULL CHECK (
    delivery_status IN ('PENDING', 'SENT', 'FAILED', 'UNCONFIGURED')
  ),
  provider_message_id VARCHAR(150),
  error_message TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_order_pk ON notifications(order_pk);
CREATE INDEX IF NOT EXISTS idx_notifications_status ON notifications(delivery_status, created_at DESC);

-- Helper Trigger to keep updated_at fresh
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_products_updated_at ON products;
CREATE TRIGGER trg_products_updated_at BEFORE UPDATE ON products FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_addons_updated_at ON addons;
CREATE TRIGGER trg_addons_updated_at BEFORE UPDATE ON addons FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_orders_updated_at ON orders;
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_payments_updated_at ON payments;
CREATE TRIGGER trg_payments_updated_at BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
