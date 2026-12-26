const express = require('express');
const { query, withTransaction } = require('../config/db');
const { authenticateStaff, requireRole } = require('../middleware/auth');
const { orderCreationLimiter } = require('../middleware/rateLimiter');
const { generateUpiPaymentQR } = require('../services/upiService');
const { streamReceiptPdf } = require('../services/pdfService');
const {
  sendOrderWhatsAppNotification,
  buildReceiptMessage,
  buildOrderReadyMessage,
  buildWhatsAppWebUrl,
} = require('../services/whatsappService');
const {
  emitNewOrder,
  emitOrderUpdate,
  emitNotificationUpdate,
} = require('../socket');

const router = express.Router();

const MOBILE_REGEX = /^[6-9]\d{9}$/;
const RECEIPT_ALLOWED_STATUSES = [
  'ORDER_ACCEPTED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'COMPLETED',
];

/**
 * Helper: Hydrate full order record with items, payment record, and status history.
 */
async function getFullOrderById(orderPk) {
  const [orderRes, itemsRes, historyRes, paymentRes] = await Promise.all([
    query(
      `SELECT id, order_id, customer_name, customer_mobile, special_instructions,
              subtotal::float AS subtotal, addons_total::float AS addons_total,
              total_amount::float AS total_amount, payment_method, payment_status,
              order_status, cancellation_reason, assigned_worker, created_at, updated_at
       FROM orders WHERE id = $1`,
      [orderPk]
    ),
    query(
      `SELECT id, product_id, product_name, product_image, unit_price::float AS unit_price,
              quantity, addons_json, line_total::float AS line_total
       FROM order_items WHERE order_pk = $1 ORDER BY created_at ASC`,
      [orderPk]
    ),
    query(
      `SELECT id, previous_status, new_status, changed_by_role, changed_by_name, note, created_at
       FROM order_status_history WHERE order_pk = $1 ORDER BY created_at ASC`,
      [orderPk]
    ),
    query(
      `SELECT id, amount::float AS amount, payment_method, transaction_reference,
              upi_uri, payment_status, verified_by, verified_at, created_at
       FROM payments WHERE order_pk = $1 ORDER BY created_at DESC LIMIT 1`,
      [orderPk]
    ),
  ]);

  if (orderRes.rows.length === 0) return null;

  return {
    ...orderRes.rows[0],
    items: itemsRes.rows,
    history: historyRes.rows,
    payment: paymentRes.rows[0] || null,
  };
}

/**
 * POST /api/orders
 * Public customer endpoint: places a new order, computes exact totals from NeonDB,
 * prevents duplicates via idempotencyKey, and generates dynamic UPI QR if UPI chosen.
 */
router.post('/', orderCreationLimiter, async (req, res, next) => {
  try {
    const {
      customerName,
      customerMobile,
      paymentMethod,
      items,
      specialInstructions,
      idempotencyKey,
    } = req.body || {};

    if (!customerName || String(customerName).trim().length < 2) {
      return res.status(400).json({ error: 'Please enter a valid customer name.' });
    }

    const cleanMobile = String(customerMobile || '').replace(/\D/g, '');
    if (!MOBILE_REGEX.test(cleanMobile)) {
      return res
        .status(400)
        .json({ error: 'Please enter a valid 10-digit Indian mobile number starting with 6–9.' });
    }

    const method = String(paymentMethod || '').toUpperCase();
    if (!['UPI', 'CASH'].includes(method)) {
      return res.status(400).json({ error: 'Payment method must be UPI or CASH.' });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Your cart is empty. Add at least one item.' });
    }

    // Duplicate order prevention via idempotencyKey
    if (idempotencyKey && typeof idempotencyKey === 'string') {
      const existingOrder = await query(`SELECT id FROM orders WHERE idempotency_key = $1`, [
        idempotencyKey.trim(),
      ]);
      if (existingOrder.rows.length > 0) {
        const full = await getFullOrderById(existingOrder.rows[0].id);
        let upiPayment = null;
        if (full.payment_method === 'UPI') {
          upiPayment = await generateUpiPaymentQR({
            orderId: full.order_id,
            amount: full.total_amount,
          });
        }
        return res.status(200).json({ order: full, upiPayment, duplicate: true });
      }
    }

    // Load authoritative product & add-on prices from NeonDB
    const productIds = [...new Set(items.map((i) => i.productId).filter(Boolean))];
    const addonIds = [
      ...new Set(items.flatMap((i) => (Array.isArray(i.addonIds) ? i.addonIds : []))),
    ];

    const productsRes = await query(
      `SELECT id, name, category, price::float AS price, image_url, is_available, is_active
       FROM products WHERE id = ANY($1::uuid[])`,
      [productIds]
    );
    const productMap = new Map(productsRes.rows.map((p) => [p.id, p]));

    let addonMap = new Map();
    if (addonIds.length > 0) {
      const addonsRes = await query(
        `SELECT id, name, price::float AS price, applicable_categories, is_available
         FROM addons WHERE id = ANY($1::uuid[]) AND is_available = TRUE`,
        [addonIds]
      );
      addonMap = new Map(addonsRes.rows.map((a) => [a.id, a]));
    }

    // Validate stock and calculate exact line totals
    let subtotal = 0;
    let addonsTotal = 0;
    const resolvedItems = [];

    for (const rawItem of items) {
      const product = productMap.get(rawItem.productId);
      if (!product || !product.is_active) {
        return res.status(400).json({ error: 'One or more items in your cart are no longer available.' });
      }
      if (!product.is_available) {
        return res.status(400).json({
          error: `"${product.name}" is currently Out of Stock. Please remove it from your cart.`,
        });
      }

      const qty = parseInt(rawItem.quantity, 10);
      if (Number.isNaN(qty) || qty < 1 || qty > 50) {
        return res.status(400).json({ error: `Invalid quantity for "${product.name}".` });
      }

      const selectedAddons = [];
      let itemAddonsUnitCost = 0;
      const requestedAddonIds = Array.isArray(rawItem.addonIds) ? rawItem.addonIds : [];

      for (const aId of requestedAddonIds) {
        const addon = addonMap.get(aId);
        if (addon && addon.applicable_categories.includes(product.category)) {
          selectedAddons.push({ id: addon.id, name: addon.name, price: addon.price });
          itemAddonsUnitCost += addon.price;
        }
      }

      const itemBaseTotal = product.price * qty;
      const itemAddonsTotal = itemAddonsUnitCost * qty;
      const lineTotal = itemBaseTotal + itemAddonsTotal;

      subtotal += itemBaseTotal;
      addonsTotal += itemAddonsTotal;

      resolvedItems.push({
        productId: product.id,
        productName: product.name,
        productImage: product.image_url,
        unitPrice: product.price,
        quantity: qty,
        addons: selectedAddons,
        lineTotal,
      });
    }

    const totalAmount = Number((subtotal + addonsTotal).toFixed(2));

    // Create Order, Order Items, Initial Payment, and Status History atomically
    const createdOrderPk = await withTransaction(async (client) => {
      const seqRes = await client.query(`SELECT nextval('order_number_seq') AS seq`);
      const seqNum = String(seqRes.rows[0].seq).padStart(4, '0');
      const orderId = `BB2026${seqNum}`;

      // Orders go straight to Receptionist for direct acceptance after counter/UPI confirmation.
      const paymentStatus = 'PENDING';
      const orderStatus = 'ORDER_PLACED';

      const orderInsert = await client.query(
        `INSERT INTO orders
          (order_id, idempotency_key, customer_name, customer_mobile, special_instructions,
           subtotal, addons_total, total_amount, payment_method, payment_status, order_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id, order_id`,
        [
          orderId,
          idempotencyKey ? String(idempotencyKey).trim() : null,
          String(customerName).trim(),
          cleanMobile,
          String(specialInstructions || '').trim(),
          subtotal,
          addonsTotal,
          totalAmount,
          method,
          paymentStatus,
          orderStatus,
        ]
      );

      const orderPk = orderInsert.rows[0].id;

      for (const item of resolvedItems) {
        await client.query(
          `INSERT INTO order_items
            (order_pk, product_id, product_name, product_image, unit_price, quantity, addons_json, line_total)
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
          [
            orderPk,
            item.productId,
            item.productName,
            item.productImage,
            item.unitPrice,
            item.quantity,
            JSON.stringify(item.addons),
            item.lineTotal,
          ]
        );
      }

      // Generate UPI URI if online payment
      let upiUri = null;
      if (method === 'UPI') {
        const upi = await generateUpiPaymentQR({ orderId, amount: totalAmount });
        upiUri = upi.upiUri;
      }

      await client.query(
        `INSERT INTO payments (order_pk, order_id, amount, payment_method, upi_uri, payment_status)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [orderPk, orderId, totalAmount, method, upiUri, paymentStatus]
      );

      await client.query(
        `INSERT INTO order_status_history (order_pk, previous_status, new_status, changed_by_role, changed_by_name, note)
         VALUES ($1, NULL, $2, 'CUSTOMER', $3, $4)`,
        [
          orderPk,
          orderStatus,
          String(customerName).trim(),
          method === 'UPI'
            ? 'Order placed with UPI. Customer will confirm directly with receptionist.'
            : 'Order placed with Cash at Counter.',
        ]
      );

      // Upsert customer record in users table for CRM reference
      const existingCustomer = await client.query(
        `SELECT id FROM users WHERE mobile = $1 AND role = 'CUSTOMER' LIMIT 1`,
        [cleanMobile]
      );
      if (existingCustomer.rows.length === 0) {
        await client.query(
          `INSERT INTO users (name, mobile, role) VALUES ($1, $2, 'CUSTOMER')`,
          [String(customerName).trim(), cleanMobile]
        );
      }

      return orderPk;
    });

    const fullOrder = await getFullOrderById(createdOrderPk);
    let upiPayment = null;
    if (fullOrder.payment_method === 'UPI') {
      upiPayment = await generateUpiPaymentQR({
        orderId: fullOrder.order_id,
        amount: fullOrder.total_amount,
      });
    }

    emitNewOrder(fullOrder);

    return res.status(201).json({
      order: fullOrder,
      upiPayment,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/orders/:orderId/upi-reference
 * Customer submits optional UTR / UPI reference number after scanning QR.
 * NOTE: Still remains AWAITING_PAYMENT_VERIFICATION until Receptionist verifies!
 */
router.post('/:orderId/upi-reference', async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const { mobile, transactionReference } = req.body || {};
    const cleanMobile = String(mobile || '').replace(/\D/g, '');

    if (!transactionReference || String(transactionReference).trim().length < 4) {
      return res.status(400).json({ error: 'Please provide a valid UPI transaction/UTR reference.' });
    }

    const orderRes = await query(
      `SELECT id FROM orders WHERE UPPER(order_id) = UPPER($1) AND customer_mobile = $2`,
      [orderId, cleanMobile]
    );

    if (orderRes.rows.length === 0) {
      return res.status(404).json({ error: 'Order not found for this mobile number.' });
    }

    const orderPk = orderRes.rows[0].id;
    await query(
      `UPDATE payments
       SET transaction_reference = $1
       WHERE order_pk = $2 AND payment_status IN ('PENDING', 'AWAITING_PAYMENT_VERIFICATION')`,
      [String(transactionReference).trim(), orderPk]
    );

    const fullOrder = await getFullOrderById(orderPk);
    emitOrderUpdate(fullOrder);
    return res.json({ order: fullOrder });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/orders/track?orderId=BB20260001&mobile=9876543210
 * Secure public customer tracking: requires BOTH orderId and registered mobile number.
 */
router.get('/track', async (req, res, next) => {
  try {
    const orderId = String(req.query.orderId || '').trim().toUpperCase();
    const mobile = String(req.query.mobile || '').replace(/\D/g, '');

    if (!orderId || !MOBILE_REGEX.test(mobile)) {
      return res
        .status(400)
        .json({ error: 'Both a valid Order ID and 10-digit registered mobile number are required.' });
    }

    const orderRes = await query(
      `SELECT id FROM orders WHERE UPPER(order_id) = $1 AND customer_mobile = $2`,
      [orderId, mobile]
    );

    if (orderRes.rows.length === 0) {
      return res.status(404).json({
        error: 'No matching order found. Please check your Order ID and registered mobile number.',
      });
    }

    const fullOrder = await getFullOrderById(orderRes.rows[0].id);
    return res.json({ order: fullOrder });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/orders/track/receipt.pdf?orderId=BB20260001&mobile=9876543210
 * Public, mobile-verified customer receipt PDF endpoint.
 * Unlocks once the receptionist confirms/accepts the order.
 */
router.get('/track/receipt.pdf', async (req, res, next) => {
  try {
    const orderId = String(req.query.orderId || '').trim().toUpperCase();
    const mobile = String(req.query.mobile || '').replace(/\D/g, '');

    if (!orderId || !MOBILE_REGEX.test(mobile)) {
      return res
        .status(400)
        .json({ error: 'Both a valid Order ID and 10-digit registered mobile number are required.' });
    }

    const orderRes = await query(
      `SELECT id, order_status FROM orders WHERE UPPER(order_id) = $1 AND customer_mobile = $2`,
      [orderId, mobile]
    );

    if (orderRes.rows.length === 0) {
      return res.status(404).json({
        error: 'No matching order found. Please check your Order ID and registered mobile number.',
      });
    }

    const { id: orderPk, order_status: orderStatus } = orderRes.rows[0];
    if (!RECEIPT_ALLOWED_STATUSES.includes(orderStatus)) {
      return res.status(403).json({
        error:
          'Payment receipt PDF is available once your order is confirmed and accepted by the café.',
      });
    }

    const fullOrder = await getFullOrderById(orderPk);
    return streamReceiptPdf(res, fullOrder);
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/orders/receptionist/summary?date=YYYY-MM-DD
 * Receptionist only: daily KPIs and revenue summary (Asia/Kolkata timezone).
 * Defaults to today (IST); when `date` is provided, scopes ALL KPIs to that date.
 */
router.get(
  '/receptionist/summary',
  authenticateStaff,
  requireRole('RECEPTIONIST'),
  async (req, res, next) => {
    try {
      const rawDate = String(req.query.date || '').trim();
      if (rawDate && !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
        return res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD.' });
      }

      const params = [];
      let dateExpr = `(NOW() AT TIME ZONE 'Asia/Kolkata')::date`;
      if (rawDate) {
        params.push(rawDate);
        dateExpr = `$1::date`;
      }

      const summaryRes = await query(
        `SELECT
          COUNT(*) FILTER (WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date = ${dateExpr})::int AS total_orders_today,
          COUNT(*) FILTER (WHERE order_status IN ('ORDER_PLACED', 'PAYMENT_VERIFICATION') AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = ${dateExpr})::int AS pending_orders,
          COUNT(*) FILTER (WHERE payment_status = 'AWAITING_PAYMENT_VERIFICATION' AND order_status NOT IN ('REJECTED', 'CANCELLED') AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = ${dateExpr})::int AS awaiting_payment_verification,
          COUNT(*) FILTER (WHERE order_status IN ('ORDER_ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP') AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = ${dateExpr})::int AS accepted_orders,
          COUNT(*) FILTER (WHERE order_status = 'COMPLETED' AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = ${dateExpr})::int AS completed_orders_today,
          COALESCE(SUM(total_amount) FILTER (WHERE payment_status = 'PAID' AND order_status NOT IN ('REJECTED', 'CANCELLED') AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = ${dateExpr}), 0)::float AS total_revenue_today
         FROM orders`,
        params
      );

      return res.json({ summary: summaryRes.rows[0], date: rawDate || null });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/orders/receptionist
 * Receptionist only: list and filter all orders in a single batched SQL query (no N+1).
 */
router.get(
  '/receptionist',
  authenticateStaff,
  requireRole('RECEPTIONIST'),
  async (req, res, next) => {
    try {
      const { date, status, search } = req.query;
      const conditions = [];
      const params = [];

      if (date) {
        params.push(date);
        conditions.push(`(o.created_at AT TIME ZONE 'Asia/Kolkata')::date = $${params.length}::date`);
      }

      if (status && status !== 'ALL') {
        const normalizedStatus = String(status).toUpperCase();
        if (normalizedStatus === 'ORDER_PLACED') {
          conditions.push(`o.order_status IN ('ORDER_PLACED', 'PAYMENT_VERIFICATION')`);
        } else {
          params.push(normalizedStatus);
          conditions.push(`o.order_status = $${params.length}`);
        }
      }

      if (search && String(search).trim()) {
        params.push(`%${String(search).trim()}%`);
        conditions.push(
          `(o.order_id ILIKE $${params.length} OR o.customer_mobile ILIKE $${params.length} OR o.customer_name ILIKE $${params.length})`
        );
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const result = await query(
        `SELECT
           o.id, o.order_id, o.customer_name, o.customer_mobile, o.special_instructions,
           o.subtotal::float AS subtotal, o.addons_total::float AS addons_total,
           o.total_amount::float AS total_amount, o.payment_method, o.payment_status,
           o.order_status, o.cancellation_reason, o.assigned_worker, o.created_at, o.updated_at,
           COALESCE(oi.items, '[]'::json) AS items,
           p.payment AS payment
         FROM orders o
         LEFT JOIN LATERAL (
           SELECT json_agg(
             json_build_object(
               'id', i.id,
               'product_id', i.product_id,
               'product_name', i.product_name,
               'product_image', i.product_image,
               'unit_price', i.unit_price::float,
               'quantity', i.quantity,
               'addons_json', i.addons_json,
               'line_total', i.line_total::float
             ) ORDER BY i.created_at ASC
           ) AS items
           FROM order_items i
           WHERE i.order_pk = o.id
         ) oi ON TRUE
         LEFT JOIN LATERAL (
           SELECT json_build_object(
             'id', pay.id,
             'amount', pay.amount::float,
             'payment_method', pay.payment_method,
             'transaction_reference', pay.transaction_reference,
             'upi_uri', pay.upi_uri,
             'payment_status', pay.payment_status,
             'verified_by', pay.verified_by,
             'verified_at', pay.verified_at,
             'created_at', pay.created_at
           ) AS payment
           FROM payments pay
           WHERE pay.order_pk = o.id
           ORDER BY pay.created_at DESC
           LIMIT 1
         ) p ON TRUE
         ${whereClause}
         ORDER BY o.created_at DESC
         LIMIT 150`,
        params
      );

      return res.json({ orders: result.rows });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/orders/:id/accept
 * Receptionist only: accepts an incoming order and sends it to the Worker Dashboard.
 */
router.patch(
  '/:id/accept',
  authenticateStaff,
  requireRole('RECEPTIONIST'),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const customNote =
        typeof req.body?.customNote === 'string' ? req.body.customNote.trim().slice(0, 500) : '';
      const orderRes = await query(`SELECT * FROM orders WHERE id = $1`, [id]);
      if (orderRes.rows.length === 0) {
        return res.status(404).json({ error: 'Order not found.' });
      }

      const order = orderRes.rows[0];
      if (!['ORDER_PLACED', 'PAYMENT_VERIFICATION'].includes(order.order_status)) {
        return res
          .status(400)
          .json({ error: `Order is already in status ${order.order_status} and cannot be accepted.` });
      }

      await withTransaction(async (client) => {
        await client.query(
          `UPDATE orders
           SET order_status = 'ORDER_ACCEPTED',
               payment_status = 'PAID'
           WHERE id = $1`,
          [id]
        );
        await client.query(
          `UPDATE payments
           SET payment_status = 'PAID',
               verified_by = COALESCE(verified_by, $1),
               verified_at = COALESCE(verified_at, NOW())
           WHERE order_pk = $2`,
          [req.staff.name, id]
        );
        await client.query(
          `INSERT INTO order_status_history (order_pk, previous_status, new_status, changed_by_role, changed_by_name, note)
           VALUES ($1, $2, 'ORDER_ACCEPTED', 'RECEPTIONIST', $3, 'Payment confirmed directly at counter. Order accepted and forwarded to kitchen.')`,
          [id, order.order_status, req.staff.name]
        );
      });

      const fullOrder = await getFullOrderById(id);
      emitOrderUpdate(fullOrder, { isNewlyAccepted: true });

      // Automatically dispatch WhatsApp digital receipt notification (with direct wa.me fallback URL)
      // Never fail the accept response if notification logging or Meta Cloud API throws.
      let notification = null;
      let whatsappUrl = null;
      try {
        notification = await sendOrderWhatsAppNotification(fullOrder, 'ORDER_RECEIPT', {
          customNote,
        });
        whatsappUrl = notification?.whatsapp_url || null;
        emitNotificationUpdate(notification);
      } catch (notifErr) {
        console.error('[Accept Order Notification Error]', notifErr.message);
        whatsappUrl = buildWhatsAppWebUrl(
          fullOrder.customer_mobile,
          buildReceiptMessage(fullOrder, customNote)
        );
      }

      return res.json({
        order: fullOrder,
        notification,
        whatsappUrl,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/orders/:id/reject
 * Receptionist only: reject or cancel an order with a required reason.
 */
router.patch(
  '/:id/reject',
  authenticateStaff,
  requireRole('RECEPTIONIST'),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { reason, action } = req.body || {};

      if (!reason || String(reason).trim().length < 3) {
        return res.status(400).json({ error: 'Please provide a reason for rejecting or cancelling.' });
      }

      const orderRes = await query(`SELECT * FROM orders WHERE id = $1`, [id]);
      if (orderRes.rows.length === 0) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      const order = orderRes.rows[0];
      if (order.order_status === 'COMPLETED') {
        return res.status(400).json({ error: 'Completed orders cannot be cancelled.' });
      }

      const nextStatus = action === 'CANCEL' ? 'CANCELLED' : 'REJECTED';

      await withTransaction(async (client) => {
        await client.query(
          `UPDATE orders SET order_status = $1, cancellation_reason = $2 WHERE id = $3`,
          [nextStatus, String(reason).trim(), id]
        );
        await client.query(
          `INSERT INTO order_status_history (order_pk, previous_status, new_status, changed_by_role, changed_by_name, note)
           VALUES ($1, $2, $3, 'RECEPTIONIST', $4, $5)`,
          [id, order.order_status, nextStatus, req.staff.name, String(reason).trim()]
        );
      });

      const fullOrder = await getFullOrderById(id);
      emitOrderUpdate(fullOrder);
      return res.json({ order: fullOrder });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/orders/worker
 * Worker only: returns ONLY receptionist-accepted kitchen orders plus today's COMPLETED
 * orders (Asia/Kolkata timezone) in a single batched SQL query (no N+1, no payment data).
 */
router.get(
  '/worker',
  authenticateStaff,
  requireRole('WORKER'),
  async (_req, res, next) => {
    try {
      const result = await query(
        `SELECT
           o.id, o.order_id, o.customer_name, o.special_instructions,
           o.order_status, o.assigned_worker, o.created_at, o.updated_at,
           COALESCE(oi.items, '[]'::json) AS items
         FROM orders o
         LEFT JOIN LATERAL (
           SELECT json_agg(
             json_build_object(
               'id', i.id,
               'product_name', i.product_name,
               'quantity', i.quantity,
               'addons_json', i.addons_json
             ) ORDER BY i.created_at ASC
           ) AS items
           FROM order_items i
           WHERE i.order_pk = o.id
         ) oi ON TRUE
         WHERE o.order_status IN ('ORDER_ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP')
            OR (
              o.order_status = 'COMPLETED'
              AND (o.updated_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date
            )
         ORDER BY
           CASE o.order_status
             WHEN 'ORDER_ACCEPTED' THEN 1
             WHEN 'PREPARING' THEN 2
             WHEN 'READY_FOR_PICKUP' THEN 3
             ELSE 4
           END,
           o.created_at ASC
         LIMIT 100`
      );

      return res.json({ orders: result.rows });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/orders/:id/kitchen-status
 * Worker (or Receptionist for COMPLETED): advances approved kitchen orders.
 * Enforces: Workers CANNOT start unapproved orders!
 */
router.patch(
  '/:id/kitchen-status',
  authenticateStaff,
  requireRole('WORKER', 'RECEPTIONIST'),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const nextStatus = String(req.body?.status || '').toUpperCase();

      const allowedTransitions = {
        ORDER_ACCEPTED: ['PREPARING'],
        PREPARING: ['READY_FOR_PICKUP'],
        READY_FOR_PICKUP: ['COMPLETED'],
      };

      const orderRes = await query(`SELECT * FROM orders WHERE id = $1`, [id]);
      if (orderRes.rows.length === 0) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      const order = orderRes.rows[0];

      if (
        !allowedTransitions[order.order_status] ||
        !allowedTransitions[order.order_status].includes(nextStatus)
      ) {
        return res.status(400).json({
          error: `Cannot transition order from ${order.order_status} to ${nextStatus}. Only accepted orders can enter preparation.`,
        });
      }

      if (req.staff.role === 'RECEPTIONIST' && nextStatus !== 'COMPLETED') {
        return res.status(403).json({
          error: 'Only kitchen workers can update preparation stages. Receptionists can mark ready orders completed.',
        });
      }

      await withTransaction(async (client) => {
        await client.query(
          `UPDATE orders
           SET order_status = $1,
               assigned_worker = COALESCE(assigned_worker, $2)
           WHERE id = $3`,
          [nextStatus, req.staff.role === 'WORKER' ? req.staff.name : null, id]
        );
        await client.query(
          `INSERT INTO order_status_history (order_pk, previous_status, new_status, changed_by_role, changed_by_name, note)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            id,
            order.order_status,
            nextStatus,
            req.staff.role,
            req.staff.name,
            `Status updated to ${nextStatus.replace(/_/g, ' ')}.`,
          ]
        );
      });

      const fullOrder = await getFullOrderById(id);
      emitOrderUpdate(fullOrder);

      let notification = null;
      let whatsappUrl = null;
      if (nextStatus === 'READY_FOR_PICKUP') {
        try {
          notification = await sendOrderWhatsAppNotification(fullOrder, 'ORDER_READY');
          whatsappUrl = notification?.whatsapp_url || null;
          emitNotificationUpdate(notification);
        } catch (notifErr) {
          console.error('[Order Ready Notification Error]', notifErr.message);
          whatsappUrl = buildWhatsAppWebUrl(
            fullOrder.customer_mobile,
            buildOrderReadyMessage(fullOrder)
          );
        }
      }

      return res.json({ order: fullOrder, notification, whatsappUrl });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/orders/:id/receipt.pdf
 * Receptionist only: downloads branded PDF receipt.
 */
router.get(
  '/:id/receipt.pdf',
  authenticateStaff,
  requireRole('RECEPTIONIST'),
  async (req, res, next) => {
    try {
      const fullOrder = await getFullOrderById(req.params.id);
      if (!fullOrder) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      return streamReceiptPdf(res, fullOrder);
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/orders/:id/send-receipt
 * Receptionist only: manually send/resend the Order Confirmed + digital receipt via WhatsApp Cloud API.
 * Accepts an optional `customNote` string in the request body.
 */
router.post(
  '/:id/send-receipt',
  authenticateStaff,
  requireRole('RECEPTIONIST'),
  async (req, res, next) => {
    try {
      const fullOrder = await getFullOrderById(req.params.id);
      if (!fullOrder) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      const customNote =
        typeof req.body?.customNote === 'string' ? req.body.customNote.trim().slice(0, 500) : '';
      const notification = await sendOrderWhatsAppNotification(fullOrder, 'ORDER_RECEIPT', {
        customNote,
      });
      emitNotificationUpdate(notification);
      return res.json({
        notification,
        whatsappUrl: notification?.whatsapp_url || null,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/orders/:id/send-ready
 * Receptionist only: send an Order Ready to Pick Up WhatsApp notification.
 * Accepts an optional `customNote` string in the request body.
 */
router.post(
  '/:id/send-ready',
  authenticateStaff,
  requireRole('RECEPTIONIST'),
  async (req, res, next) => {
    try {
      const fullOrder = await getFullOrderById(req.params.id);
      if (!fullOrder) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      const customNote =
        typeof req.body?.customNote === 'string' ? req.body.customNote.trim().slice(0, 500) : '';
      const notification = await sendOrderWhatsAppNotification(fullOrder, 'ORDER_READY', {
        customNote,
      });
      emitNotificationUpdate(notification);
      return res.json({
        notification,
        whatsappUrl: notification?.whatsapp_url || null,
      });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = { orderRoutes: router, getFullOrderById };
