const fs = require('fs');
const path = require('path');
const { validateRequiredEnv } = require('../config/env');
const { pool } = require('../config/db');

async function migrate() {
  validateRequiredEnv();
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  // Pre-flight check for duplicate PAID UTRs on existing databases before applying the unique index
  try {
    const dupCheck = await pool.query(`
      SELECT UPPER(TRIM(transaction_reference)) AS utr, COUNT(*)::int AS cnt
      FROM payments
      WHERE payment_status = 'PAID' AND transaction_reference IS NOT NULL
      GROUP BY UPPER(TRIM(transaction_reference))
      HAVING COUNT(*) > 1
    `);
    if (dupCheck.rows.length > 0) {
      console.warn(
        '[NeonDB Migrate] Warning: duplicate PAID transaction references found; deduplicate before enforcing idx_payments_unique_paid_utr:',
        dupCheck.rows
      );
    }
  } catch (_err) {
    // Table may not exist yet on a fresh database; schema.sql will create it.
  }

  console.log('[NeonDB Migrate] Applying schema.sql...');
  await pool.query(sql);

  // Ensure the anti-replay partial unique index exists cleanly on existing databases
  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_unique_paid_utr
    ON payments (UPPER(TRIM(transaction_reference)))
    WHERE payment_status = 'PAID' AND transaction_reference IS NOT NULL;
  `);

  console.log('[NeonDB Migrate] Schema and anti-replay index applied successfully.');
}

migrate()
  .then(() => pool.end())
  .catch((err) => {
    console.error('[NeonDB Migrate] Failed:', err.message);
    process.exit(1);
  });
