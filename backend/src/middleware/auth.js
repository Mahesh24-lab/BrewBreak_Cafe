const jwt = require('jsonwebtoken');
const { config } = require('../config/env');

const ROLE_COOKIES = {
  RECEPTIONIST: 'bb_receptionist_token',
  WORKER: 'bb_worker_token',
};

function getRoleCookieName(role) {
  return ROLE_COOKIES[String(role || '').toUpperCase()] || 'bb_staff_token';
}

function extractToken(req) {
  // Always prefer the explicit Authorization: Bearer header sent by the active tab.
  // Cookies are shared across all tabs on the same origin, so reading cookies first
  // causes /receptionist and /worker tabs in the same browser to overwrite each other.
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  if (req.cookies) {
    const reqPath = String(req.originalUrl || req.path || '');
    if (reqPath.includes('/worker') && req.cookies.bb_worker_token) {
      return req.cookies.bb_worker_token;
    }
    if (reqPath.includes('/receptionist') && req.cookies.bb_receptionist_token) {
      return req.cookies.bb_receptionist_token;
    }
    return (
      req.cookies.bb_receptionist_token ||
      req.cookies.bb_worker_token ||
      req.cookies.bb_staff_token ||
      null
    );
  }
  return null;
}

function authenticateStaff(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please enter your staff access code.' });
  }
  try {
    const decoded = jwt.verify(token, config.jwtSecret);
    req.staff = {
      id: decoded.sub,
      role: decoded.role,
      name: decoded.name,
    };
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Session expired or invalid. Please log in again.' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.staff || !allowedRoles.includes(req.staff.role)) {
      return res.status(403).json({
        error: 'Access denied. You do not have permission for this dashboard action.',
      });
    }
    return next();
  };
}

module.exports = { extractToken, getRoleCookieName, authenticateStaff, requireRole };
