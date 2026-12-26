const DEFAULT_PROD_API_BASE = 'https://brewbreak-cafe.onrender.com';

function resolveApiBase() {
  const raw = String(import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  if (!raw || !/^https?:\/\//i.test(raw)) {
    return DEFAULT_PROD_API_BASE;
  }
  // Guard against accidentally setting VITE_API_URL to the Vercel frontend itself
  if (typeof window !== 'undefined' && raw === window.location.origin && /\.vercel\.app$/i.test(window.location.hostname)) {
    return DEFAULT_PROD_API_BASE;
  }
  return raw;
}

const API_BASE = resolveApiBase();

export function getActiveStaffRoleFromPath(pathname) {
  const path = pathname !== undefined ? pathname : typeof window !== 'undefined' ? window.location.pathname : '';
  if (path.startsWith('/worker')) return 'WORKER';
  if (path.startsWith('/receptionist')) return 'RECEPTIONIST';
  return null;
}

function getStorageKeys(roleOverride) {
  const role = (roleOverride || getActiveStaffRoleFromPath() || '').toUpperCase();
  if (role === 'RECEPTIONIST' || role === 'WORKER') {
    return {
      tokenKey: `bb_token_${role}`,
      userKey: `bb_user_${role}`,
    };
  }
  return { tokenKey: null, userKey: null };
}

export function resolveImageUrl(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  const normalized = url.startsWith('/') ? url : `/${url}`;
  // Only prefix API_BASE for backend-served paths; keep frontend public assets (e.g. /combo-*.jpg) root-relative.
  if (normalized.startsWith('/uploads/') || normalized.startsWith('/assets/')) {
    return `${API_BASE}${normalized}`;
  }
  return normalized;
}

export function getStoredStaffToken(roleOverride) {
  try {
    const { tokenKey } = getStorageKeys(roleOverride);
    if (!tokenKey) return '';
    return localStorage.getItem(tokenKey) || sessionStorage.getItem(tokenKey) || '';
  } catch (_err) {
    return '';
  }
}

export function setStoredStaffToken(token, roleOverride) {
  try {
    const { tokenKey } = getStorageKeys(roleOverride);
    if (!tokenKey) return;
    if (token) {
      localStorage.setItem(tokenKey, token);
      sessionStorage.setItem(tokenKey, token);
    } else {
      localStorage.removeItem(tokenKey);
      sessionStorage.removeItem(tokenKey);
    }
  } catch (_err) {
    // Ignore storage quota / privacy mode errors
  }
}

export function getStoredStaffUser(roleOverride) {
  try {
    const { userKey } = getStorageKeys(roleOverride);
    if (!userKey) return null;
    const raw = localStorage.getItem(userKey) || sessionStorage.getItem(userKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && parsed.role ? parsed : null;
  } catch (_err) {
    return null;
  }
}

export function setStoredStaffUser(staff, roleOverride) {
  try {
    const { userKey } = getStorageKeys(roleOverride);
    if (!userKey) return;
    if (staff) {
      const serialized = JSON.stringify(staff);
      localStorage.setItem(userKey, serialized);
      sessionStorage.setItem(userKey, serialized);
    } else {
      localStorage.removeItem(userKey);
      sessionStorage.removeItem(userKey);
    }
  } catch (_err) {
    // Ignore storage errors
  }
}

export async function apiRequest(path, { method = 'GET', body, isFormData = false, role } = {}) {
  const headers = {};
  const token = getStoredStaffToken(role);
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (!isFormData && body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const response = await fetch(`${API_BASE}${normalizedPath}`, {
    method,
    headers,
    credentials: 'include',
    body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
  });

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    const err = new Error(
      `Unexpected API response from ${API_BASE}${normalizedPath}. Check that VITE_API_URL points to the Render backend.`
    );
    err.status = response.status;
    throw err;
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.error || `Request failed (${response.status})`);
    err.status = response.status;
    throw err;
  }
  return data;
}

export function getReceiptPdfUrl(orderPk) {
  return `${API_BASE}/api/orders/${orderPk}/receipt.pdf`;
}

export function getTrackedReceiptPdfUrl(orderId, mobile) {
  const qs = new URLSearchParams({
    orderId: String(orderId || '').trim().toUpperCase(),
    mobile: String(mobile || '').replace(/\D/g, ''),
  });
  return `${API_BASE}/api/orders/track/receipt.pdf?${qs.toString()}`;
}

export { API_BASE };
