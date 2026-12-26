const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { query } = require('../config/db');
const { config } = require('../config/env');
const { authenticateStaff, getRoleCookieName } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

/**
 * POST /api/auth/verify-code
 * Validates a Receptionist or Worker access code securely against NeonDB bcrypt hash.
 */
router.post('/verify-code', authLimiter, async (req, res, next) => {
  try {
    const { role, accessCode } = req.body || {};
    const normalizedRole = String(role || '').toUpperCase();

    if (!['RECEPTIONIST', 'WORKER'].includes(normalizedRole)) {
      return res.status(400).json({ error: 'Invalid staff role specified.' });
    }
    if (!accessCode || typeof accessCode !== 'string' || accessCode.trim().length < 4) {
      return res.status(400).json({ error: 'Please enter a valid access code.' });
    }

    const result = await query(
      `SELECT id, name, role, access_code_hash
       FROM users
       WHERE role = $1 AND is_active = TRUE AND access_code_hash IS NOT NULL`,
      [normalizedRole]
    );

    let matchedUser = null;
    for (const user of result.rows) {
      const ok = await bcrypt.compare(accessCode.trim(), user.access_code_hash);
      if (ok) {
        matchedUser = user;
        break;
      }
    }

    if (!matchedUser) {
      return res.status(401).json({ error: 'Invalid access code. Please try again.' });
    }

    const token = jwt.sign(
      { sub: matchedUser.id, role: matchedUser.role, name: matchedUser.name },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn }
    );

    const cookieOpts = {
      httpOnly: true,
      sameSite: config.nodeEnv === 'production' ? 'none' : 'lax',
      secure: config.nodeEnv === 'production',
      maxAge: 12 * 60 * 60 * 1000,
    };

    // Set role-scoped cookie so Receptionist & Worker tabs in the same browser never collide
    res.cookie(getRoleCookieName(matchedUser.role), token, cookieOpts);
    // Clear legacy shared cookie so it can never hijack another role's tab
    res.clearCookie('bb_staff_token', {
      httpOnly: true,
      sameSite: config.nodeEnv === 'production' ? 'none' : 'lax',
      secure: config.nodeEnv === 'production',
    });

    return res.json({
      token,
      staff: {
        id: matchedUser.id,
        name: matchedUser.name,
        role: matchedUser.role,
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/auth/me
 * Returns current authenticated staff session.
 */
router.get('/me', authenticateStaff, (req, res) => {
  return res.json({ staff: req.staff });
});

/**
 * POST /api/auth/logout
 * Clears staff session cookie.
 */
router.post('/logout', (req, res) => {
  const clearOpts = {
    httpOnly: true,
    sameSite: config.nodeEnv === 'production' ? 'none' : 'lax',
    secure: config.nodeEnv === 'production',
  };
  const role = String(req.body?.role || '').toUpperCase();
  if (role === 'RECEPTIONIST' || role === 'WORKER') {
    res.clearCookie(getRoleCookieName(role), clearOpts);
  } else {
    res.clearCookie('bb_receptionist_token', clearOpts);
    res.clearCookie('bb_worker_token', clearOpts);
  }
  res.clearCookie('bb_staff_token', clearOpts);
  return res.json({ message: 'Logged out successfully.' });
});

module.exports = router;
