const { config } = require('./env');

const VERCEL_ORIGIN_REGEX = /^https?:\/\/([a-z0-9-]+\.)*vercel\.app$/i;
const LOCALHOST_ORIGIN_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

function getAllowedConfiguredOrigins() {
  const raw = String(config.frontendUrl || '');
  return raw
    .split(',')
    .map((entry) => entry.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function isAllowedOrigin(origin) {
  // Allow non-browser / server-to-server requests with no Origin header
  if (!origin) return true;
  const cleanOrigin = String(origin).trim().replace(/\/+$/, '');
  if (VERCEL_ORIGIN_REGEX.test(cleanOrigin)) return true;
  if (LOCALHOST_ORIGIN_REGEX.test(cleanOrigin)) return true;
  const configured = getAllowedConfiguredOrigins();
  return configured.includes(cleanOrigin);
}

function corsOriginDelegate(origin, callback) {
  if (isAllowedOrigin(origin)) {
    return callback(null, true);
  }
  return callback(new Error(`Origin "${origin}" is not allowed by CORS policy.`));
}

module.exports = {
  isAllowedOrigin,
  corsOriginDelegate,
  getAllowedConfiguredOrigins,
};
