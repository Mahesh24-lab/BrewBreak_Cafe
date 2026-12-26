const { validateRequiredEnv } = require('../config/env');
const { pool, withTransaction } = require('../config/db');

const COMBO_PRODUCTS = [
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

async function addCombos() {
  validateRequiredEnv();

  await withTransaction(async (client) => {
    console.log('[Combos Migration] Updating products category constraint to allow COMBOS...');
    await client.query(`
      ALTER TABLE products DROP CONSTRAINT IF EXISTS products_category_check;
      ALTER TABLE products ADD CONSTRAINT products_category_check CHECK (
        category IN ('COFFEE', 'SHAKES', 'SANDWICHES', 'STRAWBERRY', 'DESSERTS', 'COMBOS')
      );
    `);

    for (const combo of COMBO_PRODUCTS) {
      await client.query(
        `INSERT INTO products (name, category, price, image_url, description, sort_order, is_available, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, TRUE, TRUE)
         ON CONFLICT (name) DO UPDATE SET
           category = EXCLUDED.category,
           price = EXCLUDED.price,
           image_url = EXCLUDED.image_url,
           description = EXCLUDED.description,
           sort_order = EXCLUDED.sort_order`,
        [
          combo.name,
          combo.category,
          combo.price,
          combo.image_url,
          combo.description,
          combo.sort_order,
        ]
      );
    }
    // Ensure all add-ons (Fresh Cream, Choco Syrup, Extra Cheese Spread) apply to COMBOS as well
    await client.query(`
      UPDATE addons
      SET applicable_categories = array_append(applicable_categories, 'COMBOS')
      WHERE NOT ('COMBOS' = ANY(applicable_categories));
    `);
  });

  console.log(
    '[Combos Migration] Done! Added Corn & Frappe Combo (₹129), Paneer & Frappe Combo (₹129), and enabled add-ons for COMBOS.'
  );
}

addCombos()
  .then(() => pool.end())
  .catch((err) => {
    console.error('[Combos Migration] Failed:', err.message);
    process.exit(1);
  });
