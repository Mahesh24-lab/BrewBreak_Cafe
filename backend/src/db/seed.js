const bcrypt = require('bcryptjs');
const { validateRequiredEnv } = require('../config/env');
const { pool, withTransaction } = require('../config/db');

// Exact 16 products from the official Brew Break Menu Card
const INITIAL_PRODUCTS = [
  // CATEGORY 1: COFFEE
  {
    name: 'Classic Hot Coffee',
    category: 'COFFEE',
    price: 25,
    image_url: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=600&q=80',
    description: 'Rich, aromatic hand-beaten hot coffee brewed to comforting perfection.',
    sort_order: 1,
  },
  {
    name: 'Arctic Cloud Iced Coffee',
    category: 'COFFEE',
    price: 49,
    image_url: 'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=600&q=80',
    description: 'Chilled espresso poured over crystal ice and topped with velvety cloud foam.',
    sort_order: 2,
  },
  {
    name: 'Campus Classic Cold Brew',
    category: 'COFFEE',
    price: 55,
    image_url: 'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=600&q=80',
    description: 'Slow-steeped cold brew with smooth dark-roast chocolate notes.',
    sort_order: 3,
  },
  {
    name: 'Choco Frost Frappe',
    category: 'COFFEE',
    price: 59,
    image_url: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=600&q=80',
    description: 'Indulgent blended mocha frappe swirled with rich cocoa and chilled cream.',
    sort_order: 4,
  },

  // CATEGORY 2: SHAKES
  {
    name: 'Chocolate Milkshake',
    category: 'SHAKES',
    price: 49,
    image_url: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=600&q=80',
    description: 'Silky chilled chocolate milkshake spun smooth for timeless café comfort.',
    sort_order: 5,
  },
  {
    name: 'Hot Chocolate Rush',
    category: 'SHAKES',
    price: 65,
    image_url: 'https://images.unsplash.com/photo-1542990253-0d0f5be5f0ed?auto=format&fit=crop&w=600&q=80',
    description: 'Decadent thick cocoa blend with a deep roasted chocolate finish.',
    sort_order: 6,
  },
  {
    name: 'Oreo Avalanche Shake',
    category: 'SHAKES',
    price: 89,
    image_url: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?auto=format&fit=crop&w=600&q=80',
    description: 'Crunchy crushed Oreo cookies spun into thick vanilla-chocolate richness.',
    sort_order: 7,
  },
  {
    name: 'Fudge Brownie Blast',
    category: 'SHAKES',
    price: 99,
    image_url: 'https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=600&q=80',
    description: 'Warm fudgy brownie chunks blended thick with dark chocolate ganache.',
    sort_order: 8,
  },

  // CATEGORY 3: SANDWICHES
  {
    name: 'Classic Veg Sandwich',
    category: 'SANDWICHES',
    price: 59,
    image_url: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=600&q=80',
    description: 'Crisp garden veggies layered with mint chutney and toasted golden bread.',
    sort_order: 9,
  },
  {
    name: 'Cheese Corn Sandwich',
    category: 'SANDWICHES',
    price: 79,
    image_url: 'https://images.unsplash.com/photo-1550507992-eb63ffee0847?auto=format&fit=crop&w=600&q=80',
    description: 'Sweet golden corn and melted cheese seasoned with café herbs.',
    sort_order: 10,
  },
  {
    name: 'Paneer Delight Sandwich',
    category: 'SANDWICHES',
    price: 85,
    image_url: 'https://images.unsplash.com/photo-1539252554453-80ab65ce3586?auto=format&fit=crop&w=600&q=80',
    description: 'Spiced cottage cheese grilled crisp with creamy signature dressing.',
    sort_order: 11,
  },

  // CATEGORY 4: STRAWBERRY
  {
    name: 'Strawberry Milkshake',
    category: 'STRAWBERRY',
    price: 49,
    image_url: 'https://images.unsplash.com/photo-1553787499-6f9133860278?auto=format&fit=crop&w=600&q=80',
    description: 'Classic rosy strawberry milkshake with a bright, refreshing finish.',
    sort_order: 12,
  },
  {
    name: 'London Strawberry',
    category: 'STRAWBERRY',
    price: 99,
    image_url: 'https://images.unsplash.com/photo-1579954115545-a95591f28bfc?auto=format&fit=crop&w=600&q=80',
    description: 'Lush strawberry compote whipped with velvety cream and chocolate drizzle.',
    sort_order: 13,
  },
  {
    name: 'Brownie Loaded Strawberry',
    category: 'STRAWBERRY',
    price: 109,
    image_url: 'https://images.unsplash.com/photo-1565958011703-44f9829ba187?auto=format&fit=crop&w=600&q=80',
    description: 'Fresh strawberries loaded with fudgy chocolate brownie bites and cream.',
    sort_order: 14,
  },

  // CATEGORY 5: DESSERTS
  {
    name: 'Choco Vanilla Icecream',
    category: 'DESSERTS',
    price: 35,
    image_url: 'https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=600&q=80',
    description: 'Creamy swirl of classic vanilla and rich dark chocolate ice cream.',
    sort_order: 15,
  },
  {
    name: 'The Tiramisu Temptation',
    category: 'DESSERTS',
    price: 149,
    image_url: 'https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?auto=format&fit=crop&w=600&q=80',
    description: 'Espresso-soaked sponge layered with velvety mascarpone cream and cocoa.',
    sort_order: 16,
  },

  // CATEGORY 6: COMBOS
  {
    name: 'Corn & Frappe Combo',
    category: 'COMBOS',
    price: 129,
    image_url: '/combo-corn-frappe.jpg',
    description: 'Cheese Corn Sandwich paired with our signature Choco Frost Frappe.',
    sort_order: 17,
  },
  {
    name: 'Paneer & Frappe Combo',
    category: 'COMBOS',
    price: 129,
    image_url: '/combo-paneer-frappe.jpg',
    description: 'Paneer Delight Sandwich paired with our signature Choco Frost Frappe.',
    sort_order: 18,
  },
];

// Official Menu Add-Ons at ₹19/-
const INITIAL_ADDONS = [
  {
    name: 'Fresh Cream',
    price: 19,
    applicable_categories: ['COFFEE', 'SHAKES', 'STRAWBERRY', 'DESSERTS', 'COMBOS'],
  },
  {
    name: 'Choco Syrup',
    price: 19,
    applicable_categories: ['COFFEE', 'SHAKES', 'STRAWBERRY', 'DESSERTS', 'COMBOS'],
  },
  {
    name: 'Extra Cheese Spread',
    price: 19,
    applicable_categories: ['SANDWICHES', 'COMBOS'],
  },
];

async function seed() {
  validateRequiredEnv();

  const receptionistCode = process.env.RECEPTIONIST_ACCESS_CODE;
  const workerCode = process.env.WORKER_ACCESS_CODE;

  if (!receptionistCode || !workerCode) {
    throw new Error(
      'RECEPTIONIST_ACCESS_CODE and WORKER_ACCESS_CODE must be set in backend/.env before seeding.'
    );
  }

  await withTransaction(async (client) => {
    console.log('[NeonDB Seed] Seeding official Brew Break menu items...');
    for (const product of INITIAL_PRODUCTS) {
      await client.query(
        `INSERT INTO products (name, category, price, image_url, description, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (name) DO UPDATE SET
           category = EXCLUDED.category,
           price = EXCLUDED.price,
           description = EXCLUDED.description,
           sort_order = EXCLUDED.sort_order`,
        [
          product.name,
          product.category,
          product.price,
          product.image_url,
          product.description,
          product.sort_order,
        ]
      );
    }

    console.log('[NeonDB Seed] Seeding add-ons (₹19/- each)...');
    for (const addon of INITIAL_ADDONS) {
      await client.query(
        `INSERT INTO addons (name, price, applicable_categories)
         VALUES ($1, $2, $3)
         ON CONFLICT (name) DO UPDATE SET
           price = EXCLUDED.price,
           applicable_categories = EXCLUDED.applicable_categories`,
        [addon.name, addon.price, addon.applicable_categories]
      );
    }

    console.log('[NeonDB Seed] Seeding hashed staff access accounts...');
    const recepHash = await bcrypt.hash(receptionistCode, 12);
    const workerHash = await bcrypt.hash(workerCode, 12);

    const existingRecep = await client.query(
      `SELECT id FROM users WHERE role = 'RECEPTIONIST' LIMIT 1`
    );
    if (existingRecep.rows.length > 0) {
      await client.query(
        `UPDATE users SET access_code_hash = $1, is_active = TRUE WHERE id = $2`,
        [recepHash, existingRecep.rows[0].id]
      );
    } else {
      await client.query(
        `INSERT INTO users (name, role, access_code_hash) VALUES ('Front Desk Receptionist', 'RECEPTIONIST', $1)`,
        [recepHash]
      );
    }

    const existingWorker = await client.query(
      `SELECT id FROM users WHERE role = 'WORKER' LIMIT 1`
    );
    if (existingWorker.rows.length > 0) {
      await client.query(
        `UPDATE users SET access_code_hash = $1, is_active = TRUE WHERE id = $2`,
        [workerHash, existingWorker.rows[0].id]
      );
    } else {
      await client.query(
        `INSERT INTO users (name, role, access_code_hash) VALUES ('Kitchen Barista Team', 'WORKER', $1)`,
        [workerHash]
      );
    }
  });

  console.log(
    '[NeonDB Seed] Completed! 16 official Brew Break menu items, 3 add-ons (₹19/-), and staff codes are ready.'
  );
}

seed()
  .then(() => pool.end())
  .catch((err) => {
    console.error('[NeonDB Seed] Failed:', err.message);
    process.exit(1);
  });
