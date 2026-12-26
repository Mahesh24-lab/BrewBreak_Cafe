const { config } = require('../config/env');
const { query } = require('../config/db');
const {
  getConfirmBannerMediaId,
  clearConfirmBannerMediaCache,
  isInvalidMediaError,
} = require('./whatsappMedia');

function normalizeWhatsAppPhone(mobile) {
  let digits = String(mobile || '').replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) {
    return `${config.whatsapp.countryCode || '91'}${digits}`;
  }
  return digits;
}

function buildWhatsAppWebUrl(mobile, messageBody) {
  const to = normalizeWhatsAppPhone(mobile);
  // api.whatsapp.com preserves UTF-8 reliably on Windows WhatsApp Desktop/Web
  return `https://api.whatsapp.com/send?phone=${to}&text=${encodeURIComponent(messageBody || '')}`;
}

function capitalizeName(name) {
  const clean = String(name || '').trim();
  if (!clean) return 'Guest';
  return clean
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatOrderItemsLines(order) {
  const items = Array.isArray(order.items) ? order.items : [];
  if (items.length === 0) return [];
  return items.map((item, idx) => {
    const addons = Array.isArray(item.addons_json) && item.addons_json.length > 0
      ? ` (+ ${item.addons_json.map((a) => a.name).join(', ')})`
      : '';
    const lineTotal = item.line_total !== undefined
      ? ` - ₹${Number(item.line_total).toFixed(2)}`
      : '';
    return `${idx + 1}. ${item.product_name} × ${item.quantity}${addons}${lineTotal}`;
  });
}

function buildReceiptMessage(order, customNote = '') {
  const trimmedNote = typeof customNote === 'string' ? customNote.trim() : '';
  const customerName = capitalizeName(order.customer_name);
  const trackUrl =
    config.frontendUrl && !config.frontendUrl.includes('localhost')
      ? `${config.frontendUrl.replace(/\/$/, '')}/track?orderId=${encodeURIComponent(
          order.order_id
        )}&mobile=${encodeURIComponent(order.customer_mobile || '')}`
      : '';

  return [
    `Thanks, ${customerName}! Your order: ${order.order_id} is CONFIRMED and our team is preparing your order. You can track your order status on the Brew Break website.`,
    ...(trackUrl ? ['', `Track Order: ${trackUrl}`] : []),
    ...(trimmedNote ? ['', `Note from Reception: ${trimmedNote}`] : []),
  ].join('\n');
}

function buildOrderReadyMessage(order, customNote = '') {
  const trimmedNote = typeof customNote === 'string' ? customNote.trim() : '';
  const customerName = capitalizeName(order.customer_name);
  return [
    'BREW BREAK — THE CAFE & CO.',
    `Your order #${order.order_id} is READY TO PICK UP at the counter!`,
    '',
    `Hello ${customerName}! Please share your Order ID at the counter to collect your order.`,
    ...(trimmedNote ? ['', `Note from Reception: ${trimmedNote}`] : []),
    '',
    'Enjoy your Brew Break!',
  ].join('\n');
}

function sanitizeTemplateParam(val) {
  return String(val || '-')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 200);
}

function buildMetaPayload({
  to,
  messageType,
  messageBody,
  order,
  useTemplates,
  receiptTemplateName,
  readyTemplateName,
  templateLang,
  templateHasHeaderImage,
  bannerImageObj,
}) {
  if (useTemplates) {
    const templateName =
      messageType === 'ORDER_RECEIPT' ? receiptTemplateName : readyTemplateName;
    const bodyParams =
      messageType === 'ORDER_RECEIPT'
        ? [
            { type: 'text', text: sanitizeTemplateParam(order.customer_name) },
            { type: 'text', text: sanitizeTemplateParam(order.order_id) },
            { type: 'text', text: `₹${Number(order.total_amount).toFixed(2)}` },
            { type: 'text', text: 'CONFIRMED' },
          ]
        : [
            { type: 'text', text: sanitizeTemplateParam(order.customer_name) },
            { type: 'text', text: sanitizeTemplateParam(order.order_id) },
          ];

    const components = [];
    if (messageType === 'ORDER_RECEIPT' && templateHasHeaderImage && bannerImageObj) {
      components.push({
        type: 'header',
        parameters: [{ type: 'image', image: bannerImageObj }],
      });
    }
    components.push({ type: 'body', parameters: bodyParams });

    return {
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: templateName,
        language: { code: templateLang || 'en' },
        components,
      },
    };
  }

  if (messageType === 'ORDER_RECEIPT' && bannerImageObj) {
    // Send banner image + confirmation caption together using Meta media ID (or HTTPS fallback)
    return {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'image',
      image: {
        ...bannerImageObj,
        caption: messageBody,
      },
    };
  }

  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'text',
    text: { preview_url: false, body: messageBody },
  };
}

async function postMetaMessage(endpoint, accessToken, payload) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    const data = await response.json().catch(() => ({}));
    return { ok: response.ok, status: response.status, data, networkError: null };
  } catch (err) {
    clearTimeout(timeoutId);
    return { ok: false, status: 0, data: {}, networkError: err };
  }
}

/**
 * Send a message via the official Meta WhatsApp Business Cloud API.
 * Uses direct Meta Media Upload (with 25-day media_id caching & single retry on expired media),
 * falls back gracefully to text confirmation if banner upload fails, and always returns
 * a direct api.whatsapp.com fallback URL.
 */
async function dispatchWhatsAppCloudApi({ to, messageType, messageBody, order }) {
  const {
    phoneNumberId,
    accessToken,
    apiVersion,
    useTemplates,
    receiptTemplateName,
    readyTemplateName,
    templateLang,
    confirmBannerPath,
    confirmBannerUrl,
    templateHasHeaderImage,
  } = config.whatsapp;

  const whatsappUrl = buildWhatsAppWebUrl(to, messageBody);

  if (!phoneNumberId || !accessToken || accessToken.startsWith('replace_with_')) {
    return {
      ok: false,
      deliveryStatus: 'UNCONFIGURED',
      providerMessageId: null,
      whatsappUrl,
      errorMessage:
        'WhatsApp Cloud API credentials are not configured. Opened direct WhatsApp send link instead.',
    };
  }

  const endpoint = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;
  const wantsBanner = messageType === 'ORDER_RECEIPT' && (!useTemplates || templateHasHeaderImage);

  // Resolve confirmation banner media: direct Meta Media Upload first (no public URL needed),
  // optional secondary fallback to WHATSAPP_CONFIRM_BANNER_URL, else graceful text fallback.
  let bannerImageObj = null;
  let usedUploadedMediaId = false;

  if (wantsBanner) {
    const mediaId = await getConfirmBannerMediaId({
      bannerPath: confirmBannerPath,
      phoneNumberId,
      accessToken,
      apiVersion,
    });
    if (mediaId) {
      bannerImageObj = { id: mediaId };
      usedUploadedMediaId = true;
    } else if (confirmBannerUrl && confirmBannerUrl.startsWith('https://')) {
      console.warn(
        '[WhatsApp] Local media upload unavailable; falling back to WHATSAPP_CONFIRM_BANNER_URL.'
      );
      bannerImageObj = { link: confirmBannerUrl };
    } else {
      console.warn(
        '[WhatsApp] Banner media upload failed; falling back gracefully to text-only confirmation.'
      );
    }
  }

  let payload = buildMetaPayload({
    to,
    messageType,
    messageBody,
    order,
    useTemplates,
    receiptTemplateName,
    readyTemplateName,
    templateLang,
    templateHasHeaderImage,
    bannerImageObj,
  });

  let sendResult = await postMetaMessage(endpoint, accessToken, payload);

  // If Meta reports an invalid/expired media_id, clear cache, re-upload once, and retry.
  if (
    !sendResult.ok &&
    !sendResult.networkError &&
    usedUploadedMediaId &&
    isInvalidMediaError(sendResult.data, sendResult.status)
  ) {
    console.warn(
      '[WhatsApp] Cached media_id rejected by Meta; clearing cache, re-uploading once, and retrying...'
    );
    clearConfirmBannerMediaCache();
    const freshMediaId = await getConfirmBannerMediaId({
      bannerPath: confirmBannerPath,
      phoneNumberId,
      accessToken,
      apiVersion,
      forceRefresh: true,
    });

    if (freshMediaId) {
      payload = buildMetaPayload({
        to,
        messageType,
        messageBody,
        order,
        useTemplates,
        receiptTemplateName,
        readyTemplateName,
        templateLang,
        templateHasHeaderImage,
        bannerImageObj: { id: freshMediaId },
      });
      sendResult = await postMetaMessage(endpoint, accessToken, payload);
    } else if (!useTemplates) {
      // Retry upload failed: fall back gracefully to text confirmation so order flow never breaks
      console.warn(
        '[WhatsApp] Banner re-upload failed; falling back gracefully to text-only confirmation.'
      );
      payload = buildMetaPayload({
        to,
        messageType,
        messageBody,
        order,
        useTemplates: false,
        receiptTemplateName,
        readyTemplateName,
        templateLang,
        templateHasHeaderImage: false,
        bannerImageObj: null,
      });
      sendResult = await postMetaMessage(endpoint, accessToken, payload);
    }
  }

  if (sendResult.networkError) {
    const isTimeout = sendResult.networkError?.name === 'AbortError';
    return {
      ok: false,
      deliveryStatus: 'FAILED',
      providerMessageId: null,
      whatsappUrl,
      errorMessage: isTimeout
        ? 'WhatsApp Cloud API timed out. Opened direct WhatsApp send link instead.'
        : sendResult.networkError.message || 'Network error calling WhatsApp Cloud API',
    };
  }

  if (!sendResult.ok) {
    const data = sendResult.data || {};
    const errCode = data?.error?.code;
    let apiErr = data?.error?.message || `HTTP ${sendResult.status} from WhatsApp Cloud API`;
    if (errCode === 190) {
      apiErr =
        'Meta WhatsApp access token has expired (Error 190). Generate a permanent System User token in Meta Business Suite, or use the direct WhatsApp button.';
    } else if (errCode === 131047 || errCode === 131026) {
      apiErr =
        'Meta blocked free-form text outside the 24h customer window. Enable WHATSAPP_USE_TEMPLATES=true with an approved template, or use the direct WhatsApp link.';
    }
    return {
      ok: false,
      deliveryStatus: 'FAILED',
      providerMessageId: null,
      whatsappUrl,
      errorMessage: apiErr,
    };
  }

  const msgId = sendResult.data?.messages?.[0]?.id || null;
  return {
    ok: true,
    deliveryStatus: 'SENT',
    providerMessageId: msgId,
    whatsappUrl,
    errorMessage: null,
  };
}

/**
 * Send and record a WhatsApp notification in NeonDB.
 * Returns the saved DB row enriched with `whatsapp_url` for instant 1-click fallback.
 */
async function sendOrderWhatsAppNotification(order, messageType, options = {}) {
  const to = normalizeWhatsAppPhone(order.customer_mobile);
  const customNote = typeof options?.customNote === 'string' ? options.customNote.trim() : '';
  const messageBody =
    messageType === 'ORDER_RECEIPT'
      ? buildReceiptMessage(order, customNote)
      : buildOrderReadyMessage(order, customNote);

  const result = await dispatchWhatsAppCloudApi({ to, messageType, messageBody, order });

  const inserted = await query(
    `INSERT INTO notifications
      (order_pk, order_id, mobile_number, message_type, message_body, delivery_status, provider_message_id, error_message, sent_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [
      order.id,
      order.order_id,
      order.customer_mobile,
      messageType,
      messageBody,
      result.deliveryStatus,
      result.providerMessageId,
      result.errorMessage,
      result.ok ? new Date() : null,
    ]
  );

  return {
    ...inserted.rows[0],
    whatsapp_url: result.whatsappUrl,
  };
}

/**
 * Retry a failed or unconfigured WhatsApp notification by its database ID.
 */
async function retryWhatsAppNotification(notificationId) {
  const existingRes = await query(
    `SELECT n.*, o.customer_name, o.customer_mobile, o.total_amount, o.payment_status
     FROM notifications n
     JOIN orders o ON o.id = n.order_pk
     WHERE n.id = $1`,
    [notificationId]
  );

  if (existingRes.rows.length === 0) {
    const err = new Error('Notification record not found.');
    err.statusCode = 404;
    throw err;
  }

  const record = existingRes.rows[0];
  const to = normalizeWhatsAppPhone(record.mobile_number);
  const result = await dispatchWhatsAppCloudApi({
    to,
    messageType: record.message_type,
    messageBody: record.message_body,
    order: {
      id: record.order_pk,
      order_id: record.order_id,
      customer_name: record.customer_name,
      customer_mobile: record.customer_mobile,
      total_amount: record.total_amount,
      payment_status: record.payment_status,
    },
  });

  const updated = await query(
    `UPDATE notifications
     SET delivery_status = $1,
         provider_message_id = $2,
         error_message = $3,
         retry_count = retry_count + 1,
         sent_at = CASE WHEN $1 = 'SENT' THEN NOW() ELSE sent_at END
     WHERE id = $4
     RETURNING *`,
    [result.deliveryStatus, result.providerMessageId, result.errorMessage, notificationId]
  );

  return {
    ...updated.rows[0],
    whatsapp_url: result.whatsappUrl,
  };
}

module.exports = {
  normalizeWhatsAppPhone,
  buildWhatsAppWebUrl,
  sendOrderWhatsAppNotification,
  retryWhatsAppNotification,
  buildReceiptMessage,
  buildOrderReadyMessage,
};
