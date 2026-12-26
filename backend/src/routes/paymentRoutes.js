const crypto = require('crypto');
const express = require('express');
const { query, withTransaction } = require('../config/db');
const { config } = require('../config/env');
const { authenticateStaff, requireRole } = require('../middleware/auth');
const { getFullOrderById } = require('./orderRoutes');
const { emitOrderUpdate } = require('../socket');

const router = express.Router();

/**
 * PATCH /api/payments/:orderId/verify
 * Receptionist only: verifies UPI merchant transaction OR marks Cash collected.
 */
router.patch(
  '/:orderPk/verify',
  authenticateStaff,
  requireRole('RECEPTIONIST'),
  async (req, res, next) => {
    try {
      const { orderPk } = req.params;
      const { transactionReference, status } = req.body || {};
      const nextPaymentStatus = String(status || 'PAID').toUpperCase();

      if (!['PAID', 'FAILED'].includes(nextPaymentStatus)) {
        return res.status(400).json({ error: 'Payment verification status must be PAID or FAILED.' });
      }

      const orderRes = await query(`SELECT * FROM orders WHERE id = $1`, [orderPk]);
      if (orderRes.rows.length === 0) {
        return res.status(404).json({ error: 'Order not found.' });
      }
      const order = orderRes.rows[0];

      if (
        order.payment_method === 'UPI' &&
        nextPaymentStatus === 'PAID' &&
        (!transactionReference || String(transactionReference).trim().length < 4)
      ) {
        return res.status(400).json({
          error:
            'Please enter the verified UPI Transaction / UTR Reference from your merchant statement before marking paid.',
        });
      }

      await withTransaction(async (client) => {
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
          [
            nextPaymentStatus,
            transactionReference ? String(transactionReference).trim() : null,
            req.staff.name,
            orderPk,
          ]
        );

        await client.query(
          `INSERT INTO order_status_history (order_pk, previous_status, new_status, changed_by_role, changed_by_name, note)
           VALUES ($1, $2, $2, 'RECEPTIONIST', $3, $4)`,
          [
            orderPk,
            order.order_status,
            req.staff.name,
            nextPaymentStatus === 'PAID'
              ? `Payment verified (${order.payment_method}${transactionReference ? ` • Ref: ${transactionReference}` : ''}).`
              : `Payment marked FAILED.`,
          ]
        );
      });

      const fullOrder = await getFullOrderById(orderPk);
      emitOrderUpdate(fullOrder);
      return res.json({ order: fullOrder });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/payments/webhook
 * Optional server-side payment gateway webhook with HMAC-SHA256 signature verification.
 * Expects header `x-payment-signature` signed with PAYMENT_WEBHOOK_SECRET.
 */
router.post('/webhook', async (req, res, next) => {
  try {
    if (!config.paymentWebhookSecret) {
      return res.status(503).json({
        error: 'Payment gateway webhook secret is not configured on the server.',
      });
    }

    const signature = req.headers['x-payment-signature'];
    const rawBody = req.rawBody || JSON.stringify(req.body || {});
    const expectedSig = crypto
      .createHmac('sha256', config.paymentWebhookSecret)
      .update(rawBody)
      .digest('hex');

    if (
      !signature ||
      signature.length !== expectedSig.length ||
      !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSig))
    ) {
      return res.status(401).json({ error: 'Invalid webhook signature.' });
    }

    const { orderId, status, transactionReference } = req.body || {};
    if (!orderId || !status) {
      return res.status(400).json({ error: 'orderId and status are required.' });
    }

    const orderRes = await query(`SELECT id, order_status FROM orders WHERE order_id = $1`, [
      orderId,
    ]);
    if (orderRes.rows.length === 0) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    const orderPk = orderRes.rows[0].id;
    const verifiedStatus = String(status).toUpperCase() === 'CAPTURED' ? 'PAID' : 'FAILED';

    await withTransaction(async (client) => {
      await client.query(`UPDATE orders SET payment_status = $1 WHERE id = $2`, [
        verifiedStatus,
        orderPk,
      ]);
      await client.query(
        `UPDATE payments
         SET payment_status = $1,
             transaction_reference = COALESCE($2, transaction_reference),
             verified_by = 'PAYMENT_GATEWAY_WEBHOOK',
             verified_at = NOW()
         WHERE order_pk = $3`,
        [verifiedStatus, transactionReference || null, orderPk]
      );
      await client.query(
        `INSERT INTO order_status_history (order_pk, previous_status, new_status, changed_by_role, changed_by_name, note)
         VALUES ($1, $2, $2, 'SYSTEM', 'Payment Gateway Webhook', $3)`,
        [orderPk, orderRes.rows[0].order_status, `Gateway webhook verified payment: ${verifiedStatus}`]
      );
    });

    const fullOrder = await getFullOrderById(orderPk);
    emitOrderUpdate(fullOrder);
    return res.json({ received: true, orderId, paymentStatus: verifiedStatus });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
