const { Pool, types } = require('pg');

// Return DATE columns as plain 'YYYY-MM-DD' strings instead of JS Date objects (avoids timezone shifts).
types.setTypeParser(1082, (v) => v);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  ssl: process.env.PGSSL === 'true' ? true : undefined,
});

pool.on('error', (err) => console.error('Unexpected PostgreSQL error:', err.message));

const query = (text, params) => pool.query(text, params);

module.exports = { pool, query };
