const express = require('express');
const { query } = require('../config/db');
const { authenticateStaff, requireRole } = require('../middleware/auth');
const {
  retryWhatsAppNotification,
  buildWhatsAppWebUrl,
} = require('../services/whatsappService');
const { emitNotificationUpdate } = require('../socket');

const router = express.Router();

/**
 * GET /api/notifications
 * Receptionist only: list WhatsApp notification delivery logs (including failures)
 * along with a direct wa.me fallback URL for one-tap manual delivery.
 */
router.get('/', authenticateStaff, requireRole('RECEPTIONIST'), async (req, res, next) => {
  try {
    const { status } = req.query;
    const params = [];
    let whereClause = '';
    if (status && status !== 'ALL') {
      params.push(String(status).toUpperCase());
      whereClause = `WHERE delivery_status = $1`;
    }

    const result = await query(
      `SELECT id, order_pk, order_id, mobile_number, message_type, message_body,
              delivery_status, provider_message_id, error_message, retry_count, sent_at, created_at
       FROM notifications
       ${whereClause}
       ORDER BY created_at DESC
       LIMIT 100`,
      params
    );

    const notifications = result.rows.map((row) => ({
      ...row,
      whatsapp_url: buildWhatsAppWebUrl(row.mobile_number, row.message_body),
    }));

    return res.json({ notifications });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/notifications/:id/retry
 * Receptionist only: retry a failed or unconfigured WhatsApp notification.
 */
router.post(
  '/:id/retry',
  authenticateStaff,
  requireRole('RECEPTIONIST'),
  async (req, res, next) => {
    try {
      const updated = await retryWhatsAppNotification(req.params.id);
      emitNotificationUpdate(updated);
      return res.json({
        notification: updated,
        whatsappUrl: updated?.whatsapp_url || null,
      });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
