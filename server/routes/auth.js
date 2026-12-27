const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const { pool, query } = require('../services/db');
const { encrypt, emailHash } = require('../services/encryption');
const { sign, wrap } = require('../middleware/auth');

const router = express.Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
// Compared against when the email is unknown so response time does not reveal valid accounts.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser-password', 12);

const registerSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(10).max(128),
  name: z.string().trim().min(1).max(200),
  dateOfBirth: z.string().regex(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/),
  timezone: z.string().max(50).default('UTC'),
  language: z.string().max(10).default('en'),
});

router.post('/register', limiter, wrap(async (req, res) => {
  const b = registerSchema.parse(req.body);
  const hash = emailHash(b.email);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const dup = await client.query('SELECT 1 FROM clinical.credentials WHERE email_hash = $1', [hash]);
    if (dup.rowCount > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'An account with this email already exists' });
    }
    const p = await client.query(
      `INSERT INTO clinical.patients (name_encrypted, dob_encrypted, email_encrypted, timezone, language)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [encrypt(b.name), encrypt(b.dateOfBirth), encrypt(b.email), b.timezone, b.language]
    );
    const id = p.rows[0].id;
    const passwordHash = await bcrypt.hash(b.password, 12);
    await client.query(
      `INSERT INTO clinical.credentials (subject_type, subject_id, email_hash, password_hash) VALUES ('patient', $1, $2, $3)`,
      [id, hash, passwordHash]
    );
    await client.query('COMMIT');
    res.status(201).json({ token: sign(id, 'patient'), role: 'patient', id });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}));

router.post('/login', limiter, wrap(async (req, res) => {
  const { email, password } = z.object({
    email: z.string().email().max(254),
    password: z.string().min(1).max(128),
  }).parse(req.body);

  const invalid = () => res.status(401).json({ error: 'Invalid email or password' });
  const { rows } = await query('SELECT * FROM clinical.credentials WHERE email_hash = $1', [emailHash(email)]);
  const cred = rows[0];
  if (!cred) {
    await bcrypt.compare(password, DUMMY_HASH);
    return invalid();
  }
  if (cred.locked_until && new Date(cred.locked_until) > new Date()) {
    return res.status(423).json({ error: 'Account temporarily locked. Please try again later.' });
  }
  const ok = await bcrypt.compare(password, cred.password_hash);
  if (!ok) {
    const failed = cred.failed_attempts + 1;
    await query(
      `UPDATE clinical.credentials
       SET failed_attempts = $2::int,
           locked_until = CASE WHEN $2::int >= $3::int THEN NOW() + ($4 || ' minutes')::interval ELSE locked_until END
       WHERE id = $1`,
      [cred.id, failed, MAX_FAILED, String(LOCK_MINUTES)]
    );
    return invalid();
  }
  await query('UPDATE clinical.credentials SET failed_attempts = 0, locked_until = NULL WHERE id = $1', [cred.id]);

  const status = cred.subject_type === 'patient'
    ? await query(`SELECT (account_status = 'active') AS ok FROM clinical.patients WHERE id = $1`, [cred.subject_id])
    : await query('SELECT active AS ok FROM clinical.clinicians WHERE id = $1', [cred.subject_id]);
  if (!status.rows[0] || !status.rows[0].ok) return res.status(403).json({ error: 'Account is not active' });

  res.json({ token: sign(cred.subject_id, cred.subject_type), role: cred.subject_type, id: cred.subject_id });
}));

module.exports = router;
