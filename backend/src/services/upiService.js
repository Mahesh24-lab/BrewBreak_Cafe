const QRCode = require('qrcode');
const { config } = require('../config/env');

/**
 * Build standards-compliant NPCI UPI payment URIs (universal + GPay, PhonePe, Paytm)
 * and generate a PNG QR Data URL pre-filled with the exact order amount.
 */
async function generateUpiPaymentQR({ orderId, amount }) {
  if (!config.upi.id) {
    throw new Error('Merchant UPI ID (CAFE_UPI_ID) is not configured on the server.');
  }

  const formattedAmount = Number(amount).toFixed(2);
  const params = new URLSearchParams({
    pa: config.upi.id,
    pn: config.upi.merchantName,
    am: formattedAmount,
    cu: config.upi.currency || 'INR',
    tr: orderId,
    tn: `Brew Break Order ${orderId}`,
  });

  const queryString = params.toString();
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
    upiId: config.upi.id,
    merchantName: config.upi.merchantName,
    amount: Number(formattedAmount),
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

module.exports = { generateUpiPaymentQR };
