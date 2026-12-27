const crypto = require('crypto');
const express = require('express');
const { withTransaction } = require('../config/db');
const { config } = require('../config/env');
const { authenticateStaff, requireRole } = require('../middleware/auth');
const { utrSubmissionLimiter } = require('../middleware/rateLimiter');
const { getFullOrderById } = require('./orderRoutes');
const { emitOrderUpdate } = require('../socket');

const router = express.Router();

const MOBILE_REGEX = /^[6-9]\d{9}$/;
const UTR_REGEX = /^[A-Z0-9]{8,35}$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeUtr(raw) {
  return String(raw || '')
    .replace(/\s+/g, '')
    .toUpperCase();
}

function isExactAmountMatch(received, expected) {
  const rec = Number(received);
  const exp = Number(expected);
  return Number.isFinite(rec) && Number.isFinite(exp) && Math.abs(rec - exp) < 0.01;
}

/**
 * POST /api/payments/:orderId/submit-utr
 * Rate-limited public customer endpoint: records a customer-submitted UPI UTR / ref number
 * for the receptionist to verify against the Paytm for Business app / Soundbox.
 *
 * SECURITY INVARIANT: This endpoint MUST NEVER mark payment_status = 'PAID'.
 */
router.post('/:orderId/submit-utr', utrSubmissionLimiter, async (req, res, next) => {
  try {
    const orderId = String(req.params.orderId || '').trim().toUpperCase();
    const cleanMobile = String(req.body?.customerMobile || '').replace(/\D/g, '');
    const normalizedUtr = normalizeUtr(req.body?.transactionReference);

    if (!orderId) {
      return res.status(400).json({ error: 'Order ID is required.' });
    }
    if (!MOBILE_REGEX.test(cleanMobile)) {
      return res
        .status(400)
        .json({ error: 'Please enter a valid 10-digit Indian mobile number (starting with 6–9).' });
    }
    if (!UTR_REGEX.test(normalizedUtr)) {
      return res.status(400).json({
        error:
          'Please enter a valid UPI UTR / transaction reference (8–35 letters or digits, no special characters).',
      });
    }

    const txResult = await withTransaction(async (client) => {
      const orderRes = await client.query(
        `SELECT * FROM orders WHERE UPPER(order_id) = $1 AND customer_mobile = $2 FOR UPDATE`,
        [orderId, cleanMobile]
      );

      if (orderRes.rows.length === 0) {
        return {
          statusCode: 404,
          body: { error: 'No matching order found for this Order ID and mobile number.' },
          shouldEmit: false,
        };
      }

      const order = orderRes.rows[0];

      if (order.payment_method !== 'UPI') {
        return {
          statusCode: 400,
          body: { error: 'UTR submission is only available for online UPI orders.' },
          shouldEmit: false,
        };
      }

      if (['CANCELLED', 'REJECTED'].includes(order.order_status)) {
        return {
          statusCode: 400,
          body: { error: `Cannot submit payment reference for a ${order.order_status.toLowerCase()} order.` },
          shouldEmit: false,
        };
      }

      // Already verified PAID — respond idempotently without modifying state
      if (order.payment_status === 'PAID') {
        return {
          statusCode: 200,
          body: {
            message: 'This order is already verified as PAID.',
            alreadyPaid: true,
          },
          shouldEmit: false,
          orderPk: order.id,
        };
      }

      // Anti-replay check: ensure this UTR has not already been used to pay another order
      const replayRes = await client.query(
        `SELECT order_id FROM payments
         WHERE UPPER(TRIM(transaction_reference)) = $1
           AND payment_status = 'PAID'
           AND order_pk <> $2
         LIMIT 1`,
        [normalizedUtr, order.id]
      );
      if (replayRes.rows.length > 0) {
        return {
          statusCode: 409,
          body: {
            error:
              'This UPI UTR / transaction reference has already been used for another paid order. Please double-check your payment receipt.',
          },
          shouldEmit: false,
        };
      }

      // Store reference ONLY — never change payment_status to PAID here!
      const nextPaymentStatus =
        order.payment_status === 'PENDING' ? 'AWAITING_PAYMENT_VERIFICATION' : order.payment_status;

      await client.query(
        `UPDATE orders SET payment_status = $1 WHERE id = $2`,
        [nextPaymentStatus, order.id]
      );

      await client.query(
        `UPDATE payments
         SET transaction_reference = $1,
             payment_status = $2
         WHERE order_pk = $3`,
        [normalizedUtr, nextPaymentStatus, order.id]
      );

      await client.query(
        `INSERT INTO order_status_history (order_pk, previous_status, new_status, changed_by_role, changed_by_name, note)
         VALUES ($1, $2, $2, 'CUSTOMER', $3, $4)`,
        [
          order.id,
          order.order_status,
          order.customer_name,
          `Customer submitted UPI UTR for counter verification: ${normalizedUtr}`,
        ]
      );

      return {
        statusCode: 200,
        body: {
          message:
            'UTR received! Our receptionist will verify it on the Paytm for Business app / Soundbox and confirm your order shortly.',
          transactionReference: normalizedUtr,
          paymentStatus: nextPaymentStatus,
        },
        shouldEmit: true,
        orderPk: order.id,
      };
    });

    if (txResult.orderPk) {
      const fullOrder = await getFullOrderById(txResult.orderPk);
      if (txResult.shouldEmit && fullOrder) {
        emitOrderUpdate(fullOrder);
      }
      return res.status(txResult.statusCode).json({ ...txResult.body, order: fullOrder });
    }

    return res.status(txResult.statusCode).json(txResult.body);
  } catch (err) {
    if (err?.code === '23505') {
      return res.status(409).json({
        error: 'This UPI UTR / transaction reference has already been used for another paid order.',
      });
    }
    return next(err);
  }
});

/**
 * PATCH /api/payments/:orderPk/verify
 * Receptionist only: verifies UPI merchant transaction OR marks Cash collected.
 * Uses SELECT ... FOR UPDATE inside a transaction, enforces UTR anti-replay & exact amount check.
 * Note: orders.id / payments.order_pk are UUIDs in schema.sql.
 */
router.patch(
  '/:orderPk/verify',
  authenticateStaff,
  requireRole('RECEPTIONIST'),
  async (req, res, next) => {
    try {
      const orderPk = String(req.params.orderPk || '').trim();
      if (!UUID_REGEX.test(orderPk)) {
        return res.status(400).json({ error: 'Invalid order identifier format.' });
      }

      const { transactionReference, status, verifiedAmount } = req.body || {};
      const nextPaymentStatus = String(status || 'PAID').toUpperCase();

      if (!['PAID', 'FAILED'].includes(nextPaymentStatus)) {
        return res.status(400).json({ error: 'Payment verification status must be PAID or FAILED.' });
      }

      const txResult = await withTransaction(async (client) => {
        const orderRes = await client.query(`SELECT * FROM orders WHERE id = $1 FOR UPDATE`, [
          orderPk,
        ]);

        if (orderRes.rows.length === 0) {
          return {
            statusCode: 404,
            body: { error: 'Order not found.' },
            shouldEmit: false,
          };
        }

        const order = orderRes.rows[0];

        if (['CANCELLED', 'REJECTED'].includes(order.order_status)) {
          return {
            statusCode: 400,
            body: {
              error: `Cannot verify payment for a ${order.order_status.toLowerCase()} order.`,
            },
            shouldEmit: false,
          };
        }

        // Idempotent repeated PAID -> PAID without emitting duplicate events
        if (order.payment_status === 'PAID' && nextPaymentStatus === 'PAID') {
          return {
            statusCode: 200,
            body: { idempotent: true, message: 'Order payment is already verified as PAID.' },
            shouldEmit: false,
            orderPk: order.id,
          };
        }

        // Block PAID -> FAILED reversals
        if (order.payment_status === 'PAID' && nextPaymentStatus === 'FAILED') {
          return {
            statusCode: 400,
            body: { error: 'Verified PAID orders cannot be reversed to FAILED.' },
            shouldEmit: false,
          };
        }

        // If verifiedAmount is provided, enforce exact rupee match
        if (verifiedAmount !== undefined && verifiedAmount !== null && verifiedAmount !== '') {
          if (!isExactAmountMatch(verifiedAmount, order.total_amount)) {
            return {
              statusCode: 400,
              body: {
                error: `Amount mismatch: expected ₹${Number(order.total_amount).toFixed(2)}, got ₹${Number(verifiedAmount).toFixed(2)}.`,
              },
              shouldEmit: false,
            };
          }
        }

        // Lock latest payment row
        const payRes = await client.query(
          `SELECT * FROM payments WHERE order_pk = $1 ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
          [orderPk]
        );
        const existingPayment = payRes.rows[0] || null;

        let finalUtr = null;
        if (order.payment_method === 'UPI' && nextPaymentStatus === 'PAID') {
          const suppliedUtr = normalizeUtr(transactionReference);
          const storedUtr = normalizeUtr(existingPayment?.transaction_reference);
          finalUtr = suppliedUtr || storedUtr;

          if (!finalUtr || !UTR_REGEX.test(finalUtr)) {
            return {
              statusCode: 400,
              body: {
                error:
                  'Please enter a valid UPI UTR / transaction reference (8–35 letters or digits) from the Paytm for Business app / Soundbox before marking PAID.',
              },
              shouldEmit: false,
            };
          }

          // Anti-replay check against other PAID orders
          const dupRes = await client.query(
            `SELECT order_id FROM payments
             WHERE UPPER(TRIM(transaction_reference)) = $1
               AND payment_status = 'PAID'
               AND order_pk <> $2
             LIMIT 1`,
            [finalUtr, orderPk]
          );
          if (dupRes.rows.length > 0) {
            return {
              statusCode: 409,
              body: {
                error: `Duplicate UTR detected! Reference "${finalUtr}" was already used to mark order ${dupRes.rows[0].order_id} as PAID.`,
              },
              shouldEmit: false,
            };
          }
        } else if (transactionReference) {
          const suppliedUtr = normalizeUtr(transactionReference);
          finalUtr = suppliedUtr || null;
        }

        // Check if state actually changed (for FAILED -> FAILED idempotency)
        const stateChanged =
          order.payment_status !== nextPaymentStatus ||
          (finalUtr && finalUtr !== normalizeUtr(existingPayment?.transaction_reference));

        if (!stateChanged) {
          return {
            statusCode: 200,
            body: { idempotent: true },
            shouldEmit: false,
            orderPk: order.id,
          };
        }

        await client.query(`UPDATE orders SET payment_status = $1 WHERE id = $2`, [
          nextPaymentStatus,
          orderPk,
        ]);

        await client.query(
          `UPDATE payments
           SET payment_status = $1,
               transaction_reference = COALESCE($2, transaction_reference),
               verified_by = $3,
               verified_at = NOW()
           WHERE order_pk = $4`,
          [nextPaymentStatus, finalUtr, req.staff.name, orderPk]
        );

        await client.query(
          `INSERT INTO order_status_history (order_pk, previous_status, new_status, changed_by_role, changed_by_name, note)
           VALUES ($1, $2, $2, 'RECEPTIONIST', $3, $4)`,
          [
            orderPk,
            order.order_status,
            req.staff.name,
            nextPaymentStatus === 'PAID'
              ? `Payment verified (${order.payment_method}${finalUtr ? ` • UTR: ${finalUtr}` : ''} • ₹${Number(order.total_amount).toFixed(2)}).`
              : `Payment marked FAILED.`,
          ]
        );

        return {
          statusCode: 200,
          body: { idempotent: false },
          shouldEmit: true,
          orderPk: order.id,
        };
      });

      if (txResult.orderPk) {
        const fullOrder = await getFullOrderById(txResult.orderPk);
        if (txResult.shouldEmit && fullOrder) {
          emitOrderUpdate(fullOrder);
        }
        return res.status(txResult.statusCode).json({ ...txResult.body, order: fullOrder });
      }

      return res.status(txResult.statusCode).json(txResult.body);
    } catch (err) {
      if (err?.code === '23505') {
        return res.status(409).json({
          error:
            'Duplicate UTR detected! This UPI transaction reference has already been used to mark another order PAID.',
        });
      }
      return next(err);
    }
  }
);

/**
 * POST /api/payments/webhook
 * Optional server-side payment gateway webhook with strict HMAC-SHA256 verification.
 * Requires req.rawBody (never falls back to JSON.stringify(req.body)).
 */
router.post('/webhook', async (req, res, next) => {
  try {
    if (!config.paymentWebhookSecret) {
      return res.status(503).json({
        error: 'Payment gateway webhook secret is not configured on the server.',
      });
    }

    if (typeof req.rawBody !== 'string' || req.rawBody.length === 0) {
      return res.status(400).json({ error: 'Raw request body is required for webhook signature verification.' });
    }

    const signature = String(req.headers['x-payment-signature'] || '').trim();
    const expectedSig = crypto
      .createHmac('sha256', config.paymentWebhookSecret)
      .update(req.rawBody, 'utf8')
      .digest('hex');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length === 0 || sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return res.status(401).json({ error: 'Invalid webhook signature.' });
    }

    const { orderId, status, transactionReference, amount } = req.body || {};
    if (!orderId || !status) {
      return res.status(400).json({ error: 'orderId and status are required.' });
    }

    const verifiedStatus = String(status).toUpperCase() === 'CAPTURED' ? 'PAID' : 'FAILED';
    const normalizedUtr = transactionReference ? normalizeUtr(transactionReference) : null;

    if (verifiedStatus === 'PAID' && normalizedUtr && !UTR_REGEX.test(normalizedUtr)) {
      return res.status(400).json({ error: 'Invalid transaction reference format in webhook payload.' });
    }

    const txResult = await withTransaction(async (client) => {
      const orderRes = await client.query(
        `SELECT * FROM orders WHERE UPPER(order_id) = UPPER($1) FOR UPDATE`,
        [String(orderId).trim()]
      );
      if (orderRes.rows.length === 0) {
        return {
          statusCode: 404,
          body: { error: 'Order not found.' },
          shouldEmit: false,
        };
      }

      const order = orderRes.rows[0];

      // Idempotent if already PAID
      if (order.payment_status === 'PAID') {
        return {
          statusCode: 200,
          body: { received: true, orderId: order.order_id, paymentStatus: 'PAID', idempotent: true },
          shouldEmit: false,
          orderPk: order.id,
        };
      }

      // Verify exact amount if supplied
      if (amount !== undefined && amount !== null && amount !== '') {
        if (!isExactAmountMatch(amount, order.total_amount)) {
          return {
            statusCode: 400,
            body: {
              error: `Webhook amount mismatch: expected ₹${Number(order.total_amount).toFixed(2)}, got ₹${Number(amount).toFixed(2)}.`,
            },
            shouldEmit: false,
          };
        }
      }

      // Anti-replay check for UTR
      if (verifiedStatus === 'PAID' && normalizedUtr) {
        const dupRes = await client.query(
          `SELECT order_id FROM payments
           WHERE UPPER(TRIM(transaction_reference)) = $1
             AND payment_status = 'PAID'
             AND order_pk <> $2
           LIMIT 1`,
          [normalizedUtr, order.id]
        );
        if (dupRes.rows.length > 0) {
          return {
            statusCode: 409,
            body: {
              error: `Duplicate UTR "${normalizedUtr}" already used by order ${dupRes.rows[0].order_id}.`,
            },
            shouldEmit: false,
          };
        }
      }

      await client.query(`UPDATE orders SET payment_status = $1 WHERE id = $2`, [
        verifiedStatus,
        order.id,
      ]);
      await client.query(
        `UPDATE payments
         SET payment_status = $1,
             transaction_reference = COALESCE($2, transaction_reference),
             verified_by = 'PAYMENT_GATEWAY_WEBHOOK',
             verified_at = NOW()
         WHERE order_pk = $3`,
        [verifiedStatus, normalizedUtr, order.id]
      );
      await client.query(
        `INSERT INTO order_status_history (order_pk, previous_status, new_status, changed_by_role, changed_by_name, note)
         VALUES ($1, $2, $2, 'SYSTEM', 'Payment Gateway Webhook', $3)`,
        [
          order.id,
          order.order_status,
          `Gateway webhook verified payment: ${verifiedStatus}${normalizedUtr ? ` • UTR: ${normalizedUtr}` : ''}`,
        ]
      );

      return {
        statusCode: 200,
        body: { received: true, orderId: order.order_id, paymentStatus: verifiedStatus },
        shouldEmit: true,
        orderPk: order.id,
      };
    });

    if (txResult.orderPk && txResult.shouldEmit) {
      const fullOrder = await getFullOrderById(txResult.orderPk);
      if (fullOrder) emitOrderUpdate(fullOrder);
    }
    return res.status(txResult.statusCode).json(txResult.body);
  } catch (err) {
    if (err?.code === '23505') {
      return res.status(409).json({ error: 'Duplicate UTR replay rejected by database constraint.' });
    }
    return next(err);
  }
});

module.exports = router;
