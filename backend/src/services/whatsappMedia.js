const fs = require('fs');
const path = require('path');

// Meta retains uploaded WhatsApp media IDs for 30 days; refresh proactively at 25 days.
const MEDIA_CACHE_TTL_MS = 25 * 24 * 60 * 60 * 1000;
const DEFAULT_BANNER_PATH = './assets/confirm-banner.png';
const FALLBACK_BANNER_PATH = path.join(__dirname, '..', 'assets', 'whatsapp-order-confirmed.jpg');
const UPLOAD_TIMEOUT_MS = 10000;

const EXTENSION_MIME_MAP = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

// In-memory cache: { mediaId, uploadedAt, filePath, phoneNumberId, mtimeMs }
let mediaCache = null;

/**
 * Determine the supported WhatsApp image MIME type from a file extension.
 */
function detectImageMimeType(filePath) {
  const ext = path.extname(String(filePath || '')).toLowerCase();
  return EXTENSION_MIME_MAP[ext] || null;
}

/**
 * Resolve WHATSAPP_CONFIRM_BANNER_PATH cleanly against backend/src, backend root, or absolute path.
 * Falls back to the bundled Brew Break confirmation banner JPEG if the default PNG path does not exist.
 */
function resolveBannerPath(configuredPath) {
  const raw = String(configuredPath || '').trim() || DEFAULT_BANNER_PATH;
  const candidates = path.isAbsolute(raw)
    ? [raw]
    : [
        path.resolve(__dirname, '..', raw), // e.g. backend/src/./assets/confirm-banner.png
        path.resolve(__dirname, '..', '..', raw), // e.g. backend/./src/assets/confirm-banner.png
        path.resolve(process.cwd(), raw),
      ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  // Only fall back automatically to the bundled JPG when using the default path
  if (!configuredPath && fs.existsSync(FALLBACK_BANNER_PATH)) {
    return FALLBACK_BANNER_PATH;
  }

  return candidates[0];
}

function clearConfirmBannerMediaCache() {
  mediaCache = null;
}

function getConfirmBannerCacheInfo() {
  if (!mediaCache) return null;
  return {
    ...mediaCache,
    ageMs: Date.now() - mediaCache.uploadedAt,
    isExpired: Date.now() - mediaCache.uploadedAt >= MEDIA_CACHE_TTL_MS,
  };
}

/**
 * Detect Meta Graph API errors indicating an invalid, expired, or missing media ID.
 */
function isInvalidMediaError(responseData, _httpStatus) {
  const err = responseData?.error;
  if (!err) return false;
  const code = Number(err.code);
  const subcode = Number(err.error_subcode);
  const msg = String(err.message || '');
  const details = String(err.error_data?.details || '');
  const combined = `${msg} ${details}`;

  if ([131053, 131052].includes(code) || [2494010].includes(subcode)) {
    return true;
  }
  if (/media.*(not found|expired|invalid|deleted|does not exist)|invalid.*media/i.test(combined)) {
    return true;
  }
  if (code === 100 && /(media|image).*id/i.test(combined)) {
    return true;
  }
  return false;
}

/**
 * Upload a local PNG/JPEG image directly to Meta WhatsApp Cloud API media endpoint.
 * Returns the uploaded media_id string or null on failure (with detailed logging).
 */
async function uploadMediaToMeta({
  filePath,
  phoneNumberId,
  accessToken,
  apiVersion = 'v21.0',
}) {
  if (!phoneNumberId || !accessToken || accessToken.startsWith('replace_with_')) {
    console.warn('[WhatsApp Media] Skipping upload: Cloud API credentials not configured.');
    return null;
  }

  if (!filePath || !fs.existsSync(filePath)) {
    console.error(`[WhatsApp Media] Banner file not found at: ${filePath}`);
    return null;
  }

  const mimeType = detectImageMimeType(filePath);
  if (!mimeType) {
    console.error(
      `[WhatsApp Media] Unsupported banner file extension for "${filePath}". Use .png, .jpg, or .jpeg.`
    );
    return null;
  }

  const buffer = fs.readFileSync(filePath);
  const fileBlob = new Blob([buffer], { type: mimeType });
  const formData = new FormData();
  formData.append('messaging_product', 'whatsapp');
  formData.append('type', mimeType);
  formData.append('file', fileBlob, path.basename(filePath));

  const endpoint = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/media`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), UPLOAD_TIMEOUT_MS);

  try {
    // Do NOT set Content-Type manually so fetch attaches the multipart boundary automatically.
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: formData,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data?.id) {
      console.error('[WhatsApp Media] Upload failed:', {
        status: response.status,
        code: data?.error?.code,
        subcode: data?.error?.error_subcode,
        message: data?.error?.message || `HTTP ${response.status}`,
        fbtraceId: data?.error?.fbtrace_id,
        filePath,
        mimeType,
      });
      return null;
    }

    const stat = fs.statSync(filePath);
    mediaCache = {
      mediaId: data.id,
      uploadedAt: Date.now(),
      filePath,
      phoneNumberId,
      mtimeMs: stat.mtimeMs,
    };

    return data.id;
  } catch (err) {
    clearTimeout(timeoutId);
    const reason = err?.name === 'AbortError' ? `Timed out after ${UPLOAD_TIMEOUT_MS}ms` : err.message;
    console.error('[WhatsApp Media] Upload request error:', {
      reason,
      filePath,
      mimeType,
    });
    return null;
  }
}

/**
 * Retrieve a cached Meta media_id for the confirmation banner, uploading or refreshing if:
 * - cache is empty or forceRefresh is true
 * - cached media_id is older than 25 days (before Meta's 30-day expiry)
 * - phoneNumberId, file path, or file mtime changed
 */
async function getConfirmBannerMediaId({
  bannerPath,
  phoneNumberId,
  accessToken,
  apiVersion = 'v21.0',
  forceRefresh = false,
}) {
  const resolvedPath = resolveBannerPath(bannerPath);
  if (!fs.existsSync(resolvedPath)) {
    console.error(`[WhatsApp Media] Confirmation banner not found: ${resolvedPath}`);
    return null;
  }

  let mtimeMs = 0;
  try {
    mtimeMs = fs.statSync(resolvedPath).mtimeMs;
  } catch (_err) {
    mtimeMs = 0;
  }

  const now = Date.now();
  const cacheIsValid =
    !forceRefresh &&
    mediaCache &&
    mediaCache.mediaId &&
    mediaCache.phoneNumberId === phoneNumberId &&
    mediaCache.filePath === resolvedPath &&
    mediaCache.mtimeMs === mtimeMs &&
    now - mediaCache.uploadedAt < MEDIA_CACHE_TTL_MS;

  if (cacheIsValid) {
    return mediaCache.mediaId;
  }

  return uploadMediaToMeta({
    filePath: resolvedPath,
    phoneNumberId,
    accessToken,
    apiVersion,
  });
}

module.exports = {
  MEDIA_CACHE_TTL_MS,
  DEFAULT_BANNER_PATH,
  detectImageMimeType,
  resolveBannerPath,
  uploadMediaToMeta,
  getConfirmBannerMediaId,
  clearConfirmBannerMediaCache,
  getConfirmBannerCacheInfo,
  isInvalidMediaError,
};
