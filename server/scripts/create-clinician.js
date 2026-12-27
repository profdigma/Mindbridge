// Usage: node scripts/create-clinician.js <email> "<Full Name>" <role> <password>
// role: psychiatrist | psychologist | nurse | social_worker
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { pool } = require('../services/db');
const { encrypt, emailHash } = require('../services/encryption');

async function main() {
  const [email, name, role, password] = process.argv.slice(2);
  if (!email || !name || !role || !password || password.length < 10) {
    console.error('Usage: node scripts/create-clinician.js <email> "<Full Name>" <role> <password (10+ chars)>');
    process.exit(1);
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const c = await client.query(
      'INSERT INTO clinical.clinicians (email, name_encrypted, role) VALUES ($1, $2, $3) RETURNING id',
      [email.toLowerCase(), encrypt(name), role]
    );
    await client.query(
      `INSERT INTO clinical.credentials (subject_type, subject_id, email_hash, password_hash) VALUES ('clinician', $1, $2, $3)`,
      [c.rows[0].id, emailHash(email), await bcrypt.hash(password, 12)]
    );
    await client.query('COMMIT');
    console.log('Clinician created with id ' + c.rows[0].id);
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
