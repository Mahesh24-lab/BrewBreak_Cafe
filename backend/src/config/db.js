const { Pool } = require('pg');
const { config } = require('./env');

// NeonDB requires SSL connections. Using standard pg Pool works seamlessly
// with both Neon pooled (-pooler) and direct endpoints.
const pool = new Pool({
  connectionString: config.databaseUrl,
  ssl: config.databaseUrl.includes('localhost')
    ? false
    : { rejectUnauthorized: false },
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (err) => {
  console.error('[NeonDB Pool Error]', err.message);
});

/**
 * Execute a single parameterized SQL query.
 */
async function query(text, params = []) {
  return pool.query(text, params);
}

/**
 * Execute multiple queries inside a PostgreSQL transaction.
 */
async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, withTransaction };
