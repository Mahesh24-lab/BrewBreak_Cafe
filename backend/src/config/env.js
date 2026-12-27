const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const config = {
  port: parseInt(process.env.PORT || '5000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  upi: {
    id: String(process.env.CAFE_UPI_ID || 'paytm.s3kgn54@pty').trim(),
    merchantName: String(
      process.env.CAFE_UPI_MERCHANT_NAME ||
        process.env.CAFE_MERCHANT_NAME ||
        'Brew Break Cafe'
    ).trim(),
    merchantId: String(process.env.CAFE_UPI_MERCHANT_ID || 'klChlc81378411074947').trim(),
    merchantCode: String(process.env.CAFE_UPI_MERCHANT_CODE || '').trim(),
    currency: String(process.env.CAFE_UPI_CURRENCY || 'INR').trim(),
  },
  paymentWebhookSecret: process.env.PAYMENT_WEBHOOK_SECRET || '',
  whatsapp: {
    apiVersion: process.env.WHATSAPP_API_VERSION || 'v21.0',
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN || '',
    countryCode: process.env.WHATSAPP_COUNTRY_CODE || '91',
    useTemplates: process.env.WHATSAPP_USE_TEMPLATES === 'true',
    receiptTemplateName: process.env.WHATSAPP_RECEIPT_TEMPLATE_NAME || 'brew_break_order_receipt',
    readyTemplateName: process.env.WHATSAPP_READY_TEMPLATE_NAME || 'brew_break_order_ready',
    templateLang: process.env.WHATSAPP_TEMPLATE_LANG || 'en',
    confirmBannerPath: process.env.WHATSAPP_CONFIRM_BANNER_PATH || '',
    confirmBannerUrl: process.env.WHATSAPP_CONFIRM_BANNER_URL || '',
    templateHasHeaderImage: process.env.WHATSAPP_TEMPLATE_HAS_HEADER_IMAGE === 'true',
  },
};

function validateRequiredEnv() {
  const missing = [];
  if (!config.databaseUrl) missing.push('DATABASE_URL');
  if (!config.jwtSecret) missing.push('JWT_SECRET');
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}. Check backend/.env`
    );
  }
}

module.exports = { config, validateRequiredEnv };
