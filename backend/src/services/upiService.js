const QRCode = require('qrcode');
const { config } = require('../config/env');

const VPA_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;
const MCC_REGEX = /^\d{4}$/;
const MAX_UPI_AMOUNT = 100000;

/**
 * Sanitize merchant payee name for strict UPI app parsers (avoid `&`, `=`, etc.).
 */
function sanitizePayeeName(name) {
  return String(name || 'Brew Break Cafe')
    .replace(/&/g, 'and')
    .replace(/[^a-zA-Z0-9 .'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 50);
}

/**
 * Build an RFC 3986 / NPCI-compliant query string using %20 for spaces (never `+`).
 */
function buildUpiQueryString(entries) {
  return entries
    .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value).trim())}`)
    .join('&');
}

/**
 * Build standards-compliant NPCI UPI payment URIs (universal + Android/iOS GPay, PhonePe, Paytm)
 * and generate a high-contrast PNG QR Data URL pre-filled with the exact server-computed amount.
 *
 * For standard QR merchant accounts (no cryptographic PG signing `sign=...`):
 * - Unsigned `tr` is intentionally omitted so GPay/PhonePe/Paytm do not reject browser deep links.
 * - `mc` is included ONLY when CAFE_UPI_MERCHANT_CODE is explicitly set to 4 digits.
 */
async function generateUpiPaymentQR({ orderId, amount }) {
  const upiId = String(config.upi.id || '').trim();
  if (!upiId || !VPA_REGEX.test(upiId)) {
    throw new Error('Server CAFE_UPI_ID is missing or not a valid UPI VPA.');
  }

  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > MAX_UPI_AMOUNT) {
    throw new Error(`Invalid UPI payment amount. Must be between ₹0.01 and ₹${MAX_UPI_AMOUNT}.`);
  }

  const currency = 'INR';
  const formattedAmount = numericAmount.toFixed(2);
  const safePayeeName = sanitizePayeeName(config.upi.merchantName);
  const rawMerchantCode = String(config.upi.merchantCode || '').trim();
  const validMerchantCode = MCC_REGEX.test(rawMerchantCode) ? rawMerchantCode : '';
  const safeOrderId = String(orderId || '').replace(/[^a-zA-Z0-9-]/g, '').trim();
  const orderRefNote = `Brew Break Order ${safeOrderId}`.trim();

  const entries = [
    ['pa', upiId],
    ['pn', safePayeeName],
    ...(validMerchantCode ? [['mc', validMerchantCode]] : []),
    ['tn', orderRefNote],
    ['am', formattedAmount],
    ['cu', currency],
  ];

  const queryString = buildUpiQueryString(entries);
  const upiUri = `upi://pay?${queryString}`;
  const gpayAndroid = `tez://upi/pay?${queryString}`;
  const gpayIos = `gpay://upi/pay?${queryString}`;
  const phonepeUri = `phonepe://pay?${queryString}`;
  const paytmUri = `paytmmp://pay?${queryString}`;

  const qrDataUrl = await QRCode.toDataURL(upiUri, {
    width: 360,
    margin: 4,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#000000',
      light: '#FFFFFF',
    },
  });

  return {
    upiId,
    merchantId: String(config.upi.merchantId || '').trim(),
    merchantName: safePayeeName,
    amount: Number(formattedAmount),
    currency,
    orderRefNote,
    upiUri,
    appLinks: {
      gpayAndroid,
      gpayIos,
      gpay: gpayAndroid,
      phonepe: phonepeUri,
      paytm: paytmUri,
      upi: upiUri,
    },
    qrDataUrl,
  };
}

module.exports = {
  VPA_REGEX,
  MCC_REGEX,
  MAX_UPI_AMOUNT,
  generateUpiPaymentQR,
  sanitizePayeeName,
  buildUpiQueryString,
};
