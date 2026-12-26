const fs = require('fs');
const path = require('path');
const { validateRequiredEnv } = require('../config/env');
const { pool } = require('../config/db');

async function migrate() {
  validateRequiredEnv();
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  console.log('[NeonDB Migrate] Applying schema.sql...');
  await pool.query(sql);
  console.log('[NeonDB Migrate] Schema applied successfully.');
}

migrate()
  .then(() => pool.end())
  .catch((err) => {
    console.error('[NeonDB Migrate] Failed:', err.message);
    process.exit(1);
  });
