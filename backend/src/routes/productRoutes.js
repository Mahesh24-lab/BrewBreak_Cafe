const express = require('express');
const { query } = require('../config/db');
const { authenticateStaff, requireRole } = require('../middleware/auth');
const { uploadProductImage } = require('../middleware/upload');
const { emitProductUpdate } = require('../socket');

const router = express.Router();

const VALID_CATEGORIES = ['COFFEE', 'SHAKES', 'SANDWICHES', 'STRAWBERRY', 'DESSERTS', 'COMBOS'];

/**
 * GET /api/products
 * Public menu endpoint: returns all active products and available add-ons from NeonDB.
 * Query params: ?category=COFFEE&search=oreo&includeInactive=true (receptionist only)
 */
router.get('/', async (req, res, next) => {
  try {
    const { category, search, includeInactive } = req.query;
    const conditions = [];
    const params = [];

    if (includeInactive !== 'true') {
      conditions.push('is_active = TRUE');
    }

    if (category && category !== 'ALL') {
      params.push(String(category).toUpperCase());
      conditions.push(`category = $${params.length}`);
    }

    if (search && String(search).trim()) {
      params.push(`%${String(search).trim()}%`);
      conditions.push(`(name ILIKE $${params.length} OR description ILIKE $${params.length})`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [productsRes, addonsRes] = await Promise.all([
      query(
        `SELECT id, name, category, price::float AS price, image_url, description,
                is_available, is_active, sort_order, created_at, updated_at
         FROM products
         ${whereClause}
         ORDER BY sort_order ASC, created_at ASC`,
        params
      ),
      query(
        `SELECT id, name, price::float AS price, applicable_categories, is_available
         FROM addons
         WHERE is_available = TRUE
         ORDER BY price ASC, name ASC`
      ),
    ]);

    return res.json({
      products: productsRes.rows,
      addons: addonsRes.rows,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/products
 * Receptionist only: create a new product (supports multipart image upload or image_url).
 */
router.post(
  '/',
  authenticateStaff,
  requireRole('RECEPTIONIST'),
  uploadProductImage.single('image'),
  async (req, res, next) => {
    try {
      const { name, category, price, description, image_url, is_available } = req.body || {};
      const normalizedCategory = String(category || '').toUpperCase();

      if (!name || !String(name).trim()) {
        return res.status(400).json({ error: 'Product name is required.' });
      }
      if (!VALID_CATEGORIES.includes(normalizedCategory)) {
        return res.status(400).json({ error: `Category must be one of: ${VALID_CATEGORIES.join(', ')}` });
      }
      const numericPrice = Number(price);
      if (Number.isNaN(numericPrice) || numericPrice < 0) {
        return res.status(400).json({ error: 'Price must be a valid non-negative number.' });
      }

      const finalImageUrl = req.file
        ? `/uploads/${req.file.filename}`
        : (image_url && String(image_url).trim()) ||
          'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=600&q=80';

      const availableFlag =
        is_available === undefined ? true : is_available === true || is_available === 'true';

      const result = await query(
        `INSERT INTO products (name, category, price, image_url, description, is_available)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, name, category, price::float AS price, image_url, description,
                   is_available, is_active, sort_order, created_at, updated_at`,
        [
          String(name).trim(),
          normalizedCategory,
          numericPrice,
          finalImageUrl,
          String(description || '').trim(),
          availableFlag,
        ]
      );

      const created = result.rows[0];
      emitProductUpdate(created);
      return res.status(201).json({ product: created });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PUT /api/products/:id
 * Receptionist only: edit product details, price, availability, or upload a new image.
 */
router.put(
  '/:id',
  authenticateStaff,
  requireRole('RECEPTIONIST'),
  uploadProductImage.single('image'),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { name, category, price, description, image_url, is_available, is_active } =
        req.body || {};

      const existingRes = await query(`SELECT * FROM products WHERE id = $1`, [id]);
      if (existingRes.rows.length === 0) {
        return res.status(404).json({ error: 'Product not found.' });
      }
      const existing = existingRes.rows[0];

      const nextCategory = category ? String(category).toUpperCase() : existing.category;
      if (!VALID_CATEGORIES.includes(nextCategory)) {
        return res.status(400).json({ error: 'Invalid category.' });
      }

      const nextPrice = price !== undefined ? Number(price) : Number(existing.price);
      if (Number.isNaN(nextPrice) || nextPrice < 0) {
        return res.status(400).json({ error: 'Invalid price.' });
      }

      const nextImage = req.file
        ? `/uploads/${req.file.filename}`
        : image_url !== undefined && String(image_url).trim()
        ? String(image_url).trim()
        : existing.image_url;

      const nextAvailable =
        is_available === undefined
          ? existing.is_available
          : is_available === true || is_available === 'true';

      const nextActive =
        is_active === undefined ? existing.is_active : is_active === true || is_active === 'true';

      const updatedRes = await query(
        `UPDATE products
         SET name = $1,
             category = $2,
             price = $3,
             image_url = $4,
             description = $5,
             is_available = $6,
             is_active = $7
         WHERE id = $8
         RETURNING id, name, category, price::float AS price, image_url, description,
                   is_available, is_active, sort_order, created_at, updated_at`,
        [
          name !== undefined ? String(name).trim() : existing.name,
          nextCategory,
          nextPrice,
          nextImage,
          description !== undefined ? String(description).trim() : existing.description,
          nextAvailable,
          nextActive,
          id,
        ]
      );

      const updated = updatedRes.rows[0];
      emitProductUpdate(updated);
      return res.json({ product: updated });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/products/:id/availability
 * Receptionist only: quick toggle for Out of Stock / In Stock.
 */
router.patch(
  '/:id/availability',
  authenticateStaff,
  requireRole('RECEPTIONIST'),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { is_available, is_active } = req.body || {};

      const existingRes = await query(`SELECT * FROM products WHERE id = $1`, [id]);
      if (existingRes.rows.length === 0) {
        return res.status(404).json({ error: 'Product not found.' });
      }
      const existing = existingRes.rows[0];

      const nextAvailable =
        typeof is_available === 'boolean' ? is_available : existing.is_available;
      const nextActive = typeof is_active === 'boolean' ? is_active : existing.is_active;

      const updatedRes = await query(
        `UPDATE products
         SET is_available = $1, is_active = $2
         WHERE id = $3
         RETURNING id, name, category, price::float AS price, image_url, description,
                   is_available, is_active, sort_order, created_at, updated_at`,
        [nextAvailable, nextActive, id]
      );

      const updated = updatedRes.rows[0];
      emitProductUpdate(updated);
      return res.json({ product: updated });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
