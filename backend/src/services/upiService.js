const QRCode = require('qrcode');
const { config } = require('../config/env');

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
 * Google Pay / PhonePe / Paytm show literal `+` signs when URLSearchParams is used.
 */
function buildUpiQueryString(entries) {
  return entries
    .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value).trim())}`)
    .join('&');
}

/**
 * Build standards-compliant NPCI UPI payment URIs (universal + GPay, PhonePe, Paytm)
 * and generate a PNG QR Data URL pre-filled with the exact order amount.
 *
 * IMPORTANT:
 * - For verified Business/Merchant UPI IDs, set CAFE_UPI_MERCHANT_CODE (e.g. 5814 for cafes).
 *   Only then are `mc` and `tr` (transaction ref) included.
 * - For personal UPI IDs (like @okhdfcbank), omitting `tr` prevents GPay/HDFC from
 *   misclassifying the link as an unverified merchant intent payment ("Could not load
 *   banking name" / false "exceeded the bank limit" errors).
 */
async function generateUpiPaymentQR({ orderId, amount }) {
  if (!config.upi.id) {
    throw new Error('Merchant UPI ID (CAFE_UPI_ID) is not configured on the server.');
  }

  const formattedAmount = Number(amount).toFixed(2);
  const safePayeeName = sanitizePayeeName(config.upi.merchantName);
  const merchantCode = String(config.upi.merchantCode || '').replace(/\D/g, '');
  const cleanNote = `Brew Break Order ${orderId}`.replace(/[^a-zA-Z0-9 -]/g, '').trim();

  const entries = [
    ['pa', config.upi.id.trim()],
    ['pn', safePayeeName],
    ...(merchantCode
      ? [
          ['mc', merchantCode],
          ['tr', orderId],
        ]
      : []),
    ['tn', cleanNote],
    ['am', formattedAmount],
    ['cu', config.upi.currency || 'INR'],
  ];

  const queryString = buildUpiQueryString(entries);
  const upiUri = `upi://pay?${queryString}`;
  const gpayUri = `tez://upi/pay?${queryString}`;
  const phonepeUri = `phonepe://pay?${queryString}`;
  const paytmUri = `paytmmp://pay?${queryString}`;

  const qrDataUrl = await QRCode.toDataURL(upiUri, {
    width: 320,
    margin: 2,
    color: {
      dark: '#4A1F08',
      light: '#FFF9EF',
    },
  });

  return {
    upiId: config.upi.id.trim(),
    merchantName: safePayeeName,
    amount: Number(formattedAmount),
    isMerchantMode: Boolean(merchantCode),
    upiUri,
    appLinks: {
      gpay: gpayUri,
      phonepe: phonepeUri,
      paytm: paytmUri,
      upi: upiUri,
    },
    qrDataUrl,
  };
}

module.exports = { generateUpiPaymentQR, sanitizePayeeName, buildUpiQueryString };
